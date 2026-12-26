import { NextRequest, NextResponse } from 'next/server';
import Order from '@/models/Order';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { handleApiError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const connected = await connectDB();

    if (connected) {
      const orders = await Order.find({
        $or: [{ user: auth.user._id }, { 'customer.email': auth.user.email }],
      })
        .sort({ createdAt: -1 })
        .lean();

      return NextResponse.json(
        {
          success: true,
          count: orders.length,
          orders,
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    devStore.init();
    const orders = devStore.orders.filter(
      (o) => String(o.user) === String(auth.user._id) || o.customer?.email === auth.user.email
    );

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
