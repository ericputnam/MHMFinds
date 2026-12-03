import { describe, it, expect } from 'vitest';
import { PAJAMAS_THEME, applyPajamasTheme, isPajamasTitle } from '@/lib/pajamasThemeRules';
import { detectRoomThemes, getSupportedRoomThemes } from '@/lib/services/contentTypeDetector';
import { FACET_VALUES } from '@/lib/services/aiFacetExtractor';
import { SIMS4_COLLECTIONS } from '@/lib/collections';

// Fixtures are real production titles from the 2026-12-03 audit (E459) of
// every whole-word pajamas / sleepwear candidate across 18,028 rows.

describe('isPajamasTitle — accepted words (counts in lib/pajamasThemeRules.ts)', () => {
  it.each([
    'Victoria’s Secret Sleepwear Collection', // 2,048 dl, card #1
    'Romantic Pajama Set',
    'Bow PJs Set',
    'Family Christmas PJs',
    'Gingerbread PJ Set',
    'Sims 4 Toddler Onesie Pyjamas',
    'Sleep Tight Kids Pyjamas Set',
    'Plaid PJ Bottoms CC',
    'MEREDITH - SILK NIGHTDRESS',
    'Silk nightdress with lace and dots',
    'Vintage Dreams Nightgowns',
    'Granny Nightgown',
    'Lorela Sleepwear Set',
    'Kokoro Bodysuit Nightwear',
    '5 Cozy Loungewear',
    '93 Loungewear Set',
  ])('accepts %s', (title) => {
    expect(isPajamasTitle(title)).toBe(true);
  });
});

describe('isPajamasTitle — rejected-candidate words, each with the real title that justified it', () => {
  it.each([
    'Thanksgiving Infant Onesie', // 'onesie' — daywear / costume
    'My First Halloween Infant Onesie',
    'Poisoners Robe', // 'robe'
    'Graduation Black Robes',
    'Tus & Lus Slippers', // 'slipper' — shoes-cc
    'Cinderella Glass Slipper Set',
    'Sleep Bonnet', // 'sleep' — a hair accessory
    'No Sleep After Woohoo',
    'Sims 4 CC Lounge set', // 'lounge set' is furniture; only 'loungewear' counts
    'Mahe Lounge Set', // glasses
    'Cozy Oak Collection',
    'Back To Basic Sweater',
    'Evening Gown', // 'gown' alone is formalwear; only 'night gown' counts
    'Teen Space',
    '',
  ])('rejects %s', (title) => {
    expect(isPajamasTitle(title)).toBe(false);
  });

  it('rejects null/undefined', () => {
    expect(isPajamasTitle(null)).toBe(false);
    expect(isPajamasTitle(undefined)).toBe(false);
  });

  it('is whole-word: no substring matches', () => {
    expect(isPajamasTitle('Pjotr Hair')).toBe(false);
    expect(isPajamasTitle('Upjs Set')).toBe(false);
  });
});

describe('applyPajamasTheme', () => {
  it('adds the theme once and preserves the others in order', () => {
    expect(applyPajamasTheme(['christmas', 'cozy'], 'Family Christmas PJs')).toEqual(['christmas', 'cozy', PAJAMAS_THEME]);
    expect(applyPajamasTheme([PAJAMAS_THEME], 'Romantic Pajama Set')).toEqual([PAJAMAS_THEME]);
  });
  it('strips the theme when the title does not support it', () => {
    expect(applyPajamasTheme(['cozy', PAJAMAS_THEME, 'modern'], 'Teen Space')).toEqual(['cozy', 'modern']);
  });
});

describe('pajamas is title-only at every writer', () => {
  it('the ingest detector tags it from the title', () => {
    expect(detectRoomThemes('Romantic Pajama Set')).toContain(PAJAMAS_THEME);
    expect(detectRoomThemes('Granny Nightgown')).toContain(PAJAMAS_THEME);
  });
  it('the ingest detector never tags it from a shared blog-post description', () => {
    const desc = 'The best Sims 4 pajamas CC: cozy sleepwear, pyjama sets and nightgowns for your sims.';
    expect(detectRoomThemes('Teen Space', desc)).not.toContain(PAJAMAS_THEME);
  });
  it('the detector lists it as a supported theme', () => {
    expect(getSupportedRoomThemes()).toContain(PAJAMAS_THEME);
  });
  it('the AI facet extractor cannot emit it (not in FACET_VALUES.themes)', () => {
    expect((FACET_VALUES.themes as readonly string[]).includes(PAJAMAS_THEME)).toBe(false);
  });

  it('/games/sims-4/pajamas-cc/ filters on exactly this theme', () => {
    const c = SIMS4_COLLECTIONS.find((x) => x.slug === 'pajamas-cc');
    expect(c?.filter).toEqual({ themesAny: [PAJAMAS_THEME] });
    // autonomy.md Tier 0: a collection page must have >= 20 mods.
    expect(c?.expectedCount).toBeGreaterThanOrEqual(20);
  });
});
