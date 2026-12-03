/**
 * E457 grade (Sage, 2026-12-03): head-term titles on /mods/[id], an A/B by
 * mod id. Reads GA4 Google+Bing organic landings on /mods/* for a pre and a
 * post window, splits them by `e457Arm`, and restricts to pages whose
 * contentType is listed in E457_HEAD_TERMS (the only pages whose title
 * differs between arms). Difference-in-differences on search sessions per
 * eligible mod, same shape as E411's `gradeE411`.
 *
 *   npx tsx scripts/agents/e457-title-grade.ts \
 *     --pre 2026-11-19:2026-12-02 --post 2026-12-04:2026-12-17
 *
 * Read-only: GA4 + one Prisma select. Prints a verdict; never writes.
 * Keep if treatment relative lift ≥ +10% and DiD ≥ +0.02 sessions/mod
 * (E411's rule); kill if treatment relative lift ≤ −10%; otherwise more data.
 */

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { E457_HEAD_TERMS, e457Arm, e457Eligible } from '../../lib/seo/modTitleExperiment';
import { aggregateArmLandings, gradeE411, type Arm } from './indexnow-backfill-lib';

const PROJECT_DIR = process.env.MHM_PROJECT_DIR ?? process.cwd();
const GA4_PROPERTY = process.env.GA4_PROPERTY_ID ?? '437117335';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function window(name: string): { start: string; end: string } {
  const v = arg(name);
  const m = v?.match(/^(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2})$/);
  if (!m) throw new Error(`--${name} YYYY-MM-DD:YYYY-MM-DD is required`);
  return { start: m[1], end: m[2] };
}

function readEnvValue(path: string, key: string): string | undefined {
  if (!existsSync(path)) return undefined;
  for (const raw of readFileSync(path, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line.startsWith(`${key}=`)) continue;
    let val = line.slice(key.length + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    return val;
  }
  return undefined;
}

function googleCredentialsPath(): string | undefined {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return process.env.GOOGLE_APPLICATION_CREDENTIALS;
  try {
    const cfg = JSON.parse(readFileSync(join(homedir(), '.claude.json'), 'utf8'));
    return cfg?.mcpServers?.['google-analytics']?.env?.GOOGLE_APPLICATION_CREDENTIALS ?? cfg?.mcpServers?.gsc?.env?.GOOGLE_APPLICATION_CREDENTIALS;
  } catch {
    return undefined;
  }
}

async function ga4ModLandings(start: string, end: string) {
  const keyFilename = googleCredentialsPath();
  if (!keyFilename) throw new Error('no Google service-account credentials found');
  const { BetaAnalyticsDataClient } = await import('@google-analytics/data');
  const client = new BetaAnalyticsDataClient({ keyFilename });
  const [res] = await client.runReport({
    property: `properties/${GA4_PROPERTY}`,
    dateRanges: [{ startDate: start, endDate: end }],
    dimensions: [{ name: 'landingPage' }, { name: 'sessionSource' }, { name: 'sessionMedium' }],
    metrics: [{ name: 'sessions' }],
    dimensionFilter: { filter: { fieldName: 'landingPage', stringFilter: { matchType: 'BEGINS_WITH', value: '/mods/' } } },
    limit: 250000,
  });
  const rows = (res.rows ?? []).map((r) => ({
    landingPage: r.dimensionValues?.[0]?.value ?? '',
    source: r.dimensionValues?.[1]?.value ?? '',
    medium: r.dimensionValues?.[2]?.value ?? '',
    sessions: Number(r.metricValues?.[0]?.value ?? 0),
  }));
  if (Number(res.rowCount ?? rows.length) > rows.length) throw new Error(`GA4 read truncated (${rows.length} of ${res.rowCount})`);
  return rows;
}

async function eligiblePopulation(): Promise<Map<string, Arm>> {
  if (!process.env.DATABASE_URL) {
    const v = readEnvValue(join(PROJECT_DIR, '.env.local'), 'DATABASE_URL');
    if (v) process.env.DATABASE_URL = v;
  }
  const { prisma } = await import('../../lib/prisma');
  try {
    const rows = await prisma.mod.findMany({
      where: { isNSFW: false, gameVersion: 'Sims 4', contentType: { in: Object.keys(E457_HEAD_TERMS) } },
      select: { id: true, contentType: true },
    });
    const arms = new Map<string, Arm>();
    for (const r of rows) if (e457Eligible(r.contentType)) arms.set(r.id, e457Arm(r.id));
    if (arms.size < 1000) throw new Error(`eligible population suspiciously small: ${arms.size}`);
    return arms;
  } finally {
    await prisma.$disconnect().catch(() => undefined);
  }
}

async function main() {
  const pre = window('pre');
  const post = window('post');
  const arms = await eligiblePopulation();
  const lists: Record<Arm, string[]> = { treatment: [], control: [] };
  arms.forEach((a, id) => lists[a].push(id));
  console.log(`eligible mods: ${arms.size} (treatment ${lists.treatment.length}, control ${lists.control.length})`);
  // aggregateArmLandings only counts rows whose mod id is in an arm list, so
  // ineligible /mods/* landings fall out by construction.
  const preAgg = aggregateArmLandings(await ga4ModLandings(pre.start, pre.end), lists);
  const postAgg = aggregateArmLandings(await ga4ModLandings(post.start, post.end), lists);

  const search = (a: { bingSessions: number; googleSessions: number }) => a.bingSessions + a.googleSessions;
  for (const [label, agg] of [['pre', preAgg], ['post', postAgg]] as const) {
    console.log(
      `${label} T google ${agg.treatment.googleSessions} bing ${agg.treatment.bingSessions} (${search(agg.treatment)} / ${agg.treatment.mods} mods) · ` +
        `C google ${agg.control.googleSessions} bing ${agg.control.bingSessions} (${search(agg.control)} / ${agg.control.mods} mods)`,
    );
  }
  // gradeE411 reads bingSessions; feed it google+bing so the outcome is search sessions.
  const asSearch = (agg: typeof preAgg) => ({
    treatment: { ...agg.treatment, bingSessions: search(agg.treatment) },
    control: { ...agg.control, bingSessions: search(agg.control) },
  });
  const g = gradeE411(asSearch(preAgg), asSearch(postAgg));
  console.log(`E457 ${g.verdict}: ${g.reason}`);
}

main().catch((err) => {
  console.error(`[e457] ${(err as Error).message}`);
  process.exit(2);
});
