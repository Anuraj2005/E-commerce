import { NextRequest, NextResponse } from 'next/server';
import Order from '@/models/Order';
import Product from '@/models/Product';
import Category from '@/models/Category';
import { connectDB, isDbConnected } from '@/lib/server/db';
import devStore from '@/lib/server/devMemoryStore';
import { requireAuth } from '@/lib/server/auth';
import { handleApiError } from '@/lib/server/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function computeMetrics(orders: any[], products: any[], startOfToday: Date) {
  const validOrders = orders.filter((o) => o.fulfillmentStatus !== 'CANCELLED');

  const todayOrders = validOrders.filter((o) => new Date(o.createdAt) >= startOfToday);
  const totalRevenue = validOrders.reduce((sum, o) => sum + (o.pricing?.total || 0), 0);
  const todayRevenue = todayOrders.reduce((sum, o) => sum + (o.pricing?.total || 0), 0);

  const pendingHandcraftingCount = orders.filter((o) =>
    ['RECEIVED', 'HANDCRAFTING'].includes(o.fulfillmentStatus)
  ).length;

  const lowStockProducts = products
    .filter((p) => p.stock <= 5)
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 8);

  const statusBreakdown = ['RECEIVED', 'HANDCRAFTING', 'PACKED', 'SHIPPED', 'DELIVERED'].map(
    (status) => ({
      status,
      count: orders.filter((o) => o.fulfillmentStatus === status).length,
    })
  );

  const categoryMap = new Map<string, { name: string; stock: number; products: number }>();
  products.forEach((p) => {
    const catName = p.subCategory || p.category?.name || 'Crafts';
    const current = categoryMap.get(catName) || { name: catName, stock: 0, products: 0 };
    current.stock += p.stock || 0;
    current.products += 1;
    categoryMap.set(catName, current);
  });

  return {
    totalOrders: validOrders.length,
    todayOrdersCount: todayOrders.length,
    totalRevenue,
    todayRevenue,
    pendingHandcraftingCount,
    totalActiveProducts: products.length,
    lowStockCount: lowStockProducts.length,
    lowStockProducts,
    statusBreakdown,
    categoryChartData: Array.from(categoryMap.values()),
    recentOrders: orders.slice(0, 6),
    storageMode: isDbConnected() ? 'mongodb-atlas' : 'dev-memory',
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ['admin', 'staff']);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const connected = await connectDB();

    if (connected) {
      void Category;

      const [orders, products] = await Promise.all([
        Order.find({}).sort({ createdAt: -1 }).lean(),
        Product.find({ isActive: true }).populate('category', 'name slug').lean(),
      ]);

      return NextResponse.json(
        {
          success: true,
          stats: computeMetrics(orders, products, startOfToday),
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    devStore.init();
    const orders = devStore.orders;
    const products = devStore.products.filter((p) => p.isActive !== false);

    return NextResponse.json(
      {
        success: true,
        stats: computeMetrics(orders, products, startOfToday),
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
