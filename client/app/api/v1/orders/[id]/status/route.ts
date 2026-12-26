import { NextRequest, NextResponse } from 'next/server';
import Order from '@/models/Order';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { triggerPrivateOrderEvent } from '@/lib/server/pusher';
import { handleApiError } from '@/lib/server/errors';
import { sanitizeMongoInput, verifyCsrfOrigin } from '@/lib/server/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

interface RouteContext {
  params: { id: string };
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const csrfError = verifyCsrfOrigin(req);
  if (csrfError) return csrfError;

  const auth = await requireAuth(req, ['admin', 'staff']);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = params;
    const body = sanitizeMongoInput((await req.json()) || {});
    const { fulfillmentStatus, paymentStatus, trackingCode } = body;

    const validStatuses = [
      'RECEIVED',
      'HANDCRAFTING',
      'PACKED',
      'SHIPPED',
      'DELIVERED',
      'CANCELLED',
    ];
    const validPaymentStatuses = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'];

    if (fulfillmentStatus && !validStatuses.includes(fulfillmentStatus)) {
      return NextResponse.json(
        {
          success: false,
          message: 'Invalid fulfillment status.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (paymentStatus && !validPaymentStatuses.includes(paymentStatus)) {
      return NextResponse.json(
        {
          success: false,
          message: 'Invalid payment status.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const updateFields: Record<string, unknown> = {};
    if (fulfillmentStatus) updateFields.fulfillmentStatus = fulfillmentStatus;
    if (paymentStatus) updateFields.paymentStatus = paymentStatus;
    if (trackingCode !== undefined) {
      updateFields.trackingCode =
        typeof trackingCode === 'string' && trackingCode.trim()
          ? trackingCode.trim().slice(0, 80)
          : null;
    }

    if (fulfillmentStatus === 'DELIVERED' && !paymentStatus) {
      updateFields.paymentStatus = 'PAID';
    }

    const connected = await connectDB();

    if (connected) {
      const updated = await Order.findByIdAndUpdate(id, updateFields, {
        new: true,
        runValidators: true,
      }).lean();

      if (!updated) {
        return NextResponse.json(
          { success: false, message: 'Order not found.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      await triggerPrivateOrderEvent('order:updated', updated);

      return NextResponse.json(
        { success: true, order: updated },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    devStore.init();
    const idx = devStore.orders.findIndex(
      (o) => String(o._id) === String(id) || o.orderNumber === id
    );
    if (idx === -1) {
      return NextResponse.json(
        { success: false, message: 'Order not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    devStore.orders[idx] = {
      ...devStore.orders[idx],
      ...updateFields,
      updatedAt: new Date().toISOString(),
    };

    const updatedOrder = devStore.orders[idx];
    await triggerPrivateOrderEvent('order:updated', updatedOrder);

    return NextResponse.json(
      { success: true, order: updatedOrder },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
