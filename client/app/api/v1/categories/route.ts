import { NextRequest, NextResponse } from 'next/server';
import Category from '@/models/Category';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { handleApiError } from '@/lib/server/errors';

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
  const auth = await requireAuth(req, ['admin']);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const { name, slug, description, highlightCoverImage, displayOrder } = body || {};

    if (!name || !highlightCoverImage?.url) {
      return NextResponse.json(
        {
          success: false,
          message: 'Category name and highlightCoverImage.url are required.',
        },
        { status: 400 }
      );
    }

    const finalSlug = slug ? slugify(slug) : slugify(name);
    const connected = await connectDB();

    if (connected) {
      const category = await Category.create({
        name,
        slug: finalSlug,
        description: description || '',
        highlightCoverImage: {
          url: highlightCoverImage.url,
          public_id: highlightCoverImage.public_id || `artistic_fusion/highlights/${finalSlug}`,
        },
        displayOrder: Number(displayOrder) || 0,
        isActive: true,
      });

      return NextResponse.json({ success: true, category }, { status: 201 });
    }

    devStore.init();
    const category = {
      _id: devStore.makeId(),
      name,
      slug: finalSlug,
      description: description || '',
      highlightCoverImage: {
        url: highlightCoverImage.url,
        public_id: highlightCoverImage.public_id || `artistic_fusion/highlights/${finalSlug}`,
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
