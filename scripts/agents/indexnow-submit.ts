/**
 * indexnow-submit.ts — push new mod pages + collection pages to Bing/Yandex/
 * Seznam/Naver via IndexNow (E47, 2026-09-14). Sage, Search & AI.
 *
 *   npx tsx scripts/agents/indexnow-submit.ts                 # dry run (default): prints the list, sends nothing
 *   npx tsx scripts/agents/indexnow-submit.ts --apply          # live POST to https://api.indexnow.org/indexnow
 *   npx tsx scripts/agents/indexnow-submit.ts --days 3 --cap 200 --no-collections
 *   npx tsx scripts/agents/indexnow-submit.ts --apply --creators --days 2   # E95: + every /creator/[slug]/ page
 *   npx tsx scripts/agents/indexnow-submit.ts --apply --guides --days 2     # E121: + blog guides edited in the window
 *   npx tsx scripts/agents/indexnow-submit.ts --apply --creators-changed --days 2   # E218: + creator pages with a new mod in the window
 *   npx tsx scripts/agents/indexnow-submit.ts --apply --no-collections --days 1 --creators-changed --creators-days 21   # E218 catch-up
 *
 * Selection mirrors /sitemap-mods.xml exactly (isNSFW=false, isVerified=true)
 * so we never push a URL the sitemap would not list; mods are those created in
 * the last --days (default 7), newest first, collections come first, and the
 * whole list is capped at HARD_CAP (500) no matter what flags say — except a
 * `--creators` run (E95, 2026-09-24), which appends every creator page from
 * lib/creators.ts listCreators() (the /sitemap-creators.xml population, so
 * again nothing the sitemap would not list) under CREATORS_HARD_CAP (1000).
 * `--creators` is a one-off / occasional push, not part of the daily runner.
 * `--guides` (E121, 2026-09-27) adds every WordPress guide published or edited
 * in the last --days, read through lib/seo/wpGuides.ts (the same inventory and
 * redirect exclusions /sitemap-blog-posts.xml uses), apex-rewritten. It is in
 * the daily runner: guides are 16,250 of 16,434 Bing sessions/7d. A failed WP
 * read never blocks the rest of the push — it is logged `guides_fetch=partial`.
 *
 * Safety rails, in order:
 *   1. --apply is required to send; everything else is a dry run.
 *   2. Live mode first fetches https://musthavemods.com/<key>.txt and refuses
 *      to POST unless it is a 200 whose body is the key (COULD-NOT-RUN,
 *      exit 2). Submitting before the key file is live is a guaranteed 403.
 *   3. Every URL passes isCanonicalUrl() — https, apex host, trailing slash —
 *      anything else is dropped and counted, never sent.
 *   4. One summary line is appended to logs/indexnow.log on every path,
 *      including the ones that could not run, so silence is falsifiable.
 *
 * Exit codes (house discipline): 0 = ran (dry or live OK), 2 = could not run
 * (no DATABASE_URL, DB error, key file not live), 1 = IndexNow rejected it.
 *
 * Reads .env.local only for DATABASE_URL, only when the environment lacks it,
 * and never prints it. The IndexNow key is public by design and is a constant.
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { fetchWpGuidesModifiedSince } from '../../lib/seo/wpGuides';

import {
  CREATORS_HARD_CAP,
  ageHours,
  DEFAULT_DAYS,
  HARD_CAP,
  INDEXNOW_KEY,
  capCeiling,
  changedCreatorSlugs,
  checkKeyFile,
  exitCodeFor,
  keyLocation,
  parseArgs,
  pathUrls,
  pickCreatorSlugs,
  postIndexNow,
  selectUrls,
  summaryLine,
  type RunSummary,
} from './indexnow-lib';

const PROJECT_DIR = process.env.MHM_PROJECT_DIR ?? process.cwd();
const LOG_PATH = join(PROJECT_DIR, 'logs', 'indexnow.log');

/** Parse a dotenv file into a map without ever logging values. */
function readEnvFile(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(path)) return out;
  for (const raw of readFileSync(path, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    out[key] = val;
  }
  return out;
}

function ensureDatabaseUrl(): boolean {
  if (process.env.DATABASE_URL) return true;
  const fileEnv = readEnvFile(join(PROJECT_DIR, '.env.local'));
  if (fileEnv.DATABASE_URL) {
    process.env.DATABASE_URL = fileEnv.DATABASE_URL;
    return true;
  }
  return false;
}

function writeLog(line: string): void {
  try {
    mkdirSync(join(PROJECT_DIR, 'logs'), { recursive: true });
    appendFileSync(LOG_PATH, `${line}\n`);
  } catch (err) {
    console.error(`[indexnow] could not write ${LOG_PATH}: ${(err as Error).message}`);
  }
}

function finish(summary: RunSummary): never {
  const line = summaryLine(summary);
  writeLog(line);
  console.log(line);
  process.exit(exitCodeFor(summary.status));
}

