/**
 * The `sweater` theme, derived from the mod TITLE only.
 *
 * Why this file exists (Rowan, 2026-12-07, E480)
 * ----------------------------------------------
 * `/games/sims-4/sweaters-cc/` is the December browse page for sweaters:
 * knit sweaters, turtleneck and cowl-neck sweaters, sweater vests, Christmas
 * sweaters and the sweater-and-skirt sets. One legacy guide already pulls the
 * traffic and no catalog page answers the browse intent: GA4 landing sessions
 * on /sims-4-sweater-cc/ were 690 over 11-09 → 12-06 2026 (Pinterest 652,
 * organic search 19, direct 17); GSC 11-07 → 12-04 shows "sims 4 sweater cc"
 * and "sweater sims 4 cc" at positions 28–31 with the guide as the only
 * landing. `sweater` was a contentType keyword only (it maps to `tops`), so
 * the pieces sat under tops (69), full-body (21), dresses (7), holidays (7),
 * bottoms (2) and single decor / pet-clothing / pet-accessories / workout /
 * NULL rows. E471 measured and rejected `sweater` for the outerwear page
 * (111 hits, "a candidate for its own page, not this one"); this is that page.
 *
 * There was no `sweater` theme before this file, so nothing to strip: it is
 * title-only from its first row — the outerwear / pajamas / piercing wiring.
 * The theme is NOT in `FACET_VALUES.themes`, so the AI facet extractor cannot
 * emit it; the ingest detector tags it from the title; this is the only writer.
 *
 * Candidate words measured against the whole catalog (18,078 rows) on
 * 2026-12-07, whole-word title hits, every one of the 111 `sweater` hits read.
 * Rejected words are listed so nobody re-proposes them without new numbers:
 *   ACCEPTED
 *   - 'sweater(s)'   111 (110 SFW Sims 4) — "Back To Basic Sweater" (925 dl),
 *                   "Addison Sweater" (479), "Ivy Sweater and Nali Skirt"
 *                   (307), knit, oversized, cropped, turtleneck, cowl-neck,
 *                   Fair Isle, argyle, half-zip and crochet sweaters, sweater
 *                   vests, toddler / kids / male sweaters, the Christmas and
 *                   Santa sweaters (also on christmas-cc) and the "Sweater
 *                   Weather" / "Sweater Season" collections. Sets that include
 *                   a sweater ("Style Jeans and Knit Sweater", "Short Down
 *                   Jacket with Sweater", "3 Shirt Dress with Sweater") are
 *                   kept: the sweater is in the download. Two pet rows stay on
 *                   the same reasoning ("Sims 4 Wool Sweaters for Dogs" 2 dl,
 *                   "Knit Sweater with Plaid Shorts and Collar" 1 dl): a pet
 *                   sweater is a sweater. "Rina Belted Overall Dress with
 *                   Sweater" is typed `decor` — off-type rows surface in every
 *                   theme ADD list; the type is a separate fix. One row is
 *                   NSFW ("Distressed Denim Jacket with Sweater") and carries
 *                   the tag but never reaches the SFW-filtered page.
 *   VETOED PHRASE (removed from the title before the test, so a second
 *   sweater word in the same title would still count):
 *   - 'sweater dress(es)' 10 — "Sweater Dress with Shirt" (15 dl), "Knit
 *                   Sweater Dress", "Female Xmas Sweater Dress", "CHLOE -
 *                   SWEATER DRESS", "Oversized Boyfriend Sweater Dress",
 *                   "Cropped Turtleneck Sweater Dress", "Double Crosser",
 *                   "Glenda Turtleneck", "Frost" and "Turtleneck Sweater
 *                   Dress": a dress knitted like a sweater, worn as a dress —
 *                   the same class as E471's 'coat dress'. They stay on
 *                   dresses-cc. NULL beats a guess.
 *   REJECTED
 *   - 'turtleneck' 21: 11 also say sweater and are in on that word; the other
 *     10 are fitted or thin tops and necklines, not sweaters — "Sleeveless
 *     Turtleneck Top", "Base Layer Turtleneck 3D Conversion", "Turtleneck And
 *     Suit", "Toddler Plaid Pinafore Turtleneck Dress", "Turtleneck and
 *     Bustier Tweed Dress", "Snow Jacket with Turtleneck". "Turtleneck
 *     Knitwear" (2 dl) is the one real knit lost.
 *   - 'knit(s)' 37: "Summer Knit Collection" (3,151 dl) is dresses; "Knit
 *     Halter Dress", "Knit Swimwear and Hat Set", "Knit Leg Warmers", "Soft
 *     Knit Slip Outfit"; the 7 knit sweaters are in on sweater.
 *   - 'knitted' 10: scarf, overknee socks, gloves, 3 blankets, earmuffs; the
 *     one knitted sweater is in on sweater. 'knitwear' 1 (see turtleneck).
 *   - 'hoodie(s)' 25 and 'sweatshirt(s)' 7: fleece, not knitwear — "Hoodie
 *     and Sweat Pants" (174 dl) is typed workout, "Nike Sweatshirt and
 *     Shorts" (216 dl) is bottoms, 2 pet-clothing rows, a preset. tops-cc
 *     names hoodies already.
 *   - 'cardigan(s)' 61: the third shelf of jackets-coats-cc (E471) — tagging
 *     them here would make the two pages share 61 cards. The one row that
 *     says both ("Sweater Cardigan Shirt Half Skirt Set") is on both pages.
 *   - 'jumper(s)' 2: a US jumper is a pinafore dress ("80’s Things: Striped
 *     Jumper", "Autumn Jumper") — ambiguous, and 2 rows.
 *   - 'crewneck' 2 (1 says sweater; the other is "VIP Crewneck Full Onesie
 *     …"), 'cable' 3 (2 say sweater; "Polo Cable Knit Flap Pleated Skirt"),
 *     'wool' 12 (cap, scarf, socks, coat, dyes, "Wool – Nest Collection"
 *     furniture; the 2 wool sweaters are in on sweater).
 *   - 'pullover', 'ugly sweater': 0 whole-word hits. 'christmas sweater' 4:
 *     all in on sweater.
 *
 * Imported by `lib/services/contentTypeDetector.ts` (ingest),
 * `scripts/retag-sweater-theme.ts`, and
 * `__tests__/unit/sweater-theme-rules.test.ts` — the test imports these
 * constants rather than restating them.
 */

export const SWEATER_THEME = 'sweater' as const;

/** Whole-word title evidence. */
export const SWEATER_TITLE_PATTERN = /\bsweaters?\b/i;

/**
 * Phrases that name a dress, not a sweater. Removed from the title before the
 * pattern runs, so a second sweater word in the same title still counts.
 */
export const SWEATER_VETO_PHRASES: readonly RegExp[] = [/\bsweater dress(?:es)?\b/gi];

export function isSweaterTitle(title: string | null | undefined): boolean {
  if (!title) return false;
  let t = title;
  for (const veto of SWEATER_VETO_PHRASES) t = t.replace(veto, ' ');
  return SWEATER_TITLE_PATTERN.test(t);
}

/**
 * Return `themes` with the sweater element set iff the title supports it.
 * Every other theme on the row is preserved verbatim and in order.
 */
export function applySweaterTheme(themes: readonly string[], title: string | null | undefined): string[] {
  const without = themes.filter((t) => t !== SWEATER_THEME);
  return isSweaterTitle(title) ? [...without, SWEATER_THEME] : without;
}
