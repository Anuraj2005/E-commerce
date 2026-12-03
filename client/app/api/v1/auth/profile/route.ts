import { NextRequest, NextResponse } from 'next/server';
import User from '@/models/User';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { handleApiError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const { name, phone, savedAddress } = body || {};
    const connected = await connectDB();

    if (connected) {
      const updated = await User.findByIdAndUpdate(
        auth.user._id,
        {
          ...(name ? { name: String(name).trim() } : {}),
          ...(phone !== undefined ? { phone: String(phone).trim() } : {}),
          ...(savedAddress ? { savedAddress } : {}),
        },
        { new: true, runValidators: true }
      ).lean();

      return NextResponse.json({ success: true, user: updated }, { status: 200 });
    }

    devStore.init();
    const idx = devStore.users.findIndex((u) => String(u._id) === String(auth.user._id));
    if (idx === -1) {
      return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 });
    }
    if (name) devStore.users[idx].name = String(name).trim();
    if (phone !== undefined) devStore.users[idx].phone = String(phone).trim();
    if (savedAddress) devStore.users[idx].savedAddress = savedAddress;

    return NextResponse.json(
      {
        success: true,
        user: devStore.sanitizeUser(devStore.users[idx]),
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
