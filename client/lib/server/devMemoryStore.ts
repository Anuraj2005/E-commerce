import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import crypto from 'crypto';
import { getJwtSecret } from './security';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const seedData = require('@/seed/seedData.js') as {
  categoriesSeed: Record<string, unknown>[];
  productsSeed: Record<string, unknown>[];
  instagramPostsSeed: Record<string, unknown>[];
};

function makeId(): string {
  return crypto.randomBytes(12).toString('hex');
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

class DevMemoryStore {
  initialized = false;
  users: AnyRecord[] = [];
  categories: AnyRecord[] = [];
  products: AnyRecord[] = [];
  instagramPosts: AnyRecord[] = [];
  orders: AnyRecord[] = [];

  init(): void {
    if (this.initialized) return;
    this.initialized = true;

    const now = new Date().toISOString();

    // Only seed a local-dev admin if explicitly configured via environment variables
    const devAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const devAdminPassword = process.env.ADMIN_PASSWORD?.trim();
    if (devAdminEmail && devAdminPassword) {
      this.users.push({
        _id: makeId(),
        name: 'Artistic Fusion Studio Admin',
        email: devAdminEmail,
        phone: '',
        password: bcrypt.hashSync(devAdminPassword, 10),
        role: 'admin',
        savedAddress: {
          addressLine: '',
          city: '',
          district: '',
          state: '',
          pincode: '',
        },
        createdAt: now,
        updatedAt: now,
      });
    }

    this.categories = seedData.categoriesSeed.map((cat) => ({
      _id: makeId(),
      ...cat,
      createdAt: now,
      updatedAt: now,
    }));

    const catBySlug = new Map(this.categories.map((c) => [c.slug, c]));

    this.products = seedData.productsSeed.map(({ categorySlug, ...prod }) => {
      const cat = catBySlug.get(categorySlug as string) || this.categories[0];
      return {
        _id: makeId(),
        videoUrl: null,
        careInstructions:
          'Store in a cool, dry indoor space away from direct moisture and harsh sunlight. Dust gently with a soft dry cloth.',
        ...prod,
        category: { _id: cat._id, name: cat.name, slug: cat.slug },
        createdAt: now,
        updatedAt: now,
      };
    });

    const prodBySlug = new Map(this.products.map((p) => [p.slug, p]));

    this.instagramPosts = seedData.instagramPostsSeed.map(({ productSlugs, ...post }) => ({
      _id: makeId(),
      ...post,
      isActive: true,
      products: ((productSlugs as string[]) || []).map((s) => prodBySlug.get(s)).filter(Boolean),
      createdAt: now,
      updatedAt: now,
    }));

    this.orders = [];
  }

  signToken(user: AnyRecord): string {
    const secret = getJwtSecret();
    const expiresIn = (process.env.JWT_EXPIRES_IN || '7d') as SignOptions['expiresIn'];
    return jwt.sign(
      { id: user._id, role: user.role, email: user.email },
      secret,
      { algorithm: 'HS256', expiresIn }
    );
  }

  sanitizeUser(user?: AnyRecord | null): AnyRecord | null {
    if (!user) return null;
    const { password: _password, ...safe } = user;
    return safe;
  }

  makeId(): string {
    return makeId();
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __afDevStore: DevMemoryStore | undefined;
}

const devStore = globalThis.__afDevStore ?? new DevMemoryStore();
globalThis.__afDevStore = devStore;

export default devStore;
