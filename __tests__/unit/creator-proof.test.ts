/**
 * Creator identity proof (2026-11-22): a claim is proven by controlling an
 * account the page's own official links already name — never by a typed
 * username. Covers the pure rules (lib/creatorProof.ts) and the secret /
 * network half (lib/creatorProofServer.ts) with a fake fetch.
 *
 * Red against pre-change origin/main: neither module exists there.
 */
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  confusableKey,
  editDistanceWithin,
  findCodeInHtml,
  lookalikeSlugs,
  matchPatreonCampaigns,
  mergeProofStatus,
  patreonVanityFromHref,
  proofTargets,
  toProofStatus,
} from '../../lib/creatorProof';
import {
  PATREON_CAMPAIGNS_URL,
  PATREON_PROOF_SCOPE,
  PATREON_TOKEN_URL,
  PROOF_CODE_PREFIX,
  STATE_TTL_MS,
  allowProofAttempt,
  checkProfileCode,
  fetchOwnedPatreonCampaigns,
  isAllowedProfileRedirect,
  isFetchableProfileUrl,
  patreonAuthorizeUrl,
  patreonProofConfig,
  proofCode,
  signState,
  verifyState,
} from '../../lib/creatorProofServer';

const SECRET = 'unit-test-secret';

describe('proofTargets', () => {
  it('maps a Patreon link to OAuth and every other link to a profile code', () => {
    const targets = proofTargets([
      { platform: 'patreon', label: 'Patreon', href: 'https://www.patreon.com/ravasheen', mods: 12 },
      { platform: 'tumblr', label: 'Tumblr', href: 'https://ravasheen.tumblr.com/', mods: 9 },
      { platform: 'tsr', label: 'The Sims Resource', href: 'https://www.thesimsresource.com/members/ravasheen/', mods: 4 },
      { platform: 'site', label: 'ravasheen.com', href: 'https://ravasheen.com/', mods: 3 },
    ]);
    expect(targets.map((t) => t.method)).toEqual(['patreon-oauth', 'profile-code', 'profile-code', 'profile-code']);
    expect(targets[0].href).toBe('https://www.patreon.com/ravasheen');
  });

  it('a page with no official links has nothing to prove against', () => {
    expect(proofTargets([])).toEqual([]);
  });
});

describe('matchPatreonCampaigns', () => {
  const target = 'https://www.patreon.com/Ravasheen';

  it('reads the vanity out of an official link, lower-cased', () => {
    expect(patreonVanityFromHref(target)).toBe('ravasheen');
    expect(patreonVanityFromHref('https://www.patreon.com/posts/12345')).toBeNull();
    expect(patreonVanityFromHref('https://ravasheen.tumblr.com/')).toBeNull();
  });

  it('matches on vanity, case-insensitively', () => {
    expect(matchPatreonCampaigns([{ vanity: 'RAVASHEEN', url: null }], target)).toBe('matched');
  });

  it('matches on the campaign url when vanity is null', () => {
    expect(matchPatreonCampaigns([{ vanity: null, url: 'https://www.patreon.com/ravasheen' }], target)).toBe('matched');
  });

  it('a different campaign is a definite no', () => {
    expect(matchPatreonCampaigns([{ vanity: 'ravasheen2', url: 'https://www.patreon.com/ravasheen2' }], target)).toBe(
      'not-matched',
    );
  });

  it('an account that owns no campaign (a patron) is a definite no', () => {
    expect(matchPatreonCampaigns([], target)).toBe('not-matched');
  });

  it('a campaign with neither vanity nor a readable url is unknown, not a failure', () => {
    expect(matchPatreonCampaigns([{ vanity: null, url: null }], target)).toBe('unknown');
    expect(matchPatreonCampaigns([{ vanity: null, url: 'https://www.patreon.com/user?u=1' }], target)).toBe('unknown');
  });

  it('a target that is not a Patreon vanity can never match', () => {
    expect(matchPatreonCampaigns([{ vanity: 'x' }], 'https://ravasheen.tumblr.com/')).toBe('unknown');
  });
});

describe('mergeProofStatus', () => {
  it('never downgrades a matched proof', () => {
    expect(mergeProofStatus('matched', 'not-matched')).toBe('matched');
    expect(mergeProofStatus('matched', 'unknown')).toBe('matched');
  });
  it('a could-not-run result does not overwrite an earlier verdict', () => {
    expect(mergeProofStatus('not-matched', 'unknown')).toBe('not-matched');
  });
  it('takes the new result otherwise', () => {
    expect(mergeProofStatus(null, 'unknown')).toBe('unknown');
    expect(mergeProofStatus('not-matched', 'matched')).toBe('matched');
    expect(mergeProofStatus('unknown', 'not-matched')).toBe('not-matched');
  });
  it('an unrecognised stored status reads as unknown', () => {
    expect(toProofStatus('verified')).toBe('unknown');
    expect(toProofStatus('matched')).toBe('matched');
  });
});

