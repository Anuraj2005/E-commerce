import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import Order from '@/models/Order';
import Product from '@/models/Product';
import Category from '@/models/Category';
import User from '@/models/User';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { triggerPrivateOrderEvent, triggerRealtimeEvent } from '@/lib/server/pusher';
import { revalidateStorefrontPaths } from '@/lib/server/revalidate';
import { handleApiError } from '@/lib/server/errors';
import {
  checkRateLimit,
  isProductionRuntime,
  isValidEmail,
  sanitizeHttpsImageUrl,
  sanitizeMongoInput,
  verifyCsrfOrigin,
} from '@/lib/server/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

const FREE_SHIPPING_THRESHOLD = 1999;
const STANDARD_SHIPPING_FEE = 99;
const GIFT_CARD_UPSELL_FEE = 99;

function generateOrderNumber(): string {
  return `AF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function validateCustomerPhotos(rawPhotos: unknown): { valid: true; urls: string[] } | { valid: false } {
  if (!Array.isArray(rawPhotos) || rawPhotos.length === 0) {
    return { valid: true, urls: [] };
  }
  if (rawPhotos.length > 10) {
    return { valid: false };
  }
  const urls: string[] = [];
  for (const item of rawPhotos) {
    const cleanUrl = sanitizeHttpsImageUrl(item);
    if (!cleanUrl) {
      return { valid: false };
    }
    urls.push(cleanUrl);
  }
  return { valid: true, urls };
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
        { status: 200, headers: NO_STORE_HEADERS }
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
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const csrfError = verifyCsrfOrigin(req);
  if (csrfError) return csrfError;

  const rl = checkRateLimit(req, 'orders-create', 10, 60_000);
  if (rl.limited) return rl.response;

  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const rawBody = await req.json();
    const body = sanitizeMongoInput(rawBody || {});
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
    } = body;

    if (!Array.isArray(items) || items.length === 0 || items.length > 30) {
      return NextResponse.json(
        {
          success: false,
          message:
            !Array.isArray(items) || items.length === 0
              ? 'Your shopping bag is empty.'
              : 'Maximum 30 line items allowed per order.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // OWASP A04 Business Logic Guard: Disallow unverified sandbox/mock payment in production
    const sandboxAllowed =
      !isProductionRuntime() || process.env.ENABLE_PAYMENT_SANDBOX === 'true';
    if (paymentMethod !== 'COD' && !sandboxAllowed) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Simulated online payment is disabled in production. Please select Cash on Delivery (COD).',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const safePaymentMethod =
      paymentMethod === 'MOCK_ONLINE' && sandboxAllowed ? 'MOCK_ONLINE' : 'COD';

    const cleanShipping = {
      addressLine: String(shippingAddress?.addressLine || '').trim().slice(0, 300),
      city: String(shippingAddress?.city || '').trim().slice(0, 100),
      district: String(shippingAddress?.district || '').trim().slice(0, 100),
      state: String(shippingAddress?.state || '').trim().slice(0, 100),
      pincode: String(shippingAddress?.pincode || '').trim(),
    };

    if (
      !cleanShipping.addressLine ||
      !cleanShipping.city ||
      !cleanShipping.district ||
      !cleanShipping.state ||
      !/^[1-9][0-9]{5}$/.test(cleanShipping.pincode)
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Please provide a complete shipping address (house/street, city, district, state) and valid 6-digit Indian pincode.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const customerInfo = {
      name: String(customer?.name || auth.user.name || '').trim().slice(0, 120),
      email: String(customer?.email || auth.user.email || '')
        .trim()
        .toLowerCase(),
      phone: String(customer?.phone || auth.user.phone || '').trim().slice(0, 20),
    };

    if (!customerInfo.name || !isValidEmail(customerInfo.email) || !customerInfo.phone) {
      return NextResponse.json(
        {
          success: false,
          message: 'Valid customer name, email, and 10-digit mobile number are required.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const cleanGiftMessage = String(giftMessage || '').trim().slice(0, 300);
    const cleanRequestedDate = String(requestedDeliveryDate || '').trim().slice(0, 120);
    const cleanEstimatedWindow = String(estimatedDeliveryWindow || '').trim().slice(0, 120);

    const normalizedCoupon = String(couponCode || '')
      .trim()
      .toUpperCase()
      .slice(0, 32);
    const connected = await connectDB();

    if (connected) {
      void Category;

      const resolvedItems = [];
      const aggregatedDeductions = new Map<
        string,
        { productId: unknown; title: string; quantity: number }
      >();
      let subtotal = 0;

      for (const reqItem of items) {
        const qty = Math.min(50, Math.max(1, Math.floor(Number(reqItem.quantity) || 1)));
        const photoCheck = validateCustomerPhotos(reqItem.customization?.customerUploadedPhotos);
        if (!photoCheck.valid) {
          return NextResponse.json(
            {
              success: false,
              message: 'Invalid customer photo URL submitted. Only secure HTTPS uploaded images (max 10) are accepted.',
            },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }

        const productDoc = await Product.findById(String(reqItem.product || ''));
        if (!productDoc || !productDoc.isActive) {
          return NextResponse.json(
            {
              success: false,
              message: `Item "${String(reqItem.title || 'Selected craft').slice(0, 80)}" is no longer available.`,
            },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }

        const prodKey = String(productDoc._id);
        const existingAgg = aggregatedDeductions.get(prodKey);
        const cumulativeQty = (existingAgg?.quantity || 0) + qty;

        if (productDoc.stock < cumulativeQty) {
          return NextResponse.json(
            {
              success: false,
              message:
                productDoc.stock === 0
                  ? `"${productDoc.title}" just sold out.`
                  : `Only ${productDoc.stock} left in stock for "${productDoc.title}".`,
            },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }

        aggregatedDeductions.set(prodKey, {
          productId: productDoc._id,
          title: productDoc.title,
          quantity: cumulativeQty,
        });

        const safeLineImage =
          sanitizeHttpsImageUrl(reqItem.image) || productDoc.images[0]?.url || '';

        subtotal += productDoc.price * qty;
        resolvedItems.push({
          productDoc,
          orderLine: {
            product: productDoc._id,
            title: productDoc.title,
            slug: productDoc.slug,
            price: productDoc.price,
            quantity: qty,
            image: safeLineImage,
            customization: {
              selectedTag: String(reqItem.customization?.selectedTag || '').trim().slice(0, 80),
              selectedRibbon: String(reqItem.customization?.selectedRibbon || '').trim().slice(0, 80),
              customNote: String(reqItem.customization?.customNote || '').trim().slice(0, 300),
              customerUploadedPhotos: photoCheck.urls,
            },
          },
        });
      }

      // Atomically decrement each unique product; roll back all prior deductions if any item fails
      const updatedProducts = [];
      const deductedEntries: { productId: unknown; quantity: number }[] = [];

      const rollbackStockDeductions = async () => {
        if (deductedEntries.length === 0) return;
        const results = await Promise.allSettled(
          deductedEntries.map((entry) =>
            Product.findByIdAndUpdate(entry.productId, {
              $inc: { stock: entry.quantity },
            })
          )
        );
        results.forEach((res, idx) => {
          if (res.status === 'rejected') {
            console.error(
              `[Orders] Failed to roll back stock for product ${String(deductedEntries[idx].productId)}:`,
              res.reason
            );
          }
        });
      };

      for (const entry of Array.from(aggregatedDeductions.values())) {
        const decremented = await Product.findOneAndUpdate(
          { _id: entry.productId, stock: { $gte: entry.quantity } },
          { $inc: { stock: -entry.quantity } },
          { new: true }
        )
          .populate('category', 'name slug')
          .lean();

        if (!decremented) {
          await rollbackStockDeductions();
          return NextResponse.json(
            {
              success: false,
              message: `Stock changed while placing order for "${entry.title}". Please try again.`,
            },
            { status: 409, headers: NO_STORE_HEADERS }
          );
        }
        deductedEntries.push({ productId: entry.productId, quantity: entry.quantity });
        updatedProducts.push(decremented);
      }

      const discount = normalizedCoupon === 'HANDMADE10' ? Math.round(subtotal * 0.1) : 0;
      const shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
      const giftWrapFee = addGiftCardUpsell ? GIFT_CARD_UPSELL_FEE : 0;
      const taxableAmount = Math.max(0, subtotal - discount);
      const gstAmount = Math.round((taxableAmount * 0.12) / 1.12);
      const total = taxableAmount + shippingFee + giftWrapFee;

      let createdOrder;
      try {
        createdOrder = await Order.create({
          orderNumber: generateOrderNumber(),
          user: auth.user._id || null,
          customer: customerInfo,
          shippingAddress: cleanShipping,
          items: resolvedItems.map((e) => e.orderLine),
          giftMessage: cleanGiftMessage,
          addGiftCardUpsell: Boolean(addGiftCardUpsell),
          couponCode: discount > 0 ? normalizedCoupon : null,
          requestedDeliveryDate: cleanRequestedDate,
          estimatedDeliveryWindow: cleanEstimatedWindow,
          pricing: {
            subtotal,
            shippingFee,
            giftWrapFee,
            gstAmount,
            discount,
            total,
          },
          paymentMethod: safePaymentMethod,
          paymentStatus: safePaymentMethod === 'MOCK_ONLINE' ? 'PAID' : 'PENDING',
          fulfillmentStatus: 'RECEIVED',
        });
      } catch (createErr) {
        await rollbackStockDeductions();
        throw createErr;
      }

      if (auth.user._id) {
        await User.findByIdAndUpdate(auth.user._id, {
          phone: customerInfo.phone,
          savedAddress: cleanShipping,
        }).catch(() => null);
      }

      const plainOrder = createdOrder.toObject();
      await Promise.all([
        ...updatedProducts.map((p) =>
          triggerRealtimeEvent('product:updated', { action: 'UPDATE', product: p })
        ),
        triggerPrivateOrderEvent('order:created', plainOrder),
      ]);
      revalidateStorefrontPaths([
        '/',
        ...updatedProducts.map((p) => `/products/${p.slug}`),
      ]);

      return NextResponse.json(
        { success: true, order: plainOrder },
        { status: 201, headers: NO_STORE_HEADERS }
      );
    }

    // Dev fallback store
    devStore.init();
    let subtotal = 0;
    const orderItems = [];
    const aggregatedMemQty = new Map<number, number>();

    for (const reqItem of items) {
      const qty = Math.min(50, Math.max(1, Math.floor(Number(reqItem.quantity) || 1)));
      const photoCheck = validateCustomerPhotos(reqItem.customization?.customerUploadedPhotos);
      if (!photoCheck.valid) {
        return NextResponse.json(
          {
            success: false,
            message: 'Invalid customer photo URL submitted. Only secure HTTPS uploaded images (max 10) are accepted.',
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const prodIdx = devStore.products.findIndex(
        (p) => String(p._id) === String(reqItem.product) || p.slug === reqItem.slug
      );

      if (prodIdx === -1 || devStore.products[prodIdx].isActive === false) {
        return NextResponse.json(
          {
            success: false,
            message: `Item "${String(reqItem.title || 'Selected craft').slice(0, 80)}" is no longer available.`,
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const prod = devStore.products[prodIdx];
      const cumulativeQty = (aggregatedMemQty.get(prodIdx) || 0) + qty;
      if (prod.stock < cumulativeQty) {
        return NextResponse.json(
          {
            success: false,
            message:
              prod.stock === 0
                ? `"${prod.title}" just sold out.`
                : `Only ${prod.stock} left in stock for "${prod.title}".`,
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      aggregatedMemQty.set(prodIdx, cumulativeQty);
      subtotal += prod.price * qty;
      orderItems.push({
        product: prod._id,
        title: prod.title,
        slug: prod.slug,
        price: prod.price,
        quantity: qty,
        image: sanitizeHttpsImageUrl(reqItem.image) || prod.images[0]?.url || '',
        customization: {
          selectedTag: String(reqItem.customization?.selectedTag || '').trim().slice(0, 80),
          selectedRibbon: String(reqItem.customization?.selectedRibbon || '').trim().slice(0, 80),
          customNote: String(reqItem.customization?.customNote || '').trim().slice(0, 300),
          customerUploadedPhotos: photoCheck.urls,
        },
      });
    }

    const updatedMemProducts = Array.from(aggregatedMemQty.entries()).map(([prodIdx, qty]) => {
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
      shippingAddress: cleanShipping,
      items: orderItems,
      giftMessage: cleanGiftMessage,
      addGiftCardUpsell: Boolean(addGiftCardUpsell),
      couponCode: discount > 0 ? normalizedCoupon : null,
      requestedDeliveryDate: cleanRequestedDate,
      estimatedDeliveryWindow: cleanEstimatedWindow,
      pricing: {
        subtotal,
        shippingFee,
        giftWrapFee,
        gstAmount,
        discount,
        total,
      },
      paymentMethod: safePaymentMethod,
      paymentStatus: safePaymentMethod === 'MOCK_ONLINE' ? 'PAID' : 'PENDING',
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
      triggerPrivateOrderEvent('order:created', newOrder),
    ]);

    return NextResponse.json(
      { success: true, order: newOrder },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
