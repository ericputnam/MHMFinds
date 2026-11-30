/**
 * Renamed WordPress posts must answer with a real 301 at the proxy.
 *
 * The proxy fetches blog.* with `redirect: 'follow'`, so a renamed post's old
 * slug used to serve the NEW post's HTML with status 200 — a duplicate that
 * Bing dropped (eight addresses, ≈1,500 visits / 28 days, Nov 2026).
 *
 * Against the pre-fix tree the module import fails; with the module present
 * but middleware unwired, every "through the middleware" case fails (200
 * instead of 301).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  RENAMED_POST_REDIRECTS,
  renamedPostRedirectTarget,
  staticRenamedPostTarget,
} from '@/lib/seo/renamedPostRedirect';
import { SIMS4_COLLECTIONS } from '@/lib/collections';

vi.mock('next-auth/jwt', () => ({ getToken: vi.fn() }));

const BLOG = 'https://blog.musthavemods.com';

describe('renamedPostRedirectTarget', () => {
  it('returns the new slug for a post WordPress renamed', () => {
    expect(
      renamedPostRedirectTarget(
        '/sims-4-hair-cc-2024/',
        `${BLOG}/sims-4-hair-cc-2024/`,
        `${BLOG}/best-sims-4-hair-cc/`,
      ),
    ).toBe('/best-sims-4-hair-cc/');
    // Final URL on the apex host, request without a trailing slash, and the
    // visitor's query string carried through both hops.
    expect(
      renamedPostRedirectTarget(
        '/sims-4-cas-cheat',
        `${BLOG}/sims-4-cas-cheat?utm_source=pinterest`,
        'https://musthavemods.com/sims-4-build-cheats/?utm_source=pinterest',
      ),
    ).toBe('/sims-4-build-cheats/');
  });

  it.each([
    ['nothing was redirected', '/a-post/', `${BLOG}/a-post/`, `${BLOG}/a-post/`],
    ['same slug (slash or case only)', '/Sims-4-Hair-CC/', `${BLOG}/Sims-4-Hair-CC/`, `${BLOG}/sims-4-hair-cc/`],
    ['same slug on the apex host', '/a-post/', `${BLOG}/a-post/`, 'https://musthavemods.com/a-post/'],
    ['/blog/ → /homepage/ mapping', '/blog/', `${BLOG}/homepage/`, `${BLOG}/homepage/`],
    ['our own mapping changed the slug', '/a-post/', `${BLOG}/b-post/`, `${BLOG}/b-post/`],
    ['final URL is the homepage', '/old-post/', `${BLOG}/old-post/`, `${BLOG}/`],
    ['final URL is the homepage with ?p=', '/old-post/', `${BLOG}/old-post/`, `${BLOG}/?p=17222`],
    ['final URL is multi-segment', '/old-post/', `${BLOG}/old-post/`, `${BLOG}/category/sims-4/`],
    ['request is multi-segment', '/category/old/', `${BLOG}/category/old/`, `${BLOG}/new-post/`],
    ['request is a feed', '/feed/', `${BLOG}/feed/`, `${BLOG}/new-post/`],
    ['final URL is the login page', '/old-post/', `${BLOG}/old-post/`, `${BLOG}/wp-login.php`],
    ['final URL is unparseable', '/old-post/', `${BLOG}/old-post/`, 'not a url'],
    ['final URL is empty', '/old-post/', `${BLOG}/old-post/`, ''],
  ])('returns null when %s', (_name, path, fetchedUrl, finalUrl) => {
    expect(renamedPostRedirectTarget(path, fetchedUrl, finalUrl)).toBeNull();
  });

  it('matches the host exactly, never by prefix or substring', () => {
    for (const host of [
      'musthavemods.com.evil.example',
      'evil-musthavemods.com',
      'blog.musthavemods.com.evil.example',
      'evil.example',
    ]) {
      expect(
        renamedPostRedirectTarget('/old-post/', `${BLOG}/old-post/`, `https://${host}/new-post/`),
        host,
      ).toBeNull();
    }
  });
});

describe('RENAMED_POST_REDIRECTS (hand-picked targets)', () => {
  const entries = Object.entries(RENAMED_POST_REDIRECTS);
  const collectionSlugs = new Set(SIMS4_COLLECTIONS.map((c) => c.slug));

  it('is non-empty and short enough not to be a mass redirect', () => {
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.length).toBeLessThanOrEqual(20);
    expect(collectionSlugs.size).toBeGreaterThan(10);
  });

  it('has slash-terminated single-slug keys, real targets and no chains', () => {
    for (const [from, to] of entries) {
      expect(from).toMatch(/^\/[a-z0-9][a-z0-9-]*\/$/);
      expect(to.startsWith('/') && to.endsWith('/'), `${to} needs both slashes`).toBe(true);
      expect(RENAMED_POST_REDIRECTS[to], `${from} → ${to} chains`).toBeUndefined();
      const collection = /^\/games\/sims-4\/([^/]+)\/$/.exec(to);
      if (collection) {
        expect(collectionSlugs.has(collection[1]), `${to} is not a collection`).toBe(true);
      }
      expect(staticRenamedPostTarget(from)).toBe(to);
      expect(staticRenamedPostTarget(from.slice(0, -1))).toBe(to);
    }
  });

  it('ignores paths that are not in the map', () => {
    expect(staticRenamedPostTarget('/sims-4-skin-overlay/')).toBeNull();
    expect(staticRenamedPostTarget('/games/sims-4/body-presets/')).toBeNull();
    expect(staticRenamedPostTarget('/')).toBeNull();
  });
});

describe('through the middleware', () => {
  const fetchMock = vi.fn();

  /**
   * A Response as the Edge runtime returns it after following a redirect:
   * `url` is the final address and `redirected` stays false.
   */
  function wpResponse(finalUrl: string): Response {
    const res = new Response('<html><head></head><body>wp</body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    });
    Object.defineProperty(res, 'url', { value: finalUrl });
    return res;
  }

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function run(url: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
    const { middleware } = await import('@/middleware');
    return middleware(new NextRequest(url, init));
  }

  it('301s a renamed post to its new address and keeps the query string', async () => {
    fetchMock.mockImplementation(async () => wpResponse(`${BLOG}/best-sims-4-hair-cc/`));
    const res = await run('https://musthavemods.com/sims-4-hair-cc-2024/?utm_source=pinterest');
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe(
      'https://musthavemods.com/best-sims-4-hair-cc/?utm_source=pinterest',
    );
  });

  it('still serves an ordinary post with 200', async () => {
    fetchMock.mockImplementation(async () => wpResponse(`${BLOG}/sims-4-skin-overlay/`));
    const res = await run('https://musthavemods.com/sims-4-skin-overlay/');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('wp');
  });

  it('still serves /blog/ (origin /homepage/) with 200', async () => {
    fetchMock.mockImplementation(async () => wpResponse(`${BLOG}/homepage/`));
    const res = await run('https://musthavemods.com/blog/');
    expect(res.status).toBe(200);
  });

  it('does not turn a redirected POST into a 301', async () => {
    fetchMock.mockImplementation(async () => wpResponse(`${BLOG}/new-post/`));
    const res = await run('https://musthavemods.com/old-post/', { method: 'POST', body: 'a=1' });
    expect(res.status).toBe(200);
  });

  it('301s every hand-picked address without calling WordPress', async () => {
    for (const [from, to] of Object.entries(RENAMED_POST_REDIRECTS)) {
      fetchMock.mockClear();
      const res = await run(`https://musthavemods.com${from}`);
      expect(res.status, from).toBe(301);
      expect(res.headers.get('location')).toBe(`https://musthavemods.com${to}`);
      expect(fetchMock).not.toHaveBeenCalled();
    }
  });
});
