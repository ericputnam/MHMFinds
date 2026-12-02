import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NextRequest } from 'next/server';

import {
  CREATORS_HARD_CAP,
  DEFAULT_DAYS,
  HARD_CAP,
  INDEXNOW_ENDPOINT,
  INDEXNOW_KEY,
  KEY_FILE_TIMEOUT_MS,
  KEY_RE,
  SUBMIT_TIMEOUT_MS,
  SITE_HOST,
  buildPayload,
  capCeiling,
  changedCreatorSlugs,
  checkKeyFile,
  collectionUrls,
  NEXTJS_CONTENT_HUBS,
  NEXTJS_NOT_PUSHED,
  creatorUrl,
  exitCodeFor,
  interpretResponse,
  isCanonicalUrl,
  keyFilePath,
  keyLocation,
  modUrl,
  parseArgs,
  parseCreatorSlugList,
  parsePathList,
  pathUrls,
  pickCreatorSlugs,
  postIndexNow,
  resolveCap,
  selectUrls,
  summaryLine,
  modsCheck,
  ageHours,
} from '../../scripts/agents/indexnow-lib';
import { fetchWpGuidesModifiedSince, wpModifiedAfterParam } from '@/lib/seo/wpGuides';
import { SIMS4_COLLECTIONS } from '@/lib/collections';
import { getAllGameSlugs } from '@/lib/gameRoutes';
import { readFileSync as readFileSyncE335 } from 'node:fs';
import { join as joinE335 } from 'node:path';

vi.mock('next-auth/jwt', () => ({ getToken: vi.fn() }));

const ROOT = join(__dirname, '..', '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
/** Source-level guards must not pass or fail on their own documentation. */
const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/**
 * IndexNow (E47) — the first thing ever shipped for Bing, the site's #2
 * channel (17,032 sessions/7d on 2026-09-12, 8.6x Google). Three invariants:
 * the public key file is served from the app root and bypasses the
 * WordPress proxy; every URL we submit is the trailing-slash canonical on the
 * apex host; and the script cannot send anything without --apply.
 */

describe('the key and its public file', () => {
  it('is a valid IndexNow key (8–128 chars of [a-zA-Z0-9-])', () => {
    expect(INDEXNOW_KEY).toMatch(KEY_RE);
  });

  it('is served from public/<key>.txt with a body equal to the key', () => {
    const file = join(ROOT, 'public', `${INDEXNOW_KEY}.txt`);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, 'utf8').trim()).toBe(INDEXNOW_KEY);
  });

  it('keyLocation is the apex host root, not the blog subdomain', () => {
    expect(keyFilePath()).toBe(`/${INDEXNOW_KEY}.txt`);
    expect(keyLocation()).toBe(`https://musthavemods.com/${INDEXNOW_KEY}.txt`);
  });

  it('is not read from an env var (the key is public by design; env vars are Tier 2)', () => {
    const lib = stripComments(read('scripts/agents/indexnow-lib.ts'));
    const script = stripComments(read('scripts/agents/indexnow-submit.ts'));
    expect(lib).not.toMatch(/process\.env\.\w*INDEXNOW/);
    expect(script).not.toMatch(/process\.env\.\w*INDEXNOW/);
    expect(lib).toMatch(new RegExp(`INDEXNOW_KEY = '${INDEXNOW_KEY}'`));
  });
});

describe('the key file bypasses the WordPress catch-all proxy', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response('<html><head></head><body>wp</body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('middleware passes /<key>.txt through to Next.js without proxying', async () => {
    const { middleware } = await import('@/middleware');
    const res = await middleware(new NextRequest(`https://musthavemods.com/${INDEXNOW_KEY}.txt`));
    expect(fetchMock).not.toHaveBeenCalled();
    // NextResponse.next() carries the x-middleware-next marker; a proxy or redirect would not.
    expect(res?.headers.get('x-middleware-next')).toBe('1');
    expect(res?.status).toBe(200);
  });

  it('the same segment without a dot WOULD be proxied — the dot is the load-bearing part', async () => {
    const { middleware } = await import('@/middleware');
    await middleware(new NextRequest(`https://musthavemods.com/${INDEXNOW_KEY}txt`));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('blog.musthavemods.com');
  });

  it('the catch-all still skips dotted first segments at the source level', () => {
    const mw = stripComments(read('middleware.ts'));
    expect(mw).toMatch(/!firstSegment\.includes\('\.'\)/);
  });
});

describe('isCanonicalUrl', () => {
  it('accepts trailing-slash apex URLs and dotted root files', () => {
    expect(isCanonicalUrl('https://musthavemods.com/')).toBe(true);
    expect(isCanonicalUrl('https://musthavemods.com/mods/abc123/')).toBe(true);
    expect(isCanonicalUrl('https://musthavemods.com/games/sims-4/hair-cc/')).toBe(true);
    expect(isCanonicalUrl('https://musthavemods.com/llms.txt')).toBe(true);
  });

  it('rejects slashless paths (308 targets), the blog host, http, queries and fragments', () => {
    expect(isCanonicalUrl('https://musthavemods.com/mods/abc123')).toBe(false);
    expect(isCanonicalUrl('https://blog.musthavemods.com/sims-4-hair-cc/')).toBe(false);
    expect(isCanonicalUrl('http://musthavemods.com/mods/abc123/')).toBe(false);
    expect(isCanonicalUrl('https://musthavemods.com/?category=hair')).toBe(false);
    expect(isCanonicalUrl('https://musthavemods.com/mods/abc123/#top')).toBe(false);
    expect(isCanonicalUrl('not a url')).toBe(false);
  });
});