function usage(): void {
  console.log(
    [
      'indexnow-submit — push new mod + collection URLs to IndexNow (Bing, Yandex, Seznam, Naver)',
      '',
      '  --apply             send for real (default is a dry run that prints the list)',
      `  --days N            mods created in the last N days (default ${DEFAULT_DAYS})`,
      `  --cap N             max URLs per run, clamped to ${HARD_CAP} (${CREATORS_HARD_CAP} with --creators)`,
      '  --no-collections    skip homepage / game hubs / collection pages',
      '  --creators          also submit every /creator/[slug]/ page (the /sitemap-creators.xml population)',
      '  --creators-changed  also submit /creator/[slug]/ pages whose newest mod is inside the creators window (E218)',
      '  --creators-days N   window for --creators-changed (default: --days)',
      '  --creator-slugs=a,b submit exactly these /creator/[slug]/ pages (each must be in the sitemap population; E303)',
      '  --guides            also submit blog guides published/edited in the last --days (WordPress REST)',
      '  --paths=/a/,/b/     submit exactly these apex paths (trailing slash; counted as guides; E441)',
      '',
      `Key: ${INDEXNOW_KEY} (public; served at ${keyLocation()})`,
      `Log: ${LOG_PATH}`,
    ].join('\n'),
  );
}

/**
 * New mod ids in the window, plus the createdAt of the newest eligible row
 * regardless of window (E177) — the same where-clause minus the date bound,
 * so `mods=0` can be told apart from "ingest created nothing".
 */
