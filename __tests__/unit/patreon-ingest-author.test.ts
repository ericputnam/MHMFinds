import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
  createPatreonIngestResolver,
  lookupPatreonPost,
  patreonCandidateKeys,
  wantsPatreonLookup,
  type PatreonLookup,
} from '../../lib/services/patreonIngestAuthor';
import type { SpellingRow } from '../../lib/services/curseforgeIngestAuthor';

const POST = 'https://www.patreon.com/posts/fairy-wings-set-123456789';

const found = (name: string | null, vanity: string | null = null, isNsfw = false): PatreonLookup => ({
  kind: 'found',
  campaignId: 'c1',
  name,
  vanity,
  isNsfw,
});

function resolver(lookups: PatreonLookup | PatreonLookup[], spellings: SpellingRow[] = []) {
  const queue = Array.isArray(lookups) ? [...lookups] : null;
  const lookupSpy = vi.fn(async () => (queue ? (queue.shift() as PatreonLookup) : (lookups as PatreonLookup)));
  const r = createPatreonIngestResolver({ lookup: lookupSpy, spellings: async () => spellings, gapMs: 0 });
  return { ...r, lookupSpy };
}

describe('Patreon author at ingest (E460)', () => {
  it('sets the campaign name on a NULL-author Patreon row', async () => {
    const r = resolver(found('Sentate', 'sentate'));
    expect(await r.resolve({ title: 'Fairy Wings', author: null, downloadUrl: POST })).toEqual({
      kind: 'set',
      author: 'Sentate',
      postId: '123456789',
      folded: false,
    });
  });

  it("replaces the scraper's slug-plus-post-id fallback", async () => {
    const r = resolver(found('Sentate'));
    const out = await r.resolve({ title: 't', author: 'Fairy Wings 123456789', downloadUrl: POST });
    expect(out).toMatchObject({ kind: 'set', author: 'Sentate' });
  });

  it('never looks up a row that already has a usable author', async () => {
    const r = resolver(found('Someone'));
    expect(await r.resolve({ title: 't', author: 'Atino00', downloadUrl: POST })).toEqual({ kind: 'skip', reason: 'has-author' });
    expect(r.lookupSpy).not.toHaveBeenCalled();
  });

  it('skips look-alike hosts and non-post URLs without a lookup', async () => {
    for (const url of [
      'https://www.patreon.com.evil.example/posts/x-123456789',
      'https://www.patreon.com/sentate',
      'https://www.curseforge.com/sims4/cas/x',
      null,
    ]) {
      const r = resolver(found('Sentate'));
      expect(await r.resolve({ title: 't', author: null, downloadUrl: url })).toEqual({ kind: 'skip', reason: 'no-patreon-post' });
      expect(r.lookupSpy).not.toHaveBeenCalled();
    }
  });

  it('skips an NSFW campaign', async () => {
    const r = resolver(found('Adult Creator', 'adult', true));
    expect(await r.resolve({ title: 't', author: null, downloadUrl: POST })).toEqual({ kind: 'skip', reason: 'nsfw-campaign' });
  });

  it('cuts a tagline campaign name at " | "', async () => {
    const r = resolver(found('SNOOTYSIMS | SIMS 4 CC | Cute Decor', 'snootysims'));
    expect(await r.resolve({ title: 't', author: null, downloadUrl: POST })).toMatchObject({ kind: 'set', author: 'SNOOTYSIMS' });
  });

  it("writes an existing page's spelling for a suffix split (E293/E356 class)", async () => {
    const r = resolver(found('Katverse CC', 'katversecc'), [{ ckey: 'katverse', author: 'Katverse', n: 46 }]);
    expect(await r.resolve({ title: 't', author: null, downloadUrl: POST })).toEqual({
      kind: 'set',
      author: 'Katverse',
      postId: '123456789',
      folded: true,
    });
  });

  it('skips when the vanity owns an unrelated creator page (never guess)', async () => {
    const r = resolver(found('BeckySims', 'daisysims'), [{ ckey: 'daisysims', author: 'Daisy-Sims', n: 12 }]);
    expect(await r.resolve({ title: 't', author: null, downloadUrl: POST })).toEqual({ kind: 'skip', reason: 'ambiguous-identity' });
  });

  it('a single 403 (patron-only post) skips that row only', async () => {
    const r = resolver([{ kind: 'forbidden', status: 403 }, found('Sentate')]);
    expect(await r.resolve({ title: 'a', author: null, downloadUrl: POST })).toEqual({ kind: 'skip', reason: 'forbidden' });
    expect(await r.resolve({ title: 'b', author: null, downloadUrl: POST })).toMatchObject({ kind: 'set', author: 'Sentate' });
    expect(r.disabledReason()).toBeNull();
  });

  it('a blanket refusal (>half of 50 lookups 403) switches the lookup off for the run', async () => {
    const r = resolver({ kind: 'forbidden', status: 403 });
    for (let i = 0; i < 50; i++) await r.resolve({ title: `m${i}`, author: null, downloadUrl: POST });
    expect(r.disabledReason()).toMatch(/refused/);
    expect(await r.resolve({ title: 'z', author: null, downloadUrl: POST })).toEqual({ kind: 'skip', reason: 'patreon-refused' });
    expect(r.lookupSpy).toHaveBeenCalledTimes(50);
  });

  it('one 429 switches the lookup off; a 5xx does not', async () => {
    const limited = resolver([{ kind: 'unreachable', detail: 'HTTP 429', status: 429 }, found('Sentate')]);
    expect(await limited.resolve({ title: 'a', author: null, downloadUrl: POST })).toEqual({ kind: 'skip', reason: 'patreon-refused' });
    expect(await limited.resolve({ title: 'b', author: null, downloadUrl: POST })).toEqual({ kind: 'skip', reason: 'patreon-refused' });
    expect(limited.lookupSpy).toHaveBeenCalledTimes(1);

    const flaky = resolver([{ kind: 'unreachable', detail: 'HTTP 502', status: 502 }, found('Sentate')]);
    expect(await flaky.resolve({ title: 'a', author: null, downloadUrl: POST })).toEqual({ kind: 'skip', reason: 'unreachable' });
    expect(await flaky.resolve({ title: 'b', author: null, downloadUrl: POST })).toMatchObject({ kind: 'set', author: 'Sentate' });
  });

  it('keeps the Patreon spelling when the spelling read fails', async () => {
    const r = createPatreonIngestResolver({
      lookup: async () => found('Sentate'),
      spellings: async () => {
        throw new Error('db down');
      },
      gapMs: 0,
    });
    expect(await r.resolve({ title: 't', author: null, downloadUrl: POST })).toMatchObject({ kind: 'set', author: 'Sentate' });
  });

  it('candidate keys cover name, vanity, suffix variants and moved targets', () => {
    const keys = patreonCandidateKeys('Sixam', 'sixamcc');
    expect(keys).toEqual(expect.arrayContaining(['sixam', 'sixamcc']));
    expect(keys).not.toContain('');
  });

  it('wantsPatreonLookup matches only unusable-author Patreon post rows', () => {
    expect(wantsPatreonLookup({ author: null, downloadUrl: POST })).toBe(true);
    expect(wantsPatreonLookup({ author: 'Sentate', downloadUrl: POST })).toBe(false);
    expect(wantsPatreonLookup({ author: null, downloadUrl: 'https://example.com/x' })).toBe(false);
  });
});

