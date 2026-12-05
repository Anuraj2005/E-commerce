import { NextRequest, NextResponse } from 'next/server';
import Order from '@/models/Order';
import Product from '@/models/Product';
import Category from '@/models/Category';
import User from '@/models/User';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { triggerRealtimeEvent } from '@/lib/server/pusher';
import { revalidateStorefrontPaths } from '@/lib/server/revalidate';
import { handleApiError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FREE_SHIPPING_THRESHOLD = 1999;
const STANDARD_SHIPPING_FEE = 99;
const GIFT_CARD_UPSELL_FEE = 99;

function generateOrderNumber(): string {
  const randomDigits = Math.floor(100000 + Math.random() * 900000);
  return `AF-${randomDigits}`;
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ['admin', 'staff']);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const connected = await connectDB();

    if (connected) {
      const filter: Record<string, string> = {};
      if (status && status !== 'ALL') {
        filter.fulfillmentStatus = status.toUpperCase();
      }
      const orders = await Order.find(filter).sort({ createdAt: -1 }).lean();
      return NextResponse.json(
        {
          success: true,
          count: orders.length,
          orders,
        },
        { status: 200 }
      );
    }

    devStore.init();
    let orders = [...devStore.orders];
    if (status && status !== 'ALL') {
      orders = orders.filter((o) => o.fulfillmentStatus === status.toUpperCase());
    }

    return NextResponse.json(
      {
        success: true,
        count: orders.length,
        orders,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const {
      customer,
      shippingAddress,
      items,
      giftMessage = '',
      addGiftCardUpsell = false,
      couponCode = '',
      requestedDeliveryDate = '',
      estimatedDeliveryWindow = '',
      paymentMethod = 'COD',
    } = body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Your shopping bag is empty.' },
        { status: 400 }
      );
    }

    if (
      !shippingAddress?.addressLine ||
      !shippingAddress?.city ||
      !shippingAddress?.district ||
      !shippingAddress?.state ||
      !/^[1-9][0-9]{5}$/.test(String(shippingAddress?.pincode || '').trim())
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Please provide a complete shipping address (house/street, city, district, state) and valid 6-digit Indian pincode.',
        },
        { status: 400 }
      );
    }

    const customerInfo = {
      name: String(customer?.name || auth.user.name || '').trim(),
      email: String(customer?.email || auth.user.email || '')
        .trim()
        .toLowerCase(),
      phone: String(customer?.phone || auth.user.phone || '').trim(),
    };

    if (!customerInfo.name || !customerInfo.email || !customerInfo.phone) {
      return NextResponse.json(
        {
          success: false,
          message: 'Customer name, email, and 10-digit mobile number are required.',
        },
        { status: 400 }
      );
    }

    const normalizedCoupon = String(couponCode || '')
      .trim()
      .toUpperCase();
    const connected = await connectDB();

    if (connected) {
      void Category;

      const resolvedItems = [];
      let subtotal = 0;

      for (const reqItem of items) {
        const qty = Math.max(1, Number(reqItem.quantity) || 1);
        const productDoc = await Product.findById(reqItem.product);
        if (!productDoc || !productDoc.isActive) {
          return NextResponse.json(
            {
              success: false,
              message: `Item "${reqItem.title || 'Selected craft'}" is no longer available.`,
            },
            { status: 400 }
          );
        }
        if (productDoc.stock < qty) {
          return NextResponse.json(
            {
              success: false,
              message:
                productDoc.stock === 0
                  ? `"${productDoc.title}" just sold out.`
                  : `Only ${productDoc.stock} left in stock for "${productDoc.title}".`,
            },
            { status: 400 }
          );
        }

        subtotal += productDoc.price * qty;
        resolvedItems.push({
          productDoc,
          orderLine: {
            product: productDoc._id,
            title: productDoc.title,
            slug: productDoc.slug,
            price: productDoc.price,
            quantity: qty,
            image: reqItem.image || productDoc.images[0]?.url || '',
            customization: {
              selectedTag: reqItem.customization?.selectedTag || '',
              selectedRibbon: reqItem.customization?.selectedRibbon || '',
              customNote: reqItem.customization?.customNote || '',
              customerUploadedPhotos: Array.isArray(
                reqItem.customization?.customerUploadedPhotos
              )
                ? reqItem.customization.customerUploadedPhotos
                : [],
            },
          },
        });
      }

      const updatedProducts = [];
      for (const entry of resolvedItems) {
        const decremented = await Product.findOneAndUpdate(
          { _id: entry.productDoc._id, stock: { $gte: entry.orderLine.quantity } },
          { $inc: { stock: -entry.orderLine.quantity } },
          { new: true }
        )
          .populate('category', 'name slug')
          .lean();

        if (!decremented) {
          return NextResponse.json(
            {
              success: false,
              message: `Stock changed while placing order for "${entry.productDoc.title}". Please try again.`,
            },
            { status: 409 }
          );
        }
        updatedProducts.push(decremented);
      }

      const discount = normalizedCoupon === 'HANDMADE10' ? Math.round(subtotal * 0.1) : 0;
      const shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
      const giftWrapFee = addGiftCardUpsell ? GIFT_CARD_UPSELL_FEE : 0;
      const taxableAmount = Math.max(0, subtotal - discount);
      const gstAmount = Math.round((taxableAmount * 0.12) / 1.12);
      const total = taxableAmount + shippingFee + giftWrapFee;

      const createdOrder = await Order.create({
        orderNumber: generateOrderNumber(),
        user: auth.user._id || null,
        customer: customerInfo,
        shippingAddress: {
          addressLine: String(shippingAddress.addressLine).trim(),
          city: String(shippingAddress.city).trim(),
          district: String(shippingAddress.district).trim(),
          state: String(shippingAddress.state).trim(),
          pincode: String(shippingAddress.pincode).trim(),
        },
        items: resolvedItems.map((e) => e.orderLine),
        giftMessage: String(giftMessage || '').trim(),
        addGiftCardUpsell: Boolean(addGiftCardUpsell),
        couponCode: discount > 0 ? normalizedCoupon : null,
        requestedDeliveryDate: String(requestedDeliveryDate || '').trim(),
        estimatedDeliveryWindow: String(estimatedDeliveryWindow || '').trim(),
        pricing: {
          subtotal,
          shippingFee,
          giftWrapFee,
          gstAmount,
          discount,
          total,
        },
        paymentMethod: ['COD', 'MOCK_ONLINE', 'RAZORPAY'].includes(paymentMethod)
          ? paymentMethod
          : 'COD',
        paymentStatus: paymentMethod === 'MOCK_ONLINE' ? 'PAID' : 'PENDING',
        fulfillmentStatus: 'RECEIVED',
      });

      if (auth.user._id) {
        await User.findByIdAndUpdate(auth.user._id, {
          phone: customerInfo.phone,
          savedAddress: {
            addressLine: String(shippingAddress.addressLine).trim(),
            city: String(shippingAddress.city).trim(),
            district: String(shippingAddress.district).trim(),
            state: String(shippingAddress.state).trim(),
            pincode: String(shippingAddress.pincode).trim(),
          },
        }).catch(() => null);
      }

      const plainOrder = createdOrder.toObject();
      await Promise.all([
        ...updatedProducts.map((p) =>
          triggerRealtimeEvent('product:updated', { action: 'UPDATE', product: p })
        ),
        triggerRealtimeEvent('order:created', { order: plainOrder }),
      ]);
      revalidateStorefrontPaths([
        '/',
        ...updatedProducts.map((p) => `/products/${p.slug}`),
      ]);

      return NextResponse.json({ success: true, order: plainOrder }, { status: 201 });
    }

    // Dev fallback store
    devStore.init();
    let subtotal = 0;
    const orderItems = [];
    const touchedProducts: { prodIdx: number; qty: number }[] = [];

    for (const reqItem of items) {
      const qty = Math.max(1, Number(reqItem.quantity) || 1);
      const prodIdx = devStore.products.findIndex(
        (p) => String(p._id) === String(reqItem.product) || p.slug === reqItem.slug
      );

      if (prodIdx === -1 || devStore.products[prodIdx].isActive === false) {
        return NextResponse.json(
          {
            success: false,
            message: `Item "${reqItem.title || 'Selected craft'}" is no longer available.`,
          },
          { status: 400 }
        );
      }

      const prod = devStore.products[prodIdx];
      if (prod.stock < qty) {
        return NextResponse.json(
          {
            success: false,
            message:
              prod.stock === 0
                ? `"${prod.title}" just sold out.`
                : `Only ${prod.stock} left in stock for "${prod.title}".`,
          },
          { status: 400 }
        );
      }

      subtotal += prod.price * qty;
      touchedProducts.push({ prodIdx, qty });
      orderItems.push({
        product: prod._id,
        title: prod.title,
        slug: prod.slug,
        price: prod.price,
        quantity: qty,
        image: reqItem.image || prod.images[0]?.url || '',
        customization: {
          selectedTag: reqItem.customization?.selectedTag || '',
          selectedRibbon: reqItem.customization?.selectedRibbon || '',
          customNote: reqItem.customization?.customNote || '',
          customerUploadedPhotos: Array.isArray(reqItem.customization?.customerUploadedPhotos)
            ? reqItem.customization.customerUploadedPhotos
            : [],
        },
      });
    }

    const updatedMemProducts = touchedProducts.map(({ prodIdx, qty }) => {
      devStore.products[prodIdx] = {
        ...devStore.products[prodIdx],
        stock: Math.max(0, devStore.products[prodIdx].stock - qty),
        updatedAt: new Date().toISOString(),
      };
      return devStore.products[prodIdx];
    });

    const discount = normalizedCoupon === 'HANDMADE10' ? Math.round(subtotal * 0.1) : 0;
    const shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
    const giftWrapFee = addGiftCardUpsell ? GIFT_CARD_UPSELL_FEE : 0;
    const taxableAmount = Math.max(0, subtotal - discount);
    const gstAmount = Math.round((taxableAmount * 0.12) / 1.12);
    const total = taxableAmount + shippingFee + giftWrapFee;

    const now = new Date().toISOString();
    const newOrder = {
      _id: devStore.makeId(),
      orderNumber: generateOrderNumber(),
      user: auth.user._id || null,
      customer: customerInfo,
      shippingAddress: {
        addressLine: String(shippingAddress.addressLine).trim(),
        city: String(shippingAddress.city).trim(),
        district: String(shippingAddress.district).trim(),
        state: String(shippingAddress.state).trim(),
        pincode: String(shippingAddress.pincode).trim(),
      },
      items: orderItems,
      giftMessage: String(giftMessage || '').trim(),
      addGiftCardUpsell: Boolean(addGiftCardUpsell),
      couponCode: discount > 0 ? normalizedCoupon : null,
      requestedDeliveryDate: String(requestedDeliveryDate || '').trim(),
      estimatedDeliveryWindow: String(estimatedDeliveryWindow || '').trim(),
      pricing: {
        subtotal,
        shippingFee,
        giftWrapFee,
        gstAmount,
        discount,
        total,
      },
      paymentMethod: ['COD', 'MOCK_ONLINE', 'RAZORPAY'].includes(paymentMethod)
        ? paymentMethod
        : 'COD',
      paymentStatus: paymentMethod === 'MOCK_ONLINE' ? 'PAID' : 'PENDING',
      fulfillmentStatus: 'RECEIVED',
      trackingCode: null,
      createdAt: now,
      updatedAt: now,
    };

    devStore.orders.unshift(newOrder);

    if (auth.user._id) {
      const uIdx = devStore.users.findIndex((u) => String(u._id) === String(auth.user._id));
      if (uIdx !== -1) {
        devStore.users[uIdx].phone = customerInfo.phone;
        devStore.users[uIdx].savedAddress = newOrder.shippingAddress;
      }
    }

    await Promise.all([
      ...updatedMemProducts.map((p) =>
        triggerRealtimeEvent('product:updated', { action: 'UPDATE', product: p })
      ),
      triggerRealtimeEvent('order:created', { order: newOrder }),
    ]);

    return NextResponse.json({ success: true, order: newOrder }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
