import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { parseClaimSlug } from '@/lib/creatorClaim';
import { isSameOrigin } from '@/lib/modFiles/requestGuards';
import { allowProofAttempt, checkProfileCode, proofCode } from '@/lib/creatorProofServer';
import { loadProofTargets, recordProof } from '@/lib/creatorProofStore';

export const dynamic = 'force-dynamic';

/**
 * POST /api/creator/verify/code/   body { slug, href }
 *
 * Fetch one of the page's official links and look for this account's code.
 * `href` only SELECTS among the links the server recomputes for the page; a
 * URL that is not one of them is refused, so this can never be pointed at an
 * arbitrary address. The result is three-state: a profile we could not read
 * is "unknown", never a failure.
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const slug = parseClaimSlug(b.slug);
    const href = typeof b.href === 'string' ? b.href : '';
    if (!slug || !href) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    if (!allowProofAttempt(`code:${userId}`, Date.now())) {
      return NextResponse.json({ error: 'Too many checks. Try again in a few minutes.' }, { status: 429 });
    }

    const { targets } = await loadProofTargets(slug);
    const target = targets.find((t) => t.href === href && t.method === 'profile-code');
    if (!target) {
      return NextResponse.json({ error: 'That link is not one of this creator page’s official links' }, { status: 400 });
    }
    const code = proofCode(process.env.NEXTAUTH_SECRET, userId, slug, target.href);
    if (!code) {
      return NextResponse.json({ error: 'Verification is not available right now' }, { status: 503 });
    }

    const result = await checkProfileCode({ href: target.href, code, platform: target.platform });
    const status = await recordProof({
      userId,
      slug,
      method: 'profile-code',
      platform: target.platform,
      target: target.href,
      status: result.status,
      detail: result.detail,
    });

    return NextResponse.json({ status, checked: result.status, detail: result.detail });
  } catch (error) {
    console.error('creator verify code check failed:', error);
    return NextResponse.json({ error: 'Could not run the check' }, { status: 500 });
  }
}
