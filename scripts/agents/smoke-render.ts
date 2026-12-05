/**
 * scripts/agents/smoke-render.ts — render production pages in headless Chromium
 * and verify the things a curl cannot see: the Mediavine ad anchors that only
 * exist after hydration (`aside#secondary`, `.mv-ads`), the Mediavine loader,
 * client-side crashes, and that the page has real content.
 *
 * This is the structural half of Rule 2 ("a deploy must never hurt RPM"):
 * run right after every production deploy (deploy-verify.sh) and every morning (runner step 0e).
 *
 * Usage:
 *   npx tsx scripts/agents/smoke-render.ts                 # against https://musthavemods.com
 *   npx tsx scripts/agents/smoke-render.ts --base https://preview-url.vercel.app
 *   npx tsx scripts/agents/smoke-render.ts --json reports/funnel/smoke.json
 * Exit 0 = all pass, 1 = at least one POSITIVE failure, 2 = INCONCLUSIVE (network control degraded, or a
 * failure that did not amount to evidence about the site — see smoke-render-lib.ts), 3 = could not run.
 */
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { INDEXNOW_KEY } from './indexnow-lib';
import { collectionHref, getCollectionsForGame } from '../../lib/collections';
import {
  AD_KINDS, CONTROL_TIMEOUT_MS, PROBE_TAIL_MS, collectionPathsAddedInDiff, NETWORK_CONTROL_URLS, NOT_RENDERED_ERROR, PAGE_BUDGET_ERROR, PAGE_BUDGET_MS, PROBE_TIMEOUT_MS,
  SECONDARY_KINDS, classifyRender, modExistence, modIdsFromSitemapXml, pickProbeModId, PROBE_TARGET_KINDS, gradeNetwork, isNavError, isThirdPartyPageError, navigationFailed, nextRenderBudget, pickCollectionPath, runBudgetFromEnv,
  shouldRetryRender, withDeadline, HOST_SLEEP_BEAT_MS, SleepClock, budgetElapsed, type ControlSample, type NetworkGrade, type ProbeSample, type SmokeKind, type TargetExistence, type Verdict,
} from './smoke-render-lib';

const args = process.argv.slice(2);
const arg = (k: string): string | undefined => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const BASE = (arg('--base') ?? 'https://musthavemods.com').replace(/\/$/, '');
const JSON_OUT = arg('--json');
const SETTLE_MS = Number(arg('--settle') ?? 6000);

type Kind = SmokeKind;
/**
 * `expectText`: for a short file whose *content* is the point, not its length —
 * the IndexNow ownership key is 32 bytes, well under the 50-char "empty response"
 * floor, so the default check would fail it on every run and roll production back.
 */
interface Target { path: string; kind: Kind; expectText?: string; settledText?: number; }
interface Result {
  path: string; kind: Kind; status: number | null; ms: number;
  secondary: number; mvAds: number; mediavineScript: boolean; textLength: number;
  pageErrors: string[]; consoleErrors: number; appError: boolean;
  hydrationErrors: number; thirdPartyErrors: number; failures: string[]; transientErrors?: string[];
  expectText?: string; bodyText?: string; settledText?: number;
  retried?: boolean; verdict?: Verdict; why?: string; probe?: ProbeSample | null;
  /** E439: the render hit its page budget (ms) and was abandoned; `observedStatus` is what goto had answered by then. */
  budgetMs?: number; observedStatus?: number | null; notRendered?: boolean;
  /** E464: ms the host was asleep during the render this result came from; `sleepRerendered` = an earlier render slept (ms). */
  hostSleptMs?: number; sleepRerendered?: number;
  /** E463: uncached existence check of the probe mod, taken when its page answered 404. */
  targetExists?: TargetExistence;
}
interface RenderOpts { gotoMs: number; idleMs: number; settleMs: number; }
const FIRST_RENDER: RenderOpts = { gotoMs: 45000, idleMs: 20000, settleMs: SETTLE_MS };
/** The fresh-page retry gets a longer window so a slow-but-alive page can settle (E111). */
const RETRY_RENDER: RenderOpts = { gotoMs: 60000, idleMs: 40000, settleMs: SETTLE_MS * 3 };
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36 mhm-smoke/1.0';