describe('lookalikeSlugs', () => {
  const existing = ['ravasheen', 'littlemssam', 'sixam-cc', 'miiko', 'peacemaker'];

  it('folds the usual swaps', () => {
    expect(confusableKey('Rava5heen')).toBe(confusableKey('ravasheen'));
    expect(confusableKey('l1ttlemssam')).toBe(confusableKey('littlemssam'));
    expect(confusableKey('peacernaker')).toBe(confusableKey('peacemaker'));
  });

  it('flags a confusable or near-identical name', () => {
    expect(lookalikeSlugs('rava5heen', existing)).toEqual(['ravasheen']);
    expect(lookalikeSlugs('ravasheenn', existing)).toEqual(['ravasheen']);
    expect(lookalikeSlugs('littlemsam', existing)).toEqual(['littlemssam']);
  });

  it('never flags the slug as its own lookalike, in any spelling', () => {
    expect(lookalikeSlugs('ravasheen', existing)).toEqual([]);
    expect(lookalikeSlugs('sixamcc', existing)).toEqual([]);
  });

  it('does not flag an unrelated new name, or fuzzy-match short names', () => {
    expect(lookalikeSlugs('brand-new-creator', existing)).toEqual([]);
    expect(lookalikeSlugs('milk', ['miiko'])).toEqual([]);
    expect(lookalikeSlugs('abc', ['abd'])).toEqual([]);
  });

  it('editDistanceWithin agrees with hand-counted distances', () => {
    expect(editDistanceWithin('kitten', 'sitting', 3)).toBe(true);
    expect(editDistanceWithin('kitten', 'sitting', 2)).toBe(false);
    expect(editDistanceWithin('same', 'same', 0)).toBe(true);
  });
});

describe('proofCode', () => {
  const args = ['user_1', 'ravasheen', 'https://ravasheen.tumblr.com/'] as const;

  it('is deterministic and shaped mhm-verify-<12 hex>', () => {
    const code = proofCode(SECRET, ...args)!;
    expect(code).toMatch(new RegExp(`^${PROOF_CODE_PREFIX}[0-9a-f]{12}$`));
    expect(proofCode(SECRET, ...args)).toBe(code);
  });

  it('differs per account, per page and per link', () => {
    const base = proofCode(SECRET, ...args);
    expect(proofCode(SECRET, 'user_2', args[1], args[2])).not.toBe(base);
    expect(proofCode(SECRET, args[0], 'other', args[2])).not.toBe(base);
    expect(proofCode(SECRET, args[0], args[1], 'https://other.tumblr.com/')).not.toBe(base);
    expect(proofCode('another-secret', ...args)).not.toBe(base);
  });

  it('fails closed with no secret', () => {
    expect(proofCode(undefined, ...args)).toBeNull();
    expect(proofCode('', ...args)).toBeNull();
  });

  it('findCodeInHtml needs the whole code', () => {
    const code = proofCode(SECRET, ...args)!;
    expect(findCodeInHtml(`<meta name="description" content="cc maker ${code.toUpperCase()}">`, code)).toBe(true);
    expect(findCodeInHtml(`<p>${code.slice(0, -1)}</p>`, code)).toBe(false);
    expect(findCodeInHtml('<p>anything</p>', '')).toBe(false);
  });
});

describe('signed state', () => {
  const now = 1_800_000_000_000;
  const state = { u: 'user_1', s: 'ravasheen', n: 'nonce', e: now + STATE_TTL_MS };

  it('round-trips', () => {
    expect(verifyState(SECRET, signState(SECRET, state), now)).toEqual(state);
  });

  it('rejects a forged, tampered, expired or missing state', () => {
    const token = signState(SECRET, state)!;
    const [body, sig] = token.split('.');
    const forgedBody = Buffer.from(JSON.stringify({ ...state, u: 'attacker' })).toString('base64url');
    expect(verifyState(SECRET, `${forgedBody}.${sig}`, now)).toBeNull();
    expect(verifyState(SECRET, `${body}.${sig.slice(0, -2)}xx`, now)).toBeNull();
    expect(verifyState('other-secret', token, now)).toBeNull();
    expect(verifyState(SECRET, token, state.e)).toBeNull();
    expect(verifyState(SECRET, null, now)).toBeNull();
    expect(verifyState(SECRET, 'garbage', now)).toBeNull();
  });

  it('fails closed with no secret', () => {
    expect(signState(undefined, state)).toBeNull();
    expect(verifyState(undefined, signState(SECRET, state), now)).toBeNull();
  });
});

