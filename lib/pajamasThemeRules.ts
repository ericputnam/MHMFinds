/**
 * The `pajamas` theme, derived from the mod TITLE only.
 *
 * Why this file exists (Rowan, 2026-12-03, E459)
 * ----------------------------------------------
 * `/games/sims-4/pajamas-cc/` is the December browse page for pajama sets,
 * nightgowns, sleepwear and loungewear. The legacy guide already pulls the
 * traffic and it is December-shaped: GA4 landing sessions on
 * /sims-4-pajamas-cc/ were 1,640 in Dec 2025 and 1,054 over 11-05 → 12-02
 * 2026 (Pinterest 881, Bing 125, Google 11, Yahoo 8). No catalog page
 * answered the browse intent: `pajamas` / `sleepwear` were contentType
 * keywords only (they map to `full-body`), so the sets were spread across
 * full-body, tops, bottoms, dresses, holidays and null.
 *
 * There was no `pajamas` theme before this file, so nothing to strip: it is
 * title-only from its first row, the wedding / piercing wiring (the theme is
 * NOT in `FACET_VALUES.themes`, so the AI facet extractor cannot emit it; the
 * ingest detector tags it from the title; this is the only writer).
 *
 * Candidate words measured against the whole catalog (18,028 rows) on
 * 2026-12-03, whole-word title hits, every hit read. Rejected words are listed
 * so nobody re-proposes them without new numbers:
 *   ACCEPTED
 *   - 'pajama(s)' / 'pyjama(s)' / 'pj(s)'  67 (65 SFW Sims 4) — "Romantic
 *                   Pajama Set" (487 dl), "Bow PJs Set" (246), "Family
 *                   Christmas PJs", "Sims 4 Toddler Onesie Pyjamas", "Plaid PJ
 *                   Bottoms CC". 65/65 sleepwear. The 2 NSFW rows are kept
 *                   off the page by the page's own isNSFW filter, not here.
 *   - 'nightgown(s)' / 'night gown' / 'nightdress' / 'night dress' / 'nightie'
 *                    7 — "MEREDITH - SILK NIGHTDRESS", "Vintage Dreams
 *                   Nightgowns", "Granny Nightgown". 7/7 sleepwear.
 *   - 'sleepwear' / 'sleep wear' / 'nightwear'  15 — "Victoria's Secret
 *                   Sleepwear Collection" (2,048 dl, card #1), "Lorela
 *                   Sleepwear Set", "Kokoro Bodysuit Nightwear". 15/15.
 *   - 'loungewear'   8 — "5 Cozy Loungewear", "93 Loungewear Set", "Comfy
 *                   Loungewear CC Set". 8/8 lounge sets worn to bed. The
 *                   single word only: 'lounge set' is NOT accepted ("Sims 4
 *                   CC Lounge set" is furniture, "Mahe Lounge Set" is glasses).
 *   REJECTED
 *   - 'onesie' 13: infant/toddler daywear and holiday costumes ("Thanksgiving
 *     Infant Onesie", "My First Halloween Infant Onesie", "VIP Crewneck Full
 *     Onesie Plus … Dress"). "Sims 4 Toddler Onesie Pyjamas" is in on 'pyjamas'.
 *   - 'robe' 5: "Poisoners Robe", "Graduation Black Robes", "Deco Dragon Robe"
 *     — 3 of 5 are not sleepwear. NULL beats a guess.
 *   - 'slipper(s)' 22: shoes ("Tus & Lus Slippers" 5,010 dl, "Cinderella Glass
 *     Slipper Set", "Wedge Heel Slippers"); shoes-cc already has them.
 *   - 'sleep' / 'sleepy' / 'sleeping' 21: pose packs, "Sleep Bonnet" (a hair
 *     accessory), "No Sleep After Woohoo" (gameplay). "Sleep Tight Kids
 *     Pyjamas Set" is in on 'pyjamas'.
 *   - 'bedtime' 2: a gameplay mod and a pose pack.
 *   - 'lingerie' 7: not sleepwear, and a page it should not share.
 *   - 'cozy' 147, 'sweater' 110, 'gown' 54 (evening gowns), 'boots' 175:
 *     not pajamas.
 *   - 'nightshirt', 'sleep shirt', 'bathrobe', 'dressing gown', 'negligee',
 *     'kigurumi', 'teddy' (as sleepwear): 0 whole-word hits.
 *
 * Imported by `lib/services/contentTypeDetector.ts` (ingest),
 * `scripts/retag-pajamas-theme.ts`, and
 * `__tests__/unit/pajamas-theme-rules.test.ts` — the test imports these
 * constants rather than restating them.
 */

export const PAJAMAS_THEME = 'pajamas' as const;

/** Whole-word title evidence. One entry per word; plurals spelled out where they occur. */
export const PAJAMAS_TITLE_PATTERN =
  /\b(?:pajamas?|pyjamas?|pjs?|night ?gowns?|night ?dress(?:es)?|nighties?|sleep ?wear|nightwear|loungewear)\b/i;

export function isPajamasTitle(title: string | null | undefined): boolean {
  if (!title) return false;
  return PAJAMAS_TITLE_PATTERN.test(title);
}

/**
 * Return `themes` with the pajamas element set iff the title supports it.
 * Every other theme on the row is preserved verbatim and in order.
 */
export function applyPajamasTheme(themes: readonly string[], title: string | null | undefined): string[] {
  const without = themes.filter((t) => t !== PAJAMAS_THEME);
  return isPajamasTitle(title) ? [...without, PAJAMAS_THEME] : without;
}
