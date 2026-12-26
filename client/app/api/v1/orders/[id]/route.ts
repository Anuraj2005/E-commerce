import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import Order from '@/models/Order';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { handleApiError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

interface RouteContext {
  params: { id: string };
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = String(params.id || '').trim().slice(0, 64);
    const connected = await connectDB();

    if (connected) {
      const query = mongoose.Types.ObjectId.isValid(id)
        ? { $or: [{ _id: id }, { orderNumber: id.toUpperCase() }] }
        : { orderNumber: id.toUpperCase() };

      const order = await Order.findOne(query).lean();
      if (!order) {
        return NextResponse.json(
          { success: false, message: 'Order not found.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const isAdminOrStaff = ['admin', 'staff'].includes(auth.user.role);
      const isOwner =
        (order.user && String(order.user) === String(auth.user._id)) ||
        order.customer?.email === auth.user.email;

      if (!isAdminOrStaff && !isOwner) {
        // Return 404 instead of 403 to prevent order ID enumeration (OWASP A01 IDOR)
        return NextResponse.json(
          { success: false, message: 'Order not found.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(
        { success: true, order },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    devStore.init();
    const order = devStore.orders.find(
      (o) => String(o._id) === String(id) || o.orderNumber === id.toUpperCase()
    );
    if (!order) {
      return NextResponse.json(
        { success: false, message: 'Order not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const isAdminOrStaff = ['admin', 'staff'].includes(auth.user.role);
    const isOwner =
      (order.user && String(order.user) === String(auth.user._id)) ||
      order.customer?.email === auth.user.email;

    if (!isAdminOrStaff && !isOwner) {
      return NextResponse.json(
        { success: false, message: 'Order not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, order },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
