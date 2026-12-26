import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  return NextResponse.json(
    {
      success: true,
      user: auth.user,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
