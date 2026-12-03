import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import { CLAIM_SOURCE, PENDING_HANDLE_PREFIX } from '@/lib/creatorClaim';
import {
  isLiveHandle,
  REVOKED_HANDLE_PREFIX,
  seedHolderWhere,
  slugFromPendingHandle,
  slugFromRevokedHandle,
} from '@/lib/creatorClaimReview';
import { listOpenReports, type ReportView } from '@/lib/creatorPageReportStore';
import { listCreators } from '@/lib/creators';
import { lookalikeSlugs, type ProofTarget, type ProofView } from '@/lib/creatorProof';
import { listProofsForClaims, loadProofTargets } from '@/lib/creatorProofStore';

export const dynamic = 'force-dynamic';

/** Bounded read: the queue is expected to hold a handful of rows. */
const MAX_ROWS = 200;

/**
 * GET /api/admin/creator-claims/ (Nova, E129)
 *
 * Every pending creator claim (CreatorProfile whose handle starts with
 * `pending-`, created by E122's claim form) with the claimant's public
 * account name, their claim submissions, how many mods already link to the
 * profile, and whether the public handle is free. Also lists anonymous
 * claim submissions, which have no profile yet (the claimant was not
 * signed in). Each claim also carries its identity evidence: proofs the
 * claimant passed, the official links they could have proven, and existing
 * creator pages with a confusingly similar name. No account email
 * addresses are returned.
 *
 * 2026-11-29: also `reports` (open "Report this page" reports, each with the
 * contact address the reporter typed so an admin can reply) and `live`
 * (claimed pages: a verified profile on a live handle held by a real
 * account, which is what the revoke action applies to) and `revoked`
 * (profiles a revoke moved off their page, which is what restore applies
 * to). Each is null when the read could not run, never an empty list.
 */
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const profiles = await prisma.creatorProfile.findMany({
      where: { handle: { startsWith: PENDING_HANDLE_PREFIX } },
      orderBy: { createdAt: 'desc' },
      take: MAX_ROWS,
      select: {
        id: true,
        handle: true,
        createdAt: true,
        userId: true,
        user: { select: { username: true, displayName: true, isCreator: true } },
        _count: { select: { mods: true } },
      },
    });

    const userIds = profiles.map((p) => p.userId);
    const slugs = profiles
      .map((p) => slugFromPendingHandle(p.handle))
      .filter((s): s is string => Boolean(s));

    const [submissions, takenHandles, anonymous] = await Promise.all([
      userIds.length
        ? prisma.modSubmission.findMany({
            where: { userId: { in: userIds }, source: CLAIM_SOURCE },
            orderBy: { createdAt: 'desc' },
            take: MAX_ROWS,
            select: {
              id: true,
              userId: true,
              modName: true,
              modUrl: true,
              author: true,
              status: true,
              createdAt: true,
            },
          })
        : Promise.resolve([]),
      slugs.length
        ? prisma.creatorProfile.findMany({
            where: { handle: { in: slugs } },
            select: { handle: true },
          })
        : Promise.resolve([]),
      prisma.modSubmission.findMany({
        where: { userId: null, source: CLAIM_SOURCE },
        orderBy: { createdAt: 'desc' },
        take: MAX_ROWS,
        select: { id: true, modName: true, modUrl: true, author: true, status: true, createdAt: true },
      }),
    ]);

    const taken = new Set(takenHandles.map((t) => t.handle));

    // Identity evidence for each claim (2026-11-22). Every lookup is
    // could-not-run-safe: a failure leaves the field null ("not checked"),
    // never an empty list that would read as "no proof" or "no lookalikes".
    const pairs = profiles
      .map((p) => ({ userId: p.userId, slug: slugFromPendingHandle(p.handle) }))
      .filter((c): c is { userId: string; slug: string } => Boolean(c.slug));
    const uniqueSlugs = Array.from(new Set(pairs.map((c) => c.slug)));
    const [proofsByClaim, creatorSlugs, targetSets] = await Promise.all([
      listProofsForClaims(pairs).catch((error) => {
        console.error('creator-claims: proofs lookup failed:', error);
        return null;
      }),
      listCreators()
        .then((rows) => rows.map((r) => r.slug))
        .catch((error) => {
          console.error('creator-claims: creator list failed:', error);
          return null;
        }),
      Promise.all(
        uniqueSlugs.map(async (slug) => {
          try {
            return [slug, await loadProofTargets(slug)] as const;
          } catch (error) {
            console.error('creator-claims: targets lookup failed:', error);
            return [slug, null] as const;
          }
        })
      ),
    ]);
    const targetsBySlug = new Map(targetSets);

    const claims = profiles.map((p) => {
      const slug = slugFromPendingHandle(p.handle);
      return {
        id: p.id,
        handle: p.handle,
        claimedSlug: slug,
        slugTaken: slug ? taken.has(slug) : false,
        createdAt: p.createdAt,
        account: {
          username: p.user.username,
          displayName: p.user.displayName,
          isCreator: p.user.isCreator,
        },
        linkedMods: p._count.mods,
        proofs: (slug && proofsByClaim ? proofsByClaim.get(`${p.userId}\n${slug}`) ?? [] : null) as ProofView[] | null,
        proofTargets: (slug ? targetsBySlug.get(slug)?.targets ?? null : null) as ProofTarget[] | null,
        hasCatalogPage: slug ? targetsBySlug.get(slug)?.hasCatalogPage ?? null : null,
        lookalikes: slug && creatorSlugs ? lookalikeSlugs(slug, creatorSlugs) : null,
        submissions: submissions
          .filter((s) => s.userId === p.userId)
          .map((s) => ({
            id: s.id,
            modName: s.modName,
            modUrl: s.modUrl,
            author: s.author,
            status: s.status,
            createdAt: s.createdAt,
          })),
      };
    });

    const [reports, live, revoked] = await Promise.all([
      listOpenReports(MAX_ROWS).catch((error): ReportView[] | null => {
        console.error('creator-claims: reports lookup failed:', error);
        return null;
      }),
      loadLiveClaims().catch((error) => {
        console.error('creator-claims: live claims lookup failed:', error);
        return null;
      }),
      loadRevokedClaims().catch((error) => {
        console.error('creator-claims: revoked claims lookup failed:', error);
        return null;
      }),
    ]);

    return NextResponse.json({ claims, anonymous, reports, live, revoked });
  } catch (error) {
    console.error('Error fetching creator claims:', error);
    return NextResponse.json({ error: 'Failed to fetch creator claims' }, { status: 500 });
  }
}

