import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import Product from '@/models/Product';
import Category from '@/models/Category';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { triggerRealtimeEvent } from '@/lib/server/pusher';
import { revalidateStorefrontPaths } from '@/lib/server/revalidate';
import { handleApiError } from '@/lib/server/errors';
import {
  sanitizeHttpsImageUrl,
  sanitizeMongoInput,
  verifyCsrfOrigin,
} from '@/lib/server/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_PRODUCT_UPDATE_FIELDS = [
  'title',
  'slug',
  'description',
  'price',
  'compareAtPrice',
  'stock',
  'images',
  'videoUrl',
  'category',
  'subCategory',
  'leadTimeDays',
  'inclusions',
  'dimensions',
  'careInstructions',
  'isCustomizable',
  'customizationOptions',
  'badges',
  'isActive',
] as const;

interface RouteContext {
  params: { slug: string };
}

export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const { slug } = params;
    const connected = await connectDB();

    if (connected) {
      void Category;

      const query = mongoose.Types.ObjectId.isValid(slug)
        ? { $or: [{ slug: slug.toLowerCase() }, { _id: slug }] }
        : { slug: slug.toLowerCase() };

      const product = await Product.findOne(query).populate('category', 'name slug').lean();
      if (!product) {
        return NextResponse.json(
          { success: false, message: 'Product not found.' },
          { status: 404 }
        );
      }

      const categoryId =
        product.category && typeof product.category === 'object' && '_id' in product.category
          ? product.category._id
          : product.category;

      const relatedProducts = await Product.find({
        _id: { $ne: product._id },
        isActive: true,
        $or: [{ category: categoryId }, { subCategory: product.subCategory }],
      })
        .populate('category', 'name slug')
        .limit(4)
        .lean();

      return NextResponse.json(
        {
          success: true,
          product,
          relatedProducts,
        },
        { status: 200 }
      );
    }

    devStore.init();
    const product = devStore.products.find(
      (p) => p.slug === slug.toLowerCase() || String(p._id) === slug
    );

    if (!product) {
      return NextResponse.json({ success: false, message: 'Product not found.' }, { status: 404 });
    }

    const relatedProducts = devStore.products
      .filter(
        (p) =>
          p._id !== product._id &&
          p.isActive !== false &&
          (p.category?.slug === product.category?.slug || p.subCategory === product.subCategory)
      )
      .slice(0, 4);

    return NextResponse.json(
      {
        success: true,
        product,
        relatedProducts,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest, { params }: RouteContext) {
  const csrfError = verifyCsrfOrigin(req);
  if (csrfError) return csrfError;

  const auth = await requireAuth(req, ['admin', 'staff']);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = params.slug;
    const rawUpdates = sanitizeMongoInput((await req.json()) || {});
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updates: Record<string, any> = {};
    for (const field of ALLOWED_PRODUCT_UPDATE_FIELDS) {
      if (rawUpdates[field] !== undefined) {
        updates[field] = rawUpdates[field];
      }
    }
    if (Array.isArray(updates.images)) {
      updates.images = updates.images
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((img: any) => {
          const safeUrl = sanitizeHttpsImageUrl(img?.url);
          if (!safeUrl) return null;
          return {
            url: safeUrl,
            public_id: String(img?.public_id || 'artistic_fusion/products/custom').slice(0, 200),
            isPrimary: Boolean(img?.isPrimary),
          };
        })
        .filter(Boolean);
    }
    if (updates.videoUrl !== undefined) {
      updates.videoUrl = updates.videoUrl ? sanitizeHttpsImageUrl(updates.videoUrl) : null;
    }

    const connected = await connectDB();

    if (connected) {
      void Category;

      if (updates.category && typeof updates.category === 'object' && updates.category._id) {
        updates.category = updates.category._id;
      }

      const updated = await Product.findByIdAndUpdate(id, updates, {
        new: true,
        runValidators: true,
      })
        .populate('category', 'name slug')
        .lean();

      if (!updated) {
        return NextResponse.json(
          { success: false, message: 'Product not found.' },
          { status: 404 }
        );
      }

      const catSlug =
        updated.category && typeof updated.category === 'object' && 'slug' in updated.category
          ? String(updated.category.slug)
          : 'all';

      await triggerRealtimeEvent('product:updated', { action: 'UPDATE', product: updated });
      revalidateStorefrontPaths(['/', `/products/${updated.slug}`, `/collections/${catSlug}`]);

      return NextResponse.json({ success: true, product: updated }, { status: 200 });
    }

    devStore.init();
    const idx = devStore.products.findIndex((p) => String(p._id) === String(id));
    if (idx === -1) {
      return NextResponse.json({ success: false, message: 'Product not found.' }, { status: 404 });
    }

    if (updates.category && typeof updates.category === 'string') {
      const cat = devStore.categories.find(
        (c) => String(c._id) === updates.category || c.slug === updates.category
      );
      if (cat) {
        updates.category = { _id: cat._id, name: cat.name, slug: cat.slug };
      }
    }

    const updatedProduct: (typeof devStore.products)[number] = {
      ...devStore.products[idx],
      ...updates,
      ...(updates.price !== undefined ? { price: Number(updates.price) } : {}),
      ...(updates.stock !== undefined ? { stock: Math.max(0, Number(updates.stock)) } : {}),
      updatedAt: new Date().toISOString(),
    };
    devStore.products[idx] = updatedProduct;

    await triggerRealtimeEvent('product:updated', { action: 'UPDATE', product: updatedProduct });
    revalidateStorefrontPaths(['/', `/products/${updatedProduct.slug}`]);

    return NextResponse.json({ success: true, product: updatedProduct }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  const csrfError = verifyCsrfOrigin(req);
  if (csrfError) return csrfError;

  const auth = await requireAuth(req, ['admin']);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = params.slug;
    const connected = await connectDB();

    if (connected) {
      void Category;

      const updated = await Product.findByIdAndUpdate(
        id,
        { isActive: false },
        { new: true }
      )
        .populate('category', 'name slug')
        .lean();

      if (!updated) {
        return NextResponse.json(
          { success: false, message: 'Product not found.' },
          { status: 404 }
        );
      }

      await triggerRealtimeEvent('product:updated', { action: 'DELETE', product: updated });
      revalidateStorefrontPaths(['/', `/products/${updated.slug}`]);

      return NextResponse.json(
        {
          success: true,
          message: 'Product archived successfully.',
          product: updated,
        },
        { status: 200 }
      );
    }

    devStore.init();
    const idx = devStore.products.findIndex((p) => String(p._id) === String(id));
    if (idx === -1) {
      return NextResponse.json({ success: false, message: 'Product not found.' }, { status: 404 });
    }

    devStore.products[idx].isActive = false;
    const archived = devStore.products[idx];

    await triggerRealtimeEvent('product:updated', { action: 'DELETE', product: archived });
    revalidateStorefrontPaths(['/', `/products/${archived.slug}`]);

    return NextResponse.json(
      {
        success: true,
        message: 'Product archived successfully.',
        product: archived,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
