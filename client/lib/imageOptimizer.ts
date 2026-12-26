/**
 * Optimizes Cloudinary and Unsplash image URLs with automatic modern format
 * delivery (WebP/AVIF), smart compression, and target display width to keep
 * mobile and desktop payloads fast and crisp without altering original assets.
 */
export function optimizeImageUrl(url: string | undefined | null, width = 800): string {
  if (!url || typeof url !== 'string') return '';

  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  // 1. Cloudinary CDN: inject f_auto,q_auto:good,w_<width>,c_limit if not already transformed
  if (trimmed.includes('res.cloudinary.com') && trimmed.includes('/image/upload/')) {
    const [prefix, rest] = trimmed.split('/image/upload/');
    if (rest && !rest.startsWith('f_auto') && !rest.startsWith('c_') && !rest.startsWith('w_')) {
      return `${prefix}/image/upload/f_auto,q_auto:good,w_${width},c_limit/${rest}`;
    }
    return trimmed;
  }

  // 2. Unsplash CDN: enforce auto=format, balanced quality, and requested width
  if (trimmed.includes('images.unsplash.com')) {
    try {
      const parsed = new URL(trimmed);
      parsed.searchParams.set('auto', 'format');
      parsed.searchParams.set('fit', 'crop');
      parsed.searchParams.set('w', String(width));
      parsed.searchParams.set('q', width >= 1200 ? '82' : '80');
      return parsed.toString();
    } catch {
      return trimmed;
    }
  }

  return trimmed;
}
