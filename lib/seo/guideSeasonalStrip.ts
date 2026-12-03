/**
 * E455 (Pip, 2026-12-03) — in-season link strip on the top Sims 4 WordPress
 * guides, applied at the proxy (middleware.ts) the way E433 applies its
 * crosslink box, so no WordPress credential or functions.php change is
 * needed (Tier 0).
 *
 * Why: the guides below are the pages that carry the site. GA4
 * 2026-11-18→12-01 counted ≈66,650 landing sessions on the 66 of them
 * (coquette-cc 2,213, wedges-cc 1,938, must-have-mods-sims-4 1,856,
 * cc-furniture 1,737, pregnancy-mods 1,685 …), and not one linked a
 * Christmas or winter page. E441 put the season into every collection
 * page and E442 into `/` and `/games/sims-4/`; the guides, which Bing and
 * Pinterest already send ≈70% of sessions to, were the surface left out.
 * The seasonal set is behind last year on search: 11-18→12-01 bing 483 /
 * google 89 / yahoo 52 landings vs 711 / 136 / 75 on Dec 4–17 2025 (68%).
 * The same mechanism moved hubs when E433 linked them from 95 guides:
 * `/games/*` landings 10-20→11-01 vs 11-20→12-02 went bing 1,150 → 3,812,
 * chatgpt 461 → 1,081, google 240 → 431, yahoo 96 → 353.
 *
 * Sizing: Dec 2025 search landings on the set were 1,926/28d against
 * ≈1,250/28d now; parity is +680/28d, an E433-sized response ≈ +1,300 to
 * +1,900/28d (the E443 ceiling). Shares the outcome set with E441/E443.
 *
 * Design: a static list for the Edge (middleware must not bundle the
 * registry); __tests__/unit/guide-seasonal-strip.test.ts re-derives every
 * target from SIMS4_COLLECTIONS and refuses a treated path that is a
 * target, a 301ed listicle or a /games/ route. The strip is a plain
 * `<div><p><ul>` of apex links inserted where E433's box goes — the end of
 * the entry content, before `</div><!-- .entry-content -->` — and after it
 * when both apply. Inline styles only, no utm. Window: lib/seasonalHub.ts
 * (christmas-cc Nov 1–Dec 31); out of season the function is a byte-for-byte
 * no-op, so nothing needs removing on Jan 1.
 *
 * Never touches ad anchors: `.mv-ads`, `aside#secondary` and the Mediavine
 * loader are outside .entry-content and are not read or moved. Guard: Rio
 * watches session RPM on the treated guides for 7 days, ≥95% of baseline.
 *
 * Read on 2026-12-17 (GA4 12-04→12-17): keep if bing+google+yahoo landing
 * sessions on the 10 strip targets ≥ 830 (90% of the same days in 2025,
 * 922) and ≥ 624 (the 11-18→12-01 read); kill if < 624. Diagnostic:
 * GA4 pageReferrer on the targets ∈ treated set.
 */
import { seasonalHubSlug } from '../seasonalHub';

export const E455_STRIP_CLASS = 'mhm-seasonal-strip';

export interface SeasonalStripLink {
  /** Apex path with trailing slash: a /games/sims-4/<slug>/ hub or a guide. */
  href: string;
  label: string;
}

/**
 * Strip contents per seasonal window (lib/seasonalHub.ts slug). Only the
 * Christmas window has a strip; the Halloween window renders nothing until a
 * list is added here (the test asserts every listed slug is a window).
 */
export const SEASONAL_STRIP_LINKS: Readonly<Record<string, readonly SeasonalStripLink[]>> = {
  'christmas-cc': [
    { href: '/games/sims-4/christmas-cc/', label: 'Sims 4 Christmas CC collection' },
    { href: '/games/sims-4/winter-cc/', label: 'Sims 4 Winter CC collection' },
    { href: '/sims-4-christmas-cc/', label: 'Best Sims 4 Christmas CC' },
    { href: '/sims-4-christmas-tree-cc/', label: 'Christmas tree CC' },
    { href: '/sims-4-christmas-decor-cc/', label: 'Christmas decor CC' },
    { href: '/sims-4-christmas-clothes-cc/', label: 'Christmas clothes CC' },
    { href: '/sims-4-winter-clothes-cc/', label: 'Winter clothes CC' },
    { href: '/sims-4-holiday-mods/', label: 'Holiday mods' },
    { href: '/sims-4-christmas-poses/', label: 'Christmas poses' },
    { href: '/sims-4-new-year-cc/', label: "New Year's Eve CC" },
  ],
};

export const SEASONAL_STRIP_HEADING: Readonly<Record<string, string>> = {
  'christmas-cc': 'In season: Christmas and winter CC',
};

/**
 * Treated guides: every Sims 4 WordPress guide with ≥529 landing sessions in
 * GA4 2026-11-18→12-01 (the top 70 by sessions), in that order, minus the two
 * strip targets in the band (/sims-4-christmas-cc/ 531,
 * /sims-4-winter-clothes-cc/ 574) and two adult-gameplay guides
 * (/sims-4-adult-mods/ 1,030, /best-woohoo-mods-sims-4-ultimate-guide/ 547)
 * where a Christmas strip would read wrong. 66 paths, ≈66,650 sessions/14d.
 */