/** Independent network control (E111): known-fast hosts unrelated to our deploy, fetched with a short timeout. */
async function networkControl(): Promise<NetworkGrade> {
  const samples: ControlSample[] = await Promise.all(NETWORK_CONTROL_URLS.map(async (url) => {
    const t0 = Date.now();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(CONTROL_TIMEOUT_MS), redirect: 'follow', headers: { 'user-agent': UA } });
      return { url, status: r.status, ms: Date.now() - t0 };
    } catch { return { url, status: null, ms: Date.now() - t0 }; }
  }));
  return gradeNetwork(samples);
}
/** Direct fetch of a page that timed out twice in Chromium — a second, independent client. */
async function directProbe(url: string): Promise<ProbeSample> {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(PROBE_TIMEOUT_MS), redirect: 'follow', headers: { 'user-agent': UA } });
    await r.arrayBuffer().catch(() => undefined);
    return { status: r.status, ms: Date.now() - t0 };
  } catch { return { status: null, ms: Date.now() - t0 }; }
}

const OUR_HOST = new URL(BASE).host;
const isHydration = (e: string) => /error #4(18|23|25)\b|Hydration failed|hydrat/i.test(e);
/**
 * An uncaught error whose top frame lives on another origin (Mediavine's prebid bundle is the
 * repeat offender: "Converting circular structure to JSON @ at track (https://scripts.mediavine.com/…)"),
 * or a cross-origin SecurityError thrown by a foreign frame (an ad safeframe: "Blocked a frame with origin
 * "https://<creative-hash>…"", 2026-10-24 08:35 rollback — these carry NO stack, so the frame rule alone missed
 * them) is not something a deploy of ours can have caused, and rolling production back does not fix it.
 * It is recorded and shown as a warning (thirdPartyErrors); the structural checks below still decide pass/fail.
 * An error with no frame and no foreign origin, or one on our own host (/_next bundles), stays a hard failure.
 * The rule itself lives in smoke-render-lib.ts (isThirdPartyPageError) so it is unit-tested on the exact messages.
 */
const isThirdParty = (e: string) => isThirdPartyPageError(e, OUR_HOST);

/** E463: is this mod still in the database? Uncached: a per-call nonce busts the CDN key (next.config stamps /api/* s-maxage=60). */
async function modExists(id: string): Promise<TargetExistence> {
  try {
    const r = await fetch(`${BASE}/api/mods/${id}/?smoke=${Date.now()}`, { signal: AbortSignal.timeout(20_000), cache: 'no-store', headers: { 'user-agent': UA, 'cache-control': 'no-cache' } });
    return modExistence(id, r.status, await r.text());
  } catch { return 'unknown'; }
}
/**
 * The detail/interstitial target. /sitemap-mods.xml is CDN-cached (s-maxage=3600, swr=86400), so its first id can be a
 * mod deleted up to ~25 h ago (12-01 false rollback, E463): try the first MOD_PROBE_CANDIDATES ids and take the first one
 * the API confirms exists. If none confirms, the first id is still rendered, but a 404 on it is graded unknown.
 */
async function probeModFromSitemap(): Promise<{ id: string; existence: TargetExistence } | null> {
  try {
    const xml = await (await fetch(`${BASE}/sitemap-mods.xml`, { signal: AbortSignal.timeout(20_000) })).text();  // E439: bounded
    const tried: { id: string; existence: TargetExistence }[] = [];
    for (const id of modIdsFromSitemapXml(xml)) {
      const existence = await modExists(id);
      tried.push({ id, existence });
      if (existence === 'exists') break;
    }
    const pick = pickProbeModId(tried);
    if (tried.length > 1 || pick?.existence !== 'exists') console.error(`[smoke] E463 probe target: ${tried.map((t) => `${t.id}=${t.existence}`).join(' ')} → ${pick ? `${pick.id} (${pick.existence})` : 'none'}`);
    return pick;
  } catch { return null; }
}