async function fetchNewModIds(days: number, cap: number): Promise<{ ids: string[]; newestCreatedAt: Date | null }> {
  const since = new Date(Date.now() - days * 24 * 3600e3);
  // Imported lazily so DATABASE_URL is in place before lib/prisma.ts builds its client.
  const { prisma } = await import('../../lib/prisma');
  try {
    const rows = await prisma.mod.findMany({
      where: { isNSFW: false, isVerified: true, createdAt: { gte: since } },
      select: { id: true },
      orderBy: { createdAt: 'desc' },
      take: cap,
    });
    const newest = await prisma.mod.findFirst({
      where: { isNSFW: false, isVerified: true },
      select: { createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    return { ids: rows.map((r) => r.id), newestCreatedAt: newest?.createdAt ?? null };
  } finally {
    await prisma.$disconnect().catch(() => undefined);
  }
}

/**
 * Every creator page slug, from the same query /sitemap-creators.xml serves
 * (lib/creators.ts listCreators — junk slugs already filtered). Imported
 * lazily for the same DATABASE_URL reason as fetchNewModIds.
 */
async function fetchCreatorSlugs(changedSince: Date | null): Promise<string[]> {
  const { listCreators } = await import('../../lib/creators');
  const { prisma } = await import('../../lib/prisma');
  try {
    const rows = await listCreators();
    // E218: --creators-changed keeps only the pages with a new mod in the window.
    return changedSince ? changedCreatorSlugs(rows, changedSince) : rows.map((r) => r.slug);
  } finally {
    await prisma.$disconnect().catch(() => undefined);
  }
}

/** Per-request bound on the WordPress read; the whole leg is one page on a normal day. */
const WP_TIMEOUT_MS = 30_000;

/**
 * Apex URLs of guides published or edited in the last `days`. Never throws;
 * a timeout or HTTP error comes back as `complete: false` with whatever was read.
 */
async function fetchGuideUrls(days: number): Promise<{ urls: string[]; complete: boolean }> {
  const since = new Date(Date.now() - days * 24 * 3600e3);
  const bounded = ((input: RequestInfo | URL, init?: RequestInit) =>
    fetch(input, { ...(init ?? {}), signal: AbortSignal.timeout(WP_TIMEOUT_MS) })) as typeof fetch;
  const r = await fetchWpGuidesModifiedSince(since, { fetchImpl: bounded, maxPages: 5 });
  return { urls: r.guides.map((g) => g.url), complete: r.complete };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }
  const mode: RunSummary['mode'] = args.apply ? 'live' : 'dry-run';
  const base: RunSummary = {
    when: new Date(),
    mode,
    status: 'COULD-NOT-RUN',
    urls: 0,
    mods: 0,
    collections: 0,
    dropped: 0,
    cap: args.cap,
    days: args.days,
  };

  if (!ensureDatabaseUrl()) {
    finish({ ...base, reason: 'no-database-url' });
  }

  let modIds: string[];
  let newestModAgeH: number | null = null;
  try {
    const m = await fetchNewModIds(args.days, args.cap);
    modIds = m.ids;
    newestModAgeH = ageHours(m.newestCreatedAt, base.when);
  } catch (err) {
    console.error(`[indexnow] DB query failed: ${String((err as Error).message ?? err).slice(0, 200)}`);
    finish({ ...base, reason: 'db-error' });
  }

  let creatorSlugs: string[] = [];
  if (args.creators || args.creatorsChanged) {
    const changedSince = args.creators
      ? null
      : new Date(base.when.getTime() - (args.creatorsDays ?? args.days) * 24 * 3600e3);
    try {
      creatorSlugs = await fetchCreatorSlugs(changedSince);
    } catch (err) {
      console.error(`[indexnow] creator query failed: ${String((err as Error).message ?? err).slice(0, 200)}`);
      finish({ ...base, reason: 'db-error-creators' });
    }
  } else if (args.creatorSlugs.length > 0) {
    // E303: an explicit page set, validated against the sitemap population
    // so a typo or a folded-away spelling (E293) is refused, not submitted.
    try {
      const listed = await fetchCreatorSlugs(null);
      const picked = pickCreatorSlugs(listed.map((slug) => ({ slug })), args.creatorSlugs);
      if (picked.missing.length) {
        console.error(`[indexnow] ${picked.missing.length} requested creator slug(s) are not in the sitemap population; dropped:`);
        for (const s of picked.missing) console.error(`  - ${s}`);
      }
      creatorSlugs = picked.found;
    } catch (err) {
      console.error(`[indexnow] creator query failed: ${String((err as Error).message ?? err).slice(0, 200)}`);
      finish({ ...base, reason: 'db-error-creators' });
    }
  }

  let guideUrls: string[] = [];
  let guidesFetch: RunSummary['guidesFetch'];
  if (args.guides) {
    const g = await fetchGuideUrls(args.days);
    guideUrls = g.urls;
    guidesFetch = g.complete ? 'complete' : 'partial';
    if (!g.complete) console.error(`[indexnow] WordPress guide read did not finish; pushing the ${g.urls.length} guide(s) it returned`);
  }
  if (args.paths.length > 0) {
    // E441: a named page set (counted as guides; selectUrls drops anything non-canonical).
    guideUrls = [...guideUrls, ...pathUrls(args.paths)];
  }

  const sel = selectUrls({
    modIds: modIds!,
    guideUrls,
    creatorSlugs,
    includeCollections: args.collections,
    cap: args.cap,
    ceiling: capCeiling(args),
  });
  const counts = {
    urls: sel.urls.length,
    mods: sel.mods,
    collections: sel.collections,
    creators: sel.creators,
    guides: sel.guides,
    guidesFetch,
    dropped: sel.dropped.length,
    newestModAgeH,
  };
  if (sel.dropped.length) {
    console.error(`[indexnow] dropped ${sel.dropped.length} non-canonical URL(s):`);
    for (const u of sel.dropped.slice(0, 10)) console.error(`  - ${u}`);
  }
  if (sel.capped) console.error(`[indexnow] list truncated at cap=${args.cap}`);

  console.log(
    `[indexnow] ${mode}: ${counts.urls} URL(s) — ${counts.collections} collection/hub, ${counts.mods} mods from the last ${args.days} day(s)` +
      (args.guides || args.paths.length ? `, ${counts.guides} blog guides` : '') +
      (args.creators || args.creatorsChanged || args.creatorSlugs.length ? `, ${counts.creators} creator pages` : ''),
  );
  const preview = sel.urls.slice(0, 25);
  for (const u of preview) console.log(`  ${u}`);
  if (sel.urls.length > preview.length) console.log(`  … +${sel.urls.length - preview.length} more`);

  if (!args.apply) {
    finish({ ...base, ...counts, status: 'DRY-RUN', reason: 'dry-run-nothing-sent' });
  }

  if (sel.urls.length === 0) {
    // A clean zero is a run, not a failure — but there is nothing to POST.
    finish({ ...base, ...counts, status: 'OK', reason: 'nothing-to-submit' });
  }

  const key = await checkKeyFile(fetch);
  if (!key.live) {
    console.error(
      `[indexnow] key file not live at ${keyLocation()} (http=${key.http ?? (key.timedOut ? 'timeout' : 'network-error')}); refusing to submit`,
    );
    finish({ ...base, ...counts, http: key.http, reason: key.timedOut ? 'key-file-timeout' : 'key-file-not-live' });
  }

  const posted = await postIndexNow(sel.urls, fetch);
  if (posted.detail) console.error(`[indexnow] ${posted.http === null ? 'POST failed' : 'response body'}: ${posted.detail}`);
  const { status, http, reason } = posted;
  finish({ ...base, ...counts, status, http, reason });
}

main().catch((err) => {
  console.error(`[indexnow] crashed: ${String((err as Error)?.message ?? err).slice(0, 200)}`);
  finish({
    when: new Date(),
    mode: process.argv.includes('--apply') ? 'live' : 'dry-run',
    status: 'COULD-NOT-RUN',
    urls: 0,
    mods: 0,
    collections: 0,
    dropped: 0,
    cap: HARD_CAP,
    days: DEFAULT_DAYS,
    reason: 'crashed',
  });
});
