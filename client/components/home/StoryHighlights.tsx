'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Category } from '@/types';
import AnimatedImage from '@/components/ui/AnimatedImage';

interface StoryHighlightsProps {
  categories: Category[];
  className?: string;
}

export default function StoryHighlights({ categories, className = '' }: StoryHighlightsProps) {
  if (!categories || categories.length === 0) return null;

  return (
    <section
      aria-label="Shop by Story Highlights"
      className={`bg-brand-canvas border-b border-brand-border py-4 md:py-7 ${className}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-start md:justify-center gap-5 sm:gap-7 md:gap-9 overflow-x-auto no-scrollbar py-1">
          {categories.map((cat, idx) => (
            <motion.div
              key={cat._id}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: Math.min(idx * 0.05, 0.3), ease: [0.22, 1, 0.36, 1] }}
              className="shrink-0"
            >
              <Link
                href={`/collections/${cat.slug}`}
                className="btn-press group flex flex-col items-center w-[78px] md:w-[96px] text-center"
              >
                <div className="w-[72px] h-[72px] md:w-[88px] md:h-[88px] rounded-full overflow-hidden ring-2 ring-brand-gold ring-offset-2 ring-offset-brand-canvas group-hover:scale-105 group-hover:ring-brand-crimson group-hover:shadow-[0_8px_18px_rgba(197,160,89,0.28)] transition-all duration-300 ease-out cursor-pointer shadow-xs">
                  <AnimatedImage
                    src={cat.highlightCoverImage?.url}
                    alt={cat.name}
                    optimizeWidth={240}
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
                  />
                </div>
                <span className="mt-2.5 text-[11px] md:text-xs font-medium text-brand-charcoal group-hover:text-brand-crimson leading-tight line-clamp-2 transition-colors">
                  {cat.name}
                </span>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
