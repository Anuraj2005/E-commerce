import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, isProductionRuntime, timingSafeEqualStr } from '@/lib/server/security';

const PLACEHOLDER_REVALIDATE_SECRETS = new Set([
  '',
  'replace_with_revalidate_secret',
  'your_revalidate_secret',
]);

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, 'revalidate', 20, 60_000);
  if (rl.limited) return rl.response;

  const configuredSecret = (process.env.REVALIDATION_SECRET || '').trim();
  const providedSecret = (request.headers.get('x-revalidate-secret') || '').trim();

  if (
    !configuredSecret ||
    PLACEHOLDER_REVALIDATE_SECRETS.has(configuredSecret) ||
    (isProductionRuntime() && configuredSecret.length < 16) ||
    !providedSecret ||
    !timingSafeEqualStr(providedSecret, configuredSecret)
  ) {
    return NextResponse.json(
      { success: false, message: 'Invalid revalidation token' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const body = await request.json();
    const rawPath = body?.path ?? '/';
    if (typeof rawPath !== 'string' || !rawPath.startsWith('/') || rawPath.length > 200) {
      return NextResponse.json(
        { success: false, message: 'Invalid path format.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    revalidatePath(rawPath);

    return NextResponse.json(
      {
        success: true,
        revalidated: true,
        path: rawPath,
        timestamp: Date.now(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    console.error('[Revalidate Error]:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        success: false,
        message: 'Failed to revalidate path',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
