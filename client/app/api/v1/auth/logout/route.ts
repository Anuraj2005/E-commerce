import { NextRequest, NextResponse } from 'next/server';
import { clearAuthCookie } from '@/lib/server/auth';
import { verifyCsrfOrigin } from '@/lib/server/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const csrfError = verifyCsrfOrigin(req);
  if (csrfError) return csrfError;

  const res = NextResponse.json(
    {
      success: true,
      message: 'Signed out successfully.',
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
  clearAuthCookie(res);
  return res;
}