function expectations(r: Result): string[] {
  const f: string[] = [];
  if (r.status !== 200) f.push(r.status === null ? `HTTP no response (${(r.pageErrors.find((e) => e.startsWith('navigation:')) ?? 'navigation failed').slice(0, 90)})` : `HTTP ${r.status}`);
  // React hydration mismatches (#418/#423/#425) recover by client-rendering; they are a warning
  // (tracked for Sage/Nova), not a revenue-affecting failure. A navigation/evaluate failure is reported
  // through the HTTP line above and judged by classifyRender, not as an "uncaught page error".
  // Anything else uncaught fails the page.
  const hard = r.pageErrors.filter((e) => !isHydration(e) && !isThirdParty(e) && !isNavError(e));
  if (hard.length) f.push(`${hard.length} uncaught page error(s): ${hard[0].slice(0, 120)}`);
  if (r.appError) f.push('Next.js "Application error" boundary rendered');
  // `game` (/play/) and `collection` (/games/sims-4/<slug>/) carry the same ad furniture as a catalog page —
  // loader, empty aside#secondary, a multi-child .mv-ads — so they get the same assertions. They are separate
  // kinds only so a failure line names what broke. AD_KINDS is the single list (E133: a hand-written copy here
  // would let a new ad kind be rendered but never graded on its anchors).
  const adPage = AD_KINDS.has(r.kind);
  if (adPage) {
    if (!r.mediavineScript) f.push('Mediavine loader (scripts.mediavine.com) missing');
    if (r.secondary < 1) f.push('aside#secondary (Mediavine sidebar anchor) missing');
    if (r.kind !== 'blog' && r.mvAds < 1) f.push('.mv-ads in-content anchors missing');
    if (r.textLength < 400) f.push(`page text only ${r.textLength} chars (blank render?)`);
  } else if (r.expectText) {
    // Exact-content check. Only the length is reported on failure — never the body, which for a
    // general-purpose target could be anything. (The IndexNow key itself is public by design.)
    if (!(r.bodyText ?? '').includes(r.expectText)) f.push(`body does not contain the expected text (${r.bodyText?.length ?? 0} chars served)`);
  } else if (r.textLength < 50) f.push('empty response');
  return f;
}