describe('URL builders', () => {
  it('modUrl is the trailing-slash canonical', () => {
    expect(modUrl('cmr5jdnta0ahn2cf8kaj5gfcu')).toBe('https://musthavemods.com/mods/cmr5jdnta0ahn2cf8kaj5gfcu/');
  });

  it('collectionUrls covers the homepage, every game hub and every registry collection, all canonical', () => {
    const urls = collectionUrls();
    expect(urls[0]).toBe('https://musthavemods.com/');
    expect(urls).toContain('https://musthavemods.com/games/sims-4/');
    for (const c of SIMS4_COLLECTIONS) {
      expect(urls).toContain(`https://musthavemods.com/games/${c.gameSlug}/${c.slug}/`);
    }
    // homepage + every game hub + the E335 content hubs + every collection
    expect(urls.length).toBe(1 + getAllGameSlugs().length + NEXTJS_CONTENT_HUBS.length + SIMS4_COLLECTIONS.length);
    for (const u of urls) expect(isCanonicalUrl(u)).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
  });
});

describe('selectUrls', () => {
  it('puts collections first, then mods, deduplicated', () => {
    const sel = selectUrls({ modIds: ['a', 'b', 'a', ' ', 'c'], includeCollections: true, cap: HARD_CAP });
    expect(sel.collections).toBe(collectionUrls().length);
    expect(sel.mods).toBe(3);
    expect(sel.urls.slice(-3)).toEqual([modUrl('a'), modUrl('b'), modUrl('c')]);
    expect(sel.dropped).toEqual([]);
    expect(sel.capped).toBe(false);
  });

  it('honours --no-collections', () => {
    const sel = selectUrls({ modIds: ['a'], includeCollections: false, cap: HARD_CAP });
    expect(sel.collections).toBe(0);
    expect(sel.urls).toEqual([modUrl('a')]);
  });

  it('never exceeds the cap and flags truncation', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `id${i}`);
    const sel = selectUrls({ modIds: ids, includeCollections: false, cap: 10 });
    expect(sel.urls.length).toBe(10);
    expect(sel.capped).toBe(true);
  });

  it('the hard cap wins over any requested cap', () => {
    const ids = Array.from({ length: HARD_CAP + 50 }, (_, i) => `id${i}`);
    const sel = selectUrls({ modIds: ids, includeCollections: false, cap: 999_999 });
    expect(sel.urls.length).toBe(HARD_CAP);
    expect(sel.capped).toBe(true);
    expect(resolveCap(999_999)).toBe(HARD_CAP);
    expect(resolveCap(0)).toBe(1);
    expect(resolveCap(NaN)).toBe(HARD_CAP);
    expect(resolveCap(undefined)).toBe(HARD_CAP);
  });

  it('every selected URL is canonical (trailing slash, apex host)', () => {
    const sel = selectUrls({ modIds: ['x', 'y'], includeCollections: true, cap: HARD_CAP });
    for (const u of sel.urls) {
      expect(u.startsWith('https://musthavemods.com/')).toBe(true);
      expect(u.endsWith('/')).toBe(true);
    }
  });

  it('is empty-safe', () => {
    const sel = selectUrls({ modIds: [], includeCollections: false, cap: HARD_CAP });
    expect(sel).toEqual({ urls: [], mods: 0, collections: 0, creators: 0, guides: 0, dropped: [], capped: false });
  });
});

/**
 * E95 (2026-09-24): the 541 /creator/[slug]/ pages shipped 09-23 (E85) and
 * reached Bing only via a sitemap. `--creators` pushes them through IndexNow
 * from the same query the sitemap serves. Invariants: creator URLs are the
 * trailing-slash canonical; they come LAST so the daily payload is never
 * displaced; the ceiling lifts to CREATORS_HARD_CAP and no further; and the
 * daily runner never passes the flag.
 */