describe('lookupPatreonPost (E460)', () => {
  const res = (status: number, body: unknown = {}) =>
    ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

  it('reads the campaign name/vanity/is_nsfw and identifies itself honestly', async () => {
    const fetchImpl = vi.fn(async () =>
      res(200, {
        data: { relationships: { campaign: { data: { id: '9' } } } },
        included: [{ id: '9', type: 'campaign', attributes: { name: 'Sentate', vanity: 'sentate', is_nsfw: false } }],
      }),
    );
    expect(await lookupPatreonPost('123456789', fetchImpl as unknown as typeof fetch)).toEqual({
      kind: 'found',
      campaignId: '9',
      name: 'Sentate',
      vanity: 'sentate',
      isNsfw: false,
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(new URL(url).hostname).toBe('www.patreon.com');
    expect(String((init.headers as Record<string, string>)['User-Agent'])).toMatch(/^MHMFinds-catalog\//);
  });

  it('maps 404 → not-found, 403 → forbidden, 429 → unreachable with status, throw → unreachable', async () => {
    expect(await lookupPatreonPost('1', (async () => res(404)) as unknown as typeof fetch)).toMatchObject({ kind: 'not-found' });
    expect(await lookupPatreonPost('1', (async () => res(403)) as unknown as typeof fetch)).toMatchObject({ kind: 'forbidden', status: 403 });
    expect(await lookupPatreonPost('1', (async () => res(429)) as unknown as typeof fetch)).toMatchObject({ kind: 'unreachable', status: 429 });
    expect(
      await lookupPatreonPost('1', (async () => {
        throw new Error('boom');
      }) as unknown as typeof fetch),
    ).toMatchObject({ kind: 'unreachable' });
  });
});

describe('wiring (E460)', () => {
  const src = readFileSync(resolve(__dirname, '../../lib/services/mhmScraper.ts'), 'utf8')
    .split('\n')
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n');

  it('the scraper resolves Patreon authors for new SFW rows and prints the per-run line', () => {
    expect(src).toMatch(/this\.patreonAuthorResolver\.resolve\(/);
    expect(src).toMatch(/Patreon authors at ingest: set/);
  });

  it('the backfill script uses the shared lookup (one copy)', () => {
    const script = readFileSync(resolve(__dirname, '../../scripts/agents/patreon-author-backfill.ts'), 'utf8');
    expect(script).toMatch(/lookupPatreonPost/);
    expect(script).not.toMatch(/https:\/\/www\.patreon\.com\/api\/posts/);
  });
});
