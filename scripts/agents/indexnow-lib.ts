/**
 * IndexNow — pure helpers for scripts/agents/indexnow-submit.ts (E47, 2026-09-14).
 * No network, no filesystem, no database, no secrets. Everything that touches
 * the world lives in the entrypoint; everything here is unit-testable offline.
 *
 * Why this exists: Bing organic is 17,032 sessions/7d (GA4 2026-09-06→09-12),
 * 8.6x Google and the site's #2 channel overall, slipping −3.9% WoW — and
 * nothing had ever targeted it. IndexNow (https://www.indexnow.org/) is the
 * push protocol Bing, Yandex, Seznam and Naver share: POST a list of URLs and
 * the engines fetch them within minutes instead of whenever the crawler next
 * decides to. The catalog adds ~25 mods/day from the scheduled ingest, and a
 * `/mods/[id]/` page Bing has not crawled earns nothing.
 *
 * The key is public BY DESIGN: the protocol verifies ownership by fetching
 * `https://<host>/<key>.txt` and checking the body equals the key. It is not a
 * secret and must not live in an env var (Tier 2) — it is a committed constant
 * with the matching file in `public/`.
 */

import { getAllCollectionRoutes, collectionHref } from '../../lib/collections';
import { creatorHref } from '../../lib/creatorSlug';
import { getAllGameSlugs } from '../../lib/gameRoutes';
import { isRedirectedPostUrl } from '../../lib/seo/wpGuides';

/** Public IndexNow key. Change it and `public/<key>.txt` together (test enforces). */
export const INDEXNOW_KEY = 'ee78fbc844f5b753a61535eed78c41d0';

/** The shared endpoint: one POST here reaches every participating engine. */
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

export const SITE_HOST = 'musthavemods.com';
export const SITE_ORIGIN = `https://${SITE_HOST}`;

/**
 * Hard ceiling on URLs per run, code-only. The protocol allows 10,000 per
 * POST; we never need more than the last few days of new mods plus the
 * collection pages, and a bug that enumerated the whole 16K-row catalog
 * should be caught by this, not by Bing's rate limiter.
 */
export const HARD_CAP = 500;
/**
 * Ceiling for a `--creators` run (E95, 2026-09-24): the ~541 /creator/[slug]/
 * pages plus the daily collections + new mods do not fit under HARD_CAP, and
 * IndexNow accepts 10,000 URLs per POST. Still far below the 16K catalog, so
 * an enumeration bug is still caught. The daily runner never passes
 * --creators, so its cap is unchanged.
 */
export const CREATORS_HARD_CAP = 1000;
export const DEFAULT_DAYS = 7;

/** IndexNow key grammar: 8–128 chars of [a-zA-Z0-9-]. */
export const KEY_RE = /^[A-Za-z0-9-]{8,128}$/;

export function keyFilePath(): string {
  return `/${INDEXNOW_KEY}.txt`;
}

export function keyLocation(): string {
  return `${SITE_ORIGIN}${keyFilePath()}`;
}

/** Canonical mod detail URL — trailing slash (next.config.js `trailingSlash: true`). */
export function modUrl(id: string): string {
  return `${SITE_ORIGIN}/mods/${id}/`;
}

/** Canonical creator page URL — built from the same helper the page canonicalises with. */
export function creatorUrl(slug: string): string {
  return `${SITE_ORIGIN}${creatorHref(slug)}`;
}

/**
 * Content hubs from /sitemap-nextjs.xml that change without a registry change:
 * /play/ gets a new episode every midnight ET, /creator/ (the A–Z hub) and
 * /top-creators/ move with every ingest. E335 (2026-11-04): until then the
 * daily push sent none of them, and only the game hubs that own a registry
 * collection — so /games/minecraft/, /games/stardew-valley/ and
 * /games/animal-crossing/ were listed in the sitemap but never pushed.
 * Legal and form pages (/about/, /privacy-policy/, /terms/, /submit-mod/)
 * stay out on purpose: they do not change and earn no search sessions.
 * `__tests__/unit/indexnow.test.ts` parses the sitemap route so a new static
 * page there has to be pushed here or named as excluded.
 */
