import Pusher from 'pusher';

export const PUSHER_CHANNEL = 'artistic-fusion';

declare global {
  // eslint-disable-next-line no-var
  var __afPusherServer: Pusher | null | undefined;
}

const PLACEHOLDERS = new Set([
  'your_pusher_app_id',
  'your_pusher_key',
  'your_pusher_secret',
  '<your_pusher_app_id>',
  '<your_pusher_key>',
  '<your_pusher_secret>',
]);

export function isPusherConfigured(): boolean {
  const appId = process.env.PUSHER_APP_ID?.trim();
  const key = process.env.PUSHER_KEY?.trim();
  const secret = process.env.PUSHER_SECRET?.trim();
  const cluster = (process.env.PUSHER_CLUSTER || 'ap2').trim();

  if (!appId || !key || !secret || !cluster) {
    return false;
  }

  return !PLACEHOLDERS.has(appId) && !PLACEHOLDERS.has(key) && !PLACEHOLDERS.has(secret);
}

export function getPusherServer(): Pusher | null {
  if (!isPusherConfigured()) {
    return null;
  }

  if (!globalThis.__afPusherServer) {
    globalThis.__afPusherServer = new Pusher({
      appId: process.env.PUSHER_APP_ID!.trim(),
      key: process.env.PUSHER_KEY!.trim(),
      secret: process.env.PUSHER_SECRET!.trim(),
      cluster: (process.env.PUSHER_CLUSTER || 'ap2').trim(),
      useTLS: true,
    });
  }

  return globalThis.__afPusherServer;
}

function sanitizeForPusher(payload: unknown): unknown {
  // Strip inline base64 data URLs if any dev-preview image would blow past Pusher's 10KB event limit
  try {
    const serialized = JSON.stringify(payload, (_key, value) => {
      if (typeof value === 'string' && value.startsWith('data:image/') && value.length > 1000) {
        return '';
      }
      return value;
    });
    if (serialized.length > 9500) {
      return null;
    }
    return JSON.parse(serialized);
  } catch {
    return payload;
  }
}

export async function triggerRealtimeEvent(event: string, data: unknown): Promise<void> {
  const pusher = getPusherServer();
  if (!pusher) return;

  try {
    const safeData = sanitizeForPusher(data);
    if (!safeData) {
      await pusher.trigger(PUSHER_CHANNEL, event, { refresh: true });
      return;
    }
    await pusher.trigger(PUSHER_CHANNEL, event, safeData);
  } catch (err) {
    console.warn(
      `[Pusher] Failed to broadcast "${event}":`,
      err instanceof Error ? err.message : String(err)
    );
  }
}
