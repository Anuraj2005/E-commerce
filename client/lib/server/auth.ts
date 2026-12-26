import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import User from '@/models/User';
import { connectDB } from './db';
import devStore from './devMemoryStore';
import { getJwtSecret, isProductionRuntime } from './security';

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'customer' | 'staff' | 'admin';
  savedAddress?: {
    addressLine: string;
    city: string;
    district?: string;
    state: string;
    pincode: string;
  };
}

interface JwtPayload {
  id: string;
  role: string;
  email: string;
}

export function extractToken(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.split(' ')[1];
  }
  const cookieToken = req.cookies.get('token')?.value;
  if (cookieToken) {
    return cookieToken;
  }
  return null;
}

export async function resolveUserFromToken(token: string): Promise<AuthUser | null> {
  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: ['HS256'],
  }) as JwtPayload;

  const connected = await connectDB();
  if (connected) {
    const user = await User.findById(decoded.id).lean();
    if (!user) return null;
    return {
      _id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      role: user.role,
      savedAddress: user.savedAddress,
    };
  }

  devStore.init();
  const memUser = devStore.users.find((u) => String(u._id) === String(decoded.id));
  return devStore.sanitizeUser(memUser) as AuthUser | null;
}

export async function getAuthUser(req: NextRequest): Promise<AuthUser | null> {
  const token = extractToken(req);
  if (!token) return null;
  try {
    return await resolveUserFromToken(token);
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: NextRequest,
  allowedRoles?: ('customer' | 'staff' | 'admin')[]
): Promise<{ user: AuthUser; errorResponse?: never } | { user?: never; errorResponse: NextResponse }> {
  const token = extractToken(req);
  if (!token) {
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          message: 'Authentication required. Please sign in to continue.',
        },
        { status: 401 }
      ),
    };
  }

  try {
    const user = await resolveUserFromToken(token);
    if (!user) {
      return {
        errorResponse: NextResponse.json(
          {
            success: false,
            message: 'Session expired or user no longer exists. Please sign in again.',
          },
          { status: 401 }
        ),
      };
    }

    if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      console.warn(
        `[Security] Unauthorized role '${user.role}' attempted access to ${req.nextUrl.pathname}`
      );
      return {
        errorResponse: NextResponse.json(
          {
            success: false,
            message: 'You do not have permission to access this resource.',
          },
          { status: 403 }
        ),
      };
    }

    return { user };
  } catch {
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          message: 'Invalid or expired authentication token.',
        },
        { status: 401 }
      ),
    };
  }
}

export function attachAuthCookie(res: NextResponse, token: string): void {
  const isProd = isProductionRuntime();
  res.cookies.set('token', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });
}

export function clearAuthCookie(res: NextResponse): void {
  const isProd = isProductionRuntime();
  res.cookies.set('token', '', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    expires: new Date(0),
  });
}
