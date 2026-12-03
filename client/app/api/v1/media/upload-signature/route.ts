import { NextRequest, NextResponse } from 'next/server';
import {
  cloudinary,
  configureCloudinary,
  isCloudinaryConfigured,
} from '@/lib/server/cloudinary';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const timestamp = Math.round(new Date().getTime() / 1000);
    const allowedFolders = [
      'artistic_fusion/products',
      'artistic_fusion/customer_uploads',
      'artistic_fusion/highlights',
    ];
    const requestedFolder = body?.folder || 'artistic_fusion/products';
    const folder = allowedFolders.includes(requestedFolder)
      ? requestedFolder
      : 'artistic_fusion/products';

    if (!isCloudinaryConfigured()) {
      return NextResponse.json(
        {
          success: true,
          mode: 'dev-preview',
          signature: 'dev_preview_signature',
          timestamp,
          apiKey: 'dev_preview_key',
          cloudName: 'dev-preview',
          folder,
        },
        { status: 200 }
      );
    }

    configureCloudinary();

    const paramsToSign = {
      timestamp,
      folder,
    };

    const signature = cloudinary.utils.api_sign_request(
      paramsToSign,
      process.env.CLOUDINARY_API_SECRET!
    );

    return NextResponse.json(
      {
        success: true,
        mode: 'cloudinary',
        signature,
        timestamp,
        apiKey: process.env.CLOUDINARY_API_KEY,
        cloudName: process.env.CLOUDINARY_CLOUD_NAME,
        folder,
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        message: 'Signature generation failed',
        error: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
