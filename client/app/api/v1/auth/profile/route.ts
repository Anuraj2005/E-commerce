import { NextRequest, NextResponse } from 'next/server';
import User from '@/models/User';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { handleApiError } from '@/lib/server/errors';
import {
  checkRateLimit,
  sanitizeMongoInput,
  verifyCsrfOrigin,
} from '@/lib/server/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function PUT(req: NextRequest) {
  const csrfError = verifyCsrfOrigin(req);
  if (csrfError) return csrfError;

  const rl = checkRateLimit(req, 'auth-profile', 15, 60_000);
  if (rl.limited) return rl.response;

  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = sanitizeMongoInput((await req.json()) || {});
    const { name, phone, savedAddress } = body;

    const cleanName =
      typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : undefined;
    const cleanPhone =
      phone !== undefined ? String(phone || '').trim().slice(0, 20) : undefined;
    const cleanAddress =
      savedAddress && typeof savedAddress === 'object'
        ? {
            addressLine: String(savedAddress.addressLine || '').trim().slice(0, 300),
            city: String(savedAddress.city || '').trim().slice(0, 100),
            district: String(savedAddress.district || '').trim().slice(0, 100),
            state: String(savedAddress.state || '').trim().slice(0, 100),
            pincode: String(savedAddress.pincode || '').trim().slice(0, 10),
          }
        : undefined;

    const connected = await connectDB();

    if (connected) {
      const updated = await User.findByIdAndUpdate(
        auth.user._id,
        {
          ...(cleanName ? { name: cleanName } : {}),
          ...(cleanPhone !== undefined ? { phone: cleanPhone } : {}),
          ...(cleanAddress ? { savedAddress: cleanAddress } : {}),
        },
        { new: true, runValidators: true }
      ).lean();

      if (!updated) {
        return NextResponse.json(
          { success: false, message: 'User not found' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          success: true,
          user: {
            _id: String(updated._id),
            name: updated.name,
            email: updated.email,
            phone: updated.phone || '',
            role: updated.role,
            savedAddress: updated.savedAddress || {
              addressLine: '',
              city: '',
              district: '',
              state: '',
              pincode: '',
            },
          },
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    devStore.init();
    const idx = devStore.users.findIndex((u) => String(u._id) === String(auth.user._id));
    if (idx === -1) {
      return NextResponse.json(
        { success: false, message: 'User not found' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
    if (cleanName) devStore.users[idx].name = cleanName;
    if (cleanPhone !== undefined) devStore.users[idx].phone = cleanPhone;
    if (cleanAddress) devStore.users[idx].savedAddress = cleanAddress;

    return NextResponse.json(
      {
        success: true,
        user: devStore.sanitizeUser(devStore.users[idx]),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
