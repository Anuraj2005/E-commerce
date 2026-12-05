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

  const googleClientId = (
    process.env.GOOGLE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    ''
  ).trim();
  const isGoogleConfigured =
    Boolean(googleClientId) &&
    googleClientId !== 'your_google_client_id' &&
    googleClientId !== '<your_google_client_id>';

  return NextResponse.json(
    {
      success: true,
      status: 'ok',
      service: 'artistic-fusion-nextjs-api',
      database: isDbConnected() ? 'mongodb-atlas' : 'dev-memory-store',
      cloudinary: isCloudinaryConfigured() ? 'configured' : 'dev-preview',
      realtime: isPusherConfigured() ? 'pusher' : 'pusher-unconfigured',
      googleAuth: isGoogleConfigured ? 'configured' : 'unconfigured',
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
