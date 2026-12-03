import { NextResponse } from 'next/server';
import { clearAuthCookie } from '@/lib/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const res = NextResponse.json(
    {
      success: true,
      message: 'Signed out successfully.',
    },
    { status: 200 }
  );
  clearAuthCookie(res);
  return res;
}
