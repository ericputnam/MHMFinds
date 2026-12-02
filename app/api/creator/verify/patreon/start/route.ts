import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { parseClaimSlug } from '@/lib/creatorClaim';
import { isSameOrigin } from '@/lib/modFiles/requestGuards';
import {
  STATE_COOKIE,
  STATE_COOKIE_PATH,
  STATE_TTL_MS,
  newNonce,
  patreonAuthorizeUrl,
  patreonProofConfig,
  signState,
} from '@/lib/creatorProofServer';
import { loadProofTargets } from '@/lib/creatorProofStore';

export const dynamic = 'force-dynamic';

/**
 * POST /api/creator/verify/patreon/start/   (form post, field `slug`)
 *
 * Begins the Patreon ownership check: sets a short-lived state cookie and
 * sends the browser to Patreon. A POST, not a GET, because it sets a cookie
 * — a link or an <img> must not be able to start a flow for someone.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
    }
    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let rawSlug: unknown = null;
    try {
      rawSlug = (await request.formData()).get('slug');
    } catch {
      rawSlug = null;
    }
    const slug = parseClaimSlug(rawSlug);
    if (!slug) {
      return NextResponse.json({ error: 'Invalid creator' }, { status: 400 });
    }

    const config = patreonProofConfig();
    const secret = process.env.NEXTAUTH_SECRET;
    if (!config || !secret) {
      return NextResponse.json({ error: 'Patreon verification is not available right now' }, { status: 503 });
    }

    const { targets } = await loadProofTargets(slug);
    if (!targets.some((t) => t.method === 'patreon-oauth')) {
      return NextResponse.json({ error: 'This creator page has no Patreon link to verify against' }, { status: 400 });
    }

    const nonce = newNonce();
    const state = signState(secret, { u: userId, s: slug, n: nonce, e: Date.now() + STATE_TTL_MS });
    if (!state) {
      return NextResponse.json({ error: 'Patreon verification is not available right now' }, { status: 503 });
    }

    const response = NextResponse.redirect(patreonAuthorizeUrl(config, state), 303);
    response.cookies.set(STATE_COOKIE, nonce, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: STATE_COOKIE_PATH,
      maxAge: Math.floor(STATE_TTL_MS / 1000),
    });
    return response;
  } catch (error) {
    console.error('creator verify patreon start failed:', error);
    return NextResponse.json({ error: 'Could not start Patreon verification' }, { status: 500 });
  }
}
