import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import User from '@/models/User';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { attachAuthCookie } from '@/lib/server/auth';
import { handleApiError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password } = body || {};

    if (!email || !password) {
      return NextResponse.json(
        {
          success: false,
          message: 'Please provide both email and password.',
        },
        { status: 400 }
      );
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const connected = await connectDB();

    if (connected) {
      const user = await User.findOne({ email: normalizedEmail }).select('+password');
      if (!user) {
        return NextResponse.json(
          { success: false, message: 'Invalid email or password.' },
          { status: 401 }
        );
      }

      if (!user.password) {
        return NextResponse.json(
          {
            success: false,
            message:
              'This account uses Sign in with Google. Please click "Continue with Google" to sign in.',
          },
          { status: 400 }
        );
      }

      const isMatch = await user.matchPassword(String(password));
      if (!isMatch) {
        return NextResponse.json(
          { success: false, message: 'Invalid email or password.' },
          { status: 401 }
        );
      }

      const token = user.getSignedJwtToken();
      const res = NextResponse.json(
        {
          success: true,
          token,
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
        { status: 200 }
      );
      attachAuthCookie(res, token);
      return res;
    }

    devStore.init();
    const memUser = devStore.users.find((u) => u.email === normalizedEmail);
    if (!memUser) {
      return NextResponse.json(
        { success: false, message: 'Invalid email or password.' },
        { status: 401 }
      );
    }

    const isMatch = await bcrypt.compare(String(password), memUser.password);
    if (!isMatch) {
      return NextResponse.json(
        { success: false, message: 'Invalid email or password.' },
        { status: 401 }
      );
    }

    const token = devStore.signToken(memUser);
    const res = NextResponse.json(
      {
        success: true,
        token,
        user: devStore.sanitizeUser(memUser),
      },
      { status: 200 }
    );
    attachAuthCookie(res, token);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
