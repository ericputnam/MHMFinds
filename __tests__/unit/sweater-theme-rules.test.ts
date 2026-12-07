import { describe, it, expect } from 'vitest';
import { SWEATER_THEME, applySweaterTheme, isSweaterTitle } from '@/lib/sweaterThemeRules';
import { detectRoomThemes, getSupportedRoomThemes } from '@/lib/services/contentTypeDetector';
import { FACET_VALUES } from '@/lib/services/aiFacetExtractor';
import { SIMS4_COLLECTIONS } from '@/lib/collections';

// Fixtures are real production titles from the 2026-12-07 audit (E480) of
// every whole-word `sweater` candidate across 18,078 rows (111 hits, all read),
// plus the rejected-candidate words measured in lib/sweaterThemeRules.ts.

describe('isSweaterTitle — accepted word (counts in lib/sweaterThemeRules.ts)', () => {
  it.each([
    'Back To Basic Sweater', // 925 dl, card #1
    'Addison Sweater',
    'Ivy Sweater and Nali Skirt', // a set that includes a sweater
    'Style Jeans and Knit Sweater',
    'Geek Goth Sweater Boys',
    'Oversized Knit Sweater',
    'Leopard Plush Turtleneck Sweater and Mini Skirt',
    'Sweater Vest w Shirt Alpha cc',
    'Sweater Season Male Collection',
    'Sims 4 Kids CC Utility Sweater',
    'Mock Turtleneck Vest Sweater',
    'Santa Sweaters',
    'Family Christmas Sweater',
    'Sims 4 Fall Sweaters',
    'Pumpkin Spice Cowlneck Sweater',
    'Short Down Jacket with Sweater', // also outerwear
    'Kalsie Sleepwear Sweater CC', // also pajamas
    '3 Shirt Dress with Sweater', // a dress AND a sweater — not the vetoed 'sweater dress'
    'Sweater Denim Overall Dress 02',
    'Rina Belted Overall Dress with Sweater',
    'Sims 4 Wool Sweaters for Dogs', // a pet sweater is a sweater
    'Migraine Awareness – New Sweaters',
  ])('accepts %s', (title) => {
    expect(isSweaterTitle(title)).toBe(true);
  });
});

describe('isSweaterTitle — vetoed phrase and rejected-candidate words, each with the real title that justified it', () => {
  it.each([
    'Sweater Dress with Shirt', // 'sweater dress' — a dress knitted like a sweater
    'Knit Sweater Dress',
    'Female Xmas Sweater Dress',
    'CHLOE - SWEATER DRESS',
    'Cropped Turtleneck Sweater Dress',
    'Sleeveless Turtleneck Top', // bare 'turtleneck'
    'Base Layer Turtleneck 3D Conversion',
    'Turtleneck And Suit',
    'Summer Knit Collection', // 'knit'
    'Knit Halter Dress',
    'Knit Leg Warmers',
    'Knitted Scarf', // 'knitted'
    'Scandinavian Christmas Knitted Blanket',
    'Male Hoodie with Shirt', // 'hoodie'
    'Hoodie and Sweat Pants',
    'Nike Sweatshirt and Shorts', // 'sweatshirt'
    'Knitted Cardigan', // 'cardigan' — jackets-coats-cc owns it
    'Loose Cardigan',
    '80’s Things: Striped Jumper', // 'jumper'
    'Polo Cable Knit Flap Pleated Skirt', // 'cable'
    'Mahe Wool Cap and Gloves', // 'wool'
    'Teen Space',
    '',
  ])('rejects %s', (title) => {
    expect(isSweaterTitle(title)).toBe(false);
  });

  it('rejects null/undefined', () => {
    expect(isSweaterTitle(null)).toBe(false);
    expect(isSweaterTitle(undefined)).toBe(false);
  });

  it('is whole-word: no substring matches', () => {
    expect(isSweaterTitle('SeoulSoul Hoodie & Sweatpants Set')).toBe(false); // sweatpants are not a sweater
    expect(isSweaterTitle('Sweaterless Vest')).toBe(false);
  });

  it('a vetoed phrase does not hide a second sweater word in the same title', () => {
    expect(isSweaterTitle('Sweater Dress and Matching Sweater')).toBe(true);
  });
});

describe('applySweaterTheme', () => {
  it('adds the theme once and preserves the others in order', () => {
    expect(applySweaterTheme(['winter', 'cozy'], 'Reina Winter Sweater')).toEqual(['winter', 'cozy', SWEATER_THEME]);
    expect(applySweaterTheme([SWEATER_THEME], 'Addison Sweater')).toEqual([SWEATER_THEME]);
  });
  it('strips the theme when the title does not support it', () => {
    expect(applySweaterTheme(['cozy', SWEATER_THEME, 'modern'], 'Teen Space')).toEqual(['cozy', 'modern']);
  });
});

describe('sweater is title-only at every writer', () => {
  it('the ingest detector tags it from the title', () => {
    expect(detectRoomThemes('Addison Sweater')).toContain(SWEATER_THEME);
    expect(detectRoomThemes('Oversized Knit Sweater')).toContain(SWEATER_THEME);
  });
  it('the ingest detector never tags it from a shared blog-post description', () => {
    const desc = 'The best Sims 4 sweater CC: oversized knit sweaters, turtlenecks and Christmas sweaters for your sims.';
    expect(detectRoomThemes('Teen Space', desc)).not.toContain(SWEATER_THEME);
  });
  it('the detector lists it as a supported theme', () => {
    expect(getSupportedRoomThemes()).toContain(SWEATER_THEME);
  });
  it('the AI facet extractor cannot emit it (not in FACET_VALUES.themes)', () => {
    expect((FACET_VALUES.themes as readonly string[]).includes(SWEATER_THEME)).toBe(false);
  });

  it('/games/sims-4/sweaters-cc/ filters on exactly this theme', () => {
    const c = SIMS4_COLLECTIONS.find((x) => x.slug === 'sweaters-cc');
    expect(c?.filter).toEqual({ themesAny: [SWEATER_THEME] });
    // autonomy.md Tier 0: a collection page must have >= 20 mods.
    expect(c?.expectedCount).toBeGreaterThanOrEqual(20);
  });
});
