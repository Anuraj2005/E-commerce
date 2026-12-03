import { NextResponse } from 'next/server';
import { connectDB, isDbConnected } from '@/lib/server/db';
import { isCloudinaryConfigured } from '@/lib/server/cloudinary';
import { isPusherConfigured } from '@/lib/server/pusher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();
  } catch {
    // Allow health endpoint to report status even if DB connection fails
  }

  return NextResponse.json(
    {
      success: true,
      status: 'ok',
      service: 'artistic-fusion-nextjs-api',
      database: isDbConnected() ? 'mongodb-atlas' : 'dev-memory-store',
      cloudinary: isCloudinaryConfigured() ? 'configured' : 'dev-preview',
      realtime: isPusherConfigured() ? 'pusher' : 'pusher-unconfigured',
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