describe('creator pages (E95)', () => {
  it('creatorUrl is the trailing-slash canonical built from creatorHref', () => {
    expect(creatorUrl('ravasheen')).toBe('https://musthavemods.com/creator/ravasheen/');
    expect(isCanonicalUrl(creatorUrl('little-ms-sam'))).toBe(true);
  });

  it('orders collections, then mods, then creators, and counts each', () => {
    const sel = selectUrls({
      modIds: ['m1', 'm2'],
      creatorSlugs: ['c1', ' ', 'c2', 'c1'],
      includeCollections: true,
      cap: HARD_CAP,
    });
    expect(sel.collections).toBe(collectionUrls().length);
    expect(sel.mods).toBe(2);
    expect(sel.creators).toBe(2);
    expect(sel.urls.slice(-4)).toEqual([modUrl('m1'), modUrl('m2'), creatorUrl('c1'), creatorUrl('c2')]);
    expect(sel.dropped).toEqual([]);
    expect(sel.capped).toBe(false);
  });

  it('when the cap bites, creators are truncated before any mod is', () => {
    const sel = selectUrls({
      modIds: ['m1', 'm2', 'm3'],
      creatorSlugs: ['c1', 'c2', 'c3'],
      includeCollections: false,
      cap: 4,
    });
    expect(sel.mods).toBe(3);
    expect(sel.creators).toBe(1);
    expect(sel.capped).toBe(true);
  });

  it('the ceiling lifts to CREATORS_HARD_CAP for a creators run and no further', () => {
    expect(CREATORS_HARD_CAP).toBeGreaterThan(HARD_CAP);
    expect(CREATORS_HARD_CAP).toBeLessThan(5000); // still catches a 16K-row enumeration bug
    expect(resolveCap(undefined, CREATORS_HARD_CAP)).toBe(CREATORS_HARD_CAP);
    expect(resolveCap(800, CREATORS_HARD_CAP)).toBe(800);
    expect(resolveCap(999_999, CREATORS_HARD_CAP)).toBe(CREATORS_HARD_CAP);
    expect(resolveCap(999_999, 999_999)).toBe(CREATORS_HARD_CAP);
    // Without the creators ceiling, HARD_CAP still wins.
    expect(resolveCap(800)).toBe(HARD_CAP);
    const slugs = Array.from({ length: CREATORS_HARD_CAP + 50 }, (_, i) => `c${i}`);
    const sel = selectUrls({ modIds: [], creatorSlugs: slugs, includeCollections: false, cap: 999_999, ceiling: CREATORS_HARD_CAP });
    expect(sel.urls.length).toBe(CREATORS_HARD_CAP);
    expect(sel.capped).toBe(true);
  });

  it('parseArgs: --creators lifts the cap ceiling regardless of flag order; without it the cap is unchanged', () => {
    expect(parseArgs([]).creators).toBe(false);
    expect(capCeiling({ creators: false })).toBe(HARD_CAP);
    expect(capCeiling({ creators: true })).toBe(CREATORS_HARD_CAP);
    expect(parseArgs(['--creators'])).toMatchObject({ creators: true, cap: CREATORS_HARD_CAP });
    expect(parseArgs(['--creators', '--cap', '800']).cap).toBe(800);
    expect(parseArgs(['--cap', '800', '--creators']).cap).toBe(800);
    expect(parseArgs(['--cap=5000', '--creators']).cap).toBe(CREATORS_HARD_CAP);
    expect(parseArgs(['--cap', '800']).cap).toBe(HARD_CAP);
  });

  it('the script and the creators sitemap read the same population (lib/creators.ts listCreators)', () => {
    const script = stripComments(read('scripts/agents/indexnow-submit.ts'));
    const sitemap = stripComments(read('app/sitemap-creators.xml/route.ts'));
    const lib = stripComments(read('lib/creators.ts'));
    expect(script).toMatch(/const \{ listCreators \} = await import\('\.\.\/\.\.\/lib\/creators'\)/);
    expect(sitemap).toMatch(/import \{ listCreators[^}]*\} from '\.\.\/\.\.\/lib\/creators'/);
    // One query, filtered once: the junk-slug filter lives in the lib, not in each consumer.
    expect(lib).toMatch(/export async function listCreators\(/);
    expect(lib).toMatch(/isJunkAuthorSlug\(r\.slug\)/);
    expect(sitemap).not.toMatch(/isJunkAuthorSlug/);
    expect(script).not.toMatch(/isJunkAuthorSlug/);
    expect(script).toMatch(/if \(args\.creators( \|\| args\.creatorsChanged)?\)/);
  });

  it('the daily runner does NOT pass --creators (the daily cap stays HARD_CAP)', () => {
    const runner = read('scripts/agents/run-funnel-daily.sh');
    // `--creators-changed` (E218) is allowed; the bare full-population flag is not.
    expect(runner).not.toMatch(/indexnow-submit\.ts[^\n]*--creators(?![-\w])/);
  });

  it('E218: the daily runner pushes changed creator pages (--creators-changed) on the --apply line', () => {
    const runner = read('scripts/agents/run-funnel-daily.sh')
      .split('\n')
      .filter((l) => !l.trim().startsWith('#'))
      .join('\n');
    expect(runner).toMatch(/indexnow-submit\.ts --apply[^\n]*--creators-changed/);
  });

  it('E441: --paths takes clean apex paths only, keeps order, dedups, and does not lift the cap', () => {
    expect(parseArgs([]).paths).toEqual([]);
    const a = parseArgs(['--paths=/sims-4-new-year-cc/,/games/sims-4/christmas-cc/,/sims-4-new-year-cc/']);
    expect(a.paths).toEqual(['/sims-4-new-year-cc/', '/games/sims-4/christmas-cc/']);
    expect(a.cap).toBe(HARD_CAP);
    expect(parseArgs(['--paths', '/a/']).paths).toEqual(['/a/']);
    // A full URL, a slashless path (308 target), a query and the blog host are refused before the POST body.
    expect(parsePathList('https://musthavemods.com/a/,/no-slash,/q/?x=1,blog.musthavemods.com/a/, /ok/ ')).toEqual(['/ok/']);
    expect(pathUrls(['/sims-4-new-year-cc/'])).toEqual(['https://musthavemods.com/sims-4-new-year-cc/']);
    const sel = selectUrls({ modIds: [], guideUrls: pathUrls(['/sims-4-new-year-cc/']), includeCollections: false, cap: 10 });
    expect(sel.urls).toEqual(['https://musthavemods.com/sims-4-new-year-cc/']);
    expect(sel.guides).toBe(1);
  });

  it('E218: --creators-changed does not lift the cap; --creators-days parses both forms', () => {
    const a = parseArgs(['--creators-changed']);
    expect(a).toMatchObject({ creators: false, creatorsChanged: true, creatorsDays: null, cap: HARD_CAP });
    expect(capCeiling(a)).toBe(HARD_CAP);
    expect(parseArgs(['--creators-changed', '--cap', '800']).cap).toBe(HARD_CAP);
    expect(parseArgs(['--creators-days', '21']).creatorsDays).toBe(21);
    expect(parseArgs(['--creators-days=21']).creatorsDays).toBe(21);
    expect(parseArgs(['--creators-days', 'x']).creatorsDays).toBe(null);
    expect(parseArgs(['--creators-days', '0']).creatorsDays).toBe(null);
  });

  it('E218: changedCreatorSlugs keeps only pages whose newest mod is at/after since, order preserved', () => {
    const since = new Date('2026-10-14T00:00:00Z');
    const rows = [
      { slug: 'big', latest: new Date('2026-10-15T10:00:00Z') },
      { slug: 'stale', latest: new Date('2026-09-01T00:00:00Z') },
      { slug: 'edge', latest: new Date('2026-10-14T00:00:00Z') },
      { slug: 'just-before', latest: new Date('2026-10-13T23:59:59Z') },
      { slug: 'none', latest: null },
    ];
    expect(changedCreatorSlugs(rows, since)).toEqual(['big', 'edge']);
    expect(changedCreatorSlugs([], since)).toEqual([]);
  });

  it('E218: the script filters the listCreators population (never a second query) for --creators-changed', () => {
    const script = stripComments(read('scripts/agents/indexnow-submit.ts'));
    expect(script).toMatch(/if \(args\.creators \|\| args\.creatorsChanged\)/);
    expect(script).toMatch(/changedSince \? changedCreatorSlugs\(rows, changedSince\) : rows\.map/);
    // A full --creators run wins over --creators-changed.
    expect(script).toMatch(/const changedSince = args\.creators\s*\?\s*null/);
  });

  it('E303: --creator-slugs parses both forms, cleans the list, and does not lift the cap', () => {
    expect(parseArgs([]).creatorSlugs).toEqual([]);
    expect(parseArgs(['--creator-slugs=giuliettasims,leosims']).creatorSlugs).toEqual(['giuliettasims', 'leosims']);
    expect(parseArgs(['--creator-slugs', 'a-b,c']).creatorSlugs).toEqual(['a-b', 'c']);
    const a = parseArgs(['--creator-slugs=a,b', '--cap', '800']);
    expect(a).toMatchObject({ creators: false, creatorsChanged: false, cap: HARD_CAP });
    expect(capCeiling(a)).toBe(HARD_CAP);
    // Whitespace, case, duplicates, URLs and empty items never become lookup keys.
    expect(parseCreatorSlugList(' A , b,,B, https://musthavemods.com/creator/x/ ,c d, under_score ')).toEqual(['a', 'b']);
    expect(parseCreatorSlugList(undefined)).toEqual([]);
    expect(parseCreatorSlugList('')).toEqual([]);
  });

  it('E303: pickCreatorSlugs keeps only listed slugs, in requested order, and names the rest', () => {
    const rows = [{ slug: 'leosims' }, { slug: 'giuliettasims' }, { slug: 'other' }];
    expect(pickCreatorSlugs(rows, ['giuliettasims', 'nope', 'leosims'])).toEqual({
      found: ['giuliettasims', 'leosims'],
      missing: ['nope'],
    });
    expect(pickCreatorSlugs([], ['x'])).toEqual({ found: [], missing: ['x'] });
    expect(pickCreatorSlugs(rows, [])).toEqual({ found: [], missing: [] });
  });

  it('E303: the script validates --creator-slugs against the listCreators population before selecting', () => {
    const script = stripComments(read('scripts/agents/indexnow-submit.ts'));
    expect(script).toMatch(/else if \(args\.creatorSlugs\.length > 0\)/);
    expect(script).toMatch(/const listed = await fetchCreatorSlugs\(null\)/);
    expect(script).toMatch(/pickCreatorSlugs\(listed\.map\(\(slug\) => \(\{ slug \}\)\), args\.creatorSlugs\)/);
    expect(script).toMatch(/creatorSlugs = picked\.found/);
  });
});

