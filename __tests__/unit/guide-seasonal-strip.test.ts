/**
 * E455 (Pip, 2026-12-03): proxy-level in-season link strip on the top Sims 4
 * WordPress guides. Against pre-fix origin/main the module import fails and
 * the middleware source has no call site. The lists are static (Edge
 * bundle), so these tests re-derive every target from `SIMS4_COLLECTIONS`
 * and from the seasonal windows, and fail on drift.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  E455_STRIP_CLASS,
  SEASONAL_STRIP_GUIDES,
  SEASONAL_STRIP_HEADING,
  SEASONAL_STRIP_LINKS,
  applyGuideSeasonalStrip,
  guideSeasonalStripHtml,
} from '@/lib/seo/guideSeasonalStrip';
import { SEASONAL_HUBS, seasonalHubSlug } from '@/lib/seasonalHub';
import { SIMS4_COLLECTIONS } from '@/lib/collections';
import { REDIRECTED_POST_PATHS } from '@/lib/seo/wpGuides';

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const DEC = at('2026-12-03');

function stripComments(src: string): string {
  return src.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Every guide path the registry names (blogUrl + guides). */
function registryGuidePaths(): Set<string> {
  const out = new Set<string>();
  for (const c of SIMS4_COLLECTIONS) {
    if (c.blogUrl) out.add(c.blogUrl.replace('https://musthavemods.com', ''));
    for (const g of c.guides ?? []) out.add(g.href);
  }
  return out;
}

const allTargets = Object.values(SEASONAL_STRIP_LINKS).flatMap((ls) => ls.map((l) => l.href));

describe('E455 treated guides', () => {
  it('is a non-trivial, unique list of trailing-slash apex guide paths', () => {
    expect(SEASONAL_STRIP_GUIDES.length).toBeGreaterThanOrEqual(60);
    expect(new Set(SEASONAL_STRIP_GUIDES).size).toBe(SEASONAL_STRIP_GUIDES.length);
    for (const p of SEASONAL_STRIP_GUIDES) {
      expect(p).toMatch(/^\/[a-z0-9-]+\/$/);
      expect(p.startsWith('/games/')).toBe(false);
    }
  });

  it('never treats a strip target or a 301ed listicle', () => {
    for (const p of allTargets) expect(SEASONAL_STRIP_GUIDES).not.toContain(p);
    for (const p of REDIRECTED_POST_PATHS) expect(SEASONAL_STRIP_GUIDES).not.toContain(p);
  });
});

describe('E455 strip links', () => {
  it('every list is keyed by a seasonal window and has a heading', () => {
    const windows = new Set(SEASONAL_HUBS.map((w) => w.slug));
    for (const slug of Object.keys(SEASONAL_STRIP_LINKS)) {
      expect(windows.has(slug), `${slug} is not a seasonal window`).toBe(true);
      expect(SEASONAL_STRIP_HEADING[slug]?.length ?? 0).toBeGreaterThan(5);
    }
    expect(Object.keys(SEASONAL_STRIP_LINKS)).toContain('christmas-cc');
  });

  it('every hub link is a registry collection and every guide link a registry companion', () => {
    const slugs = new Set(SIMS4_COLLECTIONS.map((c) => c.slug));
    const guides = registryGuidePaths();
    for (const [slug, links] of Object.entries(SEASONAL_STRIP_LINKS)) {
      expect(links.length).toBeGreaterThanOrEqual(6);
      expect(new Set(links.map((l) => l.href)).size).toBe(links.length);
      // The window's own hub leads the strip.
      expect(links[0].href).toBe(`/games/sims-4/${slug}/`);
      for (const l of links) {
        expect(l.href).toMatch(/^\/[a-z0-9/-]+\/$/);
        expect(l.label.length).toBeGreaterThan(3);
        const hub = /^\/games\/sims-4\/([a-z0-9-]+)\/$/.exec(l.href);
        if (hub) expect(slugs.has(hub[1]), `${l.href} is not a collection`).toBe(true);
        else expect(guides.has(l.href), `${l.href} is not a registry companion guide`).toBe(true);
        expect(REDIRECTED_POST_PATHS).not.toContain(l.href);
      }
    }
  });

  it('renders absolute apex links with no utm, the class and the experiment attribute', () => {
    const html = guideSeasonalStripHtml('christmas-cc')!;
    expect(html).toContain('href="https://musthavemods.com/games/sims-4/christmas-cc/"');
    expect(html).toContain('href="https://musthavemods.com/sims-4-new-year-cc/"');
    expect(html).toContain('New Year&#39;s Eve CC'.replace('&#39;', "'"));
    expect(html).not.toMatch(/utm_/);
    expect(html).toContain(`class="${E455_STRIP_CLASS}"`);
    expect(html).toContain('data-mhm-e455="christmas-cc"');
    expect(guideSeasonalStripHtml('halloween-cc')).toBeNull();
  });

  it('carries no Mediavine selector, no ad anchor and no sticky positioning', () => {
    const src = stripComments(readFileSync(join(process.cwd(), 'lib/seo/guideSeasonalStrip.ts'), 'utf8'));
    expect(src).not.toMatch(/mv-ads|secondary|mediavine|position:\s*(sticky|fixed)/i);
  });
});

