import mongoose from 'mongoose';
import dns from 'dns';

// Windows local dev DNS SRV fallback for mongodb+srv:// connections
if (process.platform === 'win32') {
  try {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  } catch {
    // Ignore in restricted runtimes where custom DNS cannot be set
  }
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  warnedFallback: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var __afMongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = globalThis.__afMongooseCache ?? {
  conn: null,
  promise: null,
  warnedFallback: false,
};

globalThis.__afMongooseCache = cached;

export function hasValidMongoUri(uri?: string): boolean {
  if (!uri || typeof uri !== 'string') return false;
  if (
    uri.includes('<username>') ||
    uri.includes('<password>') ||
    uri.includes('<admin>') ||
    uri.includes('<your_user>') ||
    uri.includes('<your_password>')
  ) {
    return false;
  }
  return uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');
}

export async function connectDB(): Promise<boolean> {
  const uri = process.env.MONGODB_URI;
  const isHostedProduction =
    process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

  if (!hasValidMongoUri(uri)) {
    if (isHostedProduction) {
      throw new Error(
        'MONGODB_URI is missing or still contains placeholder values in production environment.'
      );
    }
    if (!cached.warnedFallback) {
      cached.warnedFallback = true;
      console.warn(
        '[DEV MODE] MONGODB_URI in client/.env.local is not set. Using in-memory Craft Store fallback.'
      );
    }
    return false;
  }

  if (cached.conn && mongoose.connection.readyState === 1) {
    return true;
  }

  // Reset stale promise/connection if socket disconnected while lambda was warm
  if (mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
    cached.promise = null;
    cached.conn = null;
  }

  try {
    if (!cached.promise) {
      cached.promise = mongoose.connect(uri as string, {
        serverSelectionTimeoutMS: 10000,
        bufferCommands: false,
      });
    }
    cached.conn = await cached.promise;
    return mongoose.connection.readyState === 1;
  } catch (err) {
    cached.promise = null;
    cached.conn = null;
    const message = err instanceof Error ? err.message : String(err);
    if (isHostedProduction) {
      console.error('Fatal MongoDB Connection Error:', message);
      throw err;
    }
    if (!cached.warnedFallback) {
      cached.warnedFallback = true;
      console.warn(
        `MongoDB connection failed (${message}). Falling back to In-Memory Store in dev mode.`
      );
    }
    return false;
  }
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
