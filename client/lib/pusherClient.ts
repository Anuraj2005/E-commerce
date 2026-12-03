import Pusher, { Channel } from 'pusher-js';

export const PUSHER_CHANNEL_NAME = 'artistic-fusion';

const PLACEHOLDER_KEYS = new Set([
  '',
  'your_pusher_key',
  '<your_pusher_key>',
]);

let pusherInstance: Pusher | null = null;
let sharedChannel: Channel | null = null;

export function isPusherClientEnabled(): boolean {
  const key = (process.env.NEXT_PUBLIC_PUSHER_KEY || '').trim();
  return !PLACEHOLDER_KEYS.has(key);
}

export function getPusherChannel(): Channel | null {
  if (typeof window === 'undefined' || !isPusherClientEnabled()) {
    return null;
  }

  if (!pusherInstance) {
    const key = (process.env.NEXT_PUBLIC_PUSHER_KEY || '').trim();
    const cluster = (process.env.NEXT_PUBLIC_PUSHER_CLUSTER || 'ap2').trim();
    pusherInstance = new Pusher(key, {
      cluster,
      forceTLS: true,
    });
  }

  if (!sharedChannel) {
    sharedChannel = pusherInstance.subscribe(PUSHER_CHANNEL_NAME);
  }

  return sharedChannel;
}

export function subscribeToRealtimeEvent<T>(
  eventName: string,
  handler: (payload: T) => void
): () => void {
  const channel = getPusherChannel();
  if (!channel) {
    return () => {};
  }

  channel.bind(eventName, handler);

  return () => {
    channel.unbind(eventName, handler);
  };
}
