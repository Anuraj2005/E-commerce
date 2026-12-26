import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

const WEAK_PLACEHOLDER_SECRETS = new Set([
  '',
  'artistic_fusion_fallback_secret',
  'replace_with_a_strong_random_64_char_secret',
  'your_jwt_secret',
]);

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

/**
 * Enforces a strong configured JWT_SECRET in production/Vercel and never falls
 * back to a public hardcoded secret in hosted environments (OWASP A02).
 */
export function getJwtSecret(): string {
  const raw = (process.env.JWT_SECRET || '').trim();

  if (isProductionRuntime()) {
    if (!raw || WEAK_PLACEHOLDER_SECRETS.has(raw) || raw.length < 16) {
      throw new Error(
        'CRITICAL SECURITY CONFIG: JWT_SECRET must be set to a strong secret (>=16 chars) in production.'
      );
    }
    return raw;
  }

  if (raw && !WEAK_PLACEHOLDER_SECRETS.has(raw)) {
    return raw;
  }

  return 'artistic_fusion_local_dev_only_jwt_secret';
}

/**
 * Constant-time string comparison to prevent timing side-channel attacks.
 */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Sliding-window per-IP rate limiter for Serverless API Routes (OWASP A07).
 */
interface RateBucket {
  timestamps: number[];
}

declare global {
  // eslint-disable-next-line no-var
  var __afRateLimitStore: Map<string, RateBucket> | undefined;
}

const rateStore: Map<string, RateBucket> = globalThis.__afRateLimitStore ?? new Map();
globalThis.__afRateLimitStore = rateStore;

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    return xff.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip')?.trim() || '127.0.0.1';
}

export function checkRateLimit(
  req: NextRequest,
  bucketName: string,
  maxRequests: number,
  windowMs = 60_000
): { limited: false } | { limited: true; response: NextResponse } {
  const now = Date.now();
  const ip = getClientIp(req);
  const key = `${bucketName}:${ip}`;

  // Periodic garbage collection to bound memory
  if (rateStore.size > 2500) {
    rateStore.forEach((val, k) => {
      if (val.timestamps.every((t) => now - t > windowMs)) {
        rateStore.delete(k);
      }
    });
  }

  const entry = rateStore.get(key) || { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs);

  if (entry.timestamps.length >= maxRequests) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((windowMs - (now - entry.timestamps[0])) / 1000)
    );
    console.warn(`[Security] Rate limit exceeded on ${bucketName} from IP ${ip}`);
    return {
      limited: true,
      response: NextResponse.json(
        {
          success: false,
          message: 'Too many requests. Please wait a moment and try again.',
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(retryAfterSec),
            'Cache-Control': 'no-store',
          },
        }
      ),
    };
  }

  entry.timestamps.push(now);
  rateStore.set(key, entry);
  return { limited: false };
}

/**
 * Verifies same-origin Origin/Referer header on state-mutating cookie-authenticated
 * API requests to block Cross-Site Request Forgery (CSRF) (OWASP A08).
 */
export function verifyCsrfOrigin(req: NextRequest): NextResponse | null {
  const method = req.method.toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    return null;
  }

  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (!host) return null;

  const origin = req.headers.get('origin');
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost !== host) {
        console.warn(`[Security] Blocked cross-origin ${method} from Origin=${origin} (Host=${host})`);
        return NextResponse.json(
          { success: false, message: 'Cross-origin request forbidden.' },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { success: false, message: 'Invalid Origin header.' },
        { status: 403 }
      );
    }
    return null;
  }

  const referer = req.headers.get('referer');
  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      if (refererHost !== host) {
        console.warn(`[Security] Blocked cross-origin ${method} from Referer=${referer}`);
        return NextResponse.json(
          { success: false, message: 'Cross-origin request forbidden.' },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { success: false, message: 'Invalid Referer header.' },
        { status: 403 }
      );
    }
  }

  return null;
}

/**
 * Recursively strips MongoDB query/update operators ($where, $gt, $set, dotted keys)
 * from untrusted JSON payloads to prevent NoSQL Injection (OWASP A03).
 */
export function sanitizeMongoInput<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeMongoInput(item)) as unknown as T;
  }
  if (input && typeof input === 'object' && !(input instanceof Date)) {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor') {
        continue;
      }
      clean[key] = sanitizeMongoInput(val);
    }
    return clean as T;
  }
  return input;
}

/**
 * Validates customer/product image URLs so `javascript:`, `data:text/html`, or
 * non-HTTPS URLs can never be stored and clicked in the Admin Portal (Stored XSS guard).
 */
export function sanitizeHttpsImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 800) return null;

  // Allow compressed base64 image data URLs ONLY in local dev-preview mode
  if (!isProductionRuntime() && /^data:image\/(webp|png|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isValidEmail(email: string): boolean {
  if (!email || email.length > 180) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}
