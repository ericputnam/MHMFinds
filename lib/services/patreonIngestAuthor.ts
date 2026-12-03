/**
 * Ingest-time Patreon author lookup (Nova, E460, 2026-12-03) — the E390
 * class (CurseForge) for Patreon.
 *
 * E370 (11-07) backfilled ~3,050 Patreon-linked mods that carried no usable
 * author, but the writer-post scraper kept creating them: mhmScraper skips
 * Patreon when it scrapes a mod page for an author (protected site), so a
 * new row linking `patreon.com/posts/<slug>-<id>` is written with
 * `author = NULL`. On 2026-12-03 one scraper run created 102 such SFW rows
 * (every Patreon-linked row it created that day without an author) — each
 * reaches no /creator/[slug]/ page, shows no "More from <creator>", and puts
 * no author in the mod page's JSON-LD until someone re-runs the backfill.
 *
 * This asks Patreon's public post endpoint at the moment the row is created,
 * under E370's rules exactly (`planRow`: unusable author only, exact host
 * allowlist, numeric post id, NSFW campaigns skipped, tagline cut, vanity
 * fallback; `resolveSpelling`: moved keys, existing-page spelling, an
 * unrelated vanity page → skip rather than guess). Anything else returns a
 * skip, and the row is written exactly as before.
 *
 * Refusal is respected for the whole run, under the backfill's own abort rule
 * (`shouldAbort`): any 429, or a blanket refusal (>half of ≥50 lookups 401/403),
 * or >10% unreachable switches the resolver off for the rest of the run, so a
 * scraper run never keeps knocking on a source that said no (autonomy.md; #605
 * class). A single 403 is a patron-only post, not a refusal — the 12-03 dry run
 * saw 41 of 709 — and only skips that row.
 */

import { creatorKey, MOVED_CREATOR_KEYS } from '../creatorSlug';
import { MIN_MODS_FOR_PAGE } from '../creators';
import {
  type PostLookup,
  isUnusableAuthor,
  patreonPostId,
  planRow,
  resolveSpelling,
  shouldAbort,
} from '../../scripts/agents/patreon-author-backfill-lib';
import { candidateKeys, type SpellingRow } from './curseforgeIngestAuthor';

const LOOKUP_TIMEOUT_MS = 15_000;
export const PATREON_LOOKUP_GAP_MS = 400;
export const PATREON_LOOKUP_USER_AGENT = 'MHMFinds-catalog/1.0 (+https://musthavemods.com; creator attribution)';

export type PatreonLookup = PostLookup & { status?: number };

/** One public post lookup (`/api/posts/<id>?include=campaign`). Never throws. */
export async function lookupPatreonPost(postId: string, fetchImpl: typeof fetch = fetch): Promise<PatreonLookup> {
  const url =
    `https://www.patreon.com/api/posts/${encodeURIComponent(postId)}?include=campaign` +
    '&fields%5Bcampaign%5D=name,vanity,is_nsfw&fields%5Bpost%5D=title';
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), LOOKUP_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': PATREON_LOOKUP_USER_AGENT, Accept: 'application/json' },
      signal: ctl.signal,
    });
    if (res.status === 404 || res.status === 410) return { kind: 'not-found', status: res.status };
    if (res.status === 401 || res.status === 403) return { kind: 'forbidden', status: res.status };
    if (!res.ok) return { kind: 'unreachable', detail: `HTTP ${res.status}`, status: res.status };
    const body = (await res.json()) as {
      data?: { relationships?: { campaign?: { data?: { id: string } | null } } };
      included?: Array<{ id: string; type: string; attributes?: { name?: string; vanity?: string; is_nsfw?: boolean } }>;
    };
    const cid = body.data?.relationships?.campaign?.data?.id ?? null;
    const camp = (body.included ?? []).find((i) => i.type === 'campaign' && (!cid || i.id === cid));
    if (!camp) return { kind: 'found', campaignId: cid, name: null, vanity: null, isNsfw: false };
    return {
      kind: 'found',
      campaignId: camp.id,
      name: camp.attributes?.name ?? null,
      vanity: camp.attributes?.vanity ?? null,
      isNsfw: camp.attributes?.is_nsfw === true,
    };
  } catch (error) {
    return { kind: 'unreachable', detail: String((error as Error)?.message ?? error).slice(0, 80) };
  } finally {
    clearTimeout(timer);
  }
}