describe('buildPayload', () => {
  it('matches the IndexNow batch schema with host, key, keyLocation and urlList', () => {
    const p = buildPayload([modUrl('a'), modUrl('b')]);
    expect(p).toEqual({
      host: SITE_HOST,
      key: INDEXNOW_KEY,
      keyLocation: `https://musthavemods.com/${INDEXNOW_KEY}.txt`,
      urlList: [modUrl('a'), modUrl('b')],
    });
    expect(INDEXNOW_ENDPOINT).toBe('https://api.indexnow.org/indexnow');
  });
});

describe('interpretResponse / exit codes', () => {
  it('200 and 202 are success; 4xx are named failures', () => {
    expect(interpretResponse(200).ok).toBe(true);
    expect(interpretResponse(202).ok).toBe(true);
    expect(interpretResponse(403)).toEqual({ ok: false, reason: 'key-not-valid' });
    expect(interpretResponse(422).ok).toBe(false);
    expect(interpretResponse(429).reason).toBe('too-many-requests');
    expect(interpretResponse(500).reason).toBe('http-500');
  });

  it('keeps the house 0 / 2 / 1 discipline', () => {
    expect(exitCodeFor('OK')).toBe(0);
    expect(exitCodeFor('DRY-RUN')).toBe(0);
    expect(exitCodeFor('COULD-NOT-RUN')).toBe(2);
    expect(exitCodeFor('FAIL')).toBe(1);
  });
});

