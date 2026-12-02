/**
 * Creator identity proof — server half (2026-11-22). See lib/creatorProof.ts
 * for the rule. This file holds everything that needs a secret or the
 * network; it imports no Prisma, so every function is testable with a fake
 * `fetch`.
 *
 * Invariants:
 *  - Every secret check fails closed: no NEXTAUTH_SECRET → no code, no state.
 *  - A Patreon access token is used for one request and never stored, logged
 *    or returned.
 *  - Every external read is three-state. "Could not run" is `unknown`, never
 *    `not-matched`.
 *  - Env is read at call time, never at import time.
 */

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { OfficialPlatform } from './creatorOfficialLinks';
import { findCodeInHtml, type PatreonCampaign, type ProofStatus } from './creatorProof';

// ---------------------------------------------------------------- codes ----

export const PROOF_CODE_PREFIX = 'mhm-verify-';

/**
 * The code a claimant pastes into their profile. Deterministic per
 * (account, page, link) so it can be re-derived on every check and nothing
 * has to be stored; unguessable without the server secret, so a code seen on
 * one profile is useless to any other account. Null when the secret is unset.
 */
export function proofCode(secret: string | undefined, userId: string, slug: string, href: string): string | null {
  if (!secret || !userId || !slug || !href) return null;
  const mac = createHmac('sha256', secret).update(`creator-proof\n${userId}\n${slug}\n${href}`).digest('hex');
  return `${PROOF_CODE_PREFIX}${mac.slice(0, 12)}`;
}

// ---------------------------------------------------------------- state ----

/** How long a Patreon round trip may take. */
export const STATE_TTL_MS = 10 * 60 * 1000;

/** Cookie holding the state nonce; scoped to the Patreon verify routes only. */
export const STATE_COOKIE = 'mhm_cv_state';
export const STATE_COOKIE_PATH = '/api/creator/verify/patreon/';

export interface ProofState {
  /** User id that started the flow. */
  u: string;
  /** Creator slug being claimed. */
  s: string;
  /** Nonce, mirrored in the STATE_COOKIE. */
  n: string;
  /** Expiry, ms since epoch. */
  e: number;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function sign(secret: string, body: string): string {
  return createHmac('sha256', secret).update(`creator-proof-state\n${body}`).digest('base64url');
}

export function newNonce(): string {
  return randomBytes(16).toString('base64url');
}

/** Signed OAuth `state`. Null when the secret is unset. */
export function signState(secret: string | undefined, state: ProofState): string | null {
  if (!secret) return null;
  const body = b64url(JSON.stringify(state));
  return `${body}.${sign(secret, body)}`;
}

/** The state, or null when it is missing, forged, malformed or expired. */
export function verifyState(secret: string | undefined, token: string | null | undefined, now: number): ProofState | null {
  if (!secret || !token) return null;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const want = Buffer.from(sign(secret, body));
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const p = parsed as Record<string, unknown>;
  if (typeof p.u !== 'string' || typeof p.s !== 'string' || typeof p.n !== 'string' || typeof p.e !== 'number') {
    return null;
  }
  if (!p.u || !p.s || !p.n || p.e <= now) return null;
  return { u: p.u, s: p.s, n: p.n, e: p.e };
}

// -------------------------------------------------------------- patreon ----

export const PATREON_AUTHORIZE_URL = 'https://www.patreon.com/oauth2/authorize';
export const PATREON_TOKEN_URL = 'https://www.patreon.com/api/oauth2/token';
/** `fields[campaign]=vanity,url` — the brackets must be URL-encoded. */
export const PATREON_CAMPAIGNS_URL =
  'https://www.patreon.com/api/oauth2/v2/campaigns?fields%5Bcampaign%5D=vanity,url';
/** `campaigns` is what lets us list the campaigns the user OWNS. */
export const PATREON_PROOF_SCOPE = 'identity campaigns';

const EXTERNAL_TIMEOUT_MS = 10_000;

type Env = Record<string, string | undefined>;

/**
 * Patreon credentials for the proof flow. Deliberately independent of the
 * membership feature flag: proving a claim must work whether or not Patreon
 * sign-in is offered.
 */
export function patreonProofConfig(env: Env = process.env): { clientId: string; clientSecret: string; redirectUri: string } | null {
  const clientId = env.PATREON_CLIENT_ID?.trim();
  const clientSecret = env.PATREON_CLIENT_SECRET?.trim();
  const base = env.NEXTAUTH_URL?.trim().replace(/\/+$/, '');
  if (!clientId || !clientSecret || !base) return null;
  return { clientId, clientSecret, redirectUri: `${base}/api/creator/verify/patreon/callback/` };
}

export function patreonAuthorizeUrl(config: { clientId: string; redirectUri: string }, state: string): string {
  const url = new URL(PATREON_AUTHORIZE_URL);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('scope', PATREON_PROOF_SCOPE);
  url.searchParams.set('state', state);
  return url.toString();
}

export type PatreonCampaignsResult =
  | { ok: true; campaigns: PatreonCampaign[] }
  | { ok: false; reason: string };

/**
 * Exchange the code and list the campaigns the user owns. One token, two
 * requests, then the token goes out of scope. Any failure is `ok: false`
 * (→ ProofStatus `unknown`), with a reason that never contains the token.
 */
export async function fetchOwnedPatreonCampaigns(
  config: { clientId: string; clientSecret: string; redirectUri: string },
  code: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PatreonCampaignsResult> {
  let accessToken: string;
  try {
    const res = await fetchImpl(PATREON_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
      }).toString(),
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, reason: `token exchange HTTP ${res.status}` };
    const json = (await res.json()) as { access_token?: unknown };
    if (typeof json.access_token !== 'string' || !json.access_token) {
      return { ok: false, reason: 'token exchange returned no token' };
    }
    accessToken = json.access_token;
  } catch {
    return { ok: false, reason: 'token exchange failed' };
  }

