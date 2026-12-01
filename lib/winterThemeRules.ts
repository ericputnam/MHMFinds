/**
 * The `winter` theme, derived from the mod TITLE only.
 *
 * Why this file exists (Rowan, 2026-12-01, E448)
 * ----------------------------------------------
 * `/games/sims-4/winter-cc/` is the December browse page for winter clothes,
 * snow boots, puffers, earmuffs, snowy loading screens and winter lots. The
 * legacy guides already pull the traffic: GA4 landing sessions
 * /sims-4-winter-clothes-cc/ 1,649 (Dec 2025) and 1,076 (11-03 → 11-30 2026:
 * Pinterest 892, Bing 89), /sims-4-winter-loading-screens/ 160 / 196.
 *
 * Before this file the theme was the same class of pollution as `christmas`
 * (E307) and `halloween` (#156), only worse: 278 rows, 58 title-supported
 * (20.9%). `THEME_KEYWORDS` in `aiFacetExtractor.ts` mapped 'winter', 'snow'
 * and 'cold' to it as substrings of title + description, and a blog post's
 * description is shared by every mod scraped from it — so "Teen Lifestyle
 * Gamepack Mod", "Luxe TV Bed Set" and "Bed Cuddle" were cards #2–#4, and
 * 'snow' matched "Snow White Dress". Fixed at the source: the extractor no
 * longer maps any keyword to `winter`, applies `isWinterTitle()` in its
 * keyword pass and drops an AI-only `winter` at the merge (the halloween /
 * christmas wiring, because `winter` is in FACET_VALUES.themes). The ingest
 * detector tags it from the title too.
 *
 * Candidate words measured against the whole catalog (17,687 rows) on
 * 2026-12-01, whole-word title hits, every hit read. Rejected words are listed
 * so nobody re-proposes them without new numbers:
 *   ACCEPTED
 *   - 'winter'      111 — "Men’s Winter Clothing Collection" (3,372 dl),
 *                   winter boots, coats, scarves, loading screens, CAS
 *                   backgrounds, lots ("Winter Log Mansion"). "Wintermelon
 *                   Milk Tea Reshade Preset" does not match (no word end).
 *   - 'snow' / 'snowy' / 'snowflake(s)' / 'snowman' 35 — snow boots, "Snow
 *                   Jumpsuit", "Snowy Dreams Set", "Snow But Better" (a snow
 *                   mod), snowy loading screens. Vetoed phrases below.
 *   - 'ski'          8 — ski suits, "Chanel Ski Collection", "Ski Cabins",
 *                   "Snowtopia: Ski Resort Tycoon". `\bski\b` does not match
 *                   "Skies" ("Sunny Skies", "Clear Skies"). 'ski mask' vetoed.
 *   - 'puffer'      12 — puffer jackets and coats. 12/12 cold-weather wear.
 *   - 'parka'        1 — "Coat Collection – Long Parka P242".
 *   - 'earmuff(s)'  10 — 10/10 earmuffs (one is typed `workout`; the theme
 *                   is still right).
 *   - 'ushanka'      1 — "Ushanka Hat Set" (93 dl).
 *   - 'down jacket'  4 — "Moncler X Dingyun Zhang Down Jacket" (52 dl), two
 *                   "Down Jacket" rows, "Short Down Jacket with Sweater":
 *                   found in the first dry run's STRIP list (a down jacket is
 *                   a puffer by another name).
 *   VETOED PHRASES (removed from the title before the test, so another
 *   winter word in the same title still counts — "Sims 4 Half Ski Mask
 *   Winter CC" stays in on 'winter'):
 *   - 'snow white'    2 — "Snow White Dress", "Sims 4 Snow White Dress".
 *   - 'snowy escape'  3 — the expansion pack's name ("Snowy Escape only Asian
 *                   Inspired Starter Build", "… Male Sweater Recolor"); Mt.
 *                   Komorebi builds are mostly not winter.
 *   - 'ski mask'      2 — a balaclava is streetwear ("Magnolia C Ski Mask").
 *   - 'snowflake hospital' 1 — "Snowflake Hospital Center" is a hospital lot.
 *   - 'snow fairy'    1 — "Snow Fairy Lip Gloss HQ", a lip gloss name.
 *   - 'winter berry'  1 — "Winter Berry Skin", a skin-tone name (was in the
 *                   first dry run's ADD list at 9 dl; read and vetoed).
 *   REJECTED
 *   - 'sweater' 110: "Back To Basic Sweater", "Geek Goth Sweater Boys", "Fall
 *     Sweaters", "Santa Sweaters" — fall and all-year knitwear; 12 of 110 were
 *     tagged winter. Christmas sweaters are already on christmas-cc.
 *   - 'coat' 76: "Trench Coat", "Spring Soon Strap Long Coat".
 *   - 'scarf' 41: "Fall Scarf Female", "“Anaya” & “Brianca” Hairstyles + Scarf".
 *   - 'beanie' 13: "Fall Beanie", "Devil Beanie", "Sailor Beanie".
 *   - 'cozy' 147 / 'cosy' 1: "Cozy Oak Collection", "Cozy Cushion Sofa" — any
 *     season. 6 of 147 were tagged winter.
 *   - 'fur' 28, 'knit' 37 ("Summer Knit Collection"), 'turtleneck' 21,
 *     'cabin' 26 ("The Autumn Cabin"), 'fireplace' 31: not seasonal words.
 *   - 'frost' 2 / 'frosty' 4: "Frosty Set" is a makeup look; "Frost Sweater
 *     Dress" and "Frosty Pines Cabin" ×2 probably winter but 3 rows is not
 *     worth an ambiguous rule. NULL beats a guess.
 *   - 'ice' 8 / 'icy' 2: "Ice Coffee Set", "Ice Cream Shop", "Icy Ponytail".
 *   - 'cold' (was keyword-mapped): 'cold' in a description is weather
 *     small-talk, not a theme.
 *   - 'new year' 23 / 'nye' 3: a holiday — holidays-cc.
 *   - 'christmas', 'winterfest', 'santa': christmas-cc. "Father Winter As Santa"
 *     is on both, because it says winter.
 *   - 'mitten(s)', 'sled', 'igloo', 'blizzard', 'snowboard', 'skiing',
 *     'arctic', 'polar', 'ugly sweater', 'apres': 0 hits.
 *
 * Imported by `lib/services/aiFacetExtractor.ts`, `lib/services/contentTypeDetector.ts`
 * (ingest), `scripts/retag-winter-theme.ts`, and
 * `__tests__/unit/winter-theme-rules.test.ts` — the test imports these
 * constants rather than restating them.
 */

export const WINTER_THEME = 'winter' as const;

/** Whole-word title evidence. One entry per word; plurals spelled out where they occur. */
export const WINTER_TITLE_PATTERN =
  /\b(?:winter|snow(?:y|flakes?|man)?|ski|puffers?|parkas?|earmuffs?|ushanka|down jackets?)\b/i;

/** Phrases removed from the title before the test (see the comment above). */
export const WINTER_TITLE_VETO =
  /\b(?:snow white|snowy escape|ski[- ]?masks?|snowflake hospital|snow fairy|winter ?berry)\b/gi;

export function isWinterTitle(title: string | null | undefined): boolean {
  if (!title) return false;
  return WINTER_TITLE_PATTERN.test(title.replace(WINTER_TITLE_VETO, ' '));
}

/**
 * Return `themes` with the winter element set iff the title supports it.
 * Every other theme on the row is preserved verbatim and in order.
 */
export function applyWinterTheme(themes: readonly string[], title: string | null | undefined): string[] {
  const without = themes.filter((t) => t !== WINTER_THEME);
  return isWinterTitle(title) ? [...without, WINTER_THEME] : without;
}
