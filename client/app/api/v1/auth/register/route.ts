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
    const { name, email, password, phone } = body || {};

    if (!name || !email || !password) {
      return NextResponse.json(
        {
          success: false,
          message: 'Please provide your name, email address, and password.',
        },
        { status: 400 }
      );
    }

    if (String(password).length < 6) {
      return NextResponse.json(
        {
          success: false,
          message: 'Password must be at least 6 characters long.',
        },
        { status: 400 }
      );
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const connected = await connectDB();

    if (connected) {
      const existing = await User.findOne({ email: normalizedEmail });
      if (existing) {
        return NextResponse.json(
          {
            success: false,
            message: 'An account with this email already exists. Please sign in instead.',
          },
          { status: 400 }
        );
      }

      const user = await User.create({
        name: String(name).trim(),
        email: normalizedEmail,
        phone: phone ? String(phone).trim() : '',
        password,
        role: 'customer',
      });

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
        { status: 201 }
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
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const newUser = {
      _id: devStore.makeId(),
      name: String(name).trim(),
      email: normalizedEmail,
      phone: phone ? String(phone).trim() : '',
      password: await bcrypt.hash(String(password), 10),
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
        token,
        user: devStore.sanitizeUser(newUser),
      },
      { status: 201 }
    );
    attachAuthCookie(res, token);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
