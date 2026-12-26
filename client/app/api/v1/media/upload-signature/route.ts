import { NextRequest, NextResponse } from 'next/server';
import {
  cloudinary,
  configureCloudinary,
  isCloudinaryConfigured,
} from '@/lib/server/cloudinary';
import { getAuthUser } from '@/lib/server/auth';
import { checkRateLimit, verifyCsrfOrigin } from '@/lib/server/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

const ADMIN_ONLY_FOLDERS = new Set([
  'artistic_fusion/products',
  'artistic_fusion/highlights',
]);
const ALLOWED_FOLDERS = new Set([
  'artistic_fusion/products',
  'artistic_fusion/customer_uploads',
  'artistic_fusion/highlights',
]);

export async function POST(req: NextRequest) {
  const csrfError = verifyCsrfOrigin(req);
  if (csrfError) return csrfError;

  const rl = checkRateLimit(req, 'media-sign', 15, 60_000);
  if (rl.limited) return rl.response;

  try {
    const body = await req.json().catch(() => ({}));
    const timestamp = Math.round(new Date().getTime() / 1000);
    const requestedFolder =
      typeof body?.folder === 'string' && body.folder.trim()
        ? body.folder.trim()
        : 'artistic_fusion/products';

    if (!ALLOWED_FOLDERS.has(requestedFolder)) {
      return NextResponse.json(
        {
          success: false,
          message: 'Invalid upload folder requested.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // OWASP A01 RBAC: Only admin/staff may sign uploads into catalog/highlight folders
    if (ADMIN_ONLY_FOLDERS.has(requestedFolder)) {
      const user = await getAuthUser(req);
      if (!user || !['admin', 'staff'].includes(user.role)) {
        return NextResponse.json(
          {
            success: false,
            message: 'Admin privileges are required to upload catalog media.',
          },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
    }

    if (!isCloudinaryConfigured()) {
      return NextResponse.json(
        {
          success: true,
          mode: 'dev-preview',
          signature: 'dev_preview_signature',
          timestamp,
          apiKey: 'dev_preview_key',
          cloudName: 'dev-preview',
          folder: requestedFolder,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    configureCloudinary();

    const paramsToSign = {
      timestamp,
      folder: requestedFolder,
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
        folder: requestedFolder,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[Cloudinary Sign Error]:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        success: false,
        message: 'Upload signature generation failed.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
