/**
 * The `outerwear` theme, derived from the mod TITLE only.
 *
 * Why this file exists (Rowan, 2026-12-05, E471)
 * ----------------------------------------------
 * `/games/sims-4/jackets-coats-cc/` is the December browse page for jackets,
 * coats, cardigans, blazers and puffers. Four legacy guides already pull the
 * traffic and no catalog page answers the browse intent: GA4 landing sessions
 * 11-07 → 12-04 2026 were /sims-4-leather-jacket-cc/ 466, /sims-4-jacket-cc/
 * 335, /sims-4-cardigan-cc/ 159 and /sims-4-trench-coat-cc/ 114 = 1,074
 * (Pinterest 908, Bing 54, Google 44); Dec 2025 the same guides drew ~1,412.
 * GSC 11-05 → 12-02: "sims 4 cardigan cc" 11 impressions at position 6.7,
 * "sims 4 trench coat cc" 7 at 12.9 (1 click), the jacket family ~30
 * impressions at 5–10, every landing a legacy guide. `jacket`, `coat` and
 * `cardigan` were contentType keywords only (they map to `tops`), so the
 * pieces sat under tops (236), full-body (45), dresses, bottoms and one
 * `furniture` row ("Puffer Jackets").
 *
 * There was no `outerwear` theme before this file, so nothing to strip: it is
 * title-only from its first row — the pajamas / wedding / piercing wiring. The
 * theme is NOT in `FACET_VALUES.themes`, so the AI facet extractor cannot emit
 * it; the ingest detector tags it from the title; this is the only writer.
 *
 * Candidate words measured against the whole catalog (18,072 rows) on
 * 2026-12-05, whole-word title hits, every one of the 299 union hits read.
 * Rejected words are listed so nobody re-proposes them without new numbers:
 *   ACCEPTED
 *   - 'jacket(s)'   152 (151 SFW Sims 4) — "Short Padded Jacket" (88 dl),
 *                   "Sims 4 Male Maxis Match Jacket" (83), leather, biker,
 *                   bomber, denim, varsity, suit and track jackets. Sets that
 *                   include a jacket ("Riot Society Tees & Jacket", "Chanel
 *                   Underwear & Jacket & Pants") are kept: the jacket is in
 *                   the download.
 *   - 'coat(s)'      76 — "Adeline-Short Coat" (32), "Trench Coat" (27), fur,
 *                   shearling, wool, puffer and winter coats. `\bcoats?\b`
 *                   does not match "Sugarcoated" (no word start). No furniture
 *                   row says coat (coat rack / coat of paint: 0 hits).
 *   - 'cardigan(s)'  61 — "Knitted Cardigan", "Loose Cardigan", toddler and
 *                   male cardigans; 4 dress-typed rows are dress + cardigan
 *                   sets ("Long Dress and Cardigan") and stay.
 *   - 'blazer(s)'    10 — "Sims 4 Female Blazer", "Morgana Blazer", "Blazer
 *                   Jackets", "Pumpkin Spice Blazer CC". "Blazer Dress" is
 *                   vetoed below.
 *   - 'puffer(s)'    12 — 12/12 puffer jackets and coats ("Puffer Set",
 *                   "Chroma Puffer", "Puffer With Mini Dress" are puffers).
 *                   Also a `winter` word (E448); a puffer is on both pages.
 *   - 'parka(s)'      1 — "Coat Collection – Long Parka P242".
 *   - 'overcoat(s)'   1 — "Vintage Gangster Suit with Overcoat".
 *   VETOED PHRASES (removed from the title before the test, so another
 *   outerwear word in the same title still counts — "Fur Coat and Dress" and
 *   "Chanel Tweed Jacket and Dress" stay in; "Coat Top And Dress" stays in):
 *   - 'coat dress'    3 — "Latvia Coat Dress", "Yeona Coat Dress", "Charming
 *                   Christmas Coat Dress": a dress cut like a coat, worn as a
 *                   dress. NULL beats a guess.
 *   - 'blazer dress'  1 — "Blazer Dress" (7 dl), same class.
 *   - 'jacket dress'  1 — "Chanel Tweed Jacket Dress", same class.
 *   REJECTED
 *   - 'trench' 22 and 'bomber' 5: every hit also says coat / jacket, so the
 *     bare word adds nothing and "trench" alone is a Victorian-ward item.
 *   - 'shearling' 5: 4 of 5 say coat; bare 'shearling' would tag shearling
 *     boots at ingest. "Shearling Collection II" (1 dl) is the one row lost.
 *   - 'hoodie(s)' 25: hoodie + sweatpants sets (171 dl "Hoodie and Sweat
 *     Pants" is typed workout), kids' tees, 2 pet-clothing rows, a preset.
 *     Knitwear, not outerwear; tops-cc names hoodies already.
 *   - 'sweater(s)' 111 ("Back To Basic Sweater" 911 dl): knitwear with
 *     711 legacy landings/28d of its own (/sims-4-sweater-cc/) — a candidate
 *     for its own page, not this one.
 *   - 'vest(s)' 20: suit vests, "Bulletproof Vest", "Sims 4 Horse CC Vest
 *     Recolor", "Sims 4 Pet Travel Vest".
 *   - 'fur' 28: "Leopard Fur Mirror", "Zaya Fur High Heels", "Allergic To
 *     Fur and More Traits"; every fur coat / fur jacket is in on its noun.
 *   - 'cape(s)' 2: "Cape Cod Furniture CC". 'poncho' 0 ("Pancho Jacket" is
 *     in on jacket). 'knit' 46: "Summer Knit Collection" (3,104 dl) is dresses.
 *   - 'peacoat', 'pea coat', 'windbreaker', 'anorak', 'raincoat', 'outerwear':
 *     0 whole-word hits.
 *
 * Imported by `lib/services/contentTypeDetector.ts` (ingest),
 * `scripts/retag-outerwear-theme.ts`, and
 * `__tests__/unit/outerwear-theme-rules.test.ts` — the test imports these
 * constants rather than restating them.
 */

export const OUTERWEAR_THEME = 'outerwear' as const;

/** Whole-word title evidence. One entry per word; plurals spelled out where they occur. */
export const OUTERWEAR_TITLE_PATTERN = /\b(?:jackets?|coats?|cardigans?|blazers?|puffers?|parkas?|overcoats?)\b/i;

/**
 * Phrases that name a dress, not outerwear. Removed from the title before the
 * pattern runs, so a second outerwear word in the same title still counts.
 */
export const OUTERWEAR_VETO_PHRASES: readonly RegExp[] = [/\bcoat dress(?:es)?\b/gi, /\bblazer dress(?:es)?\b/gi, /\bjacket dress(?:es)?\b/gi];

export function isOuterwearTitle(title: string | null | undefined): boolean {
  if (!title) return false;
  let t = title;
  for (const veto of OUTERWEAR_VETO_PHRASES) t = t.replace(veto, ' ');
  return OUTERWEAR_TITLE_PATTERN.test(t);
}

/**
 * Return `themes` with the outerwear element set iff the title supports it.
 * Every other theme on the row is preserved verbatim and in order.
 */
export function applyOuterwearTheme(themes: readonly string[], title: string | null | undefined): string[] {
  const without = themes.filter((t) => t !== OUTERWEAR_THEME);
  return isOuterwearTitle(title) ? [...without, OUTERWEAR_THEME] : without;
}
