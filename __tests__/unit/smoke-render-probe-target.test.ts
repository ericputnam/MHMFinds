import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MOD_PROBE_CANDIDATES, PROBE_TARGET_KINDS, classifyRender, modExistence, modIdsFromSitemapXml, pickProbeModId,
  type RenderFacts,
} from '../../scripts/agents/smoke-render-lib';

/**
 * E463 (incident 2026-12-01-204033.md): after #536 the smoke rendered /mods/cmx5gl7gm1x6jxzehxq7xbnb4, a mod id taken
 * from the CDN-cached /sitemap-mods.xml (s-maxage=3600, swr=86400) that had since been deleted. It answered 404,
 * classifyRender graded HTTP 404 as positive evidence, and deploy-verify rolled production back for 57 min.
 * Rule: a 404 on a data-chosen target counts only when an uncached source confirms the target still exists.
 */
const ID = 'cmx5gl7gm1x6jxzehxq7xbnb4';
const detail1201: RenderFacts = {
  kind: 'detail', status: 404, ms: 4100, textLength: 44, appError: false, pageErrors: [], settledText: 1500,
  failures: ['HTTP 404', 'aside#secondary (Mediavine sidebar anchor) missing', '.mv-ads in-content anchors missing', 'page text only 44 chars (blank render?)'],
};

describe('classifyRender: a 404 on a sitemap-chosen mod needs a confirmed-existing target', () => {
  it('12-01 reading with the mod gone → inconclusive, not a rollback', () => {
    expect(classifyRender(detail1201, { networkOk: true, targetExists: 'gone' }).verdict).toBe('inconclusive');
  });
  it('unconfirmable (API down / no check taken) → inconclusive, never fail', () => {
    expect(classifyRender(detail1201, { networkOk: true, targetExists: 'unknown' }).verdict).toBe('inconclusive');
    expect(classifyRender(detail1201, { networkOk: true }).verdict).toBe('inconclusive');
    expect(classifyRender({ ...detail1201, kind: 'interstitial' }, { networkOk: true }).verdict).toBe('inconclusive');
  });
  it('the mod exists and its page 404s → still a positive FAIL (the gate does not blind the check)', () => {
    expect(classifyRender(detail1201, { networkOk: true, targetExists: 'exists' }).verdict).toBe('fail');
  });
  it('only data-chosen kinds are gated: a 404 on / or a collection still fails', () => {
    expect(PROBE_TARGET_KINDS.has('detail') && PROBE_TARGET_KINDS.has('interstitial')).toBe(true);
    for (const kind of ['catalog', 'collection', 'blog', 'game', 'xml', 'text'] as const) {
      expect(PROBE_TARGET_KINDS.has(kind)).toBe(false);
      expect(classifyRender({ ...detail1201, kind }, { networkOk: true, targetExists: 'gone' }).verdict).toBe('fail');
    }
  });
  it('a 500 on the detail page is not gated by existence', () => {
    expect(classifyRender({ ...detail1201, status: 500, failures: ['HTTP 500'] }, { networkOk: true }).verdict).toBe('fail');
  });
});

describe('modExistence: positive evidence only', () => {
  it('exists only on 200 with the same id', () => {
    expect(modExistence(ID, 200, JSON.stringify({ id: ID, title: 'x' }))).toBe('exists');
    expect(modExistence(ID, 200, JSON.stringify({ id: 'other' }))).toBe('unknown');
  });
  it("gone only on the route's own 404 body; a bare or HTML 404 is unknown", () => {
    expect(modExistence(ID, 404, JSON.stringify({ error: 'Mod not found' }))).toBe('gone');
    expect(modExistence(ID, 404, '<html>404</html>')).toBe('unknown');
    expect(modExistence(ID, 404, '{}')).toBe('unknown');
  });
  it('5xx, no response, garbage → unknown', () => {
    expect(modExistence(ID, 500, JSON.stringify({ error: 'Failed to fetch mod' }))).toBe('unknown');
    expect(modExistence(ID, null, '')).toBe('unknown');
    expect(modExistence(ID, 200, 'null')).toBe('unknown');
  });
});

describe('probe-target selection', () => {
  const xml = ['a1', 'b2', 'a1', 'c3', 'd4', 'e5', 'f6'].map((id) => `<url><loc>https://musthavemods.com/mods/${id}/</loc></url>`).join('');
  it('reads up to MOD_PROBE_CANDIDATES distinct ids in order (vacuity: finds some)', () => {
    const ids = modIdsFromSitemapXml(xml);
    expect(ids.length).toBe(MOD_PROBE_CANDIDATES);
    expect(ids).toEqual(['a1', 'b2', 'c3', 'd4', 'e5']);
    expect(modIdsFromSitemapXml('<urlset/>')).toEqual([]);
  });
  it('skips a deleted first id; falls back to the first id (unconfirmed) when none confirms', () => {
    expect(pickProbeModId([{ id: 'a1', existence: 'gone' }, { id: 'b2', existence: 'exists' }])).toEqual({ id: 'b2', existence: 'exists' });
    expect(pickProbeModId([{ id: 'a1', existence: 'unknown' }, { id: 'b2', existence: 'gone' }])).toEqual({ id: 'a1', existence: 'unknown' });
    expect(pickProbeModId([])).toBeNull();
  });
});

describe('smoke-render.ts wiring (comments stripped)', () => {
  const src = readFileSync(join(__dirname, '../../scripts/agents/smoke-render.ts'), 'utf8')
    .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  it('confirms the target against the uncached API with a nonce and passes the re-check into classifyRender', () => {
    expect(src).toMatch(/\/api\/mods\/\$\{id\}\/\?smoke=\$\{Date\.now\(\)\}/);
    expect(src).toMatch(/probeModFromSitemap\(\)/);
    expect(src).toMatch(/classifyRender\(facts\(r\), \{[^}]*targetExists: r\.targetExists/);
    expect(src).not.toMatch(/modIdFromSitemap/);
  });
});
