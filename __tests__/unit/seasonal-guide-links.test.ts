/**
 * E441 (Pip, 2026-12-01): every Sims 4 collection page links the in-season
 * hub and its guides while the season is on. Against pre-fix origin/main the
 * module import fails, the New Year guide has no hub source, and the client
 * page has no seasonal section.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { seasonalGuideLinks } from '@/lib/seasonalGuideLinks';
import { SEASONAL_HUBS } from '@/lib/seasonalHub';
import { SIMS4_COLLECTIONS } from '@/lib/collections';
import { GUIDE_COLLECTION_CROSSLINKS } from '@/lib/seo/guideCollectionCrosslinks';

const ROOT = path.resolve(__dirname, '../..');
const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

describe('seasonalGuideLinks', () => {
  it('in December a category page gets the Christmas hub, its article, its guides and the New Year guide', () => {
    const s = seasonalGuideLinks('hair-cc', at('2026-12-01'));
    expect(s).not.toBeNull();
    expect(s!.hubHref).toBe('/games/sims-4/christmas-cc/');
    expect(s!.title).toBe('Christmas CC');
    const hrefs = s!.guides.map((g) => g.href);
    expect(hrefs[0]).toBe('/sims-4-christmas-cc/');
    expect(hrefs).toContain('/sims-4-christmas-tree-cc/');
    expect(hrefs).toContain('/sims-4-new-year-cc/');
    expect(hrefs).toContain('/sims-4-thanksgiving-cc/');
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const h of hrefs) expect(h).toMatch(/^\/[a-z0-9-]+\/$/);
  });

  it('is hidden on the season\'s own hub and out of season', () => {
    expect(seasonalGuideLinks('christmas-cc', at('2026-12-01'))).toBeNull();
    expect(seasonalGuideLinks('hair-cc', at('2027-01-01'))).toBeNull();
    expect(seasonalGuideLinks('hair-cc', at('2026-06-15'))).toBeNull();
  });

  it('every seasonal window resolves to a hub with at least one guide', () => {
    for (const w of SEASONAL_HUBS) {
      const s = seasonalGuideLinks('hair-cc', at(`2026-${String(w.from[0]).padStart(2, '0')}-${String(w.from[1]).padStart(2, '0')}`));
      expect(s, w.slug).not.toBeNull();
      expect(s!.guides.length, w.slug).toBeGreaterThanOrEqual(1);
    }
  });

  it('the New Year guide has a hub source and an E433 crosslink box back to it', () => {
    const sources = SIMS4_COLLECTIONS.filter((c) => c.guides?.some((g) => g.href === '/sims-4-new-year-cc/'));
    expect(sources.map((c) => c.slug)).toEqual(['holidays-cc']);
    expect(GUIDE_COLLECTION_CROSSLINKS['/sims-4-new-year-cc/']).toEqual({ topic: 'holidays-cc', title: 'Holiday & Seasonal CC' });
  });

  it('the collection page computes the strip on the server and renders it outside every ad container', () => {
    const page = fs.readFileSync(path.join(ROOT, 'app/games/[game]/[topic]/page.tsx'), 'utf-8');
    const client = fs.readFileSync(path.join(ROOT, 'app/games/[game]/[topic]/CollectionPageClient.tsx'), 'utf-8');
    expect(page).toContain('seasonalGuideLinks(collection.slug)');
    expect(page).toContain('seasonalLinks={seasonalLinks}');
    // Strip comments first: this repo's comments quote the patterns they warn about.
    const code = client.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    const strip = code.indexOf('data-testid="seasonal-guide-links"');
    const aside = code.indexOf('id="secondary"');
    expect(strip).toBeGreaterThan(0);
    expect(code).not.toContain('mv-ads');
    // The strip sits in the main column, before the aside is opened.
    expect(aside === -1 || strip < aside).toBe(true);
    expect(code.slice(strip, strip + 900)).toContain('seasonalLinks.guides.map(');
  });
});
