/**
 * Weekly newsletter — DB-driven issue builder + cron send path
 * (Cass, 2026-09-21, "Weekly newsletter as a distribution channel")
 *
 * Everything below is behind `NEWSLETTER_WEEKLY_ENABLED` (checked in two
 * places: the cron route, and again in `sendWeeklyNewsletter` itself, so no
 * future caller can send by skipping the route). Reuses the existing manual
 * send path end to end — same template (`lib/services/newsletterIssue.ts`),
 * same throttle/compliance guards (`lib/services/bulkMailer.ts`), same
 * hard-bounce exclusion list (`lib/services/sendExclusions.ts`) — so a live
 * send behaves identically whether it was triggered by a human running
 * `newsletter-send-test.ts` or by the Monday cron.
 *
 * `buildWeeklyIssueData` takes a narrow `NewsletterDb` interface instead of a
 * `PrismaClient` so the issue builder is testable offline with an in-memory
 * fake (see `__tests__/unit/newsletter-weekly.test.ts`) — no network, no DB,
 * matching the "pure" rule `newsletterIssue.ts` documents for the renderer.
 * Only `sendWeeklyNewsletter` (bottom of the file) touches the real database
 * and the real transport.
 */
import { appendFileSync, mkdirSync } from 'fs';
import type { Prisma } from '@prisma/client';

import {
  ALLOWED_IMAGE_HOSTS,
  formatCount,
  isAllowedImageUrl,
  renderIssue,
  type IssueAsk,
  type IssueData,
  type IssueMod,
  type IssuePost,
} from './newsletterIssue';
import { resolvePostalAddress, sendBulk } from './bulkMailer';
import { hashRecipient, isScriptedRecipient, partitionExcluded } from './sendExclusions';
import { suppressionLookupFor, type SuppressionDb } from './emailSuppression';
import { SIMS4_COLLECTIONS, buildWhereClause, collectionHref, type CollectionDefinition } from '../collections';

const SITE = 'https://musthavemods.com';
const REPLY_TO = 'simsnews@musthavemods.com';

/**
 * Issue #1 (2026-09-14) was hand-built from `ISSUE_01` and sent manually to
 * the 23 footer/sign-in subscribers of the day — it predates this pipeline
 * and is not counted by it. The automated pipeline's content week starts the
 * following Monday, so its first issue is numbered 2. Deterministic from the
 * date rather than a DB read, so the number is the same whether this is
 * called from a dry run, a preview, or the live cron.
 */
export const FIRST_AUTOMATED_ISSUE_WEEK_START = new Date('2026-09-15T00:00:00Z');
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * E184 was graded KILL weekly → biweekly on 2026-10-29. Issue 07 (content week
 * from Tue 2026-10-20, sent 10-23/10-25) was the last weekly-numbered issue.
 * From there one issue spans two weeks, so the counter steps every 14 days.
 * Before E358 (2026-11-06) the weekly counter kept running and the next send
 * would have been labelled 09 (and tagged `weekly-issue-09`) after 07.
 */
export const LAST_WEEKLY_ISSUE = 7;
export const BIWEEKLY_ANCHOR = new Date('2026-10-20T00:00:00Z');
const BIWEEKLY_MS = 2 * WEEK_MS;

/** Days of new catalog an issue covers: the gap between two issues. */
export const ISSUE_WINDOW_DAYS = 14;

