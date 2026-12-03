import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { Prisma } from '@prisma/client';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import { isPlaceholderAccountEmail } from '@/lib/creatorClaim';
import {
  CLAIM_AUDIT_RESOURCE,
  isSeedHolder,
  parseReviewAction,
  planPromotion,
  planRejection,
  planRestoration,
  planRevocation,
  promotionData,
  revocationData,
  seedHandleFor,
  seedHolderWhere,
} from '@/lib/creatorClaimReview';
import { adminProofUpsert } from '@/lib/creatorProofStore';
import { resolveReportsForSlug } from '@/lib/creatorPageReportStore';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/creator-claims/[id]/ (Nova, E129)
 *
 * body { action: 'promote', slug?: string, grantBadge?: true }  → the pending profile's handle
 *   becomes the public creator slug, so /creator/<slug>/ (which joins
 *   CreatorProfile on handle === slug) now shows the claimant's profile,
 *   and the row is set isVerified (E151) — the page gates the verified
 *   badge and hides the claim card on that flag, so a promoted page stops
 *   asking to be claimed. Only a `pending-*` handle can be promoted, only
 *   to a valid creator slug, and never onto a handle a real profile holds
 *   (409). A handle held by a seed profile (placeholder account, never
 *   signed in) is freed instead: the seed row is renamed to seed-<handle>
 *   in the same transaction and keeps its mods (E166).
 *   `grantBadge: true` also records an admin identity proof, which is what
 *   the public "Verified creator" badge is gated on (lib/creatorProof.ts).
 *   Without it the badge appears only if the claimant proved an official
 *   link themselves.
 * body { action: 'reject', reason?: string } → the pending profile is
 *   deleted, unless mods already link to it (409).
 *
 * body { action: 'revoke', reason: string } → the inverse of promote, for a
 *   live claim that turned out to be wrong: the profile's handle moves to
 *   revoked-<slug>-<id8> and isVerified is cleared, its identity proofs for
 *   the slug are deleted, a seed profile that promotion moved aside gets the
 *   slug back, and open reports about the page are closed. One transaction.
 *   Mods linked to the profile are left alone and counted in the response.
 *
 * body { action: 'restore', reason: string, grantBadge?: true } → undoes a
 *   revoke: the profile's handle moves from revoked-<slug>-<id8> back to
 *   <slug> and isVerified is set. A seed profile holding the slug is moved
 *   aside again; a real account holding it is a 409. Deleted proofs and
 *   closed reports do not come back; `grantBadge` works as it does on promote.
 *
 * No action touches User.isCreator or the claimant's submissions —
 * those stay in their existing admin screens. Every action writes an
 * AdminAuditLog row (best-effort; a log failure never undoes the review).
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const action = parseReviewAction(body);
    if (!action) {
      return NextResponse.json({ error: 'Invalid review action' }, { status: 400 });
    }

    const profile = await prisma.creatorProfile.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        handle: true,
        userId: true,
        user: { select: { email: true, _count: { select: { accounts: true } } } },
        _count: { select: { mods: true } },
      },
    });
    if (!profile) {
      return NextResponse.json({ error: 'Claim not found' }, { status: 404 });
    }

    if (action.action === 'revoke') {
      return revoke(session.user.id, profile, action.reason);
    }

    if (action.action === 'restore') {
      return restore(session.user.id, profile, action.reason, action.grantBadge === true);
    }

    if (action.action === 'promote') {
      const base = {
        currentHandle: profile.handle,
        requestedSlug: action.slug,
        profileId: profile.id,
      };
      // First pass without the DB probe: resolves the target or refuses.
      const probe = planPromotion({ ...base, conflictingProfileId: null });
      if (!probe.ok) {
        return NextResponse.json({ error: probe.error }, { status: probe.status });
      }
      const conflict = await prisma.creatorProfile.findFirst({
        where: { handle: probe.handle, NOT: { id: profile.id } },
        select: { id: true, user: { select: { email: true, _count: { select: { accounts: true } } } } },
      });
      // Reduce the holder's email to a boolean here; it never leaves this block.
      const holder = conflict
        ? {
            id: conflict.id,
            placeholderAccount: isPlaceholderAccountEmail(conflict.user?.email ?? null),
            oauthAccounts: conflict.user?._count.accounts ?? 0,
          }
        : null;
      const conflictingIsSeed = isSeedHolder(holder);
      const seedHandleTaken = conflictingIsSeed
        ? (await prisma.creatorProfile.count({ where: { handle: seedHandleFor(probe.handle) } })) > 0
        : undefined;
      const decision = planPromotion({
        ...base,
        conflictingProfileId: holder?.id ?? null,
        conflictingIsSeed,
        seedHandleTaken,
      });
      if (!decision.ok) {
        return NextResponse.json({ error: decision.error }, { status: decision.status });
      }

      // E166: the seed rename and the promote are one transaction. The rename
      // re-asserts the seed predicate; if it no longer holds, it matches 0 rows,
      // the promote hits the unique handle (P2002 → 409) and both roll back.
      const writes: Prisma.PrismaPromise<unknown>[] = [];
      if (decision.displaceSeed) {
        writes.push(
          prisma.creatorProfile.updateMany({
            where: { id: decision.displaceSeed.profileId, handle: decision.handle, ...seedHolderWhere() },
            data: { handle: decision.displaceSeed.toHandle },
          })
        );
      }
      writes.push(
        prisma.creatorProfile.update({
          where: { id: profile.id },
          data: promotionData(decision.handle),
        })
      );
      // The "Verified creator" badge is separate from owning the page: it needs
      // a matched identity proof. An admin who knows the claimant some other
      // way can grant it here; it lands or rolls back with the promotion.
      if (action.grantBadge) {
        writes.push(adminProofUpsert(profile.userId, decision.handle, session.user.id));
      }

      try {
        await prisma.$transaction(writes);
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          return NextResponse.json(
            { error: `Handle "${decision.handle}" already belongs to another profile` },
            { status: 409 }
          );
        }
        throw error;
      }

      await audit(session.user.id, 'promote', profile.id, {
        fromHandle: profile.handle,
        toHandle: decision.handle,
        isVerified: 'true',
        badgeGrantedByAdmin: action.grantBadge ? 'true' : 'false',
        displacedSeedProfileId: decision.displaceSeed?.profileId ?? null,
        displacedSeedHandle: decision.displaceSeed?.toHandle ?? null,
      });
      return NextResponse.json({
        success: true,
        handle: decision.handle,
        page: `/creator/${decision.handle}/`,
        displacedSeedHandle: decision.displaceSeed?.toHandle ?? null,
      });
    }

    const rejection = planRejection({ currentHandle: profile.handle, linkedModCount: profile._count.mods });
    if (!rejection.ok) {
      return NextResponse.json({ error: rejection.error }, { status: rejection.status });
    }
    // Re-assert the pending predicate on the write so a concurrent
    // promotion can never be deleted by a stale reject.
    const deleted = await prisma.creatorProfile.deleteMany({
      where: { id: profile.id, handle: profile.handle },
    });
    if (deleted.count !== 1) {
      return NextResponse.json({ error: 'Claim changed while reviewing; reload' }, { status: 409 });
    }
    await audit(session.user.id, 'reject', profile.id, {
      handle: profile.handle,
      reason: action.reason || null,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error reviewing creator claim:', error);
    return NextResponse.json({ error: 'Failed to review creator claim' }, { status: 500 });
  }
}