describe('summaryLine', () => {
  it('is one line with every field in fixed order', () => {
    const line = summaryLine({
      when: new Date('2026-09-14T11:00:00.123Z'),
      mode: 'live',
      status: 'OK',
      urls: 42,
      mods: 22,
      collections: 20,
      dropped: 0,
      cap: 500,
      days: 7,
      http: 200,
      reason: 'ok',
    });
    expect(line).toBe('2026-09-14T11:00:00Z indexnow mode=live status=OK urls=42 mods=22 newest_mod_age_h=- mods_check=- collections=20 creators=0 guides=0 guides_fetch=- dropped=0 cap=500 days=7 http=200 reason=ok');
    expect(line.includes('\n')).toBe(false);
  });

  it('prints "-" for unknown http and reason', () => {
    const line = summaryLine({ when: new Date(0), mode: 'dry-run', status: 'DRY-RUN', urls: 0, mods: 0, collections: 0, dropped: 0, cap: 500, days: 7 });
    expect(line).toContain('http=- reason=-');
  });
});

/**
 * E177: `mods=0` was unfalsifiable — 6 of 14 runner lines 09-23→10-07 read mods=0 and none said
 * whether ingest had created nothing or the selection missed rows (10-07: 12:54Z mods=0, 12:57Z
 * mods=78). The line now carries the newest eligible row's age and a self-grading mods_check.
 */
