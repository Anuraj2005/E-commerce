'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { optimizeImageUrl } from '@/lib/imageOptimizer';

const SLIDES = [
  {
    id: 'hampers',
    kicker: 'HANDCRAFTED LUXURY GIFTS',
    title: 'Make Moments Unforgettable',
    subhead:
      'Discover curated celebration hampers, bespoke albums, and floral arrangements designed with love.',
    ctaText: 'EXPLORE HAMPERS',
    ctaHref: '/collections/hampers',
    image:
      'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=1800&q=85',
  },
  {
    id: 'celebrations',
    kicker: 'CRIMSON & GOLD FESTIVE CONCIERGE',
    title: 'Grand Celebration Trunks & Boxes',
    subhead:
      'Finished with hand-poured botanical wax seals, satin ribbons, and personalized calligraphy tags.',
    ctaText: 'SHOP CELEBRATION HAMPERS',
    ctaHref: '/collections/celebration-hampers',
    image:
      'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?auto=format&fit=crop&w=1800&q=85',
  },
  {
    id: 'keepsakes',
    kicker: 'BESPOKE HEIRLOOM KEEPSAKES',
    title: 'Hand-Stitched Albums & Pressed-Flower Frames',
    subhead:
      'Upload your cherished memories and let our artisans print, mount, and gift-wrap them to perfection.',
    ctaText: 'CUSTOMIZE KEEPSAKES',
    ctaHref: '/collections/albums',
    image:
      'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=1800&q=85',
  },
];

const SLIDE_DURATION_MS = 6000;

export default function HeroSlider() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setActive((prev) => (prev + 1) % SLIDES.length);
    }, SLIDE_DURATION_MS);
    return () => clearInterval(interval);
  }, [active]);

  const current = SLIDES[active];

  return (
    <section className="relative w-full min-h-[430px] sm:min-h-[460px] aspect-[4/5] sm:aspect-[16/9] md:aspect-[16/7] overflow-hidden bg-brand-charcoal flex items-center">
      {/* Subtle Ken Burns Background Transition */}
      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          initial={{ opacity: 0.35, scale: 1.07 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0.35 }}
          transition={{
            opacity: { duration: 0.65, ease: 'easeOut' },
            scale: { duration: 6.2, ease: 'easeOut' },
          }}
          className="absolute inset-0 will-change-transform"
        >
          <img
            src={optimizeImageUrl(current.image, 1600)}
            alt={current.title}
            loading="eager"
            decoding="sync"
            // @ts-expect-error standard HTML fetchpriority attribute
            fetchpriority="high"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-black/80 via-black/55 to-black/30 md:from-black/65 md:via-black/35 md:to-transparent" />
        </motion.div>
      </AnimatePresence>

      {/* Staggered Content Overlay */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-5 sm:px-10 lg:px-12 py-8 pb-14 sm:py-10 md:py-0 flex items-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-xl text-white space-y-2.5 sm:space-y-4"
          >
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05, duration: 0.35 }}
              className="text-[10px] sm:text-[11px] md:text-xs font-semibold uppercase tracking-[0.2em] sm:tracking-[0.28em] text-brand-gold-light"
            >
              {current.kicker}
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12, duration: 0.42 }}
              className="font-serif text-2xl min-[380px]:text-3xl sm:text-4xl md:text-5xl lg:text-[52px] leading-[1.16] font-normal"
            >
              {current.title}
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.19, duration: 0.4 }}
              className="text-xs sm:text-sm md:text-base text-white/90 leading-relaxed max-w-lg line-clamp-3 sm:line-clamp-none"
            >
              {current.subhead}
            </motion.p>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25, duration: 0.4 }}
              className="font-serif italic text-xs sm:text-sm md:text-base text-brand-gold-light"
            >
              “something handmade is so much more beautiful”
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.4 }}
              className="pt-1.5 sm:pt-2 flex flex-wrap gap-2.5 sm:gap-3"
            >
              <Link
                href={current.ctaHref}
                className="btn-luxury inline-block bg-brand-charcoal text-white hover:bg-brand-gold px-5 sm:px-8 py-3 sm:py-3.5 text-[11px] sm:text-xs font-semibold tracking-wider sm:tracking-widest uppercase border border-white/25"
              >
                {current.ctaText}
              </Link>
              <Link
                href="/collections/all"
                className="btn-luxury inline-block bg-white/15 backdrop-blur-xs text-white hover:bg-white hover:text-brand-charcoal px-4 sm:px-6 py-3 sm:py-3.5 text-[11px] sm:text-xs font-semibold tracking-wider sm:tracking-widest uppercase border border-white/20"
              >
                VIEW ALL CRAFTS
              </Link>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Prev / Next Controls */}
      <button
        type="button"
        onClick={() => setActive((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)}
        aria-label="Previous slide"
        className="btn-press hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/20 hover:bg-white text-white hover:text-brand-charcoal items-center justify-center backdrop-blur-xs shadow-sm"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={() => setActive((prev) => (prev + 1) % SLIDES.length)}
        aria-label="Next slide"
        className="btn-press hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/20 hover:bg-white text-white hover:text-brand-charcoal items-center justify-center backdrop-blur-xs shadow-sm"
      >
        <ChevronRight className="w-5 h-5" />
      </button>

      {/* Animated Slide Progress Dots */}
      <div className="absolute bottom-4 inset-x-0 z-20 flex items-center justify-center gap-2">
        {SLIDES.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            aria-label={`Slide ${idx + 1}`}
            onClick={() => setActive(idx)}
            className={`relative h-1.5 overflow-hidden transition-all duration-300 rounded-full ${
              idx === active ? 'w-10 bg-white/35' : 'w-2 bg-white/55 hover:bg-white'
            }`}
          >
            {idx === active && (
              <motion.span
                key={`progress-${active}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: SLIDE_DURATION_MS / 1000, ease: 'linear' }}
                className="absolute inset-0 origin-left bg-brand-gold rounded-full"
              />
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
