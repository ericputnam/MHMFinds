import { holidayStarterActive } from './seasonalHub';

/**
 * E473 (Pip, 2026-12-07): "Sims 4 essentials" — eight evergreen first-install
 * guides linked from the homepage and /games/sims-4/ (both render
 * app/HomeCollections.tsx) while the holiday starter window is on
 * (lib/seasonalHub.ts HOLIDAY_STARTER_WINDOW, Dec 5 → Jan 15 inclusive, UTC).
 *
 * Why: Bing is 18% of sessions and lands almost entirely on WordPress guides,
 * and it has decayed the site's "first guides a new player opens" all year
 * while the pages stayed 200/indexable (Bing landings/28d, 2026-11-08→12-05
 * vs the same days of 2025: /sims-4-build-cheats 490 vs 1,345,
 * /sims-4-skin-overlay 1,142 vs 1,983, /sims-4-infant-cc 296 vs 804,
 * /must-have-mods-sims-4 688 vs 1,047, /sims-4-teen-mods 663 vs 942). The
 * homepage is the site's strongest crawl source (Bing 3,099 + Google ≈1,000
 * landings/28d, real: US desktop 431 sessions / 3,227 pv / 395 engaged in
 * 11-29→12-05) and it linked none of these eight. E412's secondary read on the
 * same surface was landings +12.5% on homepage-linked guides vs +0.6% on the
 * unlinked control (lib/homeGuides.ts), so this block is graded on landing
 * sessions, as E412's result asked.
 *
 * Set rules (all asserted by __tests__/unit/home-starter-guides.test.tsx):
 *   - disjoint from E469's eight strip targets (guideSeasonalStrip.ts
 *     HOLIDAY_STARTER_LINKS, read 12-19) so that read stays attributable;
 *   - disjoint from E412 arms (homeGuides.ts), E429/E444 title arms
 *     (guideTitleOverrides.ts) and E455's seasonal strip targets;
 *   - every path answered 200 with index,follow and a self canonical on
 *     2026-12-07 (/sims-4-cc-2/ 308s to /sims-4-cc/, so the live slug is used).
 *
 * Baseline (GA4 search landings bing+google+yahoo+duckduckgo on the eight,
 * 2026-11-22→12-05): 2,338/14d vs 4,121 on the same days of 2025. Last
 * December the set was flat across the month (Dec 1–14 285/day, Dec 15–31
 * 283/day), so no holiday adjustment applies to the read.
 *
 * Read on 2026-12-22 (12-08→12-21): keep if ≥ 3,043/14d (+705 = 1% of the
 * 600k ramp gap per 28d); more data at ≥ 2,638; remove the block below
 * 2,338 or if homepage session RPM falls under 95% of its 7-day baseline.
 * Plain <a> links in served HTML, after the collections grid and the E442
 * seasonal row, outside every ad container. Renders nothing after Jan 15, so
 * the page returns to today's shape unless the read keeps it.
 */
export interface StarterGuide {
  /** Relative apex path with a trailing slash (trailingSlash: true). */
  href: string;
  /** Hand-written link text. Never derived from the slug. */
  label: string;
}

export const HOME_STARTER_HEADING = 'Sims 4 essentials';

export const HOME_STARTER_GUIDES: readonly StarterGuide[] = [
  { href: '/must-have-mods-sims-4/', label: 'Must-have mods every Simmer installs first' },
  { href: '/sims-4-build-cheats/', label: 'Build cheats: free build, move objects and more' },
  { href: '/sims-4-skin-overlay/', label: 'Skin overlays for realistic Sims' },
  { href: '/sims-4-cc/', label: 'The best Sims 4 CC for your CC folder' },
  { href: '/sims-4-teen-mods/', label: 'Teen mods: realism, lifestyle and drama' },
  { href: '/sims-4-infant-cc/', label: 'Infant CC: clothes, cribs and furniture' },
  { href: '/sims-4-pregnancy-mods/', label: 'Pregnancy mods for realistic pregnancies' },
  { href: '/sims-4-quality-of-life-mods/', label: 'Quality-of-life mods for smoother gameplay' },
];

/** The starter guides while the window is on; empty outside it. */
export function homeStarterGuides(now: Date = new Date()): readonly StarterGuide[] {
  return holidayStarterActive(now) ? HOME_STARTER_GUIDES : [];
}
