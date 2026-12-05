/**
 * scripts/agents/smoke-render-lib.ts — the pure decisions behind smoke-render.ts, split out so they
 * can be unit-tested without launching Chromium (smoke-render.ts runs main() on import).
 *
 * Three decisions live here:
 *  - shouldRetryRender: is a first-render failure plausibly transient (worth one fresh page)?
 *  - gradeNetwork: does the host's own network work right now (independent control)?
 *  - classifyRender: after the retry, is a failure POSITIVE evidence (fail), or could-not-run
 *    (inconclusive)? "Could not run ≠ is broken" (CLAUDE.md): only a verdict backed by positive
 *    evidence may reach deploy-verify's rollback branch.
 */
export type SmokeKind = 'catalog' | 'detail' | 'interstitial' | 'blog' | 'game' | 'collection' | 'xml' | 'text';

/** Non-ad, non-revenue targets: sitemaps, llms.txt, feeds, the IndexNow key. */
export const SECONDARY_KINDS: ReadonlySet<SmokeKind> = new Set<SmokeKind>(['xml', 'text']);
/** Pages that carry Mediavine furniture and are graded on it. */
export const AD_KINDS: ReadonlySet<SmokeKind> = new Set<SmokeKind>(['catalog', 'detail', 'interstitial', 'blog', 'game', 'collection']);

/**
 * E133: which `/games/sims-4/<slug>/` collection page this run renders. Until E133 no verify had ever rendered a
 * collection route (29 in the registry; 2026-09-24 bedroom-cc served a 404 under a PASS row, and Rowan curled
 * three by hand on 09-27). One page per run bounds the cost (~8 s on a healthy run); the choice rotates by UTC
 * day across the registry's hrefs, so every collection is rendered within `hrefs.length` days and a renamed or
 * removed slug can never leave the check pointing at a path the registry no longer has. The caller passes
 * `collectionHref()` of the live registry — never a hand-written slug. Empty registry → null (caller warns).
 */
export function pickCollectionPath(hrefs: readonly string[], now: Date = new Date()): string | null {
  if (!hrefs.length) return null;
  const day = Math.floor(now.getTime() / 86_400_000);
  return hrefs[((day % hrefs.length) + hrefs.length) % hrefs.length];
}

/**
 * E317: the collection pages a merge ADDS to the registry. pickCollectionPath rotates one of ~35 per day, and
 * smoke-render reads the registry from whichever tree has node_modules, which can be older than the merge. So the
 * page a merge just shipped was almost never rendered by its own after-merge verify (E307 christmas-cc, #419, was
 * hand-curled after PASS). deploy-verify passes `git show --unified=0 <sha> -- lib/collections.ts`. Every added
 * `slug:` line becomes `/games/<gameSlug>/<slug>/`, using the nearest added `gameSlug:` line above it (else sims-4).
 * The result is capped at `max` to bound render cost, and an empty or unreadable diff returns [].
 */