export function computeIssueNumber(now: Date = new Date()): number {
  if (now.getTime() >= BIWEEKLY_ANCHOR.getTime()) {
    return LAST_WEEKLY_ISSUE + Math.floor((now.getTime() - BIWEEKLY_ANCHOR.getTime()) / BIWEEKLY_MS);
  }
  const weeks = Math.floor((now.getTime() - FIRST_AUTOMATED_ISSUE_WEEK_START.getTime()) / WEEK_MS);
  return Math.max(2, weeks + 2);
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

/** Rendered verbatim like `ISSUE_01.dateLabel` — no `Intl`/locale dependence. */
export function formatDateLabel(d: Date): string {
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function humanizeContentType(ct: string | null | undefined): string {
  if (!ct) return 'CC';
  return ct
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/** Strip to a plain blurb under `max` chars, breaking on a word boundary. Never throws. */
function truncateBlurb(text: string | null | undefined, max = 140): string | null {
  if (!text) return null;
  const flat = String(text).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!flat) return null;
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

/** The subset of `Mod` fields the issue builder reads. */
export interface ModRow {
  id: string;
  title: string;
  thumbnail: string | null;
  shortDescription: string | null;
  description: string | null;
  contentType: string | null;
  downloadCount: number;
  createdAt: Date;
  /**
   * The page the row was scraped from. For blog-scraped mods this is the listicle
   * (`musthavemods.com/sims-4-skincare-cc/`), shared by every mod on that post, so it
   * is the real "same theme" key (E436). Optional so fakes and older selects still type.
   */
  sourceUrl?: string | null;
}

export interface SavedModRow extends ModRow {
  saves: number;
}

/**
 * Narrow DB surface the builder needs. The real implementation
 * (`createPrismaDataSource`, below) is a thin Prisma adapter; tests pass an
 * in-memory fake that satisfies the same shape.
 */
export interface NewsletterDb {
  /** Verified, non-NSFW mods with an image, newest/most-downloaded first, created on/after `since`. */
  findRecentMods(opts: { since: Date; take: number }): Promise<ModRow[]>;
  /** Most-favorited mods of all time, most saves first. */
  findMostSaved(opts: { take: number }): Promise<SavedModRow[]>;
  /** Count of verified, non-NSFW mods matching a collection's facet filter. */
  countMods(where: Prisma.ModWhereInput): Promise<number>;
  /** Total catalog size (verified, non-NSFW) for the "browse all N" line. */
  catalogCount(): Promise<number>;
}

/**
 * UTM-tags an on-site URL so GA4 attributes the resulting session to
 * `source=newsletter` / `medium=email` (the metric this whole pipeline is
 * measured on — see `experiments.md`). Only applied to `musthavemods.com`
 * links; an off-site URL (e.g. the Patreon ask) is returned unchanged, since
 * we don't control UTM handling there and it wouldn't attribute in our GA4
 * property anyway.
 */
/** Exact allowlist on the parsed host — never a suffix test (`evilmusthavemods.com`). */
const UTM_HOSTS: readonly string[] = ['musthavemods.com', 'www.musthavemods.com'];

export function withUtm(url: string, campaign: string): string {
  try {
    const u = new URL(url);
    if (!UTM_HOSTS.includes(u.hostname)) return url;
    u.searchParams.set('utm_source', 'newsletter');
    u.searchParams.set('utm_medium', 'email');
    u.searchParams.set('utm_campaign', campaign);
    return u.toString();
  } catch {
    return url;
  }
}

function toIssuePost(m: ModRow): IssuePost {
  const blurb =
    truncateBlurb(m.shortDescription) ??
    truncateBlurb(m.description) ??
    `${humanizeContentType(m.contentType)} added to the catalog in the last two weeks.`;
  return {
    title: m.title,
    url: `${SITE}/mods/${m.id}/`,
    blurb,
    image: m.thumbnail ?? '',
    alt: m.title,
  };
}

function toIssueMod(m: SavedModRow): IssueMod {
  return {
    name: m.title,
    url: `${SITE}/mods/${m.id}/`,
    image: m.thumbnail ?? '',
    category: humanizeContentType(m.contentType),
    saves: m.saves,
  };
}

/**
 * One-per-contentType first (Cass, E191 rider, 2026-10-12): `findRecentMods`
 * orders by download count, and a single busy post (one blog post is scraped
 * into many rows) can fill all six "new this week" slots with the same facet.
 * First pass takes the first row of each contentType in the input order (a
 * null type is its own bucket); the second pass tops up from the remainder,
 * still in input order, so a catalog with fewer types than `need` loses
 * nothing. Pure and order-preserving, so a diverse input is returned unchanged.
 */
export function diversifyByContentType<T extends { contentType: string | null }>(
  rows: readonly T[],
  need: number
): T[] {
  if (need <= 0) return [];
  const seen = new Set<string>();
  const first: T[] = [];
  const rest: T[] = [];
  for (const row of rows) {
    const key = row.contentType ?? '';
    if (seen.has(key)) {
      rest.push(row);
    } else {
      seen.add(key);
      first.push(row);
    }
  }
  return first.concat(rest).slice(0, need);
}

/**
 * One-per-source-post first (Cass, E436, 2026-11-19). `diversifyByContentType` was
 * not enough: one blog listicle is scraped into 20-30 rows, and its rows carry
 * *different* (often wrong) content types, so type diversity happily took five of
 * them. The 11-19 issue-09 dry run had 5 of 6 picks from /sims-4-skincare-cc/
 * (typed furniture, blush, null, clutter, skin) and issue 08 had 3 of 6 from one
 * laundry post. The key is `sourceUrl`; a row without one falls back to its
 * content type, so a source-less input behaves exactly like
 * `diversifyByContentType`. Pure and order-preserving; tops up from the remainder,
 * so a single-post fortnight still fills every slot.
 */
export function diversifyBySourcePost<T extends { contentType: string | null; sourceUrl?: string | null }>(
  rows: readonly T[],
  need: number
): T[] {
  if (need <= 0) return [];
  const seen = new Set<string>();
  const first: T[] = [];
  const rest: T[] = [];
  for (const row of rows) {
    const key = row.sourceUrl ? `post:${row.sourceUrl}` : `type:${row.contentType ?? ''}`;
    if (seen.has(key)) {
      rest.push(row);
    } else {
      seen.add(key);
      first.push(row);
    }
  }
  return first.concat(rest).slice(0, need);
}

/**
 * How many recent rows to over-fetch before the image-host filter (E436). Was
 * `max(need * 5, 25)` = 30: on 11-19 the 30 most-downloaded rows of the 14-day
 * window held 23 creator-hosted thumbnails and only 7 on an allowed host, all from
 * two posts, while the window held 226 allowed-host rows from 10 posts. 200 covers
 * a fortnight (264 rows on 11-19) at a select of eight columns.
 */
export const RECENT_CANDIDATE_TAKE = 200;

/**
 * Pick `need` recent mods with an image on an allowed host
 * (`newsletterIssue.ts` throws otherwise — most mod images are hosted on
 * blog.musthavemods.com, but some source hosts (Patreon, TSR, Tumblr CDNs)
 * are not, so this over-fetches and filters rather than trusting the first
 * page). Starts at ISSUE_WINDOW_DAYS (14 since E358: on a biweekly cadence a
 * 7-day window left the first week of every gap out of every issue) and widens
 * (14d → 21d → 28d) if that doesn't yield enough eligible mods — a slow content
 * fortnight should never crash the send, only reach further back.
 */
async function pickRecentPosts(db: NewsletterDb, now: Date, need: number): Promise<IssuePost[]> {
  const windows = [ISSUE_WINDOW_DAYS, 21, 28];
  for (const days of windows) {
    const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const candidates = await db.findRecentMods({ since, take: Math.max(need * 5, RECENT_CANDIDATE_TAKE) });
    const eligible = candidates.filter((m) => m.thumbnail && isAllowedImageUrl(m.thumbnail));
    if (eligible.length >= Math.min(need, 2)) {
      return diversifyBySourcePost(eligible, need).map(toIssuePost);
    }
  }
  throw new Error(
    `buildWeeklyIssueData: fewer than 2 recent mods with an image on ${ALLOWED_IMAGE_HOSTS.join(
      ' or '
    )} in the last ${windows[windows.length - 1]} days — refusing to send a hollow issue.`
  );
}

async function pickSaved(db: NewsletterDb, need: number): Promise<IssueMod[]> {
  const candidates = await db.findMostSaved({ take: need * 5 });
  return candidates
    .filter((m) => m.thumbnail && isAllowedImageUrl(m.thumbnail))
    .slice(0, need)
    .map(toIssueMod);
}

/** Deterministic weekly rotation through the collection registry — no DB read needed to pick one. */
export function pickCollectionDefinition(now: Date = new Date()): CollectionDefinition {
  const weekIndex = Math.floor(now.getTime() / WEEK_MS);
  const list = SIMS4_COLLECTIONS;
  return list[((weekIndex % list.length) + list.length) % list.length];
}

async function buildCollectionBlock(
  db: NewsletterDb,
  c: CollectionDefinition
): Promise<IssueData['collection']> {
  // Same shape as app/games/[game]/[topic]/page.tsx's fetchCollectionMods:
  // filter facets first, then the shared safety filters every collection
  // page applies — so the count quoted in the email matches the count the
  // linked page actually shows.
  const where: Prisma.ModWhereInput = {
    ...buildWhereClause(c.filter),
    gameVersion: c.game,
    isNSFW: false,
  };
  const count = await db.countMods(where);
  return {
    label: 'If you only click one thing',
    title: c.title,
    url: `${SITE}${collectionHref(c)}`,
    blurb: `${formatCount(count)} ${c.title.toLowerCase()} pieces on the site right now. ${c.tagline}`.trim(),
    ctaLabel: 'Open the collection',
  };
}

const ASKS: [IssueAsk, IssueAsk] = [
  {
    title: 'Save what you like',
    body: 'A free account keeps your finds in one place instead of 30 open tabs.',
    ctaLabel: 'Create a free account',
    ctaUrl: `${SITE}/sign-in/`,
  },
  {
    title: 'Want to skip the wait when you click download?',
    body: 'Become a patron for $3 or more a month and connect Patreon on any download page. Your downloads start right away, with no 10-second wait.',
    ctaLabel: 'Become a patron',
    ctaUrl: 'https://www.patreon.com/musthavemods',
  },
];

/** Builds the full issue. Throws (never sends a placeholder issue) if the catalog can't fill it. */
export async function buildWeeklyIssueData(db: NewsletterDb, opts?: { now?: Date }): Promise<IssueData> {
  const now = opts?.now ?? new Date();
  const number = computeIssueNumber(now);
  const posts = await pickRecentPosts(db, now, 6);
  const saved = await pickSaved(db, 4);
  const collectionDef = pickCollectionDefinition(now);
  const collection = await buildCollectionBlock(db, collectionDef);
  const catalogCount = await db.catalogCount();
  const campaign = `weekly-issue-${pad2(number)}`;

  return {
    number,
    dateLabel: formatDateLabel(now),
    subject: `New on MustHaveMods — ${posts.length} finds from the last two weeks`,
    intro:
      "Here's what's new since the last issue: fresh finds picked from everything added to the catalog in the last two weeks.",
    posts: posts.map((p) => ({ ...p, url: withUtm(p.url, campaign) })),
    collection: { ...collection, url: withUtm(collection.url, campaign) },
    saved: saved.map((m) => ({ ...m, url: withUtm(m.url, campaign) })),
    catalogCount,
    asks: [
      { ...ASKS[0], ctaUrl: withUtm(ASKS[0].ctaUrl, campaign) },
      ASKS[1], // Patreon — off-site, untagged (see withUtm)
    ],
    signoff: "That's it. Next one lands in two weeks. — The MustHaveMods team",
  };
}

/* ------------------------------------------------------------------ */
/* Live send — real DB, real transport. Only sendWeeklyNewsletter()    */
/* below touches either.                                               */
/* ------------------------------------------------------------------ */

/**
 * Same ceiling as `bulkMailer`'s per-hour throttle (`DEFAULT_HOURLY_LIMIT`).
 * A cron `maxDuration` of 300s cannot absorb a throttle sleep across an hour
 * boundary, so one run never attempts more than one hour's worth of mail;
 * anyone past the cap is simply not sent to on this run (`deferred` in the
 * result) rather than the function timing out mid-send.
 */
export const WEEKLY_NEWSLETTER_HARD_CAP = 100;

const LEDGER_PATH = 'reports/funnel/newsletter-sends.jsonl';
const LOG_PATH = 'logs/newsletter-send.log';

/**
 * Counts-only send ledger, same shape as `newsletter-send-test.ts` writes.
 * Best-effort: a Vercel production filesystem is read-only outside `/tmp`, so
 * this write is expected to fail there and is wrapped accordingly — the
 * durable record of a cron send is the `NotificationLog` row below, not this
 * file. Never an address, never a subject with an address in it.
 */
function appendFileLedger(entry: Record<string, unknown>): void {
  const line = JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n';
  for (const path of [LOG_PATH, LEDGER_PATH]) {
    try {
      mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true });
      appendFileSync(path, line);
    } catch {
      // Expected on Vercel (read-only FS outside /tmp) — the DB row is the durable ledger there.
    }
  }
}

/**
 * The narrow slice of `PrismaClient` this module reads. Accepting the client
 * as a parameter (rather than importing `@/lib/prisma` directly) lets the
 * cron route use the shared serverless-safe singleton while a standalone
 * script (`newsletter-preview.ts --weekly`) passes a direct connection
 * (`DIRECT_DATABASE_URL`, `directPrisma()` in `newsletter-send-test.ts`) —
 * the Accelerate-proxied `DATABASE_URL` singleton is Next.js-runtime-only
 * and does not resolve `prisma+postgres://` outside of it.
 */
type PrismaLike = {
  mod: {
    findMany: (args: any) => Promise<ModRow[]>;
    count: (args: any) => Promise<number>;
  };
  favorite: {
    groupBy: (args: any) => Promise<Array<{ modId: string; _count: { modId: number } }>>;
  };
};

/** The only game the issue's "new since the last issue" picks come from (E436). */
export const NEWSLETTER_GAME = 'Sims 4';

export function createPrismaDataSource(prisma: PrismaLike): NewsletterDb {
  return {
    async findRecentMods({ since, take }) {
      return prisma.mod.findMany({
        // Sims 4 only (E436): the list signed up for Sims 4 CC, and the 11-19 28-day
        // window held 55 Minecraft + 10 Stardew rows that a per-post spread would
        // otherwise reach. A row with no gameVersion is kept (legacy rows).
        where: {
          isVerified: true,
          isNSFW: false,
          createdAt: { gte: since },
          thumbnail: { not: null },
          OR: [{ gameVersion: NEWSLETTER_GAME }, { gameVersion: null }],
        },
        orderBy: [{ downloadCount: 'desc' }, { createdAt: 'desc' }],
        take,
        select: {
          id: true,
          title: true,
          thumbnail: true,
          shortDescription: true,
          description: true,
          contentType: true,
          downloadCount: true,
          createdAt: true,
          sourceUrl: true,
        },
      });
    },
    async findMostSaved({ take }) {
      const grouped = await prisma.favorite.groupBy({
        by: ['modId'],
        _count: { modId: true },
        orderBy: { _count: { modId: 'desc' } },
        take: take * 5,
      });
      if (!grouped.length) return [];
      const mods = await prisma.mod.findMany({
        where: { id: { in: grouped.map((g) => g.modId) }, isVerified: true, isNSFW: false },
        select: {
          id: true,
          title: true,
          thumbnail: true,
          shortDescription: true,
          description: true,
          contentType: true,
          downloadCount: true,
          createdAt: true,
        },
      });
      const byId = new Map(mods.map((m) => [m.id, m]));
      const out: SavedModRow[] = [];
      for (const g of grouped) {
        const m = byId.get(g.modId);
        if (m) out.push({ ...m, saves: g._count.modId });
      }
      return out;
    },
    async countMods(where) {
      return prisma.mod.count({ where });
    },
    async catalogCount() {
      return prisma.mod.count({ where: { isVerified: true, isNSFW: false } });
    },
  };
}

/**
 * Builds this week's issue against the real database (via the shared,
 * serverless-safe `@/lib/prisma` singleton), without sending anything. Used
 * by `sendWeeklyNewsletter` below, which always runs inside the Next.js
 * route runtime. A standalone script (e.g. `newsletter-preview.ts --weekly`)
 * cannot use this — it must build its own `createPrismaDataSource(directPrisma())`
 * with a direct `DIRECT_DATABASE_URL` connection instead (see that script).
 */
export async function buildLiveWeeklyIssueData(opts?: { now?: Date }): Promise<IssueData> {
  const { prisma } = await import('../prisma');
  return buildWeeklyIssueData(createPrismaDataSource(prisma), opts);
}

export interface WeeklySendResult {
  success: boolean;
  skipped?: boolean;
  reason?: string;
  /** `dry` = rendered and counted only, nothing reached a transport. Absent when `skipped`. */
  mode?: 'dry' | 'live';
  issueNumber?: number;
  /** GA4 `utm_campaign` every on-site link in the issue carries, e.g. `weekly-issue-05`. */
  campaign?: string;
  subject?: string;
  recipients?: number;
  attempted?: number;
  sent?: number;
  failed?: number;
  skippedRecipients?: number;
  deferred?: number;
  /** Dropped because they unsubscribed (durable `email_suppressions` list). */
  suppressedCount?: number;
  excludedCount?: number;
  /** Of `excludedCount`, how many were scripted-shaped sign-ups (`SCRIPTED_SIGNUP_HASHES`, E270). */
  scriptedExcludedCount?: number;
  hardCap?: number;
  /**
   * One entry per recipient the transport rejected synchronously on a LIVE run:
   * `sha256(lower(trim(email)))` (same as `hashRecipient`, i.e. the exact form
   * `EXCLUDED_RECIPIENT_HASHES` takes) plus the SMTP status code if the error
   * carried one. Never the address, never the error text (SMTP errors echo the
   * recipient). Absent on a dry run and on a live run with no rejects.
   */
  rejects?: RejectRecord[];
  /**
   * Set when the hard cap deferred anyone: the `waitlist` position
   * (`<createdAt ISO>~<row id>`, never an address) of the last recipient this
   * run attempted. Pass it back as `resumeAfter` (script: `--resume-after`) to
   * send the same issue to exactly the deferred tail, no one twice (E205).
   */
  resumeCursor?: string;
  /** Echo of the `resumeAfter` this run started from, if any. */
  resumedAfter?: string;
}

const CURSOR_SEP = '~';

/** `<ISO>~<id>` → parts, or throws: a malformed cursor must never silently mean "from the start". */
export function parseResumeCursor(cursor: string): { createdAt: Date; id: string } {
  const i = cursor.indexOf(CURSOR_SEP);
  const createdAt = new Date(i > 0 ? cursor.slice(0, i) : 'invalid');
  const id = i > 0 ? cursor.slice(i + 1) : '';
  if (Number.isNaN(createdAt.getTime()) || !/^[a-z0-9]+$/i.test(id)) {
    throw new Error('sendWeeklyNewsletter: malformed resumeAfter cursor (expected <ISO createdAt>~<waitlist id>)');
  }
  return { createdAt, id };
}

export function formatResumeCursor(row: { createdAt: Date; id: string }): string {
  return `${row.createdAt.toISOString()}${CURSOR_SEP}${row.id}`;
}

export interface RejectRecord {
  hash: string;
  /** Enhanced status (`5.1.1`) or basic reply code (`550`) parsed from the error; null if none. */
  code: string | null;
}

/**
 * Extract only a status code from a transport error — the rest of the string
 * is discarded because SMTP servers routinely quote the rejected address.
 */
export function smtpStatusCode(error: string | undefined): string | null {
  if (!error) return null;
  const enhanced = error.match(/\b([245]\.\d{1,3}\.\d{1,3})\b/);
  if (enhanced) return enhanced[1];
  const basic = error.match(/\b([45]\d\d)\b/);
  return basic ? basic[1] : null;
}

/**
 * Hashes of the recipients a live send did not deliver (E205, 2026-10-14).
 * Issue 05's single 550 was unrecoverable: the ledger stored `failed: 1` and
 * no DSN ever reached the mailbox, so issue 06 re-attempts the same address.
 * Recording the hash at the moment of the reject lets the next issue add it to
 * `EXCLUDED_RECIPIENT_HASHES` without a mailbox read. Sorted, so the row does
 * not leak send order.
 */
export function collectRejects(
  results: ReadonlyArray<{ email: string; sent: boolean; preview?: unknown; error?: string }> | undefined
): RejectRecord[] {
  if (!results) return [];
  return results
    .filter((r) => !r.sent && !r.preview)
    .map((r) => ({ hash: hashRecipient(r.email), code: smtpStatusCode(r.error) }))
    .sort((a, b) => a.hash.localeCompare(b.hash));
}

/**
 * The slice of `PrismaClient` the send path reads and writes. The cron route
 * passes nothing and gets the shared serverless-safe singleton; the standalone
 * script passes a direct connection (`directPrisma()` in
 * `newsletter-send-test.ts`), because the Accelerate-proxied singleton is
 * Next.js-runtime-only.
 */
export type WeeklySendPrisma = PrismaLike & {
  waitlist: { findMany: (args: any) => Promise<Array<{ email: string; createdAt?: Date; id?: string }>> };
  notificationLog: { create: (args: any) => Promise<unknown> };
  /** Durable unsubscribe list; `sendBulk` refuses a live send without it. */
  emailSuppression: SuppressionDb['emailSuppression'];
};

export interface WeeklySendOptions {
  /**
   * Render and count only. `sendBulk` never touches a transport on a dry run,
   * so a dry run is allowed WITHOUT `NEWSLETTER_WEEKLY_ENABLED` — it is the
   * recipient-count preflight the Tier 1 send row asks for. A live send still
   * needs the flag, whoever the caller is.
   */
  dryRun?: boolean;
  /** Injected client; defaults to `@/lib/prisma`. */
  prisma?: WeeklySendPrisma;
  /** Ledger tag for who triggered the run. */
  source?: 'cron' | 'script';
  /** Issue date (number, label, 7-day window). Defaults to now. */
  now?: Date;
  /**
   * Resume cursor from a previous run's `resumeCursor`: only `waitlist` rows
   * strictly after it (createdAt, then id) are recipients. Rows are always read
   * in that stable order, so a cursor is robust to unsubscribes (deleted rows)
   * and to new signups (they sort after every existing cursor).
   */
  resumeAfter?: string;
  /**
   * A hand-built issue (e.g. a seasonal one from `newsletterSpecialIssues.ts`)
   * sent through this same path instead of the DB-built biweekly issue. Same
   * recipients, exclusions, unsubscribe list, hard cap, resume cursor and ledger;
   * only the content and the `campaign` (ledger kind + utm tag) differ.
   */
  special?: { campaign: string; issue: IssueData };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * The only function the cron route calls, and the only send path the
 * `newsletter-send-test.ts --weekly` script uses (E184, 2026-10-11) — one
 * recipient rule, one exclusion list, one template, whoever triggers it.
 * Re-checks `NEWSLETTER_WEEKLY_ENABLED` itself for every LIVE send (the route
 * already gates on it) so no future caller — an admin button, a script, a
 * test — can trigger a live send just by skipping the route. Recipients are
 * every `waitlist` row (the same single/double opt-in universe `--from-db`
 * uses for the manual issue send) minus the hard-bounce exclusion list, minus
 * the durable unsubscribe list (`email_suppressions`, applied inside sendBulk).
 */
export async function sendWeeklyNewsletter(opts: WeeklySendOptions = {}): Promise<WeeklySendResult> {
  const dryRun = opts.dryRun === true;
  const mode: 'dry' | 'live' = dryRun ? 'dry' : 'live';
  const source = opts.source ?? 'cron';

  if (!dryRun && process.env.NEWSLETTER_WEEKLY_ENABLED !== 'true') {
    return { success: true, skipped: true, reason: 'NEWSLETTER_WEEKLY_ENABLED is not "true"' };
  }

  const resumeFrom = opts.resumeAfter ? parseResumeCursor(opts.resumeAfter) : null;
  const prisma: WeeklySendPrisma = opts.prisma ?? (await import('../prisma')).prisma;
  const issue = opts.special
    ? opts.special.issue
    : await buildWeeklyIssueData(createPrismaDataSource(prisma), { now: opts.now });

  // Stable order (oldest first, id tie-break) so the hard cap defers a well-defined
  // tail and `resumeCursor` can name where it starts. Before E205 there was no
  // orderBy: issue 06's dry run had 132 recipients against the 100 cap, and which
  // 32 were deferred was whatever order Postgres returned.
  const rows = await prisma.waitlist.findMany({
    select: { email: true, createdAt: true, id: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    ...(resumeFrom
      ? {
          where: {
            OR: [
              { createdAt: { gt: resumeFrom.createdAt } },
              { createdAt: resumeFrom.createdAt, id: { gt: resumeFrom.id } },
            ],
          },
        }
      : {}),
  });
  const rowByEmail = new Map<string, { createdAt?: Date; id?: string }>();
  for (const r of rows) {
    const e = r.email.trim().toLowerCase();
    if (e.includes('@') && !rowByEmail.has(e)) rowByEmail.set(e, r);
  }
  const allEmails = Array.from(rowByEmail.keys());
  const { kept: recipients, excluded } = partitionExcluded(allEmails);
  const scriptedExcludedCount = excluded.filter(isScriptedRecipient).length;

  const campaign = opts.special?.campaign ?? `weekly-issue-${pad2(issue.number)}`;
  const kind = campaign;

  if (!recipients.length) {
    const summary: WeeklySendResult = {
      success: true,
      mode,
      issueNumber: issue.number,
      campaign,
      subject: issue.subject,
      recipients: 0,
      attempted: 0,
      sent: 0,
      failed: 0,
      excludedCount: excluded.length,
      scriptedExcludedCount,
      hardCap: WEEKLY_NEWSLETTER_HARD_CAP,
    };
    appendFileLedger({ kind, subject: issue.subject, mode, source, ...summary });
    if (!dryRun) await writeNotificationLog(prisma, kind, issue.subject, summary, true);
    return summary;
  }

  const postalAddress = resolvePostalAddress();
  // Brand links get the same campaign tag as the content, so every on-site click attributes.
  const homeUrl = withUtm(`${SITE}/`, campaign);
  const result = await sendBulk({
    recipients,
    dryRun,
    maxMessages: WEEKLY_NEWSLETTER_HARD_CAP,
    site: SITE,
    replyTo: REPLY_TO,
    fromName: 'MustHaveMods',
    postalAddress,
    suppressionLookup: suppressionLookupFor(prisma),
    build: ({ unsubscribeUrl }) => renderIssue(issue, { unsubscribeUrl, postalAddress, site: SITE, homeUrl }),
  });

  const summary: WeeklySendResult = {
    success: result.failed === 0,
    mode,
    issueNumber: issue.number,
    campaign,
    subject: issue.subject,
    recipients: recipients.length,
    attempted: result.attempted,
    sent: result.sent,
    failed: result.failed,
    skippedRecipients: result.skipped.length,
    deferred: result.deferred.length,
    suppressedCount: result.suppressed?.length ?? 0,
    excludedCount: excluded.length,
    scriptedExcludedCount,
    hardCap: WEEKLY_NEWSLETTER_HARD_CAP,
  };
  if (!dryRun) {
    const rejects = collectRejects(result.results);
    if (rejects.length) summary.rejects = rejects;
  }
  if (resumeFrom) summary.resumedAfter = opts.resumeAfter;
  if (result.deferred.length) {
    // sendBulk attempts a prefix of its valid list and defers the rest, in order,
    // so the last recipient before the first deferred one is the cursor.
    const firstDeferred = recipients.indexOf(result.deferred[0]);
    const last = firstDeferred > 0 ? rowByEmail.get(recipients[firstDeferred - 1]) : undefined;
    if (last?.createdAt instanceof Date && last.id) summary.resumeCursor = formatResumeCursor({ createdAt: last.createdAt, id: last.id });
  }
  appendFileLedger({
    kind,
    subject: issue.subject,
    mode,
    source,
    site: SITE,
    transport: result.transport,
    batches: result.batches,
    hourlyLimit: result.hourlyLimit,
    ...summary,
  });
  // A dry run is a preflight, not a send: the durable DB ledger records sends only.
  if (!dryRun) await writeNotificationLog(prisma, kind, issue.subject, summary, summary.success);
  return summary;
}

/**
 * Durable ledger row for a cron send. `NotificationLog` already exists (no
 * schema change) and is the one write in this module guaranteed to persist
 * on Vercel's read-only production filesystem. Counts only, in `body` as
 * JSON — never a recipient address. The one per-recipient field is `rejects`
 * (hash + status code, E205), so a cron send's rejects survive there too.
 */
async function writeNotificationLog(
  prisma: WeeklySendPrisma,
  event: string,
  subject: string,
  summary: WeeklySendResult,
  success: boolean
): Promise<void> {
  try {
    await prisma.notificationLog.create({
      data: {
        type: 'digest',
        channel: 'email',
        event,
        subject,
        body: JSON.stringify(summary),
        success,
      },
    });
  } catch (e) {
    console.warn(`[weekly-newsletter] NotificationLog write failed: ${String(e).slice(0, 160)}`);
  }
}
