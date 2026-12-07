'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Star, Package } from 'lucide-react';
import type { RelatedModCard } from '@/lib/relatedMods';

/**
 * "You Might Also Like" on the mod page (E475, 2026-12-07).
 *
 * Presentational only. The data is resolved on the server by
 * lib/relatedMods.ts getRelatedMods() in app/mods/[id]/page.tsx and arrives
 * as a prop, so every link below is in the first-paint HTML. Do not
 * reintroduce a fetch here: the pre-E475 version loaded via useEffect →
 * /api/mods/[id]/related and none of its six links were crawlable — for a
 * single-mod creator the page had zero crawlable links to any other mod.
 *
 * Last block of the left column in ModDetailClient, after an InContentAd
 * `.mv-ads` sibling; it is a sibling of that anchor, never a child.
 */

interface RelatedModsProps {
  mods: RelatedModCard[];
}

function formatPrice(price: string | null, isFree: boolean): string {
  if (isFree || !price || parseFloat(price) === 0) return 'Free';
  return `$${parseFloat(price).toFixed(2)}`;
}

export function RelatedMods({ mods }: RelatedModsProps) {
  // Empty state — hide entire section
  if (mods.length === 0) {
    return null;
  }

  return (
    <div className="bg-mhm-card border border-white/5 rounded-2xl shadow-lg p-6 mt-6">
      <h2 className="text-xl font-bold text-slate-100 mb-4">You Might Also Like</h2>
      <div className="border-t border-white/10 mb-6" />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {mods.map((mod) => (
          <Link
            key={mod.id}
            href={`/mods/${mod.id}/`}
            className="group block rounded-xl overflow-hidden border border-white/10 hover:border-sims-pink/40 hover:shadow-lg transition-all duration-300"
          >
            {/* Thumbnail */}
            <div className="relative aspect-[4/3] bg-white/5 overflow-hidden">
              {mod.thumbnail ? (
                <Image
                  src={mod.thumbnail}
                  alt={mod.title}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Package size={32} className="text-slate-500" />
                </div>
              )}

              {/* Price badge */}
              <div className="absolute top-2 left-2">
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold text-white shadow ${
                  mod.isFree ? 'bg-emerald-500' : 'bg-amber-500'
                }`}>
                  {formatPrice(mod.price, mod.isFree)}
                </span>
              </div>

              {/* Category badge */}
              <div className="absolute top-2 right-2">
                <span className="bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider text-white">
                  {mod.category}
                </span>
              </div>
            </div>

            {/* Card content */}
            <div className="p-3">
              <h3 className="text-sm font-semibold text-white line-clamp-2 group-hover:text-sims-pink transition-colors leading-snug mb-1.5">
                {mod.title}
              </h3>

              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="truncate max-w-[60%]">
                  {mod.author || 'Unknown Creator'}
                </span>

                {typeof mod.rating === 'number' && mod.rating > 0 && (
                  <div className="flex items-center gap-0.5 text-yellow-500 font-semibold">
                    <Star size={12} className="fill-current" />
                    <span>{mod.rating.toFixed(1)}</span>
                  </div>
                )}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
