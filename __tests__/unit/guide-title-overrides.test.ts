/**
 * E429 (Sage, 2026-11-17): proxy-level `<title>` overrides for the treated arm
 * of a randomized guide-title test. Against pre-fix origin/main the module
 * import fails and the middleware source has no call site.
 *
 * E443 / E444 (Sage, 2026-12-01): two more maps on the same mechanism — the
 * seasonal December set (YoY read) and randomized cohort 2. Against the
 * pre-E443 tree the new exports are missing and `ALL_TITLE_OVERRIDES` is
 * undefined, so every case below the E429 block fails.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  ALL_TITLE_OVERRIDES,
  COHORT2_TITLE_OVERRIDES,
  E429_CONTROL,
  E429_PAIRS,
  E429_SALT,
  E444_CONTROL,
  E444_PAIRS,
  E444_SALT,
  GUIDE_TITLE_OVERRIDES,
  SEASONAL_TITLE_OVERRIDES,
  applyGuideTitleOverride,
} from '@/lib/seo/guideTitleOverrides';
import { HOME_GUIDES, HOME_GUIDES_CONTROL } from '@/lib/homeGuides';
import { SIMS4_COLLECTIONS } from '@/lib/collections';

const treated = Object.keys(GUIDE_TITLE_OVERRIDES);
const seasonal = Object.keys(SEASONAL_TITLE_OVERRIDES);
const cohort2 = Object.keys(COHORT2_TITLE_OVERRIDES);

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

function e412Arms(): Set<string> {
  const e412 = new Set([...HOME_GUIDES.map((g) => g.href), ...HOME_GUIDES_CONTROL]);
  expect(e412.size).toBe(40);
  return e412;
}

function e311Guides(): Set<string> {
  const hair = SIMS4_COLLECTIONS.find((c) => c.slug === 'hair-cc');
  expect(hair).toBeDefined();
  const e311 = new Set((hair?.guides ?? []).map((g) => g.href));
  expect(e311.size).toBeGreaterThanOrEqual(6);
  return e311;
}

function recomputeArms(
  pairs: ReadonlyArray<readonly [string, string]>,
  salt: string
): { t: string[]; c: string[] } {
  const t: string[] = [];
  const c: string[] = [];
  for (const [a, b] of pairs) {
    const firstTreated = createHash('sha256').update(`${salt}:${a}`).digest()[0] % 2 === 0;
    t.push(firstTreated ? a : b);
    c.push(firstTreated ? b : a);
  }
  return { t, c };
}

describe('E429 arms', () => {
  it('are 9 vs 9, disjoint, and exactly the pairs', () => {
    expect(treated.length).toBe(9);
    expect(E429_CONTROL.length).toBe(9);
    expect(E429_PAIRS.length).toBe(9);
    const all = new Set([...treated, ...E429_CONTROL]);
    expect(all.size).toBe(18);
    expect(new Set(E429_PAIRS.flat())).toEqual(all);
  });

  it('match the salted hash, recomputed from the pairs', () => {
    const { t, c } = recomputeArms(E429_PAIRS, E429_SALT);
    expect(t).toEqual(treated);
    expect(c).toEqual([...E429_CONTROL]);
  });

  it('carry no other running treatment (E412 arms, E311 hair guides)', () => {
    const e412 = e412Arms();
    const e311 = e311Guides();
    for (const p of E429_PAIRS.flat()) {
      expect(e412.has(p), `${p} is an E412 arm`).toBe(false);
      expect(e311.has(p), `${p} is an E311 guide`).toBe(false);
      expect(p).not.toMatch(/^\/sims-4-male-sims?-download\/$/);
    }
  });

  it('paths have a trailing slash (trailingSlash: true)', () => {
    for (const p of E429_PAIRS.flat()) expect(p).toMatch(/^\/[a-z0-9-]+\/$/);
  });
});

describe('E444 arms (cohort 2)', () => {
  it('are 14 vs 14, disjoint, and exactly the pairs', () => {
    expect(cohort2.length).toBe(14);
    expect(E444_CONTROL.length).toBe(14);
    expect(E444_PAIRS.length).toBe(14);
    const all = new Set([...cohort2, ...E444_CONTROL]);
    expect(all.size).toBe(28);
    expect(new Set(E444_PAIRS.flat())).toEqual(all);
  });

  it('match the salted hash, recomputed from the pairs', () => {
    const { t, c } = recomputeArms(E444_PAIRS, E444_SALT);
    expect(t).toEqual(cohort2);
    expect(c).toEqual([...E444_CONTROL]);
  });

  it('carry no other treatment (E429 arms, E412 arms, E311 hair guides, hair articles, E443 seasonal set)', () => {
    const e429 = new Set(E429_PAIRS.flat());
    const e412 = e412Arms();
    const e311 = e311Guides();
    const seasonalSet = new Set(seasonal);
    for (const p of E444_PAIRS.flat()) {
      expect(e429.has(p), `${p} is an E429 arm`).toBe(false);
      expect(e412.has(p), `${p} is an E412 arm`).toBe(false);
      expect(e311.has(p), `${p} is an E311 guide`).toBe(false);
      expect(seasonalSet.has(p), `${p} is in the E443 seasonal set`).toBe(false);
      expect(p, `${p} is a hair article`).not.toMatch(/hair/);
      expect(p).not.toMatch(/^\/sims-4-male-sims?-download\/$/);
      expect(p).toMatch(/^\/[a-z0-9-]+\/$/);
    }
  });
});

describe('E443 seasonal set', () => {
  it('is the ten December pages, each seasonal by path, none in a randomized arm', () => {
    expect(seasonal.length).toBe(10);
    const arms = new Set([...E429_PAIRS.flat(), ...E444_PAIRS.flat(), ...Array.from(e412Arms())]);
    for (const p of seasonal) {
      expect(p).toMatch(/christmas|winter|holiday|new-year/);
      expect(p).toMatch(/^\/[a-z0-9-]+\/$/);
      expect(arms.has(p), `${p} is also a randomized arm`).toBe(false);
    }
  });
});

describe('titles', () => {
  it('the three maps never share a key and ALL_TITLE_OVERRIDES is their union', () => {
    const union = new Set([...treated, ...seasonal, ...cohort2]);
    expect(union.size).toBe(treated.length + seasonal.length + cohort2.length);
    expect(new Set(Object.keys(ALL_TITLE_OVERRIDES))).toEqual(union);
  });

  it('are hand-written: 30–65 chars, head term first, no brand suffix, not the slug', () => {
    for (const [path, o] of Object.entries(ALL_TITLE_OVERRIDES)) {
      expect(o.title.length, `${path}: ${o.title}`).toBeGreaterThanOrEqual(30);
      expect(o.title.length, `${path}: ${o.title}`).toBeLessThanOrEqual(65);
      expect(o.title).not.toMatch(/Must Have Mods|MustHaveMods/);
      expect(o.title).not.toMatch(/&amp;|&lt;|&gt;/);
      expect(o.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')).not.toBe(path.replace(/\//g, ''));
      expect(o.from.length).toBeGreaterThanOrEqual(12);
      expect(o.title).not.toBe(o.from);
    }
  });
});

describe('applyGuideTitleOverride', () => {
  const page = (title: string) =>
    `<!doctype html><html><head><title>${title}</title>` +
    `<meta property="og:title" content="${title}">` +
    `<meta name="description" content="desc"></head>` +
    `<body><svg><title>Expand</title></svg></body></html>`;

  it('rewrites only the head <title> of a treated path, leaving og:title and the body alone', () => {
    const live = '32+ Best Sims 4 Hats CC To Elevate Your Sim’s Wardrobe';
    const out = applyGuideTitleOverride('/sims-4-hats-cc/', page(live));
    expect(out).toContain(`<title>${GUIDE_TITLE_OVERRIDES['/sims-4-hats-cc/'].title}</title>`);
    expect(out).toContain(`<meta property="og:title" content="${live}">`);
    expect(out).toContain('<svg><title>Expand</title></svg>');
    expect(out).toContain('<meta name="description" content="desc">');
    expect(out.match(/<title>/g)?.length).toBe(2);
  });

  it('applies a seasonal (E443) and a cohort-2 (E444) override the same way', () => {
    const tree = applyGuideTitleOverride(
      '/sims-4-christmas-tree-cc/',
      page('Festive Sims 4 Christmas Tree CC Finds')
    );
    expect(tree).toContain(
      `<title>${SEASONAL_TITLE_OVERRIDES['/sims-4-christmas-tree-cc/'].title}</title>`
    );
    const smapi = applyGuideTitleOverride(
      '/how-to-use-smapi-in-stardew-valley/',
      page('How to Use SMAPI in Stardew Valley: Step-by-Step Mod Setup Guide for Beginners - Must Have Mods')
    );
    expect(smapi).toContain(
      `<title>${COHORT2_TITLE_OVERRIDES['/how-to-use-smapi-in-stardew-valley/'].title}</title>`
    );
    expect(smapi).toContain('<meta property="og:title" content="How to Use SMAPI');
  });

  it('accepts the pathname without a trailing slash', () => {
    const out = applyGuideTitleOverride('/sims-4-hats-cc', page('Best Sims 4 Hats CC x'));
    expect(out).toContain(GUIDE_TITLE_OVERRIDES['/sims-4-hats-cc/'].title);
  });

  it('is a byte-for-byte no-op for control and unknown paths', () => {
    const html = page('Best Sims 4 Hats CC x');
    for (const p of [...E429_CONTROL, ...E444_CONTROL, '/sims-4-hair-cc/', '/', '/blog/']) {
      expect(applyGuideTitleOverride(p, html)).toBe(html);
    }
  });

  it('retires itself once the live title no longer contains `from`', () => {
    const html = page('Hats for Sims, rewritten by the writer');
    expect(applyGuideTitleOverride('/sims-4-hats-cc/', html)).toBe(html);
  });

  it('is a no-op on HTML without a head', () => {
    expect(applyGuideTitleOverride('/sims-4-hats-cc/', 'Best Sims 4 Hats CC')).toBe('Best Sims 4 Hats CC');
  });

  it('escapes HTML in the replacement title', () => {
    const html = page('Best Sims 4 Hats CC');
    const out = applyGuideTitleOverride('/sims-4-hats-cc/', html);
    expect(out).not.toMatch(/<title>[^<]*[<>][^<]*<\/title>/);
  });
});

describe('middleware wiring', () => {
  it('calls applyGuideTitleOverride on proxied WordPress HTML', () => {
    const src = stripComments(readFileSync(join(process.cwd(), 'middleware.ts'), 'utf8'));
    expect(src).toMatch(/import \{ applyGuideTitleOverride \} from '@\/lib\/seo\/guideTitleOverrides'/);
    expect(src).toMatch(/rewritten = applyGuideTitleOverride\(pathname, rewritten\)/);
  });

  it('keeps lib/seo/guideTitleOverrides.ts Edge-safe (no node imports)', () => {
    const src = stripComments(
      readFileSync(join(process.cwd(), 'lib/seo/guideTitleOverrides.ts'), 'utf8')
    );
    expect(src).not.toMatch(/from ['"]node:|require\(/);
    expect(src).not.toMatch(/\bimport\b/);
  });
});
