import { describe, it, expect } from 'vitest';
import { OUTERWEAR_THEME, applyOuterwearTheme, isOuterwearTitle } from '@/lib/outerwearThemeRules';
import { detectRoomThemes, getSupportedRoomThemes } from '@/lib/services/contentTypeDetector';
import { FACET_VALUES } from '@/lib/services/aiFacetExtractor';
import { SIMS4_COLLECTIONS } from '@/lib/collections';

// Fixtures are real production titles from the 2026-12-05 audit (E471) of
// every whole-word jacket / coat / cardigan / blazer / puffer candidate across
// 18,072 rows (299 union hits, all read).

describe('isOuterwearTitle — accepted words (counts in lib/outerwearThemeRules.ts)', () => {
  it.each([
    'Short Padded Jacket', // 88 dl, card #1
    'Sims 4 Male Maxis Match Jacket',
    'Belted Cropped Leather Jacket',
    'Classic Bomber Jacket',
    'Riot Society Tees & Jacket', // a set that includes a jacket
    'Chanel Underwear & Jacket & Pants',
    'Adeline-Short Coat',
    'Trench Coat',
    'Trench-Coat with Bodysuit',
    'Fur Coat',
    'Shearling Coat Family Set',
    'Men’s Shirts and Coats',
    'Fur Coat and Dress', // a coat AND a dress — not the vetoed 'coat dress'
    'Coat Top And Dress',
    'Chanel Tweed Jacket and Dress',
    'Knitted Cardigan',
    'Long Dress and Cardigan',
    'Sims 4 Female Blazer',
    'Blazer Jackets',
    'Sims 4 Male CC Puffer Jacket',
    'Chroma Puffer',
    'Coat Collection – Long Parka P242',
    'Vintage Gangster Suit with Overcoat',
    'TS4 Santa’s Long Coat Fashion',
  ])('accepts %s', (title) => {
    expect(isOuterwearTitle(title)).toBe(true);
  });
});

describe('isOuterwearTitle — vetoed phrases and rejected-candidate words, each with the real title that justified it', () => {
  it.each([
    'Latvia Coat Dress', // 'coat dress' — a dress cut like a coat
    'Yeona Coat Dress',
    'Charming Christmas Coat Dress',
    'Blazer Dress', // 'blazer dress'
    'Chanel Tweed Jacket Dress', // 'jacket dress'
    'Shearling Collection II', // bare 'shearling' rejected
    'Male Hoodie with Shirt', // 'hoodie'
    'Hoodie and Sweat Pants',
    'Back To Basic Sweater', // 'sweater'
    'Bulletproof Vest', // 'vest'
    'Sims 4 Horse CC Vest Recolor',
    'Leopard Fur Mirror', // 'fur'
    'Allergic To Fur and More Traits',
    'Cape Cod Furniture CC', // 'cape'
    'Summer Knit Collection', // 'knit'
    'Teen Space',
    '',
  ])('rejects %s', (title) => {
    expect(isOuterwearTitle(title)).toBe(false);
  });

  it('rejects null/undefined', () => {
    expect(isOuterwearTitle(null)).toBe(false);
    expect(isOuterwearTitle(undefined)).toBe(false);
  });

  it('is whole-word: no substring matches', () => {
    expect(isOuterwearTitle('92 Sugarcoated Turtleneck Recolor')).toBe(false); // "Sugarcoated" is not a coat
    expect(isOuterwearTitle('Petticoat Skirt')).toBe(false);
    expect(isOuterwearTitle('Jacketed Cable Clutter')).toBe(false);
  });

  it('a vetoed phrase does not hide a second outerwear word in the same title', () => {
    expect(isOuterwearTitle('Coat Dress and Trench Coat')).toBe(true);
  });
});

describe('applyOuterwearTheme', () => {
  it('adds the theme once and preserves the others in order', () => {
    expect(applyOuterwearTheme(['winter', 'cozy'], 'Sims 4 Male CC Puffer Jacket')).toEqual(['winter', 'cozy', OUTERWEAR_THEME]);
    expect(applyOuterwearTheme([OUTERWEAR_THEME], 'Trench Coat')).toEqual([OUTERWEAR_THEME]);
  });
  it('strips the theme when the title does not support it', () => {
    expect(applyOuterwearTheme(['cozy', OUTERWEAR_THEME, 'modern'], 'Teen Space')).toEqual(['cozy', 'modern']);
  });
});

describe('outerwear is title-only at every writer', () => {
  it('the ingest detector tags it from the title', () => {
    expect(detectRoomThemes('Trench Coat')).toContain(OUTERWEAR_THEME);
    expect(detectRoomThemes('Knitted Cardigan')).toContain(OUTERWEAR_THEME);
  });
  it('the ingest detector never tags it from a shared blog-post description', () => {
    const desc = 'The best Sims 4 jacket CC: leather jackets, trench coats, cardigans and puffer coats for your sims.';
    expect(detectRoomThemes('Teen Space', desc)).not.toContain(OUTERWEAR_THEME);
  });
  it('the detector lists it as a supported theme', () => {
    expect(getSupportedRoomThemes()).toContain(OUTERWEAR_THEME);
  });
  it('the AI facet extractor cannot emit it (not in FACET_VALUES.themes)', () => {
    expect((FACET_VALUES.themes as readonly string[]).includes(OUTERWEAR_THEME)).toBe(false);
  });

  it('/games/sims-4/jackets-coats-cc/ filters on exactly this theme', () => {
    const c = SIMS4_COLLECTIONS.find((x) => x.slug === 'jackets-coats-cc');
    expect(c?.filter).toEqual({ themesAny: [OUTERWEAR_THEME] });
    // autonomy.md Tier 0: a collection page must have >= 20 mods.
    expect(c?.expectedCount).toBeGreaterThanOrEqual(20);
  });
});
