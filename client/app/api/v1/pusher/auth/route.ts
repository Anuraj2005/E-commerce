import { NextRequest, NextResponse } from 'next/server';
import { getPusherServer, PUSHER_ADMIN_CHANNEL, getUserPrivateChannel } from '@/lib/server/pusher';
import { requireAuth } from '@/lib/server/auth';
import { checkRateLimit, verifyCsrfOrigin } from '@/lib/server/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Authenticates private Pusher channel subscriptions (`private-admin` for
 * admin/staff and `private-user-<userId>` for the signed-in order owner).
 */
export async function POST(req: NextRequest) {
  const csrfError = verifyCsrfOrigin(req);
  if (csrfError) return csrfError;

  const rl = checkRateLimit(req, 'pusher-auth', 40, 60_000);
  if (rl.limited) return rl.response;

  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const pusher = getPusherServer();
  if (!pusher) {
    return NextResponse.json(
      { success: false, message: 'Realtime service is not configured.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const contentType = req.headers.get('content-type') || '';
    let socketId = '';
    let channelName = '';

    if (contentType.includes('application/json')) {
      const body = await req.json();
      socketId = String(body?.socket_id || '').trim();
      channelName = String(body?.channel_name || '').trim();
    } else {
      const rawText = await req.text();
      const params = new URLSearchParams(rawText);
      socketId = (params.get('socket_id') || '').trim();
      channelName = (params.get('channel_name') || '').trim();
    }

    if (!socketId || !channelName) {
      return NextResponse.json(
        { success: false, message: 'Missing socket_id or channel_name.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (channelName === PUSHER_ADMIN_CHANNEL) {
      if (!['admin', 'staff'].includes(auth.user.role)) {
        return NextResponse.json(
          { success: false, message: 'Forbidden channel.' },
          { status: 403, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    } else if (channelName.startsWith('private-user-')) {
      const expected = getUserPrivateChannel(String(auth.user._id));
      if (channelName !== expected) {
        return NextResponse.json(
          { success: false, message: 'Forbidden channel.' },
          { status: 403, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    } else {
      return NextResponse.json(
        { success: false, message: 'Unknown private channel.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const authResponse = pusher.authorizeChannel(socketId, channelName);
    return NextResponse.json(authResponse, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'Failed to authorize channel.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
