import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { parseClaimSlug } from '@/lib/creatorClaim';
import { patreonProofConfig, proofCode } from '@/lib/creatorProofServer';
import { listProofs, loadProofTargets } from '@/lib/creatorProofStore';

export const dynamic = 'force-dynamic';

/**
 * GET /api/creator/verify/?slug=<creator slug>
 *
 * What the signed-in claimant can prove for this creator page: the page's
 * official links (recomputed from the catalog — never supplied by the
 * client), the one-time code for each link that takes one, and the proofs
 * already on record for this account. Reads only; writes nothing.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
    }
    const slug = parseClaimSlug(request.nextUrl.searchParams.get('slug'));
    if (!slug) {
      return NextResponse.json({ error: 'Invalid creator' }, { status: 400 });
    }

    const [{ hasCatalogPage, targets }, proofs] = await Promise.all([loadProofTargets(slug), listProofs(userId, slug)]);
    const secret = process.env.NEXTAUTH_SECRET;
    const patreonAvailable = patreonProofConfig() !== null && Boolean(secret);

    return NextResponse.json({
      slug,
      hasCatalogPage,
      patreonAvailable,
      targets: targets.map((t) => ({
        ...t,
        code: t.method === 'profile-code' ? proofCode(secret, userId, slug, t.href) : null,
      })),
      proofs,
    });
  } catch (error) {
    console.error('creator verify status failed:', error);
    return NextResponse.json({ error: 'Could not load verification options' }, { status: 500 });
  }
}