async function main() {
  const probeMod = await probeModFromSitemap();
  const modId = probeMod?.id ?? null;
  // E133: one collection page per run, chosen from the live registry (see pickCollectionPath).
  const collectionPath = pickCollectionPath(getCollectionsForGame('sims-4').map(collectionHref));
  // E317: plus every collection the merged sha ADDED (deploy-verify writes `git show --unified=0 <sha> --
  // lib/collections.ts` to this file). Unreadable → WARN and none added: could-not-read is never a verdict.
  const diffFile = arg('--collections-diff') || process.env.SMOKE_COLLECTIONS_DIFF || undefined;
  let changedCollections: string[] = [];
  if (diffFile) {
    try { changedCollections = collectionPathsAddedInDiff(readFileSync(diffFile, 'utf8')).filter((p) => p !== collectionPath); }
    catch { console.error(`[smoke] WARN could not read --collections-diff ${diffFile} — newly added collections NOT rendered`); }
  }
  if (changedCollections.length) console.error(`[smoke] E317 rendering collection(s) added by this merge: ${changedCollections.join(' ')}`);
  const targets: Target[] = [
    // settledText: the grid on these three is client-fetched (/api/mods); a 200 with fewer chars than this after
    // SLOW_LOAD_MS is an unsettled render, not a blank one (≈9,600 / 10,300 / 10,700 chars when settled, E111).
    { path: '/', kind: 'catalog', settledText: 6000 },
    { path: '/mods', kind: 'catalog', settledText: 6000 },
    ...(modId ? [{ path: `/mods/${modId}`, kind: 'detail' as Kind, settledText: 1500 }, { path: `/go/${modId}`, kind: 'interstitial' as Kind }] : []),
    { path: '/sims-4-cc-finds-2/', kind: 'blog' },
    // /play/ (E38) is a first-party retention surface with its own ad anchors and its own
    // data path (/api/game/daily). It was outside every runtime check until E58: no smoke
    // target, so a WordPress-proxy regression, a blank render or a lost ad anchor there was
    // invisible to deploy-verify. Trailing slash is load-bearing — trailingSlash: true 308s
    // the bare form. Verified against production 2026-09-16: 200, secondary=1, mv-ads=1,
    // loader present, 2,846 chars of text, 0 page errors.
    { path: '/play/', kind: 'game', settledText: 1500 },
    // /creator/ — the creator A–Z hub (E97): same ad furniture as a catalog page.
    { path: '/creator/', kind: 'catalog', settledText: 6000 },
    // A /games/sims-4/<slug>/ collection page (E133) — server-rendered grid (one .mv-ads) + empty aside#secondary.
    // A navigation timeout here is retried and graded by classifyRender like every other ad page (E111): could-not-run
    // is INCONCLUSIVE, never a rollback; a 404 or a render missing its anchors is positive evidence.
    ...(collectionPath ? [{ path: collectionPath, kind: 'collection' as Kind, settledText: 1500 }] : []),
    ...changedCollections.map((path) => ({ path, kind: 'collection' as Kind, settledText: 1500 })),
    { path: '/sitemap.xml', kind: 'xml' },
    { path: '/llms.txt', kind: 'text' },
    { path: '/llms-full.txt', kind: 'text' },
    { path: '/feeds/mods.json', kind: 'text' },
    { path: '/feeds/mods.xml', kind: 'xml' },
    // One per-collection feed stands in for all ~20: they share buildWhereClause(), so a regression that
    // breaks one breaks the class, and the sitewide feeds above would not catch it.
    { path: '/feeds/sims-4/hair-cc/', kind: 'xml' },
    // The IndexNow ownership proof (E47/E52). Without it every submission is a 403 and the only symptom is
    // `reason=key-file-not-live` in a log nobody reads; a `public/` cleanup that drops it is otherwise silent.
    { path: `/${INDEXNOW_KEY}.txt`, kind: 'text', expectText: INDEXNOW_KEY },
  ];
  if (!modId) console.error('[smoke] WARN could not read a mod id from /sitemap-mods.xml — detail + interstitial skipped');
  if (!collectionPath) console.error('[smoke] WARN lib/collections.ts returned no sims-4 collections — collection route NOT rendered');
  // E439: ad pages first (stable), so a run that spends its budget early has still judged the revenue surfaces.
  targets.sort((a, b) => Number(SECONDARY_KINDS.has(a.kind)) - Number(SECONDARY_KINDS.has(b.kind)));
  const RUN_BUDGET_MS = runBudgetFromEnv(process.env.SMOKE_RUN_BUDGET_MS);
  // E464: 1 s heartbeat → SleepClock. Budgets count awake time only; a render the host slept through is re-rendered.
  const runT0 = Date.now();
  const clock = new SleepClock(runT0);
  const heartbeat = setInterval(() => clock.beat(Date.now()), HOST_SLEEP_BEAT_MS);
  heartbeat.unref();

  const netBefore = await networkControl();
  console.log(`[smoke] network control before: ${netBefore.ok ? 'ok' : 'DEGRADED'} (${netBefore.passed}/${netBefore.total}: ${netBefore.why})`);

  const browser = await chromium.launch({ headless: true });
  const newCtx = () => browser.newContext({ viewport: { width: 1366, height: 900 }, userAgent: UA });
  let ctx = await newCtx();
  const results: Result[] = [];
  const blank = (t: Target, status: number | null, ms: number, pageErrors: string[]): Result => {
    const r: Result = { path: t.path, kind: t.kind, status, ms, secondary: 0, mvAds: 0, mediavineScript: false, textLength: 0, pageErrors, consoleErrors: 0, appError: false, hydrationErrors: 0, thirdPartyErrors: 0, failures: [], ...(t.expectText ? { expectText: t.expectText, bodyText: '' } : {}), ...(t.settledText ? { settledText: t.settledText } : {}) };
    r.failures = expectations(r);
    return r;
  };
  // E439: one render, end to end (newPage → goto → evaluate → close), inside a hard wall-clock budget. Playwright gives
  // newPage/evaluate/close no timeout of their own; a render past its budget is a navigation that did not finish.
  const render = async (t: Target, o: RenderOpts = FIRST_RENDER, budgetMs: number = PAGE_BUDGET_MS.first): Promise<Result> => {
    const seen: { status: number | null; page?: import('playwright').Page } = { status: null };
    const t0 = Date.now();
    const r = await withDeadline(renderOnce(t, o, seen), budgetMs, () => {
      const why = `${PAGE_BUDGET_ERROR} ${budgetMs}ms exceeded — render did not finish (goto had answered ${seen.status ?? 'nothing'})`;
      return { ...blank(t, null, Date.now() - t0, [why]), budgetMs, observedStatus: seen.status };
    });
    if (r.budgetMs) {
      // Never awaited: close is what may be hung. The abandoned renderer would otherwise keep running (a spinning main
      // thread burns a core for the rest of the run), so its whole context is discarded and the next page gets a new one.
      const old = ctx;
      void withDeadline(old.close().catch(() => undefined), 10_000, () => undefined);
      ctx = await withDeadline(newCtx(), 15_000, () => old);
    }
    return r;
  };
  const renderOnce = async (t: Target, o: RenderOpts, seen: { status: number | null; page?: import('playwright').Page }): Promise<Result> => {
    const page = await ctx.newPage();
    seen.page = page;
    const pageErrors: string[] = []; let consoleErrors = 0;
    page.on('pageerror', (e) => {
      const frame = String(e?.stack ?? '').split('\n').find((l) => /https?:\/\//.test(l))?.trim();
      pageErrors.push(String(e?.message ?? e).split('\n')[0].slice(0, 200) + (frame ? ` @ ${frame.slice(0, 160)}` : ''));
    });
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors++; });
    const t0 = Date.now();
    let status: number | null = null;
    try {
      const resp = await page.goto(`${BASE}${t.path}`, { waitUntil: 'domcontentloaded', timeout: o.gotoMs });
      status = resp?.status() ?? null;
      seen.status = status;
      if (t.kind !== 'xml' && t.kind !== 'text') {
        await page.waitForLoadState('networkidle', { timeout: o.idleMs }).catch(() => undefined);
        await page.waitForTimeout(o.settleMs);
      }
    } catch (e) { pageErrors.push(`navigation: ${String((e as Error).message).slice(0, 160)}`); }
    let secondary = 0, mvAds = 0, mediavineScript = false, textLength = 0, appError = false, bodyText = '';
    try {
      const d = await page.evaluate(() => ({
        secondary: document.querySelectorAll('aside#secondary').length,
        mvAds: document.querySelectorAll('.mv-ads').length,
        mediavineScript: !!document.querySelector('script[src*="scripts.mediavine.com"]') || document.documentElement.innerHTML.includes('scripts.mediavine.com'),
        textLength: (document.body?.innerText ?? '').replace(/\s+/g, ' ').trim().length,
        // Bounded: enough to verify a short exact-content file, never enough to dump a page into the JSON.
        bodyText: (document.body?.innerText ?? '').trim().slice(0, 200),
        appError: /Application error: a client-side exception/i.test(document.body?.innerText ?? ''),
      }));
      ({ secondary, mvAds, mediavineScript, textLength, appError, bodyText } = d);
    } catch (e) { pageErrors.push(`evaluate: ${String((e as Error).message).slice(0, 160)}`); }
    const hydrationErrors = pageErrors.filter(isHydration).length;
    const thirdPartyErrors = pageErrors.filter((e) => !isHydration(e) && isThirdParty(e)).length;
    const r: Result = { path: t.path, kind: t.kind, status, ms: Date.now() - t0, secondary, mvAds, mediavineScript, textLength, pageErrors, consoleErrors, appError, hydrationErrors, thirdPartyErrors, failures: [], ...(t.expectText ? { expectText: t.expectText, bodyText } : {}), ...(t.settledText ? { settledText: t.settledText } : {}) };
    r.failures = expectations(r);
    await page.close();
    return r;
  };
  const facts = (r: Result) => ({ kind: r.kind, status: r.status, ms: r.ms, textLength: r.textLength, appError: r.appError, pageErrors: r.pageErrors, failures: r.failures, settledText: r.settledText });
  const loopT0 = Date.now();
  const awakeElapsed = () => { const now = Date.now(); return budgetElapsed(clock.awakeSince(loopT0, now), now - loopT0); };
  // E464: render once; if the host slept during it, render once more on the awake host (fresh budget, awake time).
  // The result carries hostSleptMs only when the render it came from slept — classifyRender then grades it HOST-SLEPT.
  const renderAwake = async (t: Target, o: RenderOpts, budgetMs: number, pageBudgetMs: number): Promise<Result> => {
    const t0 = Date.now();
    const r = await render(t, o, budgetMs);
    const slept = clock.sleptBetween(t0, Date.now());
    if (!slept) return r;
    const again = nextRenderBudget(awakeElapsed(), pageBudgetMs, RUN_BUDGET_MS);
    console.log(`  ☾ ${t.path}: host asleep ${Math.round(slept / 1000)} s during this render — ${again ? 're-rendering once on the awake host' : 'no run budget left to re-render'} (E464)`);
    if (!again) return { ...r, hostSleptMs: slept };
    const t1 = Date.now();
    const r2 = await render(t, o, again);
    const slept2 = clock.sleptBetween(t1, Date.now());
    return { ...r2, sleepRerendered: slept, ...(slept2 ? { hostSleptMs: slept2 } : {}) };
  };
  for (const t of targets) {
    const budget = nextRenderBudget(awakeElapsed(), PAGE_BUDGET_MS.first, RUN_BUDGET_MS);
    if (!budget) {
      const r = { ...blank(t, null, 0, [`${NOT_RENDERED_ERROR} — smoke run budget ${RUN_BUDGET_MS}ms spent before this target`]), notRendered: true };
      results.push(r);
      console.log(`… ${t.path.padEnd(34)} not rendered (run budget ${RUN_BUDGET_MS} ms spent) — INCONCLUSIVE, not a verdict`);
      continue;
    }
    let r = await renderAwake(t, FIRST_RENDER, budget, PAGE_BUDGET_MS.first);
    if (r.budgetMs) console.log(`  ⏱ ${t.path}: render abandoned at its ${r.budgetMs} ms page budget (goto had answered ${r.observedStatus ?? 'nothing'})`);
    // A single uncaught page error on one load (third-party script, race) must not roll production back by
    // itself (2026-09-05: 1 of 7 homepage loads threw a circular-JSON error nobody could reproduce). A navigation
    // timeout on ANY target, or a slow unsettled 200 on an ad page, gets one fresh page with a longer settle too
    // (E91 2026-09-22: /sitemap.xml; E111 2026-09-26: four ad pages + the homepage grid during a host-wide network
    // stall). The failure counts only if it reproduces — and classifyRender then decides whether what reproduced
    // is evidence about the site. When the control already says the network is degraded, the retry cannot make
    // the run conclusive, so it is skipped to bound the run time. Decisions in smoke-render-lib.ts (unit-tested).
    const retryBudget = nextRenderBudget(awakeElapsed(), PAGE_BUDGET_MS.retry, RUN_BUDGET_MS);
    if (netBefore.ok && retryBudget && shouldRetryRender(t.kind, r.failures, r.pageErrors, facts(r))) {
      const again = await renderAwake(t, RETRY_RENDER, retryBudget, PAGE_BUDGET_MS.retry);
      if (!again.failures.length) { again.transientErrors = r.failures; console.log(`  ↻ ${t.path}: ${r.failures[0]} did not reproduce on a fresh page — recorded as transient, not a failure`); }
      else console.log(`  ↻ ${t.path}: ${r.failures[0]} — reproduced on a fresh page (${again.ms} ms, ${again.textLength} chars)`);
      again.retried = true;
      r = again;
    }
    results.push(r);
    console.log(`${r.failures.length ? '✗' : '✓'} ${t.path.padEnd(34)} ${String(r.status).padEnd(4)} ${String(r.ms).padStart(5)}ms  secondary=${r.secondary} mv-ads=${r.mvAds} mv-script=${r.mediavineScript ? 'y' : 'n'} text=${r.textLength} errors=${r.pageErrors.length}${r.hydrationErrors ? ` (hydration ${r.hydrationErrors} ⚠)` : ''}${r.thirdPartyErrors ? ` (3rd-party ${r.thirdPartyErrors} ⚠ ${r.pageErrors.find(isThirdParty)?.slice(0, 90)})` : ''}${r.transientErrors ? ` (transient ${r.transientErrors.length} ↻)` : ''}${r.failures.length ? '\n    → ' + r.failures.join('; ') : ''}`);
  }
  // E439: an abandoned (hung) renderer can hold browser.close too — bound it; process.exit below reaps the rest.
  await withDeadline(browser.close().catch(() => undefined), 15_000, () => { console.error('[smoke] WARN browser.close did not finish in 15 s — continuing'); });
  const netAfter = await networkControl();
  console.log(`[smoke] network control after: ${netAfter.ok ? 'ok' : 'DEGRADED'} (${netAfter.passed}/${netAfter.total}: ${netAfter.why})`);
  const networkOk = netBefore.ok && netAfter.ok;

  // Grade on positive evidence (CLAUDE.md: "could not run ≠ is broken"). A page that never answered Chromium gets
  // one direct fetch as a second, independent client — only when the control says the network itself is fine.
  for (const r of results) {
    if (!r.failures.length) { r.verdict = 'pass'; continue; }
    if (r.notRendered) { r.verdict = 'inconclusive'; r.why = 'not rendered: the smoke run budget was spent before this target — could not run, not a site verdict'; console.log(`  ? ${r.path}: INCONCLUSIVE — ${r.why}`); continue; }
    // E439: probes share a bounded tail after the loop; past it a page stays unprobed (→ inconclusive, never fail).
    if (networkOk && navigationFailed(r) && awakeElapsed() < RUN_BUDGET_MS + PROBE_TAIL_MS) r.probe = await directProbe(`${BASE}${r.path}`);
    // E463: re-confirm a data-chosen target at grading time (it may have been deleted mid-run) — never trust the pre-check alone.
    if (PROBE_TARGET_KINDS.has(r.kind) && r.status === 404 && modId) r.targetExists = await modExists(modId);
    const c = classifyRender(facts(r), { networkOk, probe: r.probe, targetExists: r.targetExists, hostSleptMs: r.hostSleptMs });
    r.verdict = c.verdict; r.why = c.why;
    if (c.verdict !== 'fail') console.log(`  ? ${r.path}: INCONCLUSIVE — ${c.why}`);
  }
  const failed = results.filter((r) => r.verdict === 'fail');
  const inconclusive = results.filter((r) => r.verdict === 'inconclusive');
  // A degraded control makes the WHOLE run inconclusive: positive-looking failures are recorded as `suspect` for the
  // operator, never as `failed`, so deploy-verify cannot roll back on a reading taken through a broken network.
  const verdict: 'PASS' | 'FAIL' | 'INCONCLUSIVE' = !networkOk ? 'INCONCLUSIVE' : failed.length ? 'FAIL' : inconclusive.length ? 'INCONCLUSIVE' : 'PASS';
  clearInterval(heartbeat);
  const hostSleptMs = clock.sleptBetween(runT0, Date.now());
  const hostSlept = results.filter((r) => r.hostSleptMs);
  if (hostSleptMs) console.log(`[smoke] host asleep ${Math.round(hostSleptMs / 1000)} s during this run (${clock.gaps.length} gap(s)); ${hostSlept.length} page(s) ${hostSlept.length ? 'graded on a slept render' : '— every slept render was re-rendered awake'} (E464)`);
  const out = {
    base: BASE, at: new Date().toISOString(), ok: verdict === 'PASS', verdict,
    host: { sleptMs: hostSleptMs, gaps: clock.gaps.length, sleptPages: hostSlept.map((r) => r.path) },
    network: { degraded: !networkOk, before: { ok: netBefore.ok, why: netBefore.why }, after: { ok: netAfter.ok, why: netAfter.why } },
    failed: networkOk ? failed.map((r) => ({ path: r.path, failures: r.failures, why: r.why })) : [],
    suspect: networkOk ? [] : failed.map((r) => ({ path: r.path, failures: r.failures, why: r.why })),
    inconclusive: inconclusive.map((r) => ({ path: r.path, why: r.why })),
    results,
  };
  if (JSON_OUT) { mkdirSync(dirname(JSON_OUT), { recursive: true }); writeFileSync(JSON_OUT, JSON.stringify(out, null, 2)); }
  console.log(verdict === 'FAIL' ? `\n[smoke] FAIL — ${failed.length}/${results.length} pages failed with positive evidence`
    : verdict === 'INCONCLUSIVE' ? `\n[smoke] INCONCLUSIVE — ${!networkOk ? 'network control degraded; ' : ''}${inconclusive.length} inconclusive, ${failed.length} suspect of ${results.length} — not a site verdict`
    : `\n[smoke] OK — ${results.length} pages pass`);
  process.exit(verdict === 'FAIL' ? 1 : verdict === 'INCONCLUSIVE' ? 2 : 0);
}

main().catch((e) => { console.error('[smoke] could not run:', e?.message ?? e); process.exit(3); });
