import Pusher, { Channel } from 'pusher-js';

export const PUSHER_CHANNEL_NAME = 'artistic-fusion';
export const PUSHER_ADMIN_CHANNEL = 'private-admin';

export function getUserPrivateChannel(userId: string): string {
  return `private-user-${userId}`;
}

const PLACEHOLDER_KEYS = new Set([
  '',
  'your_pusher_key',
  '<your_pusher_key>',
]);

let pusherInstance: Pusher | null = null;

export function isPusherClientEnabled(): boolean {
  const key = (process.env.NEXT_PUBLIC_PUSHER_KEY || '').trim();
  return !PLACEHOLDER_KEYS.has(key);
}

function getPusherInstance(): Pusher | null {
  if (typeof window === 'undefined' || !isPusherClientEnabled()) {
    return null;
  }

  if (!pusherInstance) {
    const key = (process.env.NEXT_PUBLIC_PUSHER_KEY || '').trim();
    const cluster = (process.env.NEXT_PUBLIC_PUSHER_CLUSTER || 'ap2').trim();
    pusherInstance = new Pusher(key, {
      cluster,
      forceTLS: true,
      channelAuthorization: {
        endpoint: '/api/v1/pusher/auth',
        transport: 'ajax',
      },
    });
  }

  return pusherInstance;
}

export function getPusherChannel(channelName = PUSHER_CHANNEL_NAME): Channel | null {
  const client = getPusherInstance();
  if (!client) {
    return null;
  }
  return client.channel(channelName) || client.subscribe(channelName);
}

export function subscribeToChannelEvent<T>(
  channelName: string,
  eventName: string,
  handler: (payload: T) => void
): () => void {
  const channel = getPusherChannel(channelName);
  if (!channel) {
    return () => {};
  }

  channel.bind(eventName, handler);

  return () => {
    channel.unbind(eventName, handler);
  };
}

export function subscribeToRealtimeEvent<T>(
  eventName: string,
  handler: (payload: T) => void
): () => void {
  return subscribeToChannelEvent(PUSHER_CHANNEL_NAME, eventName, handler);
}
