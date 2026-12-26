import { NextRequest, NextResponse } from 'next/server';
import Category from '@/models/Category';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { handleApiError } from '@/lib/server/errors';
import {
  sanitizeHttpsImageUrl,
  sanitizeMongoInput,
  verifyCsrfOrigin,
} from '@/lib/server/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function slugify(text: string): string {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export async function GET() {
  try {
    const connected = await connectDB();

    if (connected) {
      const categories = await Category.find({ isActive: true })
        .sort({ displayOrder: 1, name: 1 })
        .lean();
      return NextResponse.json(
        {
          success: true,
          count: categories.length,
          categories,
        },
        { status: 200 }
      );
    }

    devStore.init();
    const categories = devStore.categories
      .filter((c) => c.isActive)
      .sort((a, b) => a.displayOrder - b.displayOrder);

    return NextResponse.json(
      {
        success: true,
        count: categories.length,
        categories,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const csrfError = verifyCsrfOrigin(req);
  if (csrfError) return csrfError;

  const auth = await requireAuth(req, ['admin']);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = sanitizeMongoInput((await req.json()) || {});
    const { name, slug, description, highlightCoverImage, displayOrder } = body;
    const safeCoverUrl = sanitizeHttpsImageUrl(highlightCoverImage?.url);

    if (!name || !safeCoverUrl) {
      return NextResponse.json(
        {
          success: false,
          message: 'Category name and a valid HTTPS highlightCoverImage.url are required.',
        },
        { status: 400 }
      );
    }

    const cleanName = String(name).trim().slice(0, 80);
    const finalSlug = slug ? slugify(slug) : slugify(cleanName);
    const cleanDescription = String(description || '').trim().slice(0, 300);
    const cleanPublicId = String(
      highlightCoverImage?.public_id || `artistic_fusion/highlights/${finalSlug}`
    ).slice(0, 200);
    const connected = await connectDB();

    if (connected) {
      const category = await Category.create({
        name: cleanName,
        slug: finalSlug,
        description: cleanDescription,
        highlightCoverImage: {
          url: safeCoverUrl,
          public_id: cleanPublicId,
        },
        displayOrder: Number(displayOrder) || 0,
        isActive: true,
      });

      return NextResponse.json({ success: true, category }, { status: 201 });
    }

    devStore.init();
    const category = {
      _id: devStore.makeId(),
      name: cleanName,
      slug: finalSlug,
      description: cleanDescription,
      highlightCoverImage: {
        url: safeCoverUrl,
        public_id: cleanPublicId,
      },
      displayOrder: Number(displayOrder) || devStore.categories.length + 1,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    devStore.categories.push(category);

    return NextResponse.json({ success: true, category }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
