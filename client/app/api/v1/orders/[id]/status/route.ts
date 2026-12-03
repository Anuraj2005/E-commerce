import { NextRequest, NextResponse } from 'next/server';
import Order from '@/models/Order';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { triggerRealtimeEvent } from '@/lib/server/pusher';
import { handleApiError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: { id: string };
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const auth = await requireAuth(req, ['admin', 'staff']);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = params;
    const body = await req.json();
    const { fulfillmentStatus, paymentStatus, trackingCode } = body || {};

    const validStatuses = [
      'RECEIVED',
      'HANDCRAFTING',
      'PACKED',
      'SHIPPED',
      'DELIVERED',
      'CANCELLED',
    ];

    if (fulfillmentStatus && !validStatuses.includes(fulfillmentStatus)) {
      return NextResponse.json(
        {
          success: false,
          message: `Invalid fulfillment status: ${fulfillmentStatus}`,
        },
        { status: 400 }
      );
    }

    const updateFields: Record<string, unknown> = {};
    if (fulfillmentStatus) updateFields.fulfillmentStatus = fulfillmentStatus;
    if (paymentStatus) updateFields.paymentStatus = paymentStatus;
    if (trackingCode !== undefined) updateFields.trackingCode = trackingCode;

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
          { status: 404 }
        );
      }

      await triggerRealtimeEvent('order:updated', { order: updated });

      return NextResponse.json({ success: true, order: updated }, { status: 200 });
    }

    devStore.init();
    const idx = devStore.orders.findIndex(
      (o) => String(o._id) === String(id) || o.orderNumber === id
    );
    if (idx === -1) {
      return NextResponse.json({ success: false, message: 'Order not found.' }, { status: 404 });
    }

    devStore.orders[idx] = {
      ...devStore.orders[idx],
      ...updateFields,
      updatedAt: new Date().toISOString(),
    };

    const updatedOrder = devStore.orders[idx];
    await triggerRealtimeEvent('order:updated', { order: updatedOrder });

    return NextResponse.json({ success: true, order: updatedOrder }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