describe('newest_mod_age_h / mods_check (E177)', () => {
  const when = new Date('2026-10-07T12:54:30Z');
  const base = { when, mode: 'live' as const, status: 'OK' as const, urls: 33, collections: 31, dropped: 0, cap: 500, days: 2 };

  it('mods=0 with the newest row older than the window reads no-new-rows', () => {
    const line = summaryLine({ ...base, mods: 0, newestModAgeH: 71.3 });
    expect(line).toContain('mods=0 newest_mod_age_h=71.3 mods_check=no-new-rows ');
  });

  it('mods=0 with an eligible row inside the window reads MISMATCH', () => {
    expect(modsCheck(0, 47.9, 2)).toBe('MISMATCH');
    expect(modsCheck(0, 48, 2)).toBe('MISMATCH'); // exactly on the boundary is inside the window
    expect(modsCheck(0, 48.1, 2)).toBe('no-new-rows');
  });

  it('mods>0 is ok; an unread DB is "-", never a verdict', () => {
    expect(modsCheck(78, 0.4, 2)).toBe('ok');
    expect(modsCheck(0, null, 2)).toBe('-');
    expect(modsCheck(0, undefined, 2)).toBe('-');
    expect(modsCheck(0, Number.NaN, 2)).toBe('-');
  });

  it('ageHours rounds to one decimal, clamps clock skew to 0, and is null for no row', () => {
    expect(ageHours(new Date('2026-10-04T10:36:00Z'), when)).toBe(74.3);
    expect(ageHours(new Date('2026-10-07T13:00:00Z'), when)).toBe(0);
    expect(ageHours(null, when)).toBeNull();
  });

  it('the submit script reads the newest row with the sitemap where-clause and puts it on the line', () => {
    const src = stripComments(read('scripts/agents/indexnow-submit.ts'));
    expect(src).toMatch(/findFirst\(\{\s*where: \{ isNSFW: false, isVerified: true \},\s*select: \{ createdAt: true \},\s*orderBy: \{ createdAt: 'desc' \}/);
    expect(src).toMatch(/newestModAgeH = ageHours\(/);
    expect(src).toMatch(/dropped: sel\.dropped\.length,\s*newestModAgeH,/);
  });
});

describe('parseArgs', () => {
  it('defaults to a dry run with collections, 7 days and the hard cap', () => {
    expect(parseArgs([])).toEqual({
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
    });
  });

  it('only --apply turns on live mode; --dry-run after it turns it back off', () => {
    expect(parseArgs(['--apply']).apply).toBe(true);
    expect(parseArgs(['--apply', '--dry-run']).apply).toBe(false);
  });

  it('parses --days / --cap in both forms and clamps the cap', () => {
    expect(parseArgs(['--days', '3']).days).toBe(3);
    expect(parseArgs(['--days=14']).days).toBe(14);
    expect(parseArgs(['--days', 'nope']).days).toBe(DEFAULT_DAYS);
    expect(parseArgs(['--cap', '50']).cap).toBe(50);
    expect(parseArgs(['--cap=99999']).cap).toBe(HARD_CAP);
    expect(parseArgs(['--no-collections']).collections).toBe(false);
  });
});

describe('the shipped script', () => {
  const src = stripComments(read('scripts/agents/indexnow-submit.ts'));

  it('cannot send without --apply and checks the key file is live before it POSTs', () => {
    expect(src).toMatch(/if \(!args\.apply\)/);
    expect(src).toMatch(/checkKeyFile\(fetch\)/);
    expect(src).toMatch(/key-file-not-live/);
    // The live check must precede the POST in source order.
    expect(src.indexOf('checkKeyFile(fetch)')).toBeGreaterThan(-1);
    expect(src.indexOf('checkKeyFile(fetch)')).toBeLessThan(src.indexOf('postIndexNow('));
  });

  it("mirrors the mod sitemap's selection (isNSFW false, isVerified true) and the endpoint constant", () => {
    expect(src).toMatch(/isNSFW: false, isVerified: true/);
    // E431 moved the sitemap's query into lib/seo/sitemapMods.ts (paged for
    // Accelerate's 5 MB cap); the route must read it from there.
    const sitemapLib = read('lib/seo/sitemapMods.ts');
    expect(sitemapLib).toMatch(/isNSFW: false, isVerified: true/);
    expect(stripComments(read('app/sitemap-mods.xml/route.ts'))).toMatch(/listSitemapMods\(\)/);
    // E128 moved the POST into the lib; the endpoint constant is used there.
    expect(stripComments(read('scripts/agents/indexnow-lib.ts'))).toMatch(/fetchImpl\(INDEXNOW_ENDPOINT,/);
  });

  it('writes one summary line to logs/indexnow.log and never reads a secret it does not need', () => {
    expect(src).toMatch(/'logs', 'indexnow\.log'/);
    expect(src).toMatch(/summaryLine\(/);
    expect(src).toMatch(/fileEnv\.DATABASE_URL/);
    expect(src).not.toMatch(/console\.(log|error)\([^)]*DATABASE_URL/);
  });
});

/**
 * E52: the script shipped complete and wired to nothing — no scheduled caller anywhere, so the
 * 09-28 Bing read would have measured a push that never ran. These guard the wiring, not the code.
 */
describe('the daily runner calls it', () => {
  const runner = read('scripts/agents/run-funnel-daily.sh');

  it('submits live with --days 2 from the run worktree, after catalog ingest', () => {
    expect(runner).toMatch(/indexnow-submit\.ts --apply --days 2/);
    expect(runner).toMatch(/MHM_PROJECT_DIR="\$WT" npx tsx scripts\/agents\/indexnow-submit\.ts/);
    // Order matters: the mods created by ingest minutes earlier are the ones worth pushing.
    expect(runner.indexOf('catalog-ingest-daily.sh')).toBeLessThan(runner.indexOf('indexnow-submit.ts'));
  });

  it('tails the summary line and never lets a non-zero exit stop the run', () => {
    expect(runner).toMatch(/tail -n 1 "\$WT\/logs\/indexnow\.log"/);
    // 0/2/1: could-not-run and failure are both logged, neither aborts. `set -e` is not in force
    // (`set -uo pipefail`), and the exit code is captured rather than short-circuiting the step.
    expect(runner).toMatch(/INDEXNOW_RC=\$\?/);
    expect(runner).toMatch(/IndexNow could-not-run \(exit 2, non-fatal\)/);
    expect(runner).toMatch(/IndexNow submit FAILED \(exit \$INDEXNOW_RC, non-fatal\)/);
    expect(runner).not.toMatch(/^set -[a-z]*e[a-z]* /m);
  });
});

describe('the post-deploy smoke check watches the ownership proof', () => {
  const src = read('scripts/agents/smoke-render.ts');

  it('renders /<key>.txt on the target list', () => {
    expect(src).toContain('{ path: `/${INDEXNOW_KEY}.txt`, kind: \'text\', expectText: INDEXNOW_KEY }');
    // Built from the constant, never a copy of its value — a re-key moves both together.
    expect(src).toMatch(/import \{ INDEXNOW_KEY \} from '\.\/indexnow-lib'/);
  });

  it('checks the body equals the key rather than the 50-char "empty response" floor', () => {
    // The key is 32 bytes. Without expectText the default non-ad check fails it on every run —
    // and a smoke failure rolls production back, so this is a false-rollback trap, not a nicety.
    expect(INDEXNOW_KEY.length).toBeLessThan(50);
    expect(src).toMatch(/r\.expectText/);
    expect(src).toMatch(/body does not contain the expected text/);
    // Reports the length only; it must never print a target's body into the log or the JSON.
    expect(src).not.toMatch(/expected text[^)]*\$\{r\.bodyText\}/);
  });
});

/**
 * E121 (2026-09-27): the `--guides` leg. Blog guides are 16,250 of 16,434 Bing-organic sessions/7d
 * (09-18→09-24) and the daily push had never contained one — it sent collections, mods and (once)
 * creators. Invariants: guides come right after collections (rank by earning power, not by recency
 * of the row); only the apex canonical of a guide is ever sent (a blog.* URL or a 301'd legacy post
 * is dropped, not submitted); the WordPress read is "modified since", with a client-side re-check so
 * a site-timezone offset cannot widen the window; and the daily runner actually passes the flag.
 */
describe('blog guides (E121)', () => {
  const g1 = 'https://musthavemods.com/sims-4-cottage-houses/';
  const g2 = 'https://musthavemods.com/best-sims-4-autumn-houses/';

  it('orders collections → guides → mods → creators and counts guides', () => {
    const sel = selectUrls({ modIds: ['m1'], guideUrls: [g1, g2, g1], creatorSlugs: ['alice'], includeCollections: true, cap: HARD_CAP, ceiling: CREATORS_HARD_CAP });
    const nColl = collectionUrls().length;
    expect(sel.collections).toBe(nColl);
    expect(sel.guides).toBe(2);
    expect(sel.urls.slice(nColl)).toEqual([g1, g2, modUrl('m1'), creatorUrl('alice')]);
  });

  it('guides displace mods (not the other way round) when the cap bites', () => {
    const sel = selectUrls({ modIds: ['m1', 'm2'], guideUrls: [g1, g2], includeCollections: false, cap: 3 });
    expect(sel.urls).toEqual([g1, g2, modUrl('m1')]);
    expect(sel.capped).toBe(true);
  });

  it('drops a blog-host URL and a redirected legacy post instead of submitting them', () => {
    const blog = 'https://blog.musthavemods.com/sims-4-cottage-houses/';
    const redirected = 'https://musthavemods.com/sims-4-goth-cc/';
    const sel = selectUrls({ modIds: [], guideUrls: [blog, redirected, g1], includeCollections: false, cap: HARD_CAP });
    expect(sel.urls).toEqual([g1]);
    expect(sel.guides).toBe(1);
    expect(sel.dropped).toEqual([blog, redirected]);
  });

  it('parses --guides; the default stays off', () => {
    expect(parseArgs([]).guides).toBe(false);
    expect(parseArgs(['--apply', '--days', '2', '--guides']).guides).toBe(true);
  });

  it('prints guides and whether the WordPress read finished', () => {
    const line = summaryLine({ when: new Date(0), mode: 'live', status: 'OK', urls: 3, mods: 0, collections: 0, guides: 3, guidesFetch: 'partial', dropped: 0, cap: 500, days: 2 });
    expect(line).toContain(' creators=0 guides=3 guides_fetch=partial dropped=0 ');
  });

  it('asks WordPress for modified_after with a one-day slack, in UTC wall-clock form', () => {
    expect(wpModifiedAfterParam(new Date('2026-09-25T06:00:00.000Z'))).toBe('2026-09-24T06:00:00');
  });

  it('fetches modified guides, rewrites to the apex and re-checks modified_gmt client-side', async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      calls.push(url);
      return new Response(
        JSON.stringify([
          { title: { rendered: 'Cottage' }, link: 'https://blog.musthavemods.com/sims-4-cottage-houses/', date_gmt: '2026-09-26T05:15:52', modified_gmt: '2026-09-26T05:17:05' },
          // Inside WordPress's local-time window but before the UTC cutoff: must be dropped.
          { title: { rendered: 'Old' }, link: 'https://blog.musthavemods.com/old-post/', date_gmt: '2026-01-01T00:00:00', modified_gmt: '2026-09-24T23:00:00' },
          { title: { rendered: 'Goth' }, link: 'https://blog.musthavemods.com/sims-4-goth-cc/', date_gmt: '2026-01-01T00:00:00', modified_gmt: '2026-09-26T00:00:00' },
        ]),
        { status: 200, headers: { 'X-WP-TotalPages': '1' } },
      );
    }) as unknown as typeof fetch;
    const r = await fetchWpGuidesModifiedSince(new Date('2026-09-25T00:00:00Z'), { fetchImpl });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('modified_after=2026-09-24T00:00:00');
    expect(calls[0]).toContain('modified_gmt');
    expect(r.guides.map((x) => x.url)).toEqual(['https://musthavemods.com/sims-4-cottage-houses/']);
    expect(r.complete).toBe(true);
  });

  it('an empty window is a complete answer, a network failure is not', async () => {
    const empty = (async () => new Response('[]', { status: 200, headers: { 'X-WP-TotalPages': '0' } })) as unknown as typeof fetch;
    const r1 = await fetchWpGuidesModifiedSince(new Date(), { fetchImpl: empty });
    expect(r1).toMatchObject({ guides: [], complete: true });
    const down = (async () => {
      throw new Error('ENOTFOUND');
    }) as unknown as typeof fetch;
    const r2 = await fetchWpGuidesModifiedSince(new Date(), { fetchImpl: down });
    expect(r2.complete).toBe(false);
  });

  it('the script reads guides through the shared lib with a bounded timeout, and only under --guides', () => {
    const src = stripComments(read('scripts/agents/indexnow-submit.ts'));
    expect(src).toMatch(/fetchWpGuidesModifiedSince\(/);
    expect(src).toMatch(/if \(args\.guides\)/);
    expect(src).toMatch(/AbortSignal\.timeout\(/);
  });

  it('the daily runner passes --guides in step 0c2', () => {
    const runner = read('scripts/agents/run-funnel-daily.sh');
    expect(runner).toMatch(/indexnow-submit\.ts --apply --days 2 --guides/);
  });
});

/**
 * E128 (2026-09-28): the key-file GET and the IndexNow POST were bare `fetch` calls. A hung
 * api.indexnow.org would have stalled runner step 0c2 (and everything after it) indefinitely.
 * These run red against pre-fix origin/main: checkKeyFile/postIndexNow did not exist, and the
 * source scanner finds two unbounded fetch( calls in indexnow-submit.ts.
 */
describe('network calls are bounded (E128)', () => {
  /** A fetch that never answers unless its signal aborts — i.e. a hung server. */
  const hung = vi.fn((_input: string, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) return; // unbounded caller: hangs forever (the test's own timeout catches it)
      signal.addEventListener('abort', () => reject(signal.reason));
    });
  });
  beforeEach(() => {
    hung.mockClear();
  });

  it('the bounds are finite and small enough to keep step 0c2 short', () => {
    expect(KEY_FILE_TIMEOUT_MS).toBeGreaterThan(0);
    expect(KEY_FILE_TIMEOUT_MS).toBeLessThanOrEqual(30_000);
    expect(SUBMIT_TIMEOUT_MS).toBeGreaterThan(0);
    expect(SUBMIT_TIMEOUT_MS).toBeLessThanOrEqual(60_000);
  });

  it('a hung key-file server returns not-live + timedOut, and never throws', async () => {
    const t0 = Date.now();
    const r = await checkKeyFile(hung, 50);
    expect(Date.now() - t0).toBeLessThan(2_000);
    expect(r).toEqual({ live: false, http: null, timedOut: true });
    expect(hung.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  }, 5_000);

  it('a hung IndexNow POST grades COULD-NOT-RUN (exit 2, unknown), not FAIL', async () => {
    const t0 = Date.now();
    const r = await postIndexNow(['https://musthavemods.com/mods/x/'], hung, 50);
    expect(Date.now() - t0).toBeLessThan(2_000);
    expect(r.status).toBe('COULD-NOT-RUN');
    expect(r.reason).toBe('submit-timeout');
    expect(r.http).toBeNull();
    expect(exitCodeFor(r.status)).toBe(2);
    const init = hung.mock.calls[0][1];
    expect(hung.mock.calls[0][0]).toBe(INDEXNOW_ENDPOINT);
    expect(init?.method).toBe('POST');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  }, 5_000);

  it('keeps the existing verdicts: 200 → OK, 403 → FAIL with body, refused socket → FAIL', async () => {
    const ok = (async () => new Response('', { status: 200 })) as never;
    expect(await postIndexNow(['https://musthavemods.com/'], ok, 50)).toMatchObject({ status: 'OK', http: 200, reason: 'ok' });
    const forbidden = (async () => new Response('bad key', { status: 403 })) as never;
    expect(await postIndexNow(['https://musthavemods.com/'], forbidden, 50)).toMatchObject({
      status: 'FAIL',
      http: 403,
      reason: 'key-not-valid',
      detail: 'bad key',
    });
    const refused = (async () => {
      throw new TypeError('fetch failed');
    }) as never;
    expect(await postIndexNow(['https://musthavemods.com/'], refused, 50)).toMatchObject({ status: 'FAIL', reason: 'network-error' });
  });

  it('the key check still requires the exact key body and a 200', async () => {
    const good = (async () => new Response(`${INDEXNOW_KEY}\n`, { status: 200 })) as never;
    expect(await checkKeyFile(good, 50)).toEqual({ live: true, http: 200, timedOut: false });
    const wrong = (async () => new Response('<html>', { status: 200 })) as never;
    expect((await checkKeyFile(wrong, 50)).live).toBe(false);
    const moved = (async () => new Response('', { status: 301 })) as never;
    expect(await checkKeyFile(moved, 50)).toEqual({ live: false, http: 301, timedOut: false });
  });

  it('every fetch( call in the submit script and the lib carries a signal (scanner, with vacuity guard)', () => {
    let seen = 0;
    for (const file of ['scripts/agents/indexnow-submit.ts', 'scripts/agents/indexnow-lib.ts']) {
      const src = stripComments(read(file));
      const re = /\b(?:fetch|fetchImpl)\(/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        seen++;
        const call = src.slice(m.index, m.index + 400);
        expect(call, `${file}: unbounded ${m[0]} at offset ${m.index}`).toMatch(/signal:\s*AbortSignal\.timeout\(/);
      }
    }
    // WP wrapper + key-file GET + POST. Fewer means the scanner went blind.
    expect(seen).toBeGreaterThanOrEqual(3);
  });
});

// E335 (2026-11-04): every static page /sitemap-nextjs.xml lists is either
// pushed by the daily IndexNow run or named in NEXTJS_NOT_PUSHED. Parses the
// route source (comments stripped) so a new static entry there cannot be
// silently left out of the push, the way /play/, /creator/, /top-creators/
// and three game hubs were until today.
describe('E335 sitemap-nextjs ⊆ IndexNow daily push', () => {
  const src = readFileSyncE335(joinE335(__dirname, '..', '..', 'app', 'sitemap-nextjs.xml', 'route.ts'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const statics = Array.from(src.matchAll(/loc: `\$\{baseUrl\}(\/[a-z0-9-]+\/)`/g)).map((m) => m[1]);
  it('found the static entries (vacuity guard)', () => {
    expect(statics.length).toBeGreaterThanOrEqual(6);
    expect(statics).toContain('/play/');
  });
  it('the route still builds game hubs from getAllGameSlugs()', () => {
    expect(src).toContain('getAllGameSlugs()');
  });
  it('every static entry is pushed or explicitly excluded', () => {
    const pushed = new Set(collectionUrls());
    for (const p of statics) {
      const isPushed = pushed.has(`https://musthavemods.com${p}`);
      expect(isPushed || NEXTJS_NOT_PUSHED.includes(p), p).toBe(true);
      expect(isPushed && NEXTJS_NOT_PUSHED.includes(p), `${p} both pushed and excluded`).toBe(false);
    }
  });
  it('every game hub is pushed, including games with no registry collection', () => {
    const pushed = new Set(collectionUrls());
    expect(getAllGameSlugs().length).toBeGreaterThanOrEqual(4);
    for (const g of getAllGameSlugs()) expect(pushed.has(`https://musthavemods.com/games/${g}/`), g).toBe(true);
  });
});