export const MAX_CHANGED_COLLECTIONS = 3;
export function collectionPathsAddedInDiff(diff: string, max: number = MAX_CHANGED_COLLECTIONS): string[] {
  const out: string[] = [];
  let game = 'sims-4';
  for (const line of diff.split('\n')) {
    if (!line.startsWith('+') || line.startsWith('+++')) continue;
    const g = line.match(/^\+\s*gameSlug:\s*['"]([a-z0-9-]+)['"]/);
    if (g) { game = g[1]; continue; }
    const s = line.match(/^\+\s*slug:\s*['"]([a-z0-9-]+)['"]/);
    if (!s) continue;
    const p = `/games/${game}/${s[1]}/`;
    if (!out.includes(p)) out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * A full ad page normally loads in 7–10 s on this host. At or above SLOW_LOAD_MS a page whose text is
 * still below its `settledText` floor is "unsettled" (the client fetch has not finished), not "blank":
 * 2026-09-26 06:46 the homepage grid (client-fetched from /api/mods) sat at 1,788 chars after 27.8 s
 * (≈9,600 normally) with `.mv-ads` = 0, and that alone rolled production back (E111).
 */
export const SLOW_LOAD_MS = 20_000;
/** Default "fully rendered" floor — the same 400 chars as the blank-render check, so a target that does
 *  not name its own floor never enters the unsettled state (a small page cannot be "unsettled"). */
export const DEFAULT_SETTLED_TEXT = 400;

/** Independent network control: known-fast hosts that have nothing to do with our deploy. */
export const NETWORK_CONTROL_URLS: readonly string[] = [
  'https://www.google.com/generate_204',
  'https://vercel.com/',
  'https://www.cloudflare.com/cdn-cgi/trace',
];
export const CONTROL_TIMEOUT_MS = 8_000;
/** A control probe that answers slower than this is a failing probe — the host's network is degraded. */
export const CONTROL_SLOW_MS = 4_000;
/** Direct-fetch tie-breaker for a page that timed out twice in Chromium: 07:42 on 09-26 a curl of the blog
 *  article took 23.7 s and still answered 200, so the probe waits longer than a healthy page ever needs. */
export const PROBE_TIMEOUT_MS = 30_000;

/**
 * E439: wall-clock budgets, so no single page can take the whole smoke down with it.
 *
 * Every step of one render was bounded EXCEPT `page.evaluate`, `page.close` and `ctx.newPage` — Playwright gives
 * those no timeout, and a renderer whose main thread is busy (ad scripts on a 10-second countdown page) can hold
 * them indefinitely. First render: goto 45 s + networkidle 20 s + settle 6 s = 71 s by design; the retry 60 + 40 +
 * 18 = 118 s. Yet /go/<id> logged 201,126 ms on a PASS run, and on 2026-11-17 a /go render ran 944 s, past
 * deploy-verify's 600 s kill. 3 of 8 merges that day were graded "smoke-render timed out (killed) — pages NOT
 * judged". The kill threw away every page that HAD rendered, including the ad anchors on all the other pages.
 *
 * PAGE_BUDGET_MS bounds one render end to end (the designed sum plus headroom for evaluate/close). A page that hits
 * it is graded as a navigation that did not finish: status null, `navigation:` error. classifyRender then makes it
 * INCONCLUSIVE for that page alone, or FAIL only if a direct fetch with the network control passing also gets no
 * 200. SMOKE_RUN_BUDGET_MS bounds the whole render loop below deploy-verify's DEPLOY_VERIFY_SMOKE_MAX_S (600 s).
 * smoke-render therefore always finishes and writes its JSON, and the pages it reached are judged. A target that
 * the budget never reached is "not rendered" (inconclusive, never probed, never a verdict).
 */
export const PAGE_BUDGET_MS = { first: 90_000, retry: 130_000 } as const;
/** The render loop's share of the run. Leaves room under deploy-verify's 600 s cap for the after-control and probes. */
export const SMOKE_RUN_BUDGET_MS = 420_000;
/** Direct probes (≤ PROBE_TIMEOUT_MS each) may start only within this tail after the loop's budget. Worst case:
 *  420 s loop + 60 s probes (+ one 30 s in flight) + 2 × 8 s controls + 15 s close + startup ≈ 545 s < 600 s. */
export const PROBE_TAIL_MS = 60_000;
/** No render is started with less than this left: it could not finish, so it would only burn the tail. */
export const MIN_RENDER_MS = 15_000;
export const PAGE_BUDGET_ERROR = 'navigation: page budget';
export const NOT_RENDERED_ERROR = 'navigation: not rendered';

/** Resolve with the promise's value, or with `onTimeout()` after `ms`. The losing promise is left to settle on its own. */
export async function withDeadline<T>(p: Promise<T>, ms: number, onTimeout: () => T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => { timer = setTimeout(() => resolve(onTimeout()), Math.max(0, ms)); });
  try { return await Promise.race([p, late]); } finally { if (timer) clearTimeout(timer); }
}

/**
 * Budget for the next render: the smaller of its own page budget and what is left of the run. Returns 0 (= do not
 * start it) when less than MIN_RENDER_MS remains. `elapsedMs` is measured from the start of the render loop.
 */
export function nextRenderBudget(elapsedMs: number, pageBudgetMs: number, runBudgetMs: number = SMOKE_RUN_BUDGET_MS): number {
  const left = runBudgetMs - elapsedMs;
  if (left < MIN_RENDER_MS) return 0;
  return Math.min(pageBudgetMs, left);
}

/** The run budget from SMOKE_RUN_BUDGET_MS (ms) when it is a positive number, else the default. Never above the default cap. */
export function runBudgetFromEnv(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.min(n, SMOKE_RUN_BUDGET_MS) : SMOKE_RUN_BUDGET_MS;
}

/**
 * E464 (2026-12-05): host-sleep detection inside smoke-render. The operator laptop idle-sleeps ~15 min per cycle with
 * 40–90 s dark wakes (`pmset -g log`). deploy-verify's capped_wait already stops counting slept seconds against its
 * 600 s cap (E439), but smoke-render's own page and run budgets were measured on Date.now(), so sleep spent them:
 * 12-05 the morning smoke ran 06:51:48 → 07:08:48, 993 s of it asleep (Sleep 06:52:12, wake 07:08:48). The first
 * render was "abandoned at its 90000 ms page budget" and the other 14 targets were "not rendered: run budget spent"
 * after ~27 s awake. Morning checks 12-03, 12-04 and 12-05 were all INCONCLUSIVE this way, and so were 5 of 10
 * after-merge verifies on 12-03 (408–958 s asleep).
 *
 * The SleepClock is a 1 s heartbeat, the same rule as capped_wait: a beat gap longer than HOST_SLEEP_GAP_MS counts as
 * asleep minus one beat. It works whichever clock libuv's timers follow. On wake, the render's deadline timer may
 * fire before the heartbeat does, so sleptBetween() also counts the gap that is still open at `now`.
 * Uses: (1) the run budget counts only awake time; (2) a render the host slept through is re-rendered once on the
 * awake host; (3) a failure from a render that slept again is HOST-SLEPT (inconclusive), unless the server itself
 * answered a non-200. A render interrupted by sleep cannot show that the site is broken.
 */
export const HOST_SLEEP_BEAT_MS = 1_000;
export const HOST_SLEEP_GAP_MS = 5_000;
export const HOST_SLEPT_LABEL = 'HOST-SLEPT';
/** Awake budgets must still end: past this much WALL time since the loop began, no new render starts. A host that
 *  dark-wakes ~45 s per ~16 min cycle would otherwise stretch a 420 s awake budget over hours of the morning run. */
export const SMOKE_WALL_CAP_MS = 1_800_000;
/** The elapsed figure the run budget is charged with: awake time, or "spent" (Infinity) once the wall cap is passed. */
export function budgetElapsed(awakeMs: number, wallMs: number, wallCapMs: number = SMOKE_WALL_CAP_MS): number {
  return wallMs > wallCapMs ? Number.POSITIVE_INFINITY : awakeMs;
}
export interface SleepGap { from: number; to: number; }
export class SleepClock {
  readonly gaps: SleepGap[] = [];
  private last: number;
  constructor(now: number) { this.last = now; }
  /** Record a heartbeat at wall time `now` (ms). */
  beat(now: number): void {
    if (now - this.last > HOST_SLEEP_GAP_MS) this.gaps.push({ from: this.last + HOST_SLEEP_BEAT_MS, to: now });
    this.last = now;
  }
  /** Milliseconds asleep inside [t0, t1], counting a gap still open at `now` (no beat since the host woke). */
  sleptBetween(t0: number, t1: number, now: number = t1): number {
    const all = [...this.gaps];
    if (now - this.last > HOST_SLEEP_GAP_MS) all.push({ from: this.last + HOST_SLEEP_BEAT_MS, to: now });
    let ms = 0;
    for (const g of all) ms += Math.max(0, Math.min(g.to, t1) - Math.max(g.from, t0));
    return ms;
  }
  /** Awake milliseconds since `t0` (wall elapsed minus sleep), for budgets that must not be spent by sleep. */
  awakeSince(t0: number, now: number): number { return Math.max(0, now - t0 - this.sleptBetween(t0, now, now)); }
}

export interface ControlSample { url: string; status: number | null; ms: number; }
export interface NetworkGrade { ok: boolean; passed: number; total: number; why: string; samples: ControlSample[]; }

/** ≥ 2 control hosts must answer (any HTTP status < 500) within CONTROL_SLOW_MS. Fewer than 2 samples → degraded (vacuity). */
export function gradeNetwork(samples: readonly ControlSample[]): NetworkGrade {
  const passing = samples.filter((s) => s.status !== null && s.status < 500 && s.ms <= CONTROL_SLOW_MS);
  const ok = samples.length >= 2 && passing.length >= 2;
  const why = samples.length
    ? samples.map((s) => `${new URL(s.url).host}=${s.status ?? 'none'}/${s.ms}ms`).join(' ')
    : 'no control samples';
  return { ok, passed: passing.length, total: samples.length, why, samples: [...samples] };
}

export interface RenderFacts {
  kind: SmokeKind;
  status: number | null;
  ms: number;
  textLength: number;
  appError: boolean;
  pageErrors: readonly string[];
  failures: readonly string[];
  /** Per-target "fully rendered" text floor (see SLOW_LOAD_MS). */
  settledText?: number;
}

export const isNavError = (e: string): boolean => /^(navigation|evaluate):/.test(e);

/**
 * E273: is an uncaught page error something a deploy of OURS could have caused? Two signals, either suffices:
 *  1. a stack frame on another origin (the ` @ <frame>` suffix smoke-render appends) — Mediavine's prebid bundle
 *     is the repeat offender ("Converting circular structure to JSON @ at track (https://scripts.mediavine.com/…)",
 *     2026-09-07 09:14 rollback);
 *  2. a cross-origin `SecurityError` whose message names the origin of the frame that threw it:
 *     `Failed to read a named property 'addEventListener' from 'Window': Blocked a frame with origin "<origin>" from
 *     accessing a cross-origin frame.` Chromium raises these with an EMPTY stack (verified with Playwright 2026-10-25),
 *     so rule 1 can never see them. 2026-10-24 08:35: three of these from an ad safeframe
 *     (`https://da4b576905d8f6e1f…`, a per-creative hash host) on /games/sims-4/furniture-cc/ reproduced on the retry,
 *     were graded "3 uncaught page error(s)" and rolled production back (row 2026-10-24 08:33; incident
 *     2026-10-24-083301.md). The origin named is the one whose script was blocked — i.e. the code that threw — so
 *     a foreign host or `"null"` (a sandboxed ad frame has an opaque origin) is third-party; OUR host stays a hard
 *     failure (our own code reaching into a cross-origin frame is a bug a deploy can introduce).
 * An error with neither signal stays a hard failure. The message is truncated to 200 chars upstream; the origin
 * sits inside the first 120, so a cut-off closing quote must not matter (`[^"\s]+`, no closing `"` required).
 */
export function isThirdPartyPageError(e: string, ourHost: string): boolean {
  const frame = e.match(/@ .*?\(?(https?:\/\/[^/\s)]+)/);
  if (frame) { try { return new URL(frame[1]).host !== ourHost; } catch { /* fall through to rule 2 */ } }
  const blocked = e.match(/Blocked a frame with origin "([^"\s]+)/);
  if (!blocked) return false;
  if (blocked[1] === 'null') return true;
  try { return new URL(blocked[1]).host !== ourHost; } catch { return false; }
}
export const navigationFailed = (f: Pick<RenderFacts, 'status' | 'pageErrors'>): boolean =>
  f.status === null && f.pageErrors.some((e) => e.startsWith('navigation:'));

/** A 200 that is still filling in: slow AND short AND every failure is structural (anchor/loader/text-size). */
export function isUnsettled(f: RenderFacts): boolean {
  if (f.status !== 200 || !AD_KINDS.has(f.kind) || f.appError || !f.failures.length) return false;
  if (f.ms < SLOW_LOAD_MS || f.textLength >= (f.settledText ?? DEFAULT_SETTLED_TEXT)) return false;
  return f.failures.every(isStructural);
}
const isStructural = (x: string): boolean => /anchors? missing|anchor\) missing|loader .* missing|page text only/.test(x);

/**
 * Render the target once more with a fresh page (longer settle) when the first result is plausibly transient:
 *  - every failure is an uncaught page error (third-party script race — the 2026-09-05 rule), or
 *  - the navigation itself failed (`page.goto` timeout / no response) on ANY kind — 2026-09-22: one 45 s
 *    timeout on the prerendered /sitemap.xml (561 ms four minutes later) rolled production back (E91); 2026-09-26:
 *    four 45 s timeouts on ad pages during a host-wide network stall rolled it back again (E111), or
 *  - the page answered 200 but is unsettled (see isUnsettled).
 * The retry result replaces the first; a failure counts only if it reproduces — and even then classifyRender
 * decides whether what reproduced is evidence about the site or about the network.
 */
export function shouldRetryRender(kind: SmokeKind, failures: readonly string[], pageErrors: readonly string[], facts?: Omit<RenderFacts, 'kind' | 'failures' | 'pageErrors'>): boolean {
  if (!failures.length) return false;
  if (failures.every((f) => /uncaught page error/.test(f))) return true;
  if (pageErrors.some((e) => e.startsWith('navigation:'))) return true;
  return !!facts && isUnsettled({ kind, failures, pageErrors, ...facts });
}

/**
 * E463 (incident 2026-12-01-204033.md): the detail/interstitial targets are a mod id taken from /sitemap-mods.xml,
 * which is served `s-maxage=3600, stale-while-revalidate=86400` — so it can name a mod deleted up to ~25 h earlier.
 * On 12-01 /mods/cmx5gl7gm1x6jxzehxq7xbnb4 answered 404 for exactly that reason and deploy-verify rolled production
 * back for 57 min. A data-chosen target is confirmed against GET /api/mods/<id>/?smoke=<nonce> (nonce busts the CDN
 * key; that route's Prisma cache is 60 s) before it is used, and re-confirmed before a 404 on it can count.
 */
export const PROBE_TARGET_KINDS: ReadonlySet<SmokeKind> = new Set<SmokeKind>(['detail', 'interstitial']);
export type TargetExistence = 'exists' | 'gone' | 'unknown';
/** How many sitemap ids to try before giving up on a confirmed target. */
export const MOD_PROBE_CANDIDATES = 5;
export function modIdsFromSitemapXml(xml: string, max: number = MOD_PROBE_CANDIDATES): string[] {
  const ids: string[] = [];
  const re = /\/mods\/([a-z0-9]+)\/?</gi;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    if (!ids.includes(m[1])) ids.push(m[1]);
    if (ids.length >= max) break;
  }
  return ids;
}
/**
 * Positive evidence only: `exists` needs a 200 whose JSON `id` is the id asked for; `gone` needs a 404 carrying the
 * route's own `{"error":"Mod not found"}` body (a bare 404 could be a missing route — that is `unknown`, not `gone`).
 * Anything else (5xx, no response, HTML, a different id) is `unknown`.
 */
export function modExistence(id: string, status: number | null, body: string): TargetExistence {
  let j: unknown;
  try { j = JSON.parse(body); } catch { return 'unknown'; }
  if (!j || typeof j !== 'object') return 'unknown';
  const o = j as { id?: unknown; error?: unknown };
  if (status === 200 && o.id === id) return 'exists';
  if (status === 404 && o.error === 'Mod not found') return 'gone';
  return 'unknown';
}
/** First candidate confirmed to exist; otherwise the first candidate (rendered, but a 404 on it can never fail). */
export function pickProbeModId(candidates: readonly { id: string; existence: TargetExistence }[]): { id: string; existence: TargetExistence } | null {
  return candidates.find((c) => c.existence === 'exists') ?? candidates[0] ?? null;
}

export type Verdict = 'pass' | 'fail' | 'inconclusive';
export interface ProbeSample { status: number | null; ms: number; }
export interface Classification { verdict: Verdict; why: string; }

/**
 * Positive evidence (→ fail): an HTTP status that is not 200, the Application-error boundary, an uncaught page
 * error that reproduced, a secondary target that answered with the wrong content, or an ad page that rendered
 * fully (or fast) without its anchors. Everything else the smoke can observe — no response, or a slow unsettled
 * 200 — is could-not-run (→ inconclusive) UNLESS the network control passed and a direct fetch of the same URL
 * also got no response / a non-200: then the site, not the network, is what is not answering.
 */
export function classifyRender(f: RenderFacts, ctx: { networkOk: boolean; probe?: ProbeSample | null; targetExists?: TargetExistence; hostSleptMs?: number }): Classification {
  if (!f.failures.length) return { verdict: 'pass', why: '' };
  // E463: a 404 on a DATA-CHOSEN target (a mod id read from the cached sitemap) is evidence about the site only
  // if the mod is confirmed to still exist from an uncached source. Gone or unconfirmable → never a rollback.
  if (PROBE_TARGET_KINDS.has(f.kind) && f.status === 404 && ctx.targetExists !== 'exists') {
    return { verdict: 'inconclusive', why: ctx.targetExists === 'gone'
      ? 'HTTP 404, but the API confirms this mod no longer exists (deleted after the cached sitemap was built) — stale probe target, not a site verdict'
      : 'HTTP 404, and the mod could not be confirmed to exist from an uncached source — unknown, not a site verdict' };
  }
  // E464: the host slept during the render that produced these failures (re-rendered once already, slept again).
  // Missing anchors, short text, page errors and timeouts from a frozen renderer say nothing about the site. Only
  // the server's own answer counts: a non-200 status Chromium received, or a direct fetch (taken awake, network
  // control passing) that got no 200.
  if (ctx.hostSleptMs && ctx.hostSleptMs > 0) {
    if (typeof f.status === 'number' && f.status !== 200) return { verdict: 'fail', why: `HTTP ${f.status} (answered by the server; the host slept ${Math.round(ctx.hostSleptMs / 1000)} s during the render)` };
    const p = ctx.probe;
    if (navigationFailed(f) && ctx.networkOk && p && p.status !== 200) {
      return { verdict: 'fail', why: `no response in Chromium and a direct fetch got ${p.status === null ? 'no response' : `HTTP ${p.status}`} in ${p.ms} ms while the network control passed` };
    }
    return { verdict: 'inconclusive', why: `${HOST_SLEPT_LABEL}: the host was asleep ${Math.round(ctx.hostSleptMs / 1000)} s during this render (its one awake re-render slept too or had no budget) — could not run, not a site verdict` };
  }
  const positive: string[] = [];
  if (typeof f.status === 'number' && f.status !== 200) positive.push(`HTTP ${f.status}`);
  if (f.appError) positive.push('Next.js "Application error" boundary rendered');
  positive.push(...f.failures.filter((x) => /uncaught page error/.test(x)));
  if (f.status === 200) {
    const rest = f.failures.filter((x) => !/uncaught page error|^HTTP /.test(x));
    if (SECONDARY_KINDS.has(f.kind)) positive.push(...rest);
    else if (!isUnsettled(f)) positive.push(...rest.map((x) => `${x} (rendered ${f.textLength} chars in ${f.ms} ms)`));
  }
  if (positive.length) return { verdict: 'fail', why: positive.join('; ') };
  if (navigationFailed(f)) {
    const nav = f.pageErrors.find((e) => e.startsWith('navigation:')) ?? 'navigation failed';
    if (!ctx.networkOk) return { verdict: 'inconclusive', why: `${nav.slice(0, 80)} while the network control was degraded — could not run, not a site verdict` };
    const p = ctx.probe;
    if (p && (p.status === null || p.status !== 200)) {
      return { verdict: 'fail', why: `no response in Chromium twice and a direct fetch got ${p.status === null ? 'no response' : `HTTP ${p.status}`} in ${p.ms} ms while the network control passed` };
    }
    return { verdict: 'inconclusive', why: `${nav.slice(0, 80)} twice, but ${p ? `a direct fetch answered HTTP ${p.status} in ${p.ms} ms` : 'no direct probe was taken'} — not evidence the site is down` };
  }
  return { verdict: 'inconclusive', why: `unsettled render: ${f.textLength} chars (< ${f.settledText ?? DEFAULT_SETTLED_TEXT}) after ${f.ms} ms${ctx.networkOk ? '' : ', network control degraded'} — could not tell` };
}
