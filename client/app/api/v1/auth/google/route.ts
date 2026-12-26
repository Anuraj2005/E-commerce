import { NextRequest, NextResponse } from 'next/server';
import { OAuth2Client } from 'google-auth-library';
import User from '@/models/User';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { attachAuthCookie } from '@/lib/server/auth';
import { handleApiError } from '@/lib/server/errors';
import { checkRateLimit, verifyCsrfOrigin } from '@/lib/server/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

const PLACEHOLDER_IDS = new Set([
  '',
  'your_google_client_id',
  '<your_google_client_id>',
]);

function getGoogleClientId(): string | null {
  const raw = (process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim();
  if (!raw || PLACEHOLDER_IDS.has(raw)) {
    return null;
  }
  return raw;
}

export async function POST(req: NextRequest) {
  const csrfError = verifyCsrfOrigin(req);
  if (csrfError) return csrfError;

  const rl = checkRateLimit(req, 'auth-google', 15, 60_000);
  if (rl.limited) return rl.response;

  try {
    const clientId = getGoogleClientId();
    if (!clientId) {
      return NextResponse.json(
        {
          success: false,
          message: 'Google Sign-In is not configured on the server yet.',
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const body = await req.json().catch(() => ({}));
    const credential = typeof body?.credential === 'string' ? body.credential.trim() : '';

    if (!credential || credential.length > 4096) {
      return NextResponse.json(
        {
          success: false,
          message: 'Missing Google authentication credential.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const oauthClient = new OAuth2Client(clientId);
    let payload;
    try {
      const ticket = await oauthClient.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: 'Invalid or expired Google sign-in token. Please try again.',
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    if (!payload?.email || !payload.email_verified || !payload.sub) {
      return NextResponse.json(
        {
          success: false,
          message: 'Google account email must be verified to sign in.',
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const normalizedEmail = payload.email.trim().toLowerCase();
    const googleId = payload.sub;
    const displayName = (payload.name || normalizedEmail.split('@')[0] || 'Artistic Fusion Guest').trim();

    const connected = await connectDB();

    if (connected) {
      let user = await User.findOne({
        $or: [{ googleId }, { email: normalizedEmail }],
      });

      if (user) {
        if (!user.googleId) {
          user.googleId = googleId;
          await user.save();
        }
      } else {
        user = await User.create({
          name: displayName,
          email: normalizedEmail,
          phone: '',
          googleId,
          authProvider: 'google',
          role: 'customer',
        });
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

    // Dev in-memory fallback
    devStore.init();
    let memUser = devStore.users.find(
      (u) => u.googleId === googleId || u.email === normalizedEmail
    );

    if (!memUser) {
      const now = new Date().toISOString();
      memUser = {
        _id: devStore.makeId(),
        name: displayName,
        email: normalizedEmail,
        phone: '',
        googleId,
        authProvider: 'google',
        role: 'customer',
        savedAddress: { addressLine: '', city: '', district: '', state: '', pincode: '' },
        createdAt: now,
        updatedAt: now,
      };
      devStore.users.push(memUser);
    } else if (!memUser.googleId) {
      memUser.googleId = googleId;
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
