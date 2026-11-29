import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { CLAIM_PARAM } from '@/lib/creatorClaim';
import { matchPatreonCampaigns, type ProofStatus } from '@/lib/creatorProof';
import {
  STATE_COOKIE,
  STATE_COOKIE_PATH,
  fetchOwnedPatreonCampaigns,
  patreonProofConfig,
  verifyState,
} from '@/lib/creatorProofServer';
import { loadProofTargets, recordProof } from '@/lib/creatorProofStore';

export const dynamic = 'force-dynamic';

/** `proof` query values the claim form understands. */
type Outcome = `patreon-${ProofStatus}` | 'patreon-cancelled' | 'patreon-expired';

/**
 * GET /api/creator/verify/patreon/callback/
 *
 * Patreon sends the browser back here. This is the one GET that writes, and
 * only because OAuth requires it; it is safe to follow blindly because it
 * does nothing unless ALL of these hold: a signed, unexpired `state` we
 * issued; the matching nonce cookie in this browser; and the same signed-in
 * account that started the flow. The Patreon token is used for one request
 * and discarded. Nothing here promotes a claim — it records evidence.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const secret = process.env.NEXTAUTH_SECRET;
  const state = verifyState(secret, params.get('state'), Date.now());

  const back = (outcome: Outcome, slug: string | null) => {
    const config = patreonProofConfig();
    const base = config ? new URL(config.redirectUri).origin : request.nextUrl.origin;
    const url = new URL('/submit-mod/', base);
    if (slug) url.searchParams.set(CLAIM_PARAM, slug);
    url.searchParams.set('proof', outcome);
    const response = NextResponse.redirect(url, 303);
    response.cookies.set(STATE_COOKIE, '', { httpOnly: true, path: STATE_COOKIE_PATH, maxAge: 0 });
    return response;
  };

  try {
    if (!state) return back('patreon-expired', null);

    const nonce = request.cookies.get(STATE_COOKIE)?.value;
    if (!nonce || nonce !== state.n) return back('patreon-expired', state.s);

    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.id !== state.u) return back('patreon-expired', state.s);

    const code = params.get('code');
    if (params.get('error') || !code) return back('patreon-cancelled', state.s);

    const config = patreonProofConfig();
    if (!config) return back('patreon-unknown', state.s);

    const { targets } = await loadProofTargets(state.s);
    const target = targets.find((t) => t.method === 'patreon-oauth');
    if (!target) return back('patreon-unknown', state.s);

    const owned = await fetchOwnedPatreonCampaigns(config, code);
    const checked: ProofStatus = owned.ok ? matchPatreonCampaigns(owned.campaigns, target.href) : 'unknown';
    const status = await recordProof({
      userId: state.u,
      slug: state.s,
      method: 'patreon-oauth',
      platform: 'patreon',
      target: target.href,
      status: checked,
      detail: owned.ok ? `campaigns:${owned.campaigns.length}` : owned.reason,
    });
    // Show what THIS attempt found; `status` (what is on record) may be an
    // earlier match, which the form reads back from the status endpoint.
    return back(status === 'matched' ? 'patreon-matched' : `patreon-${checked}`, state.s);
  } catch (error) {
    console.error('creator verify patreon callback failed:', error);
    return back('patreon-unknown', state?.s ?? null);
  }
}
