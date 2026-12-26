import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import User from '@/models/User';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { attachAuthCookie } from '@/lib/server/auth';
import { handleApiError } from '@/lib/server/errors';
import {
  checkRateLimit,
  isValidEmail,
  sanitizeMongoInput,
  verifyCsrfOrigin,
} from '@/lib/server/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  const csrfError = verifyCsrfOrigin(req);
  if (csrfError) return csrfError;

  const rl = checkRateLimit(req, 'auth-register', 8, 60_000);
  if (rl.limited) return rl.response;

  try {
    const body = sanitizeMongoInput((await req.json()) || {});
    const { name, email, password, phone } = body;

    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      return NextResponse.json(
        {
          success: false,
          message: 'Please provide your name, email address, and password.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const cleanName = name.trim().slice(0, 120);
    const normalizedEmail = email.trim().toLowerCase();
    const cleanPhone = typeof phone === 'string' ? phone.trim().slice(0, 20) : '';

    if (!isValidEmail(normalizedEmail)) {
      return NextResponse.json(
        {
          success: false,
          message: 'Please provide a valid email address.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (password.length < 8 || password.length > 128) {
      return NextResponse.json(
        {
          success: false,
          message: 'Password must be between 8 and 128 characters long.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const connected = await connectDB();

    if (connected) {
      const existing = await User.findOne({ email: normalizedEmail });
      if (existing) {
        return NextResponse.json(
          {
            success: false,
            message: 'An account with this email already exists. Please sign in instead.',
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const user = await User.create({
        name: cleanName,
        email: normalizedEmail,
        phone: cleanPhone,
        password,
        role: 'customer',
      });

      const token = user.getSignedJwtToken();
      const res = NextResponse.json(
        {
          success: true,
          user: {
            _id: String(user._id),
            name: user.name,
            email: user.email,
            phone: user.phone || '',
            role: user.role,
            savedAddress: user.savedAddress || {
              addressLine: '',
              city: '',
              district: '',
              state: '',
              pincode: '',
            },
          },
        },
        { status: 201, headers: NO_STORE_HEADERS }
      );
      attachAuthCookie(res, token);
      return res;
    }

    devStore.init();
    const existingMem = devStore.users.find((u) => u.email === normalizedEmail);
    if (existingMem) {
      return NextResponse.json(
        {
          success: false,
          message: 'An account with this email already exists. Please sign in instead.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const now = new Date().toISOString();
    const newUser = {
      _id: devStore.makeId(),
      name: cleanName,
      email: normalizedEmail,
      phone: cleanPhone,
      password: await bcrypt.hash(password, 10),
      role: 'customer',
      savedAddress: { addressLine: '', city: '', district: '', state: '', pincode: '' },
      createdAt: now,
      updatedAt: now,
    };
    devStore.users.push(newUser);

    const token = devStore.signToken(newUser);
    const res = NextResponse.json(
      {
        success: true,
        user: devStore.sanitizeUser(newUser),
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
    attachAuthCookie(res, token);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