export const NEXTJS_CONTENT_HUBS: readonly string[] = ['/play/', '/creator/', '/top-creators/'];

/** Static sitemap-nextjs pages deliberately never pushed (see NEXTJS_CONTENT_HUBS). */
export const NEXTJS_NOT_PUSHED: readonly string[] = ['/about/', '/submit-mod/', '/privacy-policy/', '/terms/'];

/**
 * Homepage, every game hub (getAllGameSlugs — the same list the sitemap
 * uses), the content hubs above and every collection page from the registry.
 * Built from `collectionHref()` so a registry change cannot produce a
 * slashless URL here while the page itself canonicalises to the slashed one.
 */
export function collectionUrls(): string[] {
  const out: string[] = [`${SITE_ORIGIN}/`];
  const hubs = new Set<string>();
  for (const slug of getAllGameSlugs()) hubs.add(`${SITE_ORIGIN}/games/${slug}/`);
  for (const r of getAllCollectionRoutes()) {
    hubs.add(`${SITE_ORIGIN}/games/${r.gameSlug}/`);
  }
  out.push(...Array.from(hubs).sort());
  for (const p of NEXTJS_CONTENT_HUBS) out.push(`${SITE_ORIGIN}${p}`);
  for (const r of getAllCollectionRoutes()) {
    out.push(`${SITE_ORIGIN}${collectionHref({ gameSlug: r.gameSlug, slug: r.topicSlug })}`);
  }
  return out;
}

/**
 * A URL we are willing to hand to a search engine: https, the apex host
 * (never `blog.` — that is the duplicate the whole funnel canonicalises away
 * from), trailing slash unless it is a dotted file, no query, no fragment.
 * A 308 target in a submitted list is the IndexNow equivalent of citing a
 * redirect: the engine fetches the redirect, not the page.
 */
export function isCanonicalUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  if (u.host !== SITE_HOST) return false;
  if (u.search || u.hash) return false;
  const path = u.pathname;
  if (!path.startsWith('/')) return false;
  if (path.endsWith('/')) return true;
  // Dotted last segment (e.g. /llms.txt) is a file and is canonical without a slash.
  const last = path.split('/').pop() ?? '';
  return last.includes('.');
}

/**
 * Clamp a requested cap into [1, ceiling]; undefined/NaN → ceiling. The
 * ceiling is HARD_CAP unless the caller is a `--creators` run, which may
 * lift it to CREATORS_HARD_CAP and no further.
 */
export function resolveCap(requested?: number, ceiling: number = HARD_CAP): number {
  const max = Math.min(Math.max(1, Math.floor(ceiling)), CREATORS_HARD_CAP);
  if (requested === undefined || !Number.isFinite(requested)) return max;
  return Math.max(1, Math.min(max, Math.floor(requested)));
}

export interface Selection {
  urls: string[];
  mods: number;
  collections: number;
  creators: number;
  /** Blog guides submitted (E121). */
  guides: number;
  /** URLs rejected by isCanonicalUrl — should always be empty; logged if not. */
  dropped: string[];
  /** True when the cap truncated the list. */
  capped: boolean;
}

/**
 * Collections first (they are the pages that rank), then blog guides (E121 —
 * the class that earns 16,250 of 16,434 Bing sessions/7d, so it outranks new
 * mods when the cap bites), then the newest mods, then creator pages (E95) —
 * last so a `--creators` run can never displace the daily payload.
 * Deduplicated, every URL canonical, order preserved. A guide URL must
 * already be the apex canonical (lib/seo/wpGuides.ts rewrites it); a blog.*
 * URL or a legacy post that 301s to a collection is dropped, never sent.
 */