describe('Patreon ownership check', () => {
  const config = { clientId: 'id', clientSecret: 'shh', redirectUri: 'https://example.test/api/creator/verify/patreon/callback/' };
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  it('needs both credentials and the site URL, and ignores the membership flag', () => {
    expect(patreonProofConfig({})).toBeNull();
    expect(patreonProofConfig({ PATREON_CLIENT_ID: 'a', PATREON_CLIENT_SECRET: 'b' })).toBeNull();
    const cfg = patreonProofConfig({
      PATREON_CLIENT_ID: 'a',
      PATREON_CLIENT_SECRET: 'b',
      NEXTAUTH_URL: 'https://example.test/',
    });
    expect(cfg?.redirectUri).toBe('https://example.test/api/creator/verify/patreon/callback/');
  });

  it('asks for the campaigns scope and carries the state', () => {
    const url = new URL(patreonAuthorizeUrl(config, 'STATE'));
    expect(url.origin + url.pathname).toBe('https://www.patreon.com/oauth2/authorize');
    expect(url.searchParams.get('scope')).toBe(PATREON_PROOF_SCOPE);
    expect(PATREON_PROOF_SCOPE.split(' ')).toContain('campaigns');
    expect(url.searchParams.get('state')).toBe('STATE');
    expect(url.searchParams.get('redirect_uri')).toBe(config.redirectUri);
    expect(url.searchParams.get('response_type')).toBe('code');
  });

  it('exchanges the code, lists owned campaigns, and never returns the token', async () => {
    const fetchImpl = vi.fn(async (url: any, init?: any) => {
      if (String(url) === PATREON_TOKEN_URL) {
        expect(init.method).toBe('POST');
        expect(String(init.body)).toContain('grant_type=authorization_code');
        return json({ access_token: 'TOKEN-VALUE' });
      }
      expect(String(url)).toBe(PATREON_CAMPAIGNS_URL);
      expect(init.headers.Authorization).toBe('Bearer TOKEN-VALUE');
      return json({ data: [{ type: 'campaign', id: '1', attributes: { vanity: 'ravasheen', url: 'https://www.patreon.com/ravasheen' } }] });
    });
    const result = await fetchOwnedPatreonCampaigns(config, 'CODE', fetchImpl as unknown as typeof fetch);
    expect(result).toEqual({ ok: true, campaigns: [{ vanity: 'ravasheen', url: 'https://www.patreon.com/ravasheen' }] });
    expect(JSON.stringify(result)).not.toContain('TOKEN-VALUE');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('every failure is "could not run", never a verdict', async () => {
    const cases: Array<(url: string) => Response | Promise<Response>> = [
      () => json({ error: 'invalid_grant' }, 400),
      () => json({}),
      (url) => (url === PATREON_TOKEN_URL ? json({ access_token: 't' }) : json({}, 500)),
      (url) => (url === PATREON_TOKEN_URL ? json({ access_token: 't' }) : json({ errors: [] })),
      () => {
        throw new Error('network');
      },
    ];
    for (const respond of cases) {
      const fetchImpl = (async (url: any) => respond(String(url))) as unknown as typeof fetch;
      const result = await fetchOwnedPatreonCampaigns(config, 'CODE', fetchImpl);
      expect(result.ok).toBe(false);
    }
  });

  it('an account with zero campaigns is a clean empty list', async () => {
    const fetchImpl = (async (url: any) =>
      String(url) === PATREON_TOKEN_URL ? json({ access_token: 't' }) : json({ data: [] })) as unknown as typeof fetch;
    expect(await fetchOwnedPatreonCampaigns(config, 'CODE', fetchImpl)).toEqual({ ok: true, campaigns: [] });
  });
});

describe('profile code check', () => {
  const href = 'https://ravasheen.tumblr.com/';
  const code = proofCode(SECRET, 'user_1', 'ravasheen', href)!;
  const page = (body: string, status = 200, headers: Record<string, string> = {}) =>
    new Response(status >= 300 && status < 400 ? null : body, { status, headers });
  const run = (fetchImpl: any, platform: 'tumblr' | 'tsr' | 'site' = 'tumblr', target = href) =>
    checkProfileCode({ href: target, code, platform, fetchImpl: fetchImpl as typeof fetch });

  it('200 with the code is matched; 200 without it is not-matched', async () => {
    expect((await run(async () => page(`<html>bio ${code}</html>`))).status).toBe('matched');
    expect((await run(async () => page('<html>bio</html>'))).status).toBe('not-matched');
  });

  it('a blocked, failing or timed-out fetch is unknown', async () => {
    expect(await run(async () => page('blocked', 403))).toEqual({ status: 'unknown', detail: 'http-403' });
    expect((await run(async () => page('down', 503))).status).toBe('unknown');
    expect(
      await run(async () => {
        throw new Error('timeout');
      }),
    ).toEqual({ status: 'unknown', detail: 'fetch-failed' });
  });

  it('follows a Tumblr blog to www.tumblr.com but nowhere else', async () => {
    const followed = vi.fn(async (url: any) =>
      String(url) === href
        ? page('', 301, { location: 'https://www.tumblr.com/ravasheen' })
        : page(`<html>${code}</html>`),
    );
    expect((await run(followed)).status).toBe('matched');
    expect(String(followed.mock.calls[1][0])).toBe('https://www.tumblr.com/ravasheen');

    const offHost = vi.fn(async () => page('', 302, { location: `https://evil.example/?c=${code}` }));
    expect(await run(offHost)).toEqual({ status: 'unknown', detail: 'redirect-off-host' });
    expect(offHost).toHaveBeenCalledTimes(1);
  });

  it('an own-site check may only move between the bare host and www', async () => {
    const site = 'https://ravasheen.com/';
    const u = (s: string) => new URL(s);
    expect(isAllowedProfileRedirect(u(site), u('https://www.ravasheen.com/home'), 'site')).toBe(true);
    expect(isAllowedProfileRedirect(u(site), u('https://www.tumblr.com/ravasheen'), 'site')).toBe(false);
    expect(isAllowedProfileRedirect(u(site), u('https://ravasheen.com.evil.example/'), 'site')).toBe(false);
    expect(isAllowedProfileRedirect(u(site), u('http://ravasheen.com/'), 'site')).toBe(false);
  });

  it('gives up on a redirect loop', async () => {
    const loop = vi.fn(async () => page('', 302, { location: href }));
    expect(await run(loop)).toEqual({ status: 'unknown', detail: 'too-many-redirects' });
    expect(loop.mock.calls.length).toBeLessThanOrEqual(4);
  });

  it('refuses anything that is not a public https host, without fetching', async () => {
    for (const bad of [
      'http://ravasheen.tumblr.com/',
      'https://127.0.0.1/',
      'https://localhost/',
      'https://[::1]/',
      'https://intranet/',
      'https://db.internal/',
      'https://user:pw@ravasheen.com/',
      'https://ravasheen.com:8443/',
      'not a url',
    ]) {
      expect(isFetchableProfileUrl(bad), bad).toBeNull();
      const fetchImpl = vi.fn();
      expect((await run(fetchImpl, 'site', bad)).status).toBe('unknown');
      expect(fetchImpl).not.toHaveBeenCalled();
    }
  });

  it('reads at most the capped amount of a huge page', async () => {
    const huge = 'x'.repeat(1_200_000) + code;
    expect((await run(async () => page(huge))).status).toBe('not-matched');
  });
});

describe('allowProofAttempt', () => {
  it('allows up to the cap inside a window, then again after it', () => {
    const key = `test-${Math.random()}`;
    const t0 = 1_000;
    expect([1, 2, 3].map(() => allowProofAttempt(key, t0, 3, 100))).toEqual([true, true, true]);
    expect(allowProofAttempt(key, t0 + 50, 3, 100)).toBe(false);
    expect(allowProofAttempt(key, t0 + 101, 3, 100)).toBe(true);
  });
});

describe('badge gate wiring (source guards)', () => {
  // Comments quote the patterns they describe, so strip them first.
  const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const read = (rel: string) => strip(readFileSync(join(process.cwd(), rel), 'utf8'));

  it('the public page reads a matched proof and falls back to ownership when the read fails', () => {
    const src = read('lib/creators.ts');
    const fn = src.slice(src.indexOf('async function hasMatchedProof'));
    expect(fn.length).toBeGreaterThan(100);
    const body = fn.slice(0, fn.indexOf('\n}\n'));
    expect(body).toContain('prisma.creatorProof.findFirst');
    expect(body).toContain("status: 'matched'");
    expect(body).toMatch(/catch[\s\S]*return true/);
    expect(src).toContain('claimed ? hasMatchedProof(');
  });

  it('the promote route writes an admin proof only when the admin asked for the badge', () => {
    const src = read('app/api/admin/creator-claims/[id]/route.ts');
    const calls = src.match(/adminProofUpsert\(/g) ?? [];
    // Two callers since 2026-11-29: promote, and restore (undo of a revoke).
    // Every call must sit directly inside a grantBadge check.
    expect(calls.length).toBe(2);
    const gated = src.match(/if \((?:action\.)?grantBadge\) \{\s*writes\.push\(adminProofUpsert\(/g) ?? [];
    expect(gated.length).toBe(calls.length);
    expect(src).toMatch(/if \(action\.grantBadge\) \{\s*writes\.push\(adminProofUpsert\(/);
  });
});
