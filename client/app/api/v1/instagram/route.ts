import { NextResponse } from 'next/server';
import InstagramPost from '@/models/InstagramPost';
import Product from '@/models/Product';
import Category from '@/models/Category';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { handleApiError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const connected = await connectDB();

    if (connected) {
      // Ensure referenced models are registered before nested populate
      void Product;
      void Category;

      const posts = await InstagramPost.find({ isActive: true })
        .populate({
          path: 'products',
          populate: { path: 'category', select: 'name slug' },
        })
        .sort({ displayOrder: 1 })
        .lean();

      return NextResponse.json(
        {
          success: true,
          count: posts.length,
          posts,
        },
        { status: 200 }
      );
    }

    devStore.init();
    const posts = devStore.instagramPosts
      .filter((p) => p.isActive !== false)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((post) => ({
        ...post,
        products: (post.products || []).map(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (linked: any) =>
            devStore.products.find((p) => String(p._id) === String(linked._id)) || linked
        ),
      }));

    return NextResponse.json(
      {
        success: true,
        count: posts.length,
        posts,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
