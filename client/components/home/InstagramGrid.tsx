'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Play, ShoppingBag, X, Heart, Instagram } from 'lucide-react';
import { InstagramPost } from '@/types';
import { formatINR } from '@/lib/format';
import { useCartStore } from '@/store/useCartStore';
import AnimatedImage from '@/components/ui/AnimatedImage';

interface InstagramGridProps {
  posts: InstagramPost[];
}

export default function InstagramGrid({ posts }: InstagramGridProps) {
  const [selectedPost, setSelectedPost] = useState<InstagramPost | null>(null);
  const addItem = useCartStore((s) => s.addItem);

  if (!posts || posts.length === 0) return null;

  return (
    <section className="py-14 md:py-20 bg-brand-canvas border-t border-brand-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45 }}
          className="text-center max-w-2xl mx-auto mb-10 space-y-2"
        >
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-brand-crimson">
            <Instagram className="w-4 h-4" />
            <span>@artisticfusion.in</span>
          </div>
          <h2 className="font-serif uppercase tracking-widest text-brand-charcoal text-xl md:text-3xl text-center font-normal">
            Shop Our Craft Table & Lookbook
          </h2>
          <p className="font-serif italic text-sm md:text-base text-brand-gold">
            Tap any studio snapshot below to shop the exact handmade hampers & keepsakes featured
          </p>
        </motion.div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4">
          {posts.map((post, idx) => (
            <motion.button
              key={post._id}
              type="button"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.38, delay: Math.min(idx * 0.05, 0.25) }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setSelectedPost(post)}
              className="group relative aspect-square overflow-hidden bg-brand-surface border border-brand-border hover:border-brand-gold/60 text-left transition-shadow hover:shadow-md"
            >
              <AnimatedImage
                src={post.imageUrl}
                alt={post.caption}
                optimizeWidth={540}
                className="w-full h-full object-cover group-hover:scale-[1.07] transition-transform duration-700 ease-out"
              />

              {/* Reel Indicator Icon */}
              {post.isReel && (
                <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center backdrop-blur-xs">
                  <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                </span>
              )}

              {/* Mobile Tap-to-Shop Badge */}
              <span className="md:hidden absolute bottom-2 right-2 w-7 h-7 rounded-full bg-white/90 text-brand-charcoal flex items-center justify-center shadow-xs">
                <ShoppingBag className="w-3.5 h-3.5 text-brand-crimson" />
              </span>

              {/* Hover Shop Overlay */}
              <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col items-center justify-center p-3 text-center text-white">
                <ShoppingBag className="w-5 h-5 mb-1.5 text-brand-gold-light transform translate-y-2 group-hover:translate-y-0 transition-transform duration-300" />
                <span className="text-[10px] font-semibold uppercase tracking-widest">
                  Shop the Look
                </span>
                <span className="text-[11px] text-white/80 mt-1 flex items-center gap-1">
                  <Heart className="w-3 h-3 fill-white" /> {post.likesCount}
                </span>
              </div>
            </motion.button>
          ))}
        </div>
      </div>

      {/* Quick-Shop Modal with AnimatePresence */}
      <AnimatePresence>
        {selectedPost && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setSelectedPost(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white w-full max-w-3xl rounded-sm overflow-y-auto md:overflow-hidden shadow-2xl border border-brand-border grid grid-cols-1 md:grid-cols-2 max-h-[90dvh]"
            >
              <div className="relative bg-brand-charcoal aspect-square md:aspect-auto max-h-[45dvh] md:max-h-none">
                <AnimatedImage
                  src={selectedPost.imageUrl}
                  alt={selectedPost.caption}
                  optimizeWidth={800}
                  className="w-full h-full object-cover"
                />
                {selectedPost.isReel && (
                  <span className="absolute top-3 left-3 px-2.5 py-1 bg-black/65 text-white text-[10px] uppercase tracking-widest flex items-center gap-1">
                    <Play className="w-3 h-3 fill-white" /> Studio Reel
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPost(null)}
                  aria-label="Close modal"
                  className="btn-press md:hidden absolute top-3 right-3 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-col justify-between p-5 md:p-6 overflow-y-auto">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-brand-border">
                    <span className="text-xs font-semibold text-brand-crimson">
                      {selectedPost.handle}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedPost(null)}
                      className="btn-press p-1 text-brand-muted hover:text-brand-charcoal"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <p className="text-xs text-brand-muted leading-relaxed mt-3">
                    {selectedPost.caption}
                  </p>

                  <h4 className="text-[11px] font-semibold uppercase tracking-widest text-brand-charcoal mt-5 mb-3">
                    Featured Handmade Items ({selectedPost.products?.length || 0})
                  </h4>

                  <div className="space-y-3">
                    {(selectedPost.products || []).map((prod) => (
                      <div
                        key={prod._id}
                        className="flex items-center gap-3 p-2.5 border border-brand-border bg-brand-blush/50"
                      >
                        <div className="w-14 h-16 border border-brand-border shrink-0 overflow-hidden">
                          <AnimatedImage
                            src={prod.images?.[0]?.url}
                            alt={prod.title}
                            optimizeWidth={180}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <Link
                            href={`/products/${prod.slug}`}
                            onClick={() => setSelectedPost(null)}
                            className="text-xs font-semibold text-brand-charcoal hover:text-brand-crimson block truncate"
                          >
                            {prod.title}
                          </Link>
                          <p className="text-xs font-bold text-brand-charcoal mt-0.5">
                            {formatINR(prod.price)}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <button
                              type="button"
                              disabled={prod.stock <= 0}
                              onClick={() => {
                                setSelectedPost(null);
                                addItem(prod, 1);
                              }}
                              className="btn-luxury px-3 py-1 bg-brand-charcoal hover:bg-brand-gold text-white text-[10px] font-semibold uppercase tracking-widest disabled:opacity-40"
                            >
                              {prod.stock <= 0 ? 'Sold Out' : '+ Add to Bag'}
                            </button>
                            <Link
                              href={`/products/${prod.slug}`}
                              onClick={() => setSelectedPost(null)}
                              className="text-[10px] uppercase tracking-wider text-brand-muted hover:text-brand-charcoal underline"
                            >
                              Customize
                            </Link>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <p className="text-[11px] font-serif italic text-brand-gold mt-6 pt-3 border-t border-brand-border">
                  “something handmade is so much more beautiful”
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
