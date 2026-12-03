import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import Order from '@/models/Order';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { handleApiError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: { id: string };
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = params;
    const connected = await connectDB();

    if (connected) {
      const query = mongoose.Types.ObjectId.isValid(id)
        ? { $or: [{ _id: id }, { orderNumber: id.toUpperCase() }] }
        : { orderNumber: id.toUpperCase() };

      const order = await Order.findOne(query).lean();
      if (!order) {
        return NextResponse.json(
          { success: false, message: 'Order not found.' },
          { status: 404 }
        );
      }

      const isAdminOrStaff = ['admin', 'staff'].includes(auth.user.role);
      const isOwner =
        (order.user && String(order.user) === String(auth.user._id)) ||
        order.customer?.email === auth.user.email;

      if (!isAdminOrStaff && !isOwner) {
        return NextResponse.json(
          { success: false, message: 'You are not authorized to view this order.' },
          { status: 403 }
        );
      }

      return NextResponse.json({ success: true, order }, { status: 200 });
    }

    devStore.init();
    const order = devStore.orders.find(
      (o) => String(o._id) === String(id) || o.orderNumber === id.toUpperCase()
    );
    if (!order) {
      return NextResponse.json({ success: false, message: 'Order not found.' }, { status: 404 });
    }

    const isAdminOrStaff = ['admin', 'staff'].includes(auth.user.role);
    const isOwner =
      (order.user && String(order.user) === String(auth.user._id)) ||
      order.customer?.email === auth.user.email;

    if (!isAdminOrStaff && !isOwner) {
      return NextResponse.json(
        { success: false, message: 'You are not authorized to view this order.' },
        { status: 403 }
      );
    }

    return NextResponse.json({ success: true, order }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