/**
 * Take a live creator page away from the account that claimed it. Every
 * write re-asserts what the plan read, so a stale request changes nothing.
 */
async function revoke(
  adminUserId: string | undefined,
  profile: {
    id: string;
    handle: string;
    userId: string;
    user: { email: string | null; _count: { accounts: number } } | null;
    _count: { mods: number };
  },
  reason: string
): Promise<NextResponse> {
  // Emails are reduced to a boolean here; none leaves this function.
  const holder = {
    id: profile.id,
    placeholderAccount: isPlaceholderAccountEmail(profile.user?.email ?? null),
    oauthAccounts: profile.user?._count.accounts ?? 0,
  };
  const seedRow = await prisma.creatorProfile.findUnique({
    where: { handle: seedHandleFor(profile.handle) },
    select: { id: true, user: { select: { email: true, _count: { select: { accounts: true } } } } },
  });
  const displacedSeed = seedRow
    ? {
        id: seedRow.id,
        placeholderAccount: isPlaceholderAccountEmail(seedRow.user?.email ?? null),
        oauthAccounts: seedRow.user?._count.accounts ?? 0,
      }
    : null;
  const decision = planRevocation({ profileId: profile.id, currentHandle: profile.handle, holder, displacedSeed });
  if (!decision.ok) {
    return NextResponse.json({ error: decision.error }, { status: decision.status });
  }

  let proofsRemoved = 0;
  let seedRestored = false;
  let reportsClosed: number | null = 0;
  try {
    const result = await prisma.$transaction(async (tx) => {
      // The handle in the filter is what makes this a no-op for a stale request.
      const moved = await tx.creatorProfile.updateMany({
        where: { id: profile.id, handle: decision.slug },
        data: revocationData(decision.toHandle),
      });
      if (moved.count !== 1) return null;
      const proofs = await tx.creatorProof.deleteMany({ where: { userId: profile.userId, slug: decision.slug } });
      let restored = 0;
      if (decision.restoreSeed) {
        const back = await tx.creatorProfile.updateMany({
          where: { id: decision.restoreSeed.profileId, handle: decision.restoreSeed.fromHandle, ...seedHolderWhere() },
          data: { handle: decision.slug },
        });
        restored = back.count;
      }
      return { proofs: proofs.count, restored };
    });
    if (!result) {
      return NextResponse.json({ error: 'Claim changed while reviewing; reload' }, { status: 409 });
    }
    proofsRemoved = result.proofs;
    seedRestored = result.restored === 1;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'Handle changed while reviewing; reload' }, { status: 409 });
    }
    throw error;
  }

  // Outside the transaction on purpose: the reports table is newer than the
  // claim tables, and a revoke must not fail because reports could not be
  // closed. null = could not run; the admin screen says so.
  try {
    reportsClosed = (await resolveReportsForSlug(decision.slug, adminUserId)).count;
  } catch (error) {
    console.error('creator-claim revoke: closing reports failed:', error);
    reportsClosed = null;
  }

  await audit(adminUserId, 'revoke', profile.id, {
    fromHandle: decision.slug,
    toHandle: decision.toHandle,
    reason,
    proofsRemoved: String(proofsRemoved),
    restoredSeedProfileId: seedRestored ? decision.restoreSeed!.profileId : null,
    reportsClosed: reportsClosed === null ? null : String(reportsClosed),
    linkedMods: String(profile._count.mods),
  });
  return NextResponse.json({
    success: true,
    slug: decision.slug,
    page: `/creator/${decision.slug}/`,
    revokedHandle: decision.toHandle,
    proofsRemoved,
    seedRestored,
    reportsClosed,
    linkedMods: profile._count.mods,
  });
}

