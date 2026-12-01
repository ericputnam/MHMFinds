import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { WINTER_THEME, applyWinterTheme, isWinterTitle } from '@/lib/winterThemeRules';
import { detectRoomThemes } from '@/lib/services/contentTypeDetector';
import { SIMS4_COLLECTIONS } from '@/lib/collections';

// Fixtures are real production titles from the 2026-12-01 audit (E448) of the
// `winter` theme (278 rows, 20.9% title-supported before the repair) and of
// every whole-word winter candidate across 17,687 rows.

describe('isWinterTitle — accepted words (counts in lib/winterThemeRules.ts)', () => {
  it.each([
    'Men’s Winter Clothing Collection', // 3,372 dl, card #1
    'Winter Log Mansion',
    'Falling Snow – Animated Winter Loading Screen',
    'Snow But Better',
    'Snowy Dreams Set',
    'Christmas Snowflake Nails',
    'Chanel Ski Collection',
    'Ski Cabins',
    'The North Face Puffer Jacket',
    'Moncler Off-White Puffer Jackets',
    'Coat Collection – Long Parka P242',
    'Teddy Bear Earmuffs',
    'Ushanka Hat Set',
    'Moncler X Dingyun Zhang Down Jacket', // found in the first dry run's STRIP list
    'Sims 4 Half Ski Mask Winter CC', // vetoed phrase, but 'winter' still counts
  ])('accepts %s', (title) => {
    expect(isWinterTitle(title)).toBe(true);
  });
});

describe('isWinterTitle — rows the description/keyword pass got wrong', () => {
  // Tagged winter before 12-01; none of them says so in the title.
  it.each([
    'Teen Lifestyle Gamepack Mod', // was card #2
    'Luxe TV Bed Set', // was card #3
    'Bed Cuddle', // was card #4
  ])('rejects %s', (title) => {
    expect(isWinterTitle(title)).toBe(false);
  });

  // Vetoed phrases and rejected-candidate words, each with the real title that justified it.
  it.each([
    'Snow White Dress',
    'Snowy Escape only Asian Inspired Starter Build',
    'Magnolia C Ski Mask',
    'Snowflake Hospital Center',
    'Snow Fairy Lip Gloss HQ',
    'Winter Berry Skin',
    'Wintermelon Milk Tea Reshade Preset', // no word end
    'Sunny Skies', // \bski\b does not match 'skies'
    'Fall Beanie',
    'Trench Coat',
    'Back To Basic Sweater',
    'Fall Scarf Female',
    'Cozy Oak Collection',
    'Ice Coffee Set',
    'New Year Party Dress',
    '',
  ])('rejects %s', (title) => {
    expect(isWinterTitle(title)).toBe(false);
  });

  it('rejects null/undefined', () => {
    expect(isWinterTitle(null)).toBe(false);
    expect(isWinterTitle(undefined)).toBe(false);
  });

  it('the veto regex is global, so repeated calls do not carry lastIndex state', () => {
    for (let i = 0; i < 3; i++) {
      expect(isWinterTitle('Snow White Dress')).toBe(false);
      expect(isWinterTitle('Winter Scarf')).toBe(true);
    }
  });
});

describe('applyWinterTheme', () => {
  it('adds the theme once and preserves the others in order', () => {
    expect(applyWinterTheme(['christmas', 'cozy'], 'Winter SZN Christmas Set')).toEqual(['christmas', 'cozy', WINTER_THEME]);
    expect(applyWinterTheme([WINTER_THEME], 'Winter Scarf')).toEqual([WINTER_THEME]);
  });
  it('strips the theme when the title does not support it', () => {
    expect(applyWinterTheme(['cozy', WINTER_THEME, 'modern'], 'Bed Cuddle')).toEqual(['cozy', 'modern']);
  });
});

describe('winter is title-only at every writer', () => {
  it('the ingest detector tags it from the title', () => {
    expect(detectRoomThemes('Winter Lodge')).toContain(WINTER_THEME);
    expect(detectRoomThemes('Kids Snow Boots')).toContain(WINTER_THEME);
  });
  it('the ingest detector never tags it from a shared blog-post description', () => {
    const desc = 'The best Sims 4 winter CC: cozy snow outfits and cold-weather clothes for your sims.';
    expect(detectRoomThemes('Bed Cuddle', desc)).not.toContain(WINTER_THEME);
  });

  // `winter` IS in FACET_VALUES.themes, so the guard is the halloween/christmas
  // one: no keyword maps to it, the keyword pass uses the shared title rule, and
  // an AI-only winter is filtered at the merge.
  const src = readFileSync(join(process.cwd(), 'lib/services/aiFacetExtractor.ts'), 'utf8')
    // strip comments: they quote the removed keywords on purpose
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

  it('the facet extractor maps no keyword to the winter theme', () => {
    expect(src).not.toMatch(/:\s*'winter'/);
  });
  it('the facet extractor uses the shared title rule and filters AI-only winter tags', () => {
    expect(src).toMatch(/isWinterTitle\(title\)/);
    expect(src).toMatch(/t !== WINTER_THEME \|\| keywordFacets\.themes\.includes\(WINTER_THEME\)/);
  });

  it('/games/sims-4/winter-cc/ filters on exactly this theme', () => {
    const c = SIMS4_COLLECTIONS.find((x) => x.slug === 'winter-cc');
    expect(c?.filter).toEqual({ themesAny: [WINTER_THEME] });
    // autonomy.md Tier 0: a collection page must have >= 20 mods.
    expect(c?.expectedCount).toBeGreaterThanOrEqual(20);
  });
});
