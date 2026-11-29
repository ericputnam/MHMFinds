/**
 * Creator identity proof — pure half (2026-11-22).
 *
 * Before this, "Claim this page" on /creator/[slug]/ asked for nothing but a
 * sign-in: any account could claim any creator, and the only check was an
 * admin eyeballing the queue. A typed username proves nothing either.
 *
 * The rule here: a claim is proven when the claimant shows control of an
 * account the catalog ALREADY ties to that page — one of the page's official
 * links (lib/creatorOfficialLinks.ts, derived from the creator's own mod
 * URLs). The claimant never names the account; the page does.
 *
 *   - Patreon link  → sign in with Patreon; the campaign they own must be the
 *     linked vanity (`patreon-oauth`).
 *   - Tumblr / TSR / own-site link → paste a one-time code into that profile
 *     and we fetch the page (`profile-code`).
 *   - No official link (a brand-new creator) → nothing to impersonate, so no
 *     identity proof is asked for; the admin queue flags lookalike names.
 *
 * Proof never promotes a claim by itself. It is evidence shown to the admin,
 * and it is what the public "Verified creator" badge is gated on.
 *
 * No server import: the claim form and the admin page share these types.
 * The fetch / HMAC half is lib/creatorProofServer.ts.
 */

import { classifyOfficialUrl, type CreatorOfficialLink, type OfficialPlatform } from './creatorOfficialLinks';
import { creatorKey } from './creatorSlug';

export type ProofMethod = 'patreon-oauth' | 'profile-code' | 'admin';

/**
 * Three states, never two. `unknown` = the check could not run (network,
 * blocked fetch, provider error). It is never shown or stored as a failure,
 * and it never overwrites a proof that already matched.
 */
export type ProofStatus = 'matched' | 'not-matched' | 'unknown';

export const PROOF_STATUSES: readonly ProofStatus[] = ['matched', 'not-matched', 'unknown'];

/** `CreatorProof.target` for a badge granted by an admin with no external account. */
export const ADMIN_PROOF_TARGET = 'admin';

export interface ProofTarget {
  platform: OfficialPlatform;
  label: string;
  /** The normalized official-link href; also the CreatorProof.target. */
  href: string;
  method: Exclude<ProofMethod, 'admin'>;
  /** Distinct mods on the page behind this link (how strong the tie is). */
  mods: number;
}

/** Which proof each of a page's official links supports. */
export function proofTargets(links: readonly CreatorOfficialLink[]): ProofTarget[] {
  return links.map((l) => ({
    platform: l.platform,
    label: l.label,
    href: l.href,
    method: l.platform === 'patreon' ? ('patreon-oauth' as const) : ('profile-code' as const),
    mods: l.mods,
  }));
}

/** The vanity of a normalized Patreon official link, lower-cased; null for anything else. */
export function patreonVanityFromHref(href: string | null | undefined): string | null {
  const link = classifyOfficialUrl(href);
  if (!link || link.platform !== 'patreon') return null;
  const vanity = link.href.slice('https://www.patreon.com/'.length);
  return vanity ? vanity.toLowerCase() : null;
}

export interface PatreonCampaign {
  vanity?: string | null;
  url?: string | null;
}

/**
 * Does the signed-in Patreon user own the campaign this page links to?
 *
 * Compared on the vanity only (case-insensitive), from `vanity` or from the
 * campaign `url` — never on a display name, which anyone can set. An empty
 * campaign list is a definite no (a patron-only account owns nothing). A
 * campaign with neither field readable is `unknown`: we could not tell.
 */
export function matchPatreonCampaigns(campaigns: readonly PatreonCampaign[], targetHref: string): ProofStatus {
  const want = patreonVanityFromHref(targetHref);
  if (!want) return 'unknown';
  let unreadable = false;
  for (const c of campaigns) {
    const own = new Set<string>();
    if (typeof c.vanity === 'string' && c.vanity.trim()) own.add(c.vanity.trim().toLowerCase());
    const fromUrl = patreonVanityFromHref(c.url ?? null);
    if (fromUrl) own.add(fromUrl);
    if (own.size === 0) unreadable = true;
    if (own.has(want)) return 'matched';
  }
  return unreadable ? 'unknown' : 'not-matched';
}

/** True when the page text carries the exact code. Codes are `[a-z0-9-]`, so no decoding is needed. */
export function findCodeInHtml(html: string, code: string): boolean {
  if (!code || code.length < 12) return false;
  return html.toLowerCase().includes(code.toLowerCase());
}

/**
 * What to store when a check is re-run. A matched proof is never downgraded:
 * a creator may remove the code from their bio afterwards, and a flaky
 * re-check must not strip a badge.
 */
export function mergeProofStatus(existing: ProofStatus | null | undefined, next: ProofStatus): ProofStatus {
  if (existing === 'matched') return 'matched';
  if (next === 'unknown' && existing) return existing;
  return next;
}

/** Narrow a stored string back to a ProofStatus; anything else is `unknown`. */
export function toProofStatus(raw: unknown): ProofStatus {
  return PROOF_STATUSES.includes(raw as ProofStatus) ? (raw as ProofStatus) : 'unknown';
}

/**
 * Fold the swaps an impersonator uses: 0/o, 1/i/l, 5/s, rn/m, vv/w.
 * Applied to a creatorKey (already lower-case, separators dropped).
 */
export function confusableKey(slugOrName: string): string {
  return creatorKey(slugOrName)
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/0/g, 'o')
    .replace(/[1i]/g, 'l')
    .replace(/5/g, 's');
}

/** Levenshtein distance, abandoned early once it must exceed `max`. */
export function editDistanceWithin(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

export const MAX_LOOKALIKES = 5;

/**
 * Existing creator slugs a claimed slug could be mistaken for: the same key
 * after confusable folding, or within a small edit distance (1 for keys of
 * 4+ characters, 2 for 8+). The slug's own key is never its lookalike.
 * This only flags a claim for the admin — it refuses nothing.
 */
export function lookalikeSlugs(slug: string, existingSlugs: readonly string[]): string[] {
  const key = creatorKey(slug);
  if (!key) return [];
  const folded = confusableKey(slug);
  const max = key.length >= 8 ? 2 : key.length >= 4 ? 1 : 0;
  const out: string[] = [];
  for (const other of existingSlugs) {
    const otherKey = creatorKey(other);
    if (!otherKey || otherKey === key) continue;
    if (confusableKey(other) === folded || (max > 0 && editDistanceWithin(key, otherKey, max))) {
      out.push(other);
      if (out.length >= MAX_LOOKALIKES) break;
    }
  }
  return out;
}

/** One stored proof, as the claim form and the admin page see it. No tokens, no emails. */
export interface ProofView {
  method: ProofMethod;
  platform: string;
  target: string;
  status: ProofStatus;
  updatedAt: string;
}