/**
 * Put a revoked profile back on its creator page. The profile write names
 * the revoked handle it read, so a stale request matches nothing (P2025) and
 * the whole transaction rolls back.
 */
async function restore(
  adminUserId: string | undefined,
  profile: {
    id: string;
    handle: string;
    userId: string;
    user: { email: string | null; _count: { accounts: number } } | null;
    _count: { mods: number };
  },
  reason: string,
  grantBadge: boolean
): Promise<NextResponse> {
  // Emails are reduced to a boolean here; none leaves this function.
  const holder = {
    id: profile.id,
    placeholderAccount: isPlaceholderAccountEmail(profile.user?.email ?? null),
    oauthAccounts: profile.user?._count.accounts ?? 0,
  };
  const base = { profileId: profile.id, currentHandle: profile.handle, holder };
  // First pass without the DB probe: resolves the slug or refuses.
  const probe = planRestoration({ ...base, conflictingProfileId: null });
  if (!probe.ok) {
    return NextResponse.json({ error: probe.error }, { status: probe.status });
  }
  const conflict = await prisma.creatorProfile.findFirst({
    where: { handle: probe.handle, NOT: { id: profile.id } },
    select: { id: true, user: { select: { email: true, _count: { select: { accounts: true } } } } },
  });
  const current = conflict
    ? {
        id: conflict.id,
        placeholderAccount: isPlaceholderAccountEmail(conflict.user?.email ?? null),
        oauthAccounts: conflict.user?._count.accounts ?? 0,
      }
    : null;
  const conflictingIsSeed = isSeedHolder(current);
  const seedHandleTaken = conflictingIsSeed
    ? (await prisma.creatorProfile.count({ where: { handle: seedHandleFor(probe.handle) } })) > 0
    : undefined;
  const decision = planRestoration({
    ...base,
    conflictingProfileId: current?.id ?? null,
    conflictingIsSeed,
    seedHandleTaken,
  });
  if (!decision.ok) {
    return NextResponse.json({ error: decision.error }, { status: decision.status });
  }

  const writes: Prisma.PrismaPromise<unknown>[] = [];
  if (decision.displaceSeed) {
    writes.push(
      prisma.creatorProfile.updateMany({
        where: { id: decision.displaceSeed.profileId, handle: decision.handle, ...seedHolderWhere() },
        data: { handle: decision.displaceSeed.toHandle },
      })
    );
  }
  writes.push(
    prisma.creatorProfile.update({
      where: { id: profile.id, handle: profile.handle },
      data: promotionData(decision.handle),
    })
  );
  if (grantBadge) {
    writes.push(adminProofUpsert(profile.userId, decision.handle, adminUserId));
  }

  try {
    await prisma.$transaction(writes);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') {
        return NextResponse.json({ error: 'Claim changed while reviewing; reload' }, { status: 409 });
      }
      if (error.code === 'P2002') {
        return NextResponse.json(
          { error: `Handle "${decision.handle}" already belongs to another profile` },
          { status: 409 }
        );
      }
    }
    throw error;
  }

  await audit(adminUserId, 'restore', profile.id, {
    fromHandle: profile.handle,
    toHandle: decision.handle,
    reason,
    isVerified: 'true',
    badgeGrantedByAdmin: grantBadge ? 'true' : 'false',
    displacedSeedProfileId: decision.displaceSeed?.profileId ?? null,
    displacedSeedHandle: decision.displaceSeed?.toHandle ?? null,
    linkedMods: String(profile._count.mods),
  });
  return NextResponse.json({
    success: true,
    slug: decision.handle,
    page: `/creator/${decision.handle}/`,
    badgeGranted: grantBadge,
    displacedSeedHandle: decision.displaceSeed?.toHandle ?? null,
    linkedMods: profile._count.mods,
  });
}

async function audit(
  userId: string | undefined,
  action: 'promote' | 'reject' | 'revoke' | 'restore',
  resourceId: string,
  details: Record<string, string | null>
): Promise<void> {
  if (!userId) return;
  try {
    await prisma.adminAuditLog.create({
      data: { userId, action, resource: CLAIM_AUDIT_RESOURCE, resourceId, details },
    });
  } catch (error) {
    console.error('creator-claim audit log failed:', error);
  }
}
