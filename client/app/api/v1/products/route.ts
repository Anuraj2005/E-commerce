import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import Product from '@/models/Product';
import Category from '@/models/Category';
import { connectDB } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { getAuthUser, requireAuth } from '@/lib/server/auth';
import { triggerRealtimeEvent } from '@/lib/server/pusher';
import { revalidateStorefrontPaths } from '@/lib/server/revalidate';
import { handleApiError } from '@/lib/server/errors';
import {
  checkRateLimit,
  sanitizeHttpsImageUrl,
  sanitizeMongoInput,
  verifyCsrfOrigin,
} from '@/lib/server/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_PRODUCT_FIELDS = [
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizeProductPayload(raw: Record<string, any>): Record<string, any> {
  const clean = sanitizeMongoInput(raw || {});
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const whitelisted: Record<string, any> = {};
  for (const field of ALLOWED_PRODUCT_FIELDS) {
    if (clean[field] !== undefined) {
      whitelisted[field] = clean[field];
    }
  }
  if (Array.isArray(whitelisted.images)) {
    whitelisted.images = whitelisted.images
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
  if (whitelisted.videoUrl !== undefined) {
    whitelisted.videoUrl = whitelisted.videoUrl
      ? sanitizeHttpsImageUrl(whitelisted.videoUrl)
      : null;
  }
  return whitelisted;
}

function slugify(text: string): string {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(req, 'products-list', 90, 60_000);
  if (rl.limited) return rl.response;

  try {
    const user = await getAuthUser(req);
    const { searchParams } = new URL(req.url);

    const category = searchParams.get('category');
    const subCategory = searchParams.get('subCategory');
    const badge = searchParams.get('badge');
    const search = searchParams.get('search');
    const minPrice = searchParams.get('minPrice');
    const maxPrice = searchParams.get('maxPrice');
    const inStock = searchParams.get('inStock');
    const sort = searchParams.get('sort') || 'featured';
    const page = searchParams.get('page') || '1';
    const limit = searchParams.get('limit') || '24';
    const includeInactive = searchParams.get('includeInactive');

    const isAdminView =
      includeInactive === 'true' && Boolean(user && ['admin', 'staff'].includes(user.role));

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 24));

    const connected = await connectDB();

    if (connected) {
      // Ensure Category model is registered before populate
      void Category;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const filter: Record<string, any> = {};
      if (!isAdminView) {
        filter.isActive = true;
      }

      if (category && category !== 'all') {
        if (mongoose.Types.ObjectId.isValid(category)) {
          filter.category = category;
        } else {
          const catDoc = await Category.findOne({ slug: category.toLowerCase() }).lean();
          if (catDoc) {
            filter.category = catDoc._id;
          } else {
            return NextResponse.json(
              {
                success: true,
                count: 0,
                total: 0,
                page: pageNum,
                pages: 0,
                products: [],
              },
              { status: 200 }
            );
          }
        }
      }

      if (subCategory) {
        filter.subCategory = subCategory;
      }

      if (badge) {
        filter.badges = badge.toUpperCase();
      }

      if (inStock === 'true') {
        filter.stock = { $gt: 0 };
      }

      if ((minPrice !== null && minPrice !== '') || (maxPrice !== null && maxPrice !== '')) {
        filter.price = {};
        if (minPrice !== null && minPrice !== '') filter.price.$gte = Number(minPrice);
        if (maxPrice !== null && maxPrice !== '') filter.price.$lte = Number(maxPrice);
      }

      if (search && search.trim()) {
        const boundedSearch = search.trim().slice(0, 80);
        const escaped = boundedSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        filter.$or = [{ title: regex }, { description: regex }, { subCategory: regex }];
      }

      let sortSpec: Record<string, 1 | -1> = { createdAt: -1 };
      if (sort === 'price-asc') sortSpec = { price: 1 };
      else if (sort === 'price-desc') sortSpec = { price: -1 };
      else if (sort === 'rating') sortSpec = { 'ratings.average': -1, 'ratings.count': -1 };
      else if (sort === 'newest') sortSpec = { createdAt: -1 };

      const [total, products] = await Promise.all([
        Product.countDocuments(filter),
        Product.find(filter)
          .populate('category', 'name slug')
          .sort(sortSpec)
          .skip((pageNum - 1) * limitNum)
          .limit(limitNum)
          .lean(),
      ]);

      return NextResponse.json(
        {
          success: true,
          count: products.length,
          total,
          page: pageNum,
          pages: Math.ceil(total / limitNum),
          products,
        },
        { status: 200 }
      );
    }

    devStore.init();
    let list = [...devStore.products];

    if (!isAdminView) {
      list = list.filter((p) => p.isActive !== false);
    }

    if (category && category !== 'all') {
      const target = category.toLowerCase();
      list = list.filter(
        (p) =>
          String(p.category?._id || p.category) === category ||
          String(p.category?.slug || '').toLowerCase() === target
      );
    }

    if (subCategory) {
      list = list.filter((p) => p.subCategory === subCategory);
    }

    if (badge) {
      const b = badge.toUpperCase();
      list = list.filter((p) => Array.isArray(p.badges) && p.badges.includes(b));
    }

    if (inStock === 'true') {
      list = list.filter((p) => p.stock > 0);
    }

    if (minPrice !== null && minPrice !== '') {
      list = list.filter((p) => p.price >= Number(minPrice));
    }

    if (maxPrice !== null && maxPrice !== '') {
      list = list.filter((p) => p.price <= Number(maxPrice));
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.subCategory.toLowerCase().includes(q)
      );
    }

    if (sort === 'price-asc') list.sort((a, b) => a.price - b.price);
    else if (sort === 'price-desc') list.sort((a, b) => b.price - a.price);
    else if (sort === 'rating')
      list.sort((a, b) => (b.ratings?.average || 0) - (a.ratings?.average || 0));
    else if (sort === 'newest')
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = list.length;
    const paginated = list.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return NextResponse.json(
      {
        success: true,
        count: paginated.length,
        total,
        page: pageNum,
        pages: Math.ceil(total / limitNum),
        products: paginated,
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

  const auth = await requireAuth(req, ['admin', 'staff']);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const payload = sanitizeProductPayload((await req.json()) || {});
    if (!payload.title || payload.price === undefined) {
      return NextResponse.json(
        {
          success: false,
          message: 'Product title and price are required.',
        },
        { status: 400 }
      );
    }

    payload.slug = payload.slug ? slugify(payload.slug) : slugify(payload.title);
    const connected = await connectDB();

    if (connected) {
      if (payload.category && !mongoose.Types.ObjectId.isValid(payload.category)) {
        const cat = await Category.findOne({ slug: String(payload.category).toLowerCase() });
        if (cat) payload.category = cat._id;
      }

      const existingSlug = await Product.findOne({ slug: payload.slug });
      if (existingSlug) {
        payload.slug = `${payload.slug}-${Math.floor(100 + Math.random() * 900)}`;
      }

      const created = await Product.create(payload);
      const populated = await Product.findById(created._id)
        .populate('category', 'name slug')
        .lean();

      const catSlug =
        populated?.category && typeof populated.category === 'object' && 'slug' in populated.category
          ? String(populated.category.slug)
          : 'all';

      await triggerRealtimeEvent('product:updated', { action: 'CREATE', product: populated });
      revalidateStorefrontPaths(['/', `/products/${populated?.slug}`, `/collections/${catSlug}`]);

      return NextResponse.json({ success: true, product: populated }, { status: 201 });
    }

    devStore.init();
    if (devStore.products.some((p) => p.slug === payload.slug)) {
      payload.slug = `${payload.slug}-${Math.floor(100 + Math.random() * 900)}`;
    }

    const matchedCat =
      devStore.categories.find(
        (c) => String(c._id) === String(payload.category) || c.slug === payload.category
      ) || devStore.categories[0];

    const now = new Date().toISOString();
    const newProduct = {
      _id: devStore.makeId(),
      title: payload.title,
      slug: payload.slug,
      description: payload.description || '',
      price: Number(payload.price),
      compareAtPrice: payload.compareAtPrice ? Number(payload.compareAtPrice) : null,
      stock: Number(payload.stock ?? 0),
      images:
        Array.isArray(payload.images) && payload.images.length > 0
          ? payload.images
          : [
              {
                url: 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=900&q=85',
                public_id: 'artistic_fusion/products/default',
                isPrimary: true,
              },
            ],
      videoUrl: payload.videoUrl || null,
      category: { _id: matchedCat._id, name: matchedCat.name, slug: matchedCat.slug },
      subCategory: payload.subCategory || 'Gift Hampers',
      leadTimeDays: Number(payload.leadTimeDays || 2),
      inclusions: payload.inclusions || [
        'Handcrafted signature keepsake presentation box',
        'Satin ribbon bow & botanical wax seal',
      ],
      dimensions:
        payload.dimensions || '28 cm × 24 cm × 12 cm · Protective multi-layer transit cushioning',
      careInstructions:
        payload.careInstructions ||
        'Store in a cool, dry indoor space away from direct moisture and harsh sunlight.',
      isCustomizable: Boolean(payload.isCustomizable),
      customizationOptions: payload.customizationOptions || {
        allowCustomTag: true,
        defaultTags: ['Just for you', 'Happy Birthday', 'With Love', 'Congratulations'],
        ribbonColors: ['Crimson Red', 'Blush Rose', 'Royal Gold', 'Ivory'],
        requiresPhotoUpload: false,
        maxPhotosAllowed: 0,
      },
      ratings: payload.ratings || { average: 5.0, count: 1 },
      badges: payload.badges || ['NEW'],
      isActive: payload.isActive !== false,
      createdAt: now,
      updatedAt: now,
    };

    devStore.products.unshift(newProduct);
    await triggerRealtimeEvent('product:updated', { action: 'CREATE', product: newProduct });
    revalidateStorefrontPaths(['/', `/products/${newProduct.slug}`]);

    return NextResponse.json({ success: true, product: newProduct }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