const GUIDE = (body: string) =>
  `<html><head><title>x</title></head><body><aside id="secondary"></aside><article><div class="entry-content">${body}</div><!-- .entry-content --> </div> </article></body></html>`;

describe('applyGuideSeasonalStrip', () => {
  const treated = SEASONAL_STRIP_GUIDES[0];

  it('inserts the strip at the end of the entry content on a treated guide in December', () => {
    expect(seasonalHubSlug(DEC)).toBe('christmas-cc');
    const out = applyGuideSeasonalStrip(treated, GUIDE('<p>hi</p>'), DEC);
    const strip = out.indexOf(E455_STRIP_CLASS);
    expect(strip).toBeGreaterThan(out.indexOf('<p>hi</p>'));
    expect(strip).toBeLessThan(out.indexOf('<!-- .entry-content -->'));
    expect(out).toContain('/games/sims-4/christmas-cc/');
    expect(out).toContain('/games/sims-4/winter-cc/');
    expect(out).toMatch(/<\/div><\/div><!-- \.entry-content -->/);
    expect(out.startsWith('<html><head><title>x</title></head><body><aside id="secondary"></aside>')).toBe(true);
    expect(out.endsWith('<!-- .entry-content --> </div> </article></body></html>')).toBe(true);
  });

  it('goes after an E433 box when both apply', () => {
    const html = GUIDE('<p>hi</p><div class="mhm-collection-crosslink">x</div>');
    const out = applyGuideSeasonalStrip(treated, html, DEC);
    expect(out.indexOf(E455_STRIP_CLASS)).toBeGreaterThan(out.indexOf('mhm-collection-crosslink'));
  });

  it('accepts a pathname without the trailing slash', () => {
    expect(applyGuideSeasonalStrip(treated.slice(0, -1), GUIDE(''), DEC)).toContain(E455_STRIP_CLASS);
  });

  it('is a byte-for-byte no-op out of season', () => {
    const html = GUIDE('<p>hi</p>');
    expect(applyGuideSeasonalStrip(treated, html, at('2027-01-01'))).toBe(html);
    expect(applyGuideSeasonalStrip(treated, html, at('2026-06-15'))).toBe(html);
    // A window without a list (Halloween) renders nothing either.
    expect(applyGuideSeasonalStrip(treated, html, at('2026-10-15'))).toBe(html);
  });

  it('is a byte-for-byte no-op for untreated paths, including the targets', () => {
    const html = GUIDE('<p>hi</p>');
    expect(applyGuideSeasonalStrip('/sims-4-not-a-guide/', html, DEC)).toBe(html);
    expect(applyGuideSeasonalStrip('/', html, DEC)).toBe(html);
    expect(applyGuideSeasonalStrip('/blog/', html, DEC)).toBe(html);
    for (const t of allTargets) expect(applyGuideSeasonalStrip(t, html, DEC)).toBe(html);
  });

  it('is idempotent and a no-op without the Kadence marker', () => {
    const once = applyGuideSeasonalStrip(treated, GUIDE('<p>hi</p>'), DEC);
    expect(applyGuideSeasonalStrip(treated, once, DEC)).toBe(once);
    const bare = '<html><body><div>no marker</div></body></html>';
    expect(applyGuideSeasonalStrip(treated, bare, DEC)).toBe(bare);
  });
});

describe('middleware wiring', () => {
  it('imports the module and applies it after the E433 crosslink box', () => {
    const src = stripComments(readFileSync(join(process.cwd(), 'middleware.ts'), 'utf8'));
    expect(src).toMatch(/import \{ applyGuideSeasonalStrip \} from '@\/lib\/seo\/guideSeasonalStrip';/);
    const box = src.indexOf('rewritten = applyGuideCollectionCrosslink(pathname, rewritten);');
    const strip = src.indexOf('rewritten = applyGuideSeasonalStrip(pathname, rewritten);');
    expect(box).toBeGreaterThan(-1);
    expect(strip).toBeGreaterThan(box);
  });

  it('the module is Edge-safe: only the seasonal-window import, no node or registry imports', () => {
    const src = stripComments(readFileSync(join(process.cwd(), 'lib/seo/guideSeasonalStrip.ts'), 'utf8'));
    const imports = src.match(/^\s*import\s.*$/gm) ?? [];
    expect(imports).toEqual([expect.stringContaining("from '../seasonalHub'")]);
    expect(src).not.toMatch(/node:|require\(|collections'/);
  });
});
