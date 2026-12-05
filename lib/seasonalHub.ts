/**
 * The collection hub that leads the homepage hero strip while its season is
 * on (Sage, E378, 2026-11-09).
 *
 * Why: holiday search demand is sharply seasonal, and the homepage is the
 * best-linked page on the site. In last year's run-up, organic landings on
 * Christmas paths went from 322 (2025-10-26 → 11-08) to 522 (11-09 → 11-22)
 * to 2,101 (11-23 → 12-24). In 2026-10-26 → 11-08 the Christmas hub got 17
 * search+AI landings against 210 on the legacy Christmas articles, and the
 * homepage did not link it at all (it sat in the "Show all" overflow).
 *
 * Windows are inclusive [month, day] pairs in UTC. app/page.tsx is
 * force-dynamic, so the pill changes on the first request of the window.
 * Every slug must exist in SIMS4_COLLECTIONS (home-seasonal-hub.test.ts).
 */
export interface SeasonalWindow {
  slug: string;
  from: [month: number, day: number];
  to: [month: number, day: number];
}

export const SEASONAL_HUBS: SeasonalWindow[] = [
  { slug: 'halloween-cc', from: [10, 1], to: [10, 31] },
  { slug: 'christmas-cc', from: [11, 1], to: [12, 31] },
];

/** The in-season hub slug for `now`, or null outside every window. */
export function seasonalHubSlug(now: Date = new Date()): string | null {
  const key = (now.getUTCMonth() + 1) * 100 + now.getUTCDate();
  for (const w of SEASONAL_HUBS) {
    const from = w.from[0] * 100 + w.from[1];
    const to = w.to[0] * 100 + w.to[1];
    if (key >= from && key <= to) return w.slug;
  }
  return null;
}

/**
 * E469 (Pip, 2026-12-05): the holiday "new to Sims 4" window. Not a hub —
 * it is not in SEASONAL_HUBS — but a date range the guide strip
 * (lib/seo/guideSeasonalStrip.ts) and the homepage row read.
 *
 * Why these dates: in GA4 the organic landings that grew most from Dec 1–14
 * to Dec 15–31 2025 were the pages a new or returning player opens first —
 * /best-sims-4-mods ×1.75, /sims-4-cc-2 ×1.96, /sims-4-pregnancy-mods ×1.9,
 * /sims-4-traits ×1.58, /sims-4-tray-importer ×1.52 — and January 2026 was
 * the year's peak for that set on Bing (/best-sims-4-mods 1,831 Bing
 * landings in Jan vs 1,415 in Dec). The window therefore runs past New Year
 * and ends Jan 15, inclusive, UTC. It wraps the year boundary.
 */
export const HOLIDAY_STARTER_WINDOW: SeasonalWindow = { slug: 'holiday-starter', from: [12, 5], to: [1, 15] };

/** True while the holiday starter window is on (Dec 5 → Jan 15, inclusive, UTC). */
export function holidayStarterActive(now: Date = new Date()): boolean {
  const key = (now.getUTCMonth() + 1) * 100 + now.getUTCDate();
  const from = HOLIDAY_STARTER_WINDOW.from[0] * 100 + HOLIDAY_STARTER_WINDOW.from[1];
  const to = HOLIDAY_STARTER_WINDOW.to[0] * 100 + HOLIDAY_STARTER_WINDOW.to[1];
  // from > to means the window crosses New Year.
  return from <= to ? key >= from && key <= to : key >= from || key <= to;
}
