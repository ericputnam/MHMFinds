/**
 * "You Might Also Like" on /mods/[id] — server-resolved (Sage, E475, 2026-12-07).
 *
 * Until E475 the block was a client `useEffect` fetch to
 * /api/mods/[id]/related: none of its six mod links appeared in the server
 * HTML. The E106 "More from <creator>" block covers the 10,694 mods whose
 * creator has another SFW mod, but 5,147 mods are their creator's only one,
 * and on 2026-12-07 four live mod pages served to Googlebot carried 6 / 1 /
 * 0 / 0 crawlable links to other mod pages (the 1 was the canonical).
 * 7,322 of Google's 15,480 organic sessions/28d land on /mods/*, so that is
 * the template whose crawl paths matter most.
 *
 * The old API returned the same six top-rated mods of the category to every
 * page in that category — 18K pages pointing at the same handful of URLs
 * is not a crawl path. This loader returns the mod's *neighbours* instead:
 * up to three newer and three older SFW verified mods of the same
 * contentType (category when contentType is null) and game, so each page
 * links to different siblings and the catalog becomes a chain a crawler can
 * walk. Reads the `facet_content_type` index ([contentType, isVerified,
 * createdAt]); runs under the page's 1 h ISR; MUST degrade to [] on any
 * error — the mod page never 500s because of a sidebar block.
 *
 * Lives in its own file (not lib/creatorMods.ts) for the same reason that
 * file does: a second agent's same-day edit cannot collide.
 */

import { prisma } from './prisma';

/** How many neighbour mods the block shows. Same as the old API's `take`. */
export const RELATED_MODS_LIMIT = 6;

export interface RelatedModCard {
  id: string;
  title: string;
  thumbnail: string | null;
  category: string;
  author: string | null;
  rating: number | null;
  isFree: boolean;
  price: string | null;
  gameVersion: string | null;
}

export interface RelatedModsInput {
  id: string;
  contentType: string | null;
  category: string | null;
  gameVersion: string | null;
  createdAt: Date | string;
}

interface RelatedRow {
  id: string;
  title: string;
  thumbnail: string | null;
  category: string | null;
  author: string | null;
  rating: unknown;
  isFree: boolean;
  price: unknown;
  gameVersion: string | null;
}

function toCard(m: RelatedRow): RelatedModCard {
  return {
    id: m.id,
    title: m.title,
    thumbnail: m.thumbnail,
    category: m.category ?? '',
    author: m.author,
    rating: m.rating == null ? null : Number(m.rating),
    isFree: m.isFree,
    price: m.price == null ? null : String(m.price),
    gameVersion: m.gameVersion,
  };
}

/**
 * Pure: interleave the newer (nearest first) and older (nearest first)
 * neighbour lists, half from each, back-filling from the longer side when
 * one runs short, skipping ids already linked elsewhere on the page.
 * Result order is newest → oldest.
 */
export function pickNeighbours<T extends { id: string }>(
  newer: readonly T[],
  older: readonly T[],
  limit: number = RELATED_MODS_LIMIT,
  exclude: ReadonlySet<string> = new Set(),
): T[] {
  const n = newer.filter((m) => !exclude.has(m.id));
  const o = older.filter((m) => !exclude.has(m.id));
  const half = Math.ceil(limit / 2);
  let takeNewer = Math.min(n.length, half);
  let takeOlder = Math.min(o.length, limit - takeNewer);
  // Back-fill from the newer side if the older side ran short.
  takeNewer = Math.min(n.length, limit - takeOlder);
  const picked = [...n.slice(0, takeNewer).reverse(), ...o.slice(0, takeOlder)];
  // Belt and braces: never two cards for one id.
  const seen = new Set<string>();
  return picked.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
}

/**
 * Up to `limit` SFW verified neighbours of `mod` in the same facet and game.
 * `excludeIds` are mods already linked on the page (the creator block), so
 * the two blocks never show the same card. Returns [] when there is nothing
 * to show or on any DB error.
 */
export async function getRelatedMods(
  mod: RelatedModsInput,
  excludeIds: readonly string[] = [],
  limit: number = RELATED_MODS_LIMIT,
): Promise<RelatedModCard[]> {
  try {
    const facet = mod.contentType
      ? { contentType: mod.contentType }
      : mod.category
        ? { category: mod.category }
        : null;
    if (!facet) return [];

    const excludeList = excludeIds.filter((id) => id !== mod.id).concat(mod.id);
    const createdAt = mod.createdAt instanceof Date ? mod.createdAt : new Date(mod.createdAt);
    if (Number.isNaN(createdAt.getTime())) return [];

    const where = {
      ...facet,
      gameVersion: mod.gameVersion || 'Sims 4',
      isVerified: true,
      isNSFW: false,
      id: { notIn: excludeList },
    };
    const select = {
      id: true,
      title: true,
      thumbnail: true,
      category: true,
      author: true,
      rating: true,
      isFree: true,
      price: true,
      gameVersion: true,
    } as const;

    // Over-fetch each side so one short side can be back-filled by the other.
    const [newer, older] = await Promise.all([
      prisma.mod.findMany({
        where: { ...where, createdAt: { gt: createdAt } },
        select,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: limit,
      }),
      prisma.mod.findMany({
        where: { ...where, createdAt: { lt: createdAt } },
        select,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
      }),
    ]);

    return pickNeighbours(newer, older, limit).map(toCard);
  } catch (error) {
    console.error('[relatedMods] getRelatedMods failed, hiding block:', error);
    return [];
  }
}