export const SEASONAL_STRIP_GUIDES: readonly string[] = [
  '/sims-4-coquette-cc/',
  '/sims-4-wedges-cc/',
  '/must-have-mods-sims-4/',
  '/sims-4-cc-furniture/',
  '/sims-4-pregnancy-mods/',
  '/sims-4-skin-overlay/',
  '/black-sims-4-cc/',
  '/sims-4-cc-tattoo/',
  '/sims-4-black-hair/',
  '/sims-4-eyebrows-cc/',
  '/sims-4-belly-piercing/',
  '/sims-4-eyes-cc/',
  '/sims-4-cc-finds-for-january/',
  '/new-sims-4-mods-2026/',
  '/best-sims-4-realistic-mods/',
  '/sims-4-male-urban-clothes/',
  '/sims-4-clutter/',
  '/sims-4-nursery-cc/',
  '/sims-4-gshade-presets/',
  '/sims-4-urban-tattoos/',
  '/sims-4-cc-curly-hair/',
  '/sims-4-melanin-skin/',
  '/sims-4-cc-finds-2/',
  '/sims-4-lips-presets-cc/',
  '/sims-4-eyelashes-cc/',
  '/sims-4-male-sim-download/',
  '/sims-4-dress-cc/',
  '/sims-4-gameplay-mods/',
  '/sims-4-cc-finds-for-april/',
  '/sims-4-trait-mods/',
  '/sims-4-couple-poses-2/',
  '/sims-4-male-body-presets-cc/',
  '/27-best-sims-4-mens-clothes-cc-for-a-stylish-wardrobe/',
  '/best-sims-4-wedding-cc/',
  '/sims-4-build-cheats/',
  '/sims-4-makeup-cc-finds/',
  '/sims-4-career-mods/',
  '/sims-4-urban-cc/',
  '/sims-4-cc-finds-for-june/',
  '/sims-4-alpha-clothes-cc/',
  '/sims-4-y2k-cc-finds-for-2025/',
  '/sims-4-hairstyles-cc/',
  '/sims-4-toddler-boy-hair/',
  '/sims-4-long-hair-cc/',
  '/sims-4-reshade/',
  '/best-sims-4-save-files/',
  '/best-sims-4-hair-cc/',
  '/sims-4-challenges-list/',
  '/sims-4-cc-finds-for-march-2026/',
  '/sims-4-male-jeans-cc/',
  '/sims-4-cc-makeup-2024/',
  '/sims-4-goth-makeup-cc/',
  '/sims-4-baddie-cc/',
  '/sims-4-cc-finds-for-november/',
  '/sims-4-male-skin-details/',
  '/sims-4-infant-cc/',
  '/sims-4-jewelry-cc/',
  '/sims-4-acne-cc/',
  '/sims-4-teen-mods/',
  '/sims-4-cc-patreon-clothes/',
  '/sims-4-cc/',
  '/sims-4-cc-finds-for-september-2026/',
  '/sims-4-cc-finds-for-march/',
  '/sims-4-animations/',
  '/sims-4-drama-mods/',
  '/sims-4-body-presets/',
];

const TREATED = new Set<string>(SEASONAL_STRIP_GUIDES);
const ENTRY_CONTENT_END = '<!-- .entry-content -->';
const SITE_ORIGIN = 'https://musthavemods.com';

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** The strip for `slug`, or null when the window has no list. */
export function guideSeasonalStripHtml(slug: string): string | null {
  const links = SEASONAL_STRIP_LINKS[slug];
  const heading = SEASONAL_STRIP_HEADING[slug];
  if (!links || links.length === 0 || !heading) return null;
  const items = links
    .map(
      (l) =>
        `<li style="margin:.3em .6em .3em 0;display:inline-block;"><a href="${SITE_ORIGIN}${l.href}" style="font-weight:600;">${escapeHtml(l.label)}</a></li>`,
    )
    .join('');
  return (
    `<div class="${E455_STRIP_CLASS}" data-mhm-e455="${slug}" style="margin:2em 0;padding:1.25em 1.5em;border:1px solid rgba(236,72,153,.4);border-radius:12px;background:rgba(236,72,153,.06);">` +
    `<p style="margin:0 0 .5em;font-size:1.05em;font-weight:600;">${escapeHtml(heading)}</p>` +
    `<ul style="margin:0;padding:0;list-style:none;">${items}</ul>` +
    '</div>'
  );
}

/**
 * Insert the in-season strip at the end of the entry content of a treated
 * guide. A no-op outside every seasonal window, for untreated paths, for
 * HTML without the Kadence entry-content marker, and for HTML that already
 * carries the strip. Edge-safe: no node imports.
 */
export function applyGuideSeasonalStrip(pathname: string, html: string, now: Date = new Date()): string {
  const path = pathname.endsWith('/') ? pathname : `${pathname}/`;
  if (!TREATED.has(path)) return html;
  const slug = seasonalHubSlug(now);
  if (!slug) return html;
  const strip = guideSeasonalStripHtml(slug);
  if (!strip) return html;
  if (html.includes(E455_STRIP_CLASS)) return html;
  const end = html.indexOf(ENTRY_CONTENT_END);
  if (end === -1) return html;
  const close = html.lastIndexOf('</div>', end);
  if (close === -1) return html;
  return `${html.substring(0, close)}${strip}${html.substring(close)}`;
}