export function selectUrls(opts: {
  modIds: readonly string[];
  /** Absolute apex URLs of guides published/edited inside the window (E121). */
  guideUrls?: readonly string[];
  creatorSlugs?: readonly string[];
  includeCollections: boolean;
  cap: number;
  ceiling?: number;
}): Selection {
  const cap = resolveCap(opts.cap, opts.ceiling);
  const seen = new Set<string>();
  const urls: string[] = [];
  const dropped: string[] = [];
  let mods = 0;
  let collections = 0;
  let creators = 0;
  let guides = 0;
  let capped = false;

  const push = (u: string, kind: 'mod' | 'collection' | 'creator' | 'guide'): boolean => {
    if (seen.has(u)) return true;
    if (!isCanonicalUrl(u) || (kind === 'guide' && isRedirectedPostUrl(u))) {
      dropped.push(u);
      return true;
    }
    if (urls.length >= cap) {
      capped = true;
      return false;
    }
    seen.add(u);
    urls.push(u);
    if (kind === 'mod') mods += 1;
    else if (kind === 'creator') creators += 1;
    else if (kind === 'guide') guides += 1;
    else collections += 1;
    return true;
  };

  if (opts.includeCollections) {
    for (const u of collectionUrls()) if (!push(u, 'collection')) break;
  }
  for (const raw of opts.guideUrls ?? []) {
    const u = String(raw ?? '').trim();
    if (!u) continue;
    if (!push(u, 'guide')) break;
  }
  for (const id of opts.modIds) {
    const trimmed = String(id ?? '').trim();
    if (!trimmed) continue;
    if (!push(modUrl(trimmed), 'mod')) break;
  }
  for (const slug of opts.creatorSlugs ?? []) {
    const trimmed = String(slug ?? '').trim();
    if (!trimmed) continue;
    if (!push(creatorUrl(trimmed), 'creator')) break;
  }

  return { urls, mods, collections, creators, guides, dropped, capped };
}

