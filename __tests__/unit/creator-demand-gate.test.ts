/**
 * E445 (Nova, 2026-12-01): a creator with 3–4 SFW mods gets an indexable
 * /creator/ page when their mods hold >= MIN_FAVORITES_FOR_DEMAND favorites.
 *
 * The rule lives once, in lib/creators.ts clearsCreatorPageBar(), and three
 * surfaces must agree on it or one of them links a URL another 404s:
 *   1. listCreators() SQL  — sitemap-creators.xml, the /creator/ hub, IndexNow
 *   2. creatorPageGate()   — whether /creator/[slug]/ renders and is indexable
 *   3. creatorHrefFor()    — the mod-page author link and "See all" link
 *
 * Red against pre-E445 origin/main: the whole file (clearsCreatorPageBar,
 * needsFavoriteCount and the favorites constants do not exist), and
 * creatorHrefFor(..., 4, undefined, 5) returned null.
 *
 * Offline: lib/prisma is mocked; the SQL lock-step check reads source.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const db = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  favorite: { count: vi.fn() },
  mod: { findMany: vi.fn(), count: vi.fn() },
}));
vi.mock('../../lib/prisma', () => ({ prisma: db, default: db }));

import {
  MIN_FAVORITES_FOR_DEMAND,
  MIN_MODS_FOR_PAGE,
  MIN_MODS_WITH_DEMAND,
  clearsCreatorPageBar,
  creatorPageGate,
  needsFavoriteCount,
} from '../../lib/creators';
import { creatorHrefFor, getMoreFromCreator } from '../../lib/creatorMods';

const ROOT = path.resolve(__dirname, '../..');
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (src: string) =>
  src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

describe('clearsCreatorPageBar', () => {
  it('keeps the MIN_MODS_FOR_PAGE rule with no favorites', () => {
    expect(clearsCreatorPageBar(MIN_MODS_FOR_PAGE)).toBe(true);
    expect(clearsCreatorPageBar(MIN_MODS_FOR_PAGE - 1)).toBe(false);
  });

  it('opens 3–4-mod creators only at the favorites bar', () => {
    for (let mods = MIN_MODS_WITH_DEMAND; mods < MIN_MODS_FOR_PAGE; mods++) {
      expect(clearsCreatorPageBar(mods, MIN_FAVORITES_FOR_DEMAND)).toBe(true);
      expect(clearsCreatorPageBar(mods, MIN_FAVORITES_FOR_DEMAND - 1)).toBe(false);
    }
  });

  it('never opens a page below MIN_MODS_WITH_DEMAND, however favorited', () => {
    // BADDDIESIMS: 2 SFW mods, 233 favorites on 11-30 — still no page.
    expect(clearsCreatorPageBar(MIN_MODS_WITH_DEMAND - 1, 233)).toBe(false);
    expect(clearsCreatorPageBar(1, 1000)).toBe(false);
  });

  it('the exception band is 3–4 mods and >= 5 favorites (the measured cut)', () => {
    expect([MIN_MODS_WITH_DEMAND, MIN_MODS_FOR_PAGE, MIN_FAVORITES_FOR_DEMAND]).toEqual([3, 5, 5]);
  });

  it('needsFavoriteCount is true exactly where favorites can change the answer', () => {
    expect(needsFavoriteCount(MIN_MODS_WITH_DEMAND - 1)).toBe(false);
    expect(needsFavoriteCount(MIN_MODS_WITH_DEMAND)).toBe(true);
    expect(needsFavoriteCount(MIN_MODS_FOR_PAGE - 1)).toBe(true);
    expect(needsFavoriteCount(MIN_MODS_FOR_PAGE)).toBe(false);
  });
});

describe('creatorPageGate with favorites', () => {
  it('an unclaimed 4-mod creator at the bar renders and is indexable', () => {
    expect(creatorPageGate(4, false, MIN_FAVORITES_FOR_DEMAND)).toEqual({ render: true, indexable: true });
    expect(creatorPageGate(4, false, MIN_FAVORITES_FOR_DEMAND - 1)).toEqual({ render: false, indexable: false });
  });

  it('a claimed creator below both bars still renders noindex (unchanged)', () => {
    expect(creatorPageGate(1, true, 0)).toEqual({ render: true, indexable: false });
    expect(creatorPageGate(3, true, MIN_FAVORITES_FOR_DEMAND)).toEqual({ render: true, indexable: true });
  });
});

describe('creatorHrefFor with favorites', () => {
  it('links a 3–4-mod creator at the bar, not below it', () => {
    expect(creatorHrefFor('Noir Angelz', 3, undefined, MIN_FAVORITES_FOR_DEMAND)).toBe('/creator/noir-angelz/');
    expect(creatorHrefFor('Noir Angelz', 3, undefined, MIN_FAVORITES_FOR_DEMAND - 1)).toBeNull();
  });

  it('a junk author never links, whatever its favorites', () => {
    expect(creatorHrefFor('Kobe Sweats 135179830', 4, undefined, 999)).toBeNull();
  });

  it('a file-host / aggregator "author" never gets the favorites exception', () => {
    // mediafire: 3 SFW mods with >= 5 favorites on 12-01.
    expect(clearsCreatorPageBar(3, 50, 'mediafire')).toBe(false);
    expect(creatorHrefFor('MediaFire', 3, undefined, 50)).toBeNull();
    // The MIN_MODS_FOR_PAGE rule for such slugs is unchanged (E85 population).
    expect(clearsCreatorPageBar(MIN_MODS_FOR_PAGE, 0, 'mediafire')).toBe(true);
  });
});

describe('getMoreFromCreator reads favorites only when they can matter', () => {
  const row = (id: string) => ({
    id,
    title: `Mod ${id}`,
    thumbnail: null,
    category: 'CAS',
    gameVersion: 'Sims 4',
    isFree: true,
    price: null,
    rating: null,
  });

  beforeEach(() => {
    db.$queryRaw.mockReset();
    db.favorite.count.mockReset();
    db.mod.findMany.mockReset();
    db.mod.findMany.mockResolvedValue([row('b'), row('c')]);
  });

  it('3 mods + 5 favorites → the "See all" link is printed', async () => {
    db.$queryRaw.mockResolvedValue([{ author: 'Noir Angelz', mods: 3 }]);
    db.favorite.count.mockResolvedValue(5);
    const out = await getMoreFromCreator('a', 'Noir Angelz');
    expect(out?.creatorHref).toBe('/creator/noir-angelz/');
    expect(db.favorite.count).toHaveBeenCalledTimes(1);
  });

  it('3 mods + 4 favorites → block without a link', async () => {
    db.$queryRaw.mockResolvedValue([{ author: 'Noir Angelz', mods: 3 }]);
    db.favorite.count.mockResolvedValue(4);
    const out = await getMoreFromCreator('a', 'Noir Angelz');
    expect(out?.creatorHref).toBeNull();
    expect(out?.mods).toHaveLength(2);
  });

  it('>= MIN_MODS_FOR_PAGE never pays for the favorites read', async () => {
    db.$queryRaw.mockResolvedValue([{ author: 'Ravasheen', mods: 41 }]);
    const out = await getMoreFromCreator('a', 'Ravasheen');
    expect(out?.creatorHref).toBe('/creator/ravasheen/');
    expect(db.favorite.count).not.toHaveBeenCalled();
  });
});

describe('the three surfaces share one rule', () => {
  const creators = stripComments(read('lib/creators.ts'));

  it('listCreators SQL applies both bars with the exported constants', () => {
    const listFn = creators.slice(
      creators.indexOf('export async function listCreators('),
      creators.indexOf('export async function listHubCreators('),
    );
    expect(listFn).toMatch(/HAVING SUM\(n\) >= \$\{MIN_MODS_WITH_DEMAND\}/);
    expect(listFn).toMatch(
      /AND \(s\.mods >= \$\{MIN_MODS_FOR_PAGE\} OR COALESCE\(f\.favs, 0\) >= \$\{MIN_FAVORITES_FOR_DEMAND\}\)/,
    );
    // Favorites are counted on the same SFW rows the page lists.
    expect(listFn).toMatch(/\.filter\(\(r\) => clearsCreatorPageBar\(Number\(r\.mods\), Number\(r\.favs\), r\.slug\)\)/);
    expect(listFn).toMatch(/fav AS \([\s\S]*m\."isNSFW" = false[\s\S]*\)/);
  });

  it('creatorPageGate and getCreatorPageData use the predicate', () => {
    expect(creators).toMatch(/const indexable = clearsCreatorPageBar\(totalMods, favorites\)/);
    expect(creators).toMatch(
      /needsFavoriteCount\(totalMods\) && !isNonCreatorSlug\(slug\) \? await creatorFavoriteCount\(authors\) : 0;\s*const gate = creatorPageGate\(totalMods, claimed, favorites\)/,
    );
  });

  it('creatorHrefFor uses the predicate, not its own threshold', () => {
    const mods = stripComments(read('lib/creatorMods.ts'));
    expect(mods).toMatch(/clearsCreatorPageBar\(totalMods, favorites, slug\)/);
    expect(mods).not.toMatch(/totalMods < MIN_MODS_FOR_PAGE/);
  });
});
