import Pusher from 'pusher';

export const PUSHER_PUBLIC_CHANNEL = 'artistic-fusion';
export const PUSHER_ADMIN_CHANNEL = 'private-admin';

export function getUserPrivateChannel(userId: string): string {
  return `private-user-${userId}`;
}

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

async function emitOnChannel(channel: string, event: string, data: unknown): Promise<void> {
  const pusher = getPusherServer();
  if (!pusher) return;

  try {
    const safeData = sanitizeForPusher(data);
    await pusher.trigger(channel, event, safeData || { refresh: true });
  } catch (err) {
    console.warn(
      `[Pusher] Failed to broadcast "${event}" on "${channel}":`,
      err instanceof Error ? err.message : String(err)
    );
  }
}

/**
 * Broadcasts public catalog events (such as active product stock/price changes)
 * on the public storefront channel. NEVER pass customer PII or order objects here.
 */
export async function triggerRealtimeEvent(
  event: 'product:updated',
  data: unknown
): Promise<void> {
  await emitOnChannel(PUSHER_PUBLIC_CHANNEL, event, data);
}

/**
 * Broadcasts sensitive order events (`order:created`, `order:updated`) strictly
 * over authenticated private Pusher channels (`private-admin` and `private-user-<id>`)
 * so customer PII is never exposed on a public WebSocket channel (OWASP A01).
 */
export async function triggerPrivateOrderEvent(
  event: 'order:created' | 'order:updated',
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  order: Record<string, any>
): Promise<void> {
  const tasks: Promise<void>[] = [
    emitOnChannel(PUSHER_ADMIN_CHANNEL, event, { order }),
  ];

  if (event === 'order:updated' && order?.user) {
    tasks.push(emitOnChannel(getUserPrivateChannel(String(order.user)), event, { order }));
  }

  await Promise.all(tasks);
}