  try {
    const res = await fetchImpl(PATREON_CAMPAIGNS_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, reason: `campaigns HTTP ${res.status}` };
    const json = (await res.json()) as { data?: unknown };
    if (!Array.isArray(json.data)) return { ok: false, reason: 'campaigns response had no data list' };
    const campaigns: PatreonCampaign[] = [];
    for (const item of json.data) {
      const attrs = (item as { attributes?: Record<string, unknown> } | null)?.attributes ?? {};
      campaigns.push({
        vanity: typeof attrs.vanity === 'string' ? attrs.vanity : null,
        url: typeof attrs.url === 'string' ? attrs.url : null,
      });
    }
    return { ok: true, campaigns };
  } catch {
    return { ok: false, reason: 'campaigns request failed' };
  }
}

// --------------------------------------------------------- profile code ----

export const PROFILE_FETCH_MAX_BYTES = 1_000_000;
export const PROFILE_FETCH_MAX_HOPS = 3;

function bareHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, '');
}

/**
 * Is this URL safe to fetch for a profile check? https only, a real DNS name
 * (no IP literal, no single-label host), default port.
 */
export function isFetchableProfileUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (!host.includes('.') || host.startsWith('[') || /^[0-9.]+$/.test(host)) return null;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return null;
  }
  return url;
}

/**
 * May a profile fetch that started at `origin` follow a redirect to `next`?
 * Only to the same host (with or without `www.`), or — for a Tumblr blog —
 * to www.tumblr.com, which is where `<blog>.tumblr.com` often lands.
 */
export function isAllowedProfileRedirect(origin: URL, next: URL, platform: OfficialPlatform): boolean {
  if (!isFetchableProfileUrl(next.toString())) return false;
  if (bareHost(next.hostname) === bareHost(origin.hostname)) return true;
  return platform === 'tumblr' && next.hostname.toLowerCase() === 'www.tumblr.com';
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return (await res.text()).slice(0, maxBytes);
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < maxBytes) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
  }
  try {
    await reader.cancel();
  } catch {
    // already closed
  }
  return Buffer.concat(chunks).subarray(0, maxBytes).toString('utf8');
}

export interface ProfileCheckResult {
  status: ProofStatus;
  /** Short machine-readable reason; never page content. */
  detail: string;
}

/**
 * Fetch a creator's public profile and look for the code.
 *   200 + code present → matched
 *   200 + code absent  → not-matched
 *   anything else (non-200, timeout, blocked, off-host redirect) → unknown
 */
export async function checkProfileCode(input: {
  href: string;
  code: string;
  platform: OfficialPlatform;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<ProfileCheckResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const origin = isFetchableProfileUrl(input.href);
  if (!origin) return { status: 'unknown', detail: 'url-not-fetchable' };

  let current = origin;
  try {
    for (let hop = 0; hop <= PROFILE_FETCH_MAX_HOPS; hop++) {
      const res = await fetchImpl(current.toString(), {
        redirect: 'manual',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; profile-link-check)',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(input.timeoutMs ?? EXTERNAL_TIMEOUT_MS),
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) return { status: 'unknown', detail: 'redirect-without-location' };
        let next: URL;
        try {
          next = new URL(location, current);
        } catch {
          return { status: 'unknown', detail: 'redirect-unparseable' };
        }
        if (!isAllowedProfileRedirect(origin, next, input.platform)) {
          return { status: 'unknown', detail: 'redirect-off-host' };
        }
        current = next;
        continue;
      }
      if (res.status !== 200) return { status: 'unknown', detail: `http-${res.status}` };
      const html = await readCapped(res, PROFILE_FETCH_MAX_BYTES);
      return findCodeInHtml(html, input.code)
        ? { status: 'matched', detail: 'code-found' }
        : { status: 'not-matched', detail: 'code-not-found' };
    }
    return { status: 'unknown', detail: 'too-many-redirects' };
  } catch {
    return { status: 'unknown', detail: 'fetch-failed' };
  }
}

// ----------------------------------------------------------- rate limit ----

const attempts = new Map<string, { count: number; resetAt: number }>();

/** Per-instance attempt limiter for the profile check (each check is an outbound fetch). */
export function allowProofAttempt(key: string, now: number, max = 10, windowMs = 10 * 60 * 1000): boolean {
  const entry = attempts.get(key);
  if (!entry || now > entry.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count++;
  return true;
}
