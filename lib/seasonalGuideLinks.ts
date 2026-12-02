import { SIMS4_COLLECTIONS, collectionHref } from './collections';
import { seasonalHubSlug } from './seasonalHub';

export interface CollectionGuide {
  href: string;
  label: string;
}

/**
 * E441 (Pip, 2026-12-01): the in-season link strip every Sims 4 collection
 * page renders below "Related collections" while a seasonal window is on.
 *
 * Why: the Christmas hub (`/games/sims-4/christmas-cc/`) had three inbound
 * collection links (holidays-cc, halloween-cc, decor-cc) plus the homepage
 * pill (E378); the other 30-odd hubs — the pages Bing and Google already
 * rank — linked nothing seasonal. Last December the seasonal guide set went
 * from ≈3,330 sessions/28d (Nov 2025) to ≈6,050 (Dec 2025); this Nov 1→28
 * it sat at ≈4,900 with search+AI landings ≈1,270 and the flagship
 * `/sims-4-christmas-cc/` at 334 organic (914 a year earlier). The strip
 * puts the season's hub, its companion article and its guides into the
 * first-paint HTML of every collection page, in a plain <a> list outside
 * every ad container.
 *
 * Window: lib/seasonalHub.ts (Halloween Oct 1–31, Christmas Nov 1–Dec 31).
 * The hub's own page does not render the strip (its guides are already in
 * the "Related reading" line). Companion pages come from the holidays-cc
 * registry entry so the New Year guide rides along in December.
 */
export interface SeasonalGuideLinks {
  /** Short heading, e.g. "Christmas CC". */
  title: string;
  hubHref: string;
  hubHeading: string;
  /** Guides in render order: the hub's blogUrl first, then its guides, then holidays-cc's. */
  guides: CollectionGuide[];
}

/** Hub slugs whose guides are appended to the Christmas strip (New Year rides on holidays-cc). */
const COMPANION_HUBS: Readonly<Record<string, readonly string[]>> = {
  'christmas-cc': ['holidays-cc'],
};

export function seasonalGuideLinks(
  currentSlug: string | null,
  now: Date = new Date(),
): SeasonalGuideLinks | null {
  const slug = seasonalHubSlug(now);
  if (!slug || slug === currentSlug) return null;
  const hub = SIMS4_COLLECTIONS.find((c) => c.slug === slug);
  if (!hub) return null;

  const seen = new Set<string>();
  const guides: CollectionGuide[] = [];
  const add = (g: CollectionGuide) => {
    if (seen.has(g.href)) return;
    seen.add(g.href);
    guides.push(g);
  };
  if (hub.blogUrl) add({ href: hub.blogUrl, label: `Best ${hub.heading} (article)` });
  for (const g of hub.guides ?? []) add(g);
  for (const companion of COMPANION_HUBS[slug] ?? []) {
    const c = SIMS4_COLLECTIONS.find((x) => x.slug === companion);
    for (const g of c?.guides ?? []) add(g);
  }

  return {
    title: hub.heading.replace(/^Sims 4 /, ''),
    hubHref: collectionHref(hub),
    hubHeading: hub.heading,
    guides,
  };
}