/**
 * Claimed pages: verified profiles on a live handle whose account is a real
 * one. The seed filter is the same predicate promotion and revocation use,
 * negated in the query so seed rows cannot use up the row limit.
 */
async function loadLiveClaims() {
  const rows = await prisma.creatorProfile.findMany({
    where: { isVerified: true, NOT: seedHolderWhere() },
    orderBy: { updatedAt: 'desc' },
    take: MAX_ROWS,
    select: {
      id: true,
      handle: true,
      updatedAt: true,
      userId: true,
      user: { select: { username: true, displayName: true } },
      _count: { select: { mods: true } },
    },
  });
  const liveRows = rows.filter((r) => isLiveHandle(r.handle));
  const proofs = await listProofsForClaims(liveRows.map((r) => ({ userId: r.userId, slug: r.handle }))).catch(
    (error) => {
      console.error('creator-claims: live proofs lookup failed:', error);
      return null;
    }
  );
  return liveRows.map((r) => ({
    id: r.id,
    slug: r.handle,
    updatedAt: r.updatedAt,
    account: { username: r.user.username, displayName: r.user.displayName },
    linkedMods: r._count.mods,
    proofs: (proofs ? proofs.get(`${r.userId}\n${r.handle}`) ?? [] : null) as ProofView[] | null,
  }));
}

/**
 * Revoked claims: profiles on a `revoked-` handle. `slug` is the page the
 * profile came from (null when the handle cannot be read back, which the
 * restore action refuses) and `slugHeldBy` says what holds that page now.
 */
async function loadRevokedClaims() {
  const rows = await prisma.creatorProfile.findMany({
    where: { handle: { startsWith: REVOKED_HANDLE_PREFIX } },
    orderBy: { updatedAt: 'desc' },
    take: MAX_ROWS,
    select: {
      id: true,
      handle: true,
      updatedAt: true,
      user: { select: { username: true, displayName: true } },
      _count: { select: { mods: true } },
    },
  });
  const withSlug = rows.map((r) => ({ row: r, slug: slugFromRevokedHandle(r.handle, r.id) }));
  const slugs = withSlug.map((r) => r.slug).filter((s): s is string => Boolean(s));
  const [holders, seedHolders] = slugs.length
    ? await Promise.all([
        prisma.creatorProfile.findMany({ where: { handle: { in: slugs } }, select: { handle: true } }),
        prisma.creatorProfile.findMany({ where: { handle: { in: slugs }, ...seedHolderWhere() }, select: { handle: true } }),
      ])
    : [[], []];
  const held = new Set(holders.map((h) => h.handle));
  const seedHeld = new Set(seedHolders.map((h) => h.handle));
  return withSlug.map(({ row, slug }) => ({
    id: row.id,
    handle: row.handle,
    slug,
    revokedAt: row.updatedAt,
    account: { username: row.user.username, displayName: row.user.displayName },
    linkedMods: row._count.mods,
    slugHeldBy: (!slug || !held.has(slug) ? 'nobody' : seedHeld.has(slug) ? 'seed' : 'account') as
      | 'nobody'
      | 'seed'
      | 'account',
  }));
}
