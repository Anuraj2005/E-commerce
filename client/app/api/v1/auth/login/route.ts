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

  const rl = checkRateLimit(req, 'auth-login', 10, 60_000);
  if (rl.limited) return rl.response;

  try {
    const body = sanitizeMongoInput((await req.json()) || {});
    const { email, password } = body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return NextResponse.json(
        {
          success: false,
          message: 'Please provide both email and password.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail) || password.length > 128) {
      return NextResponse.json(
        { success: false, message: 'Invalid email or password.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const connected = await connectDB();

    if (connected) {
      const user = await User.findOne({ email: normalizedEmail }).select('+password');
      if (!user) {
        return NextResponse.json(
          { success: false, message: 'Invalid email or password.' },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }

      if (!user.password) {
        return NextResponse.json(
          {
            success: false,
            message:
              'This account uses Sign in with Google. Please click "Continue with Google" to sign in.',
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const isMatch = await user.matchPassword(password);
      if (!isMatch) {
        return NextResponse.json(
          { success: false, message: 'Invalid email or password.' },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }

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
        { status: 200, headers: NO_STORE_HEADERS }
      );
      attachAuthCookie(res, token);
      return res;
    }

    devStore.init();
    const memUser = devStore.users.find((u) => u.email === normalizedEmail);
    if (!memUser) {
      return NextResponse.json(
        { success: false, message: 'Invalid email or password.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const isMatch = await bcrypt.compare(password, memUser.password);
    if (!isMatch) {
      return NextResponse.json(
        { success: false, message: 'Invalid email or password.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const token = devStore.signToken(memUser);
    const res = NextResponse.json(
      {
        success: true,
        user: devStore.sanitizeUser(memUser),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
    attachAuthCookie(res, token);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
