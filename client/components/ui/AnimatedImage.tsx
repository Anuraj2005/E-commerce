'use client';

import { useEffect, useRef, useState } from 'react';
import { optimizeImageUrl } from '@/lib/imageOptimizer';

interface AnimatedImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  alt: string;
  optimizeWidth?: number;
  priority?: boolean;
  wrapperClassName?: string;
  showShimmer?: boolean;
}

/**
 * Optimized image component with CDN URL optimization (Cloudinary/Unsplash),
 * subtle pastel shimmer placeholder while loading, and smooth GPU-composited
 * fade-in reveal without layout shift.
 */
export default function AnimatedImage({
  src,
  alt,
  optimizeWidth = 800,
  priority = false,
  className = '',
  wrapperClassName = '',
  showShimmer = true,
  onLoad,
  onError,
  ...rest
}: AnimatedImageProps) {
  const optimizedSrc = optimizeImageUrl(src, optimizeWidth);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [optimizedSrc]);

  if (!optimizedSrc || errored) {
    return (
      <div
        className={`w-full h-full bg-brand-surface flex items-center justify-center text-[10px] uppercase tracking-widest text-brand-muted ${wrapperClassName}`}
        aria-label={alt}
      >
        Artistic Fusion
      </div>
    );
  }

  return (
    <span className={`relative block w-full h-full overflow-hidden ${wrapperClassName}`}>
      {showShimmer && !loaded && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-brand-surface af-shimmer pointer-events-none"
        />
      )}
      <img
        ref={imgRef}
        src={optimizedSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        // @ts-expect-error fetchpriority is a standard HTML attribute supported by modern browsers
        fetchpriority={priority ? 'high' : undefined}
        onLoad={(e) => {
          setLoaded(true);
          onLoad?.(e);
        }}
        onError={(e) => {
          setErrored(true);
          onError?.(e);
        }}
        className={`transition-opacity duration-500 ease-out will-change-transform ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${className}`}
        {...rest}
      />
    </span>
  );
}