/** Creator keys resolveSpelling() can consult for a name + vanity (incl. E356 moved targets). */
export function patreonCandidateKeys(next: string, vanity: string | null): string[] {
  const out = new Set<string>(candidateKeys(next));
  if (vanity) for (const k of candidateKeys(vanity)) out.add(k);
  for (const s of [next, vanity]) {
    if (!s) continue;
    const target = MOVED_CREATOR_KEYS[creatorKey(s)];
    if (target) out.add(creatorKey(target));
  }
  out.delete('');
  return Array.from(out);
}

export interface PatreonIngestDeps {
  lookup: (postId: string) => Promise<PatreonLookup>;
  /** Usable-author rows (SFW) whose creator key is in `keys`, grouped by spelling. */
  spellings: (keys: string[]) => Promise<SpellingRow[]>;
  /** Pause between live lookups (default PATREON_LOOKUP_GAP_MS; tests pass 0). */
  gapMs?: number;
}

export type PatreonIngestResult =
  | { kind: 'set'; author: string; postId: string; folded: boolean }
  | { kind: 'skip'; reason: string };

/** Cheap pre-check: would this row trigger a lookup at all? */
export function wantsPatreonLookup(row: { author?: string | null; downloadUrl?: string | null; sourceUrl?: string | null }): boolean {
  return isUnusableAuthor(row.author) && (patreonPostId(row.downloadUrl) ?? patreonPostId(row.sourceUrl)) !== null;
}

/**
 * A per-run resolver. Once `shouldAbort` trips (any 429, blanket 401/403,
 * >10% unreachable) it is off for the rest of the run; later rows return
 * `skip: patreon-refused` without a request.
 */
export function createPatreonIngestResolver(deps: PatreonIngestDeps) {
  let disabled: string | null = null;
  let lookups = 0;
  const counts = { done: 0, unreachable: 0, forbidden: 0, rateLimited: 0 };
  const gap = deps.gapMs ?? PATREON_LOOKUP_GAP_MS;

  async function resolve(row: {
    title: string;
    author?: string | null;
    downloadUrl?: string | null;
    sourceUrl?: string | null;
  }): Promise<PatreonIngestResult> {
    if (!isUnusableAuthor(row.author)) return { kind: 'skip', reason: 'has-author' };
    const postId = patreonPostId(row.downloadUrl) ?? patreonPostId(row.sourceUrl);
    if (!postId) return { kind: 'skip', reason: 'no-patreon-post' };
    if (disabled) return { kind: 'skip', reason: 'patreon-refused' };

    if (lookups > 0 && gap > 0) await new Promise((r) => setTimeout(r, gap));
    lookups += 1;
    const lookup = await deps.lookup(postId);
    counts.done += 1;
    if (lookup.kind === 'unreachable') counts.unreachable += 1;
    if (lookup.kind === 'forbidden') counts.forbidden += 1;
    if (lookup.status === 429) counts.rateLimited += 1;
    const why = shouldAbort(counts);
    if (why) {
      disabled = why;
      return { kind: 'skip', reason: 'patreon-refused' };
    }

    const decision = planRow(
      { id: '', title: row.title, author: row.author ?? null, downloadUrl: row.downloadUrl ?? null, sourceUrl: row.sourceUrl ?? null },
      lookup,
    );
    if (decision.action !== 'set') return { kind: 'skip', reason: decision.reason };

    let author: string | null = decision.next;
    try {
      const rows = (await deps.spellings(patreonCandidateKeys(decision.next, decision.vanity))).filter(
        (r) => !isUnusableAuthor(r.author),
      );
      const keyCounts = new Map<string, number>();
      const best = new Map<string, { author: string; n: number }>();
      for (const r of rows) {
        keyCounts.set(r.ckey, (keyCounts.get(r.ckey) ?? 0) + r.n);
        const b = best.get(r.ckey);
        if (!b || r.n > b.n) best.set(r.ckey, { author: r.author.trim(), n: r.n });
      }
      const spellingOf = new Map<string, string>();
      best.forEach((v, k) => spellingOf.set(k, v.author));
      author = resolveSpelling(decision, keyCounts, spellingOf, MIN_MODS_FOR_PAGE);
    } catch {
      // Spelling read failed: keep Patreon's spelling. listCreators() already folds
      // separator-only differences; a suffix split is fixable by the backfill later.
    }
    if (author === null) return { kind: 'skip', reason: 'ambiguous-identity' };
    return { kind: 'set', author, postId, folded: author !== decision.next };
  }

  return {
    resolve,
    /** Why the resolver stopped asking, or null while it is live. */
    disabledReason: () => disabled,
  };
}