export interface IndexNowPayload {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

export function buildPayload(urls: readonly string[]): IndexNowPayload {
  return { host: SITE_HOST, key: INDEXNOW_KEY, keyLocation: keyLocation(), urlList: Array.from(urls) };
}

/** IndexNow response codes (https://www.indexnow.org/documentation). */
export function interpretResponse(http: number): { ok: boolean; reason: string } {
  switch (http) {
    case 200:
      return { ok: true, reason: 'ok' };
    case 202:
      return { ok: true, reason: 'accepted-key-pending-validation' };
    case 400:
      return { ok: false, reason: 'bad-request' };
    case 403:
      return { ok: false, reason: 'key-not-valid' };
    case 422:
      return { ok: false, reason: 'urls-do-not-belong-to-host-or-key-mismatch' };
    case 429:
      return { ok: false, reason: 'too-many-requests' };
    default:
      return { ok: false, reason: `http-${http}` };
  }
}

export type SubmitStatus = 'OK' | 'DRY-RUN' | 'FAIL' | 'COULD-NOT-RUN';

/**
 * Network bounds (E128, 2026-09-28). Until E128 only the WordPress read was
 * bounded; the key-file GET and the IndexNow POST used a bare `fetch`, so a
 * hung api.indexnow.org (or a slow apex) stalled runner step 0c2 — and every
 * step after it — for as long as the socket stayed open. Each call now carries
 * `AbortSignal.timeout`, which also bounds the body read. A timeout is
 * *unknown*, not a rejection: the engine may or may not have received the
 * list, so it grades COULD-NOT-RUN (exit 2), never FAIL (exit 1).
 */
export const KEY_FILE_TIMEOUT_MS = 15_000;
export const SUBMIT_TIMEOUT_MS = 30_000;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** True for the errors `AbortSignal.timeout` produces (TimeoutError; AbortError on older runtimes). */
export function isTimeoutError(err: unknown): boolean {
  const name = (err as { name?: unknown } | null)?.name;
  return name === 'TimeoutError' || name === 'AbortError';
}

/** The key file must be live before a submit can succeed; check it, don't assume it. Never throws. */
export async function checkKeyFile(
  fetchImpl: FetchLike,
  timeoutMs: number = KEY_FILE_TIMEOUT_MS,
): Promise<{ live: boolean; http: number | null; timedOut: boolean }> {
  try {
    const res = await fetchImpl(keyLocation(), {
      headers: { 'User-Agent': 'mhm-indexnow-submit/1.0' },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status !== 200) return { live: false, http: res.status, timedOut: false };
    const body = (await res.text()).trim();
    return { live: body === INDEXNOW_KEY, http: res.status, timedOut: false };
  } catch (err) {
    return { live: false, http: null, timedOut: isTimeoutError(err) };
  }
}

/** POST the list to IndexNow within `timeoutMs`. Never throws. */
export async function postIndexNow(
  urls: readonly string[],
  fetchImpl: FetchLike,
  timeoutMs: number = SUBMIT_TIMEOUT_MS,
): Promise<{ status: SubmitStatus; http: number | null; reason: string; detail?: string }> {
  try {
    const res = await fetchImpl(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'User-Agent': 'mhm-indexnow-submit/1.0' },
      body: JSON.stringify(buildPayload(urls)),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const verdict = interpretResponse(res.status);
    if (verdict.ok) return { status: 'OK', http: res.status, reason: verdict.reason };
    const text = (await res.text().catch(() => '')).slice(0, 200);
    return { status: 'FAIL', http: res.status, reason: verdict.reason, detail: text || undefined };
  } catch (err) {
    const detail = String((err as Error)?.message ?? err).slice(0, 200);
    if (isTimeoutError(err)) return { status: 'COULD-NOT-RUN', http: null, reason: 'submit-timeout', detail };
    return { status: 'FAIL', http: null, reason: 'network-error', detail };
  }
}

export interface RunSummary {
  when: Date;
  mode: 'dry-run' | 'live';
  status: SubmitStatus;
  urls: number;
  mods: number;
  collections: number;
  /** Creator pages submitted (E95). Optional so pre-E95 callers and log readers keep working; printed as 0. */
  creators?: number;
  /** Blog guides submitted (E121). Optional for the same reason; printed as 0. */
  guides?: number;
  /** Whether the WordPress "modified since" read finished: complete | partial | - (leg not run). */
  guidesFetch?: 'complete' | 'partial';
  dropped: number;
  cap: number;
  days: number;
  http?: number | null;
  reason?: string | null;
  /**
   * Hours since the newest mod in the sitemap population (isNSFW=false,
   * isVerified=true) was created, measured at run time (E177). Null when the
   * DB was not read. Printed as `newest_mod_age_h=`, so a `mods=0` line says
   * by itself whether nothing was ingested or the selection missed rows.
   */
  newestModAgeH?: number | null;
}

/**
 * Whether a run's `mods=` count agrees with the newest eligible row (E177).
 *   - `-`            the DB was not read (no age to compare)
 *   - `ok`           mods > 0, or mods = 0 and the newest row is older than the window
 *   - `no-new-rows`  mods = 0 because nothing was created inside --days: an ingest
 *                    question, not an IndexNow one
 *   - `MISMATCH`     mods = 0 although an eligible row was created inside --days:
 *                    the selection is broken. Printed, never acted on.
 */
export type ModsCheck = '-' | 'ok' | 'no-new-rows' | 'MISMATCH';

export function modsCheck(mods: number, newestModAgeH: number | null | undefined, days: number): ModsCheck {
  if (newestModAgeH === null || newestModAgeH === undefined || !Number.isFinite(newestModAgeH)) return '-';
  if (mods > 0) return 'ok';
  return newestModAgeH > days * 24 ? 'no-new-rows' : 'MISMATCH';
}

/** Hours between a row's createdAt and `now`, one decimal, never negative. Null for no row. */
export function ageHours(createdAt: Date | null | undefined, now: Date): number | null {
  if (!createdAt) return null;
  const h = (now.getTime() - createdAt.getTime()) / 3600e3;
  return Math.max(0, Math.round(h * 10) / 10);
}

/**
 * One falsifiable line for logs/indexnow.log. Fixed key=value order so a
 * grep for `status=OK` or `reason=key-file-not-live` is unambiguous.
 */
export function summaryLine(r: RunSummary): string {
  return [
    r.when.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    'indexnow',
    `mode=${r.mode}`,
    `status=${r.status}`,
    `urls=${r.urls}`,
    `mods=${r.mods}`,
    `newest_mod_age_h=${r.newestModAgeH ?? '-'}`,
    `mods_check=${modsCheck(r.mods, r.newestModAgeH, r.days)}`,
    `collections=${r.collections}`,
    `creators=${r.creators ?? 0}`,
    `guides=${r.guides ?? 0}`,
    `guides_fetch=${r.guidesFetch ?? '-'}`,
    `dropped=${r.dropped}`,
    `cap=${r.cap}`,
    `days=${r.days}`,
    `http=${r.http ?? '-'}`,
    `reason=${r.reason ?? '-'}`,
  ].join(' ');
}

/** House discipline: 0 = ran, 2 = could not run (never a pipeline failure), 1 = the submit failed. */
export function exitCodeFor(status: SubmitStatus): 0 | 1 | 2 {
  if (status === 'OK' || status === 'DRY-RUN') return 0;
  if (status === 'COULD-NOT-RUN') return 2;
  return 1;
}

export interface CliArgs {
  apply: boolean;
  days: number;
  cap: number;
  collections: boolean;
  /** `--creators`: also submit every /creator/[slug]/ page (E95); lifts the cap ceiling to CREATORS_HARD_CAP. */
  creators: boolean;
  /**
   * `--creators-changed` (Nova, E218, 2026-10-16): also submit the /creator/[slug]/
   * pages whose newest SFW mod was created inside the creators window — the pages
   * that actually changed. Does NOT lift the cap: a daily run adds ~8 URLs
   * (8 of 549 pages had a new mod in the last 2 days on 10-16). Ignored when
   * `--creators` (every page) is also set.
   */
  creatorsChanged: boolean;
  /** Window for `--creators-changed`, in days; null = same as --days. */
  creatorsDays: number | null;
  /**
   * `--creator-slugs=a,b,c` (Sage, E303, 2026-10-31): submit exactly these
   * /creator/[slug]/ pages — for a page set that changed without a new mod
   * (E293 folded 14 creators onto pages the sitemap had never listed; the
   * E299 push ran five minutes before they existed). Each slug is checked
   * against listCreators() so nothing the sitemap would not list is sent;
   * unknown slugs are reported and dropped. Does not lift the cap. Empty
   * when the flag is absent.
   */
  creatorSlugs: string[];
  /** `--guides`: also submit blog guides published/edited in the last --days (E121). Does not lift the cap. */
  guides: boolean;
  /**
   * `--paths=/a/,/b/` (Pip, E441, 2026-12-01): submit exactly these apex
   * paths — for a page set whose content did not change but whose inbound
   * links did (the December seasonal guides were last edited in 2024/25, so
   * `--guides` never carries them). Each becomes `SITE_ORIGIN + path` and
   * must pass isCanonicalUrl (trailing slash, no query); anything else is
   * dropped and reported. Counted as guides. Does not lift the cap. Empty
   * when the flag is absent.
   */
  paths: string[];
  help: boolean;
}

/**
 * Split a `--paths` value into clean, de-duplicated apex paths (order kept).
 * Only `/segment/.../` paths are accepted — a full URL, a query, a fragment
 * or a slashless path is dropped here so it never reaches the POST body.
 */
export function parsePathList(value: string | undefined): string[] {
  if (!value) return [];
  const out: string[] = [];
  for (const raw of value.split(',')) {
    const p = raw.trim();
    if (!/^\/(?:[a-z0-9._-]+\/)*$/i.test(p)) continue;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

/** Absolute apex URLs for a `--paths` list. */
export function pathUrls(paths: readonly string[]): string[] {
  return paths.map((p) => `${SITE_ORIGIN}${p}`);
}

/** The cap ceiling a parsed argument set is allowed: HARD_CAP, or CREATORS_HARD_CAP for a `--creators` run. */
export function capCeiling(args: Pick<CliArgs, 'creators'>): number {
  return args.creators ? CREATORS_HARD_CAP : HARD_CAP;
}

/**
 * Creator slugs whose page changed since `since` (E218): the newest SFW mod on
 * the page (CreatorListRow.latest — the same value /sitemap-creators.xml prints
 * as <lastmod>) was created at or after `since`. Order preserved (listCreators
 * sorts most mods first). A row with no `latest` never qualifies.
 *
 * Why: the only full `--creators` pushes were 09-24 and 09-26 (E95/E115), and
 * Bing landings on /creator/* went 0 → 61 within the week. By 10-09→10-15 they
 * were 52 (bing 39 + cn.bing 13) vs 77 in 09-23→09-29 (−32%, site Bing −10%),
 * while Google landings rose 52 → 57. Nothing has told Bing about a creator
 * page since. IndexNow is for changed URLs, so the daily runner pushes only
 * these, never the whole population.
 */
export function changedCreatorSlugs(
  rows: ReadonlyArray<{ slug: string; latest: Date | null }>,
  since: Date,
): string[] {
  const t = since.getTime();
  return rows.filter((r) => r.latest instanceof Date && r.latest.getTime() >= t).map((r) => r.slug);
}

/**
 * Split a `--creator-slugs` value into clean, de-duplicated slugs (order
 * kept). Anything that is not a dash-slug is dropped here, before the DB
 * lookup, so a stray space or a pasted URL cannot become a lookup key.
 */
export function parseCreatorSlugList(value: string | undefined): string[] {
  if (!value) return [];
  const out: string[] = [];
  for (const raw of value.split(',')) {
    const s = raw.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)) continue;
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

/**
 * Keep only the requested slugs that listCreators() actually lists (the
 * /sitemap-creators.xml population), in the requested order; everything
 * else comes back as `missing` so the run can say what it refused.
 */
export function pickCreatorSlugs(
  rows: ReadonlyArray<{ slug: string }>,
  requested: readonly string[],
): { found: string[]; missing: string[] } {
  const listed = new Set(rows.map((r) => r.slug));
  const found: string[] = [];
  const missing: string[] = [];
  for (const s of requested) (listed.has(s) ? found : missing).push(s);
  return { found, missing };
}

/** `--apply` is the only way to send anything; everything else defaults safe. */
export function parseArgs(argv: readonly string[]): CliArgs {
  const args: CliArgs = {
    apply: false,
    days: DEFAULT_DAYS,
    cap: HARD_CAP,
    collections: true,
    creators: false,
    creatorsChanged: false,
    creatorsDays: null,
    creatorSlugs: [],
    guides: false,
    paths: [],
    help: false,
  };
  let requestedCap: number | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--apply') args.apply = true;
    else if (a === '--dry-run') args.apply = false;
    else if (a === '--no-collections') args.collections = false;
    else if (a === '--creators') args.creators = true;
    else if (a === '--creators-changed') args.creatorsChanged = true;
    else if (a === '--creators-days' || a.startsWith('--creators-days=')) {
      const v = a.includes('=') ? a.split('=')[1] : argv[++i];
      const n = Number(v);
      args.creatorsDays = Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
    }
    else if (a === '--creator-slugs' || a.startsWith('--creator-slugs=')) {
      const v = a.includes('=') ? a.slice(a.indexOf('=') + 1) : argv[++i];
      args.creatorSlugs = parseCreatorSlugList(v);
    }
    else if (a === '--guides') args.guides = true;
    else if (a === '--paths' || a.startsWith('--paths=')) {
      const v = a.includes('=') ? a.slice(a.indexOf('=') + 1) : argv[++i];
      args.paths = parsePathList(v);
    }
    else if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--days' || a.startsWith('--days=')) {
      const v = a.includes('=') ? a.split('=')[1] : argv[++i];
      const n = Number(v);
      args.days = Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_DAYS;
    } else if (a === '--cap' || a.startsWith('--cap=')) {
      const v = a.includes('=') ? a.split('=')[1] : argv[++i];
      requestedCap = Number(v);
    }
  }
  // Resolve last so `--cap 800 --creators` and `--creators --cap 800` agree.
  args.cap = resolveCap(requestedCap, capCeiling(args));
  return args;
}
