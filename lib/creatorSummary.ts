/**
 * Answer-shaped summary paragraph for /creator/[slug]/ (Nova, E477, 2026-12-07).
 *
 * Why: the creator page's served prose was a stat line ("32 Sims 4 mods ·
 * 1,738 downloads on MustHaveMods"), a "Find <name> on Tumblr" row and the
 * grid — nothing a reader or an answer engine can quote as "who is this
 * creator and where is their CC". The legs that quote pages are now the
 * ones growing: GA4 landings on /creator/* 2026-11-23→12-06 were chatgpt.com
 * 556, bing 431 (329 + cn.bing 102), google 310, and chatgpt.com went
 * 9 → 304/week over weeks 42→49 while Google CTR on the same pages stayed
 * at ~1.1% (GSC 11-07→12-04: 735 pages, ~22K impressions, ~240 clicks).
 *
 * This builds one factual paragraph from data the page already holds —
 * count, real content types (lib/seo/creatorMeta.ts labels), top mods by
 * downloads, free share, and the E435 official-link platforms — so it is
 * true for every creator and costs no query. Rendered in the hero <header>
 * (a sibling of the ad anchors, never inside one, not a capture surface) and
 * copied into the ProfilePage Person's `description`.
 *
 * Pure, no I/O. Tested by __tests__/unit/creator-summary.test.ts.
 */

import type { CreatorOfficialLink } from './creatorOfficialLinks';
import { creatorTypeLabels, isGameplayCreator, joinNatural, type CreatorMetaMod } from './seo/creatorMeta';

/** How many most-downloaded mod titles the paragraph names. */
export const SUMMARY_TOP_MODS = 3;

export interface CreatorSummaryInput {
  displayName: string;
  totalMods: number;
  /** Ordered by downloads desc, as getCreatorPageData returns them. */
  mods: ReadonlyArray<CreatorMetaMod>;
  /** E435 official links; only `platform` and `label` are read. */
  officialLinks?: ReadonlyArray<Pick<CreatorOfficialLink, 'platform' | 'label'>>;
}

/**
 * "Patreon and Tumblr", "The Sims Resource", "their own site (miro-sims.com)".
 * Platforms in the order E435 emits them (patreon, tumblr, tsr, site).
 */
export function officialPlatformsPhrase(
  links: ReadonlyArray<Pick<CreatorOfficialLink, 'platform' | 'label'>> | undefined,
): string {
  if (!links || links.length === 0) return '';
  const parts = links.map((l) => (l.platform === 'site' ? `their own site (${l.label})` : l.label));
  return joinNatural(parts);
}

/**
 * One paragraph, two or three sentences, every clause true for this creator:
 *
 *   "MIRO is a Sims 4 custom content creator with 32 mods on MustHaveMods,
 *    mostly tops, outfits and shoes — all of them free. Their most-downloaded
 *    CC is Ryota Set, Yohan Set and Bennie Set. MIRO publishes on Tumblr;
 *    every mod below links to the creator's official download page."
 *
 * A gameplay creator (lib/seo/creatorMeta.ts isGameplayCreator) is "a Sims 4
 * mod creator" with "mods" instead of "CC". The free clause is "all of them
 * free" only when every listed mod is free, "N of them free" when some are,
 * and absent when none are (or `isFree` is unknown). The publishing sentence
 * is dropped when E435 found no official link.
 */
export function creatorSummary(input: CreatorSummaryInput): string {
  const name = input.displayName.trim();
  const n = input.totalMods;
  const gameplay = isGameplayCreator(input.mods);
  const typeLabels = creatorTypeLabels(input.mods);
  const kind = gameplay ? 'Sims 4 mod creator' : 'Sims 4 custom content creator';
  const noun = n === 1 ? 'mod' : 'mods';

  const freeCount = input.mods.filter((m) => m.isFree === true).length;
  let freeClause = '';
  if (input.mods.length > 0 && freeCount === input.mods.length) freeClause = ' — all of them free';
  else if (freeCount > 0) freeClause = ` — ${freeCount} of them free`;

  const typesClause = typeLabels.length > 0 ? `, mostly ${joinNatural(typeLabels)}` : '';
  const first = `${name} is a ${kind} with ${n.toLocaleString('en-US')} ${noun} on MustHaveMods${typesClause}${freeClause}.`;

  const titles = input.mods
    .map((m) => m.title.replace(/\s+/g, ' ').trim())
    .filter((t) => t.length > 0)
    .slice(0, SUMMARY_TOP_MODS);
  const what = gameplay ? 'mods are' : 'CC is';
  const second = titles.length > 0 ? ` Their most-downloaded ${what} ${joinNatural(titles)}.` : '';

  const platforms = officialPlatformsPhrase(input.officialLinks);
  const third = platforms
    ? ` ${name} publishes on ${platforms}; every mod below links to the creator's official download page.`
    : ' Every mod below links to its official download page.';

  return `${first}${second}${third}`;
}
