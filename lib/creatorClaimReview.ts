/**
 * Admin review of creator claims (Nova, E129, 2026-09-28).
 *
 * E122 (#195) made "Claim this page" on /creator/[slug]/ create a
 * CreatorProfile for the signed-in claimant under a `pending-<slug>-<id8>`
 * handle, so a claim can never squat a real creator's public page before a
 * human has looked at it. But nothing in the admin could *find* those rows
 * or turn one into the public handle: /admin/creators lists profiles with
 * no notion of "pending", and its PATCH accepts any handle with no check.
 * A submitted claim sat invisible and no claimant could ever reach a live,
 * attributed creator page.
 *
 * This module is the pure half — every decision the admin route makes,
 * testable without Prisma or a session. The route lives at
 * app/api/admin/creator-claims/.
 */

import type { Prisma } from '@prisma/client';
import {
  isPendingHandle,
  parseClaimSlug,
  PENDING_HANDLE_PREFIX,
  PLACEHOLDER_ACCOUNT_DOMAINS,
} from './creatorClaim';

/** `AdminAuditLog.resource` for every claim review action. */
export const CLAIM_AUDIT_RESOURCE = 'creator-claim';

/** Longest rejection reason stored in the audit log. */
export const MAX_REJECT_REASON = 500;

/**
 * The creator slug a pending handle was created for, or null.
 *
 * pendingProfileHandle() emits `pending-<slug>-<last 8 of userId>`; the
 * slug itself may contain hyphens, so strip the prefix and the final
 * segment only, then re-validate with the same parser the claim form uses.
 */
export function slugFromPendingHandle(handle: string): string | null {
  if (typeof handle !== 'string' || !isPendingHandle(handle)) return null;
  const rest = handle.slice(PENDING_HANDLE_PREFIX.length);
  const cut = rest.lastIndexOf('-');
  if (cut <= 0) return null;
  const slug = parseClaimSlug(rest.slice(0, cut));
  if (!slug || isPendingHandle(slug)) return null;
  return slug;
}

export type ReviewAction =
  | { action: 'promote'; slug: string | null; grantBadge?: true }
  | { action: 'reject'; reason: string }
  | { action: 'revoke'; reason: string }
  | { action: 'restore'; reason: string; grantBadge?: true };

/**
 * Parse the admin's POST body. Unknown shapes are null (→ 400), never
 * coerced into an action — a malformed request must not promote anything.
 */
export function parseReviewAction(body: unknown): ReviewAction | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (b.action === 'promote') {
    // Only the literal `true` grants the badge by hand; the key is omitted otherwise.
    const grant = b.grantBadge === true ? { grantBadge: true as const } : {};
    if (b.slug === undefined || b.slug === null || b.slug === '') {
      return { action: 'promote', slug: null, ...grant };
    }
    const slug = parseClaimSlug(b.slug);
    // An explicit but invalid slug is an error, not "use the default".
    if (!slug) return null;
    return { action: 'promote', slug, ...grant };
  }
  if (b.action === 'reject') {
    const reason = typeof b.reason === 'string' ? b.reason.trim().slice(0, MAX_REJECT_REASON) : '';
    return { action: 'reject', reason };
  }
  if (b.action === 'revoke') {
    // Taking a live page away from an account always says why: the reason is
    // the only record of the decision, so a blank one is a malformed request.
    const reason = typeof b.reason === 'string' ? b.reason.trim().slice(0, MAX_REJECT_REASON) : '';
    if (!reason) return null;
    return { action: 'revoke', reason };
  }
  if (b.action === 'restore') {
    // Undoing a revoke also says why: it hands a public page back to an account.
    const reason = typeof b.reason === 'string' ? b.reason.trim().slice(0, MAX_REJECT_REASON) : '';
    if (!reason) return null;
    const grant = b.grantBadge === true ? { grantBadge: true as const } : {};
    return { action: 'restore', reason, ...grant };
  }
  return null;
}

/**
 * Seed-held handles (Nova, E166, 2026-10-03).
 *
 * All 20 CreatorProfile rows in the DB on 2026-10-02 were seed rows: a
 * script-minted User on a PLACEHOLDER_ACCOUNT_DOMAINS address with 0 OAuth
 * accounts. Eight of their handles equal a live /creator/<slug>/ page, so
 * before E166 the real creator claiming any of those eight pages could
 * never be promoted — planPromotion() returned 409 "already belongs to
 * another profile" for a profile nobody owns. Promotion now moves the seed
 * row aside to `seed-<handle>` in the same transaction as the promote: the
 * claimant lands on the canonical slug, and the seed row keeps its id and
 * every Mod.creatorId pointing at it until a human re-attributes them.
 */
export const SEED_HANDLE_PREFIX = 'seed-';

/** Where a displaced seed profile's handle goes. */
export function seedHandleFor(handle: string): string {
  return `${SEED_HANDLE_PREFIX}${handle}`;
}

/**
 * The profile currently holding the promotion target. The route reduces
 * the holder's email to `placeholderAccount` before calling the planner,
 * so no address ever reaches a decision, response or audit row.
 */
export interface HandleHolder {
  id: string;
  placeholderAccount: boolean;
  oauthAccounts: number;
}

/**
 * A holder may be displaced only on positive evidence on both counts:
 * a placeholder account (cannot be a person) that has never signed in.
 * The same predicate as E158's isUnverifyTarget, minus the verified flag
 * (E158 already cleared it, and a still-verified seed is no more owned).
 */
export function isSeedHolder(holder: HandleHolder | null | undefined): boolean {
  return Boolean(holder) && holder!.placeholderAccount === true && holder!.oauthAccounts === 0;
}

/**
 * The same predicate as a Prisma filter, for re-asserting it on the write:
 * if the seed account signed in (or got a real email) between the read and
 * the transaction, the rename matches 0 rows, the promote then hits the
 * unique index (P2002 → 409) and the whole transaction rolls back.
 * Derived from PLACEHOLDER_ACCOUNT_DOMAINS, never a copy of it.
 */
export function seedHolderWhere(): Prisma.CreatorProfileWhereInput {
  return {
    user: {
      OR: PLACEHOLDER_ACCOUNT_DOMAINS.map((domain) => ({
        email: { endsWith: `@${domain}`, mode: 'insensitive' as const },
      })),
      accounts: { none: {} },
    },
  };
}

export type ReviewDecision =
  | {
      ok: true;
      handle: string;
      /** Non-null when a seed profile must be renamed aside in the same transaction. */
      displaceSeed: { profileId: string; toHandle: string } | null;
    }
  | { ok: false; status: 400 | 404 | 409; error: string };

/**
 * Decide a promotion. `conflictingProfileId` is the id of any *other*
 * CreatorProfile already holding the target handle (null when free).
 * `conflictingIsSeed` says that holder passed isSeedHolder(); then the
 * holder is renamed to seed-<handle> instead of refusing (E166), unless
 * `seedHandleTaken` (another row already holds seed-<handle>) — that stays
 * a 409 for a human. The unique index on handle is the last line of
 * defence against a race; this is the readable one.
 */
export function planPromotion(input: {
  currentHandle: string;
  requestedSlug: string | null;
  conflictingProfileId: string | null;
  profileId: string;
  conflictingIsSeed?: boolean;
  seedHandleTaken?: boolean;
}): ReviewDecision {
  if (!isPendingHandle(input.currentHandle)) {
    return { ok: false, status: 409, error: 'Profile is not a pending claim' };
  }
  const target = input.requestedSlug ?? slugFromPendingHandle(input.currentHandle);
  if (!target || !parseClaimSlug(target) || isPendingHandle(target)) {
    return { ok: false, status: 400, error: 'No valid creator slug to promote to' };
  }
  if (input.conflictingProfileId && input.conflictingProfileId !== input.profileId) {
    if (input.conflictingIsSeed !== true) {
      return { ok: false, status: 409, error: `Handle "${target}" already belongs to another profile` };
    }
    if (input.seedHandleTaken !== false) {
      return {
        ok: false,
        status: 409,
        error: `Handle "${target}" is held by a seed profile and "${seedHandleFor(target)}" is taken; resolve by hand`,
      };
    }
    return {
      ok: true,
      handle: target,
      displaceSeed: { profileId: input.conflictingProfileId, toHandle: seedHandleFor(target) },
    };
  }
  return { ok: true, handle: target, displaceSeed: null };
}

/**
 * The write a promotion performs (E151, 2026-10-01).
 *
 * /creator/[slug]/ joins CreatorProfile on `handle === slug` and then gates
 * BOTH the verified badge and the claim card (E144) on `isVerified`. The
 * claim form creates the pending row at the schema default (false), and
 * before E151 promotion changed only the handle — so the first promoted
 * claimant would have landed on their own page still reading "Claim this
 * page". Promotion *is* the human review, so it is what verifies the row.
 * User.isCreator is still not touched here (its own admin screen).
 */
export function promotionData(handle: string): { handle: string; isVerified: true } {
  return { handle, isVerified: true };
}

/**
 * Decide a rejection. A rejected claim's pending profile is deleted (so it
 * stops counting as "creators onboarded"), but never when mods already
 * point at it: Mod.creatorId would be silently nulled, detaching approved
 * mods from their account. Those need a human, not a button.
 */
export function planRejection(input: {
  currentHandle: string;
  linkedModCount: number;
}): { ok: true } | { ok: false; status: 409; error: string } {
  if (!isPendingHandle(input.currentHandle)) {
    return { ok: false, status: 409, error: 'Profile is not a pending claim' };
  }
  if (input.linkedModCount > 0) {
    return {
      ok: false,
      status: 409,
      error: `${input.linkedModCount} mod(s) already link to this profile; promote it or detach them first`,
    };
  }
  return { ok: true };
}

/**
 * Revoking a claim (2026-11-29).
 *
 * Promotion is how an account comes to own /creator/<slug>/. Until now
 * nothing undid it: if a promoted claimant turned out not to be the
 * creator, the only fix was a hand-written SQL update. Revocation is the
 * inverse of promotion, in one transaction:
 *
 *   - the profile's handle moves to `revoked-<slug>-<id8>` and isVerified
 *     is cleared, so the page stops joining it (no badge, no bio, no
 *     website, and the claim card is back);
 *   - every identity proof the account holds for the slug is deleted, so a
 *     later re-promotion cannot inherit a badge from the revoked claim;
 *   - a seed profile that promotion moved aside (seed-<slug>, E166) gets
 *     its handle back.
 *
 * CreatorProfile.userId is required and unique, so the row is renamed, not
 * detached. It keeps its id and every Mod.creatorId pointing at it — those
 * mods drop off the page (the page only adds creatorId mods for a claimed
 * profile) and a human decides what to do with them. User.isCreator is not
 * touched (its own admin screen). The account cannot file a new claim
 * while the revoked row exists: the claim form creates a pending profile
 * only for an account with no profile at all.
 */
export const REVOKED_HANDLE_PREFIX = 'revoked-';

export function isRevokedHandle(handle: string): boolean {
  return handle.startsWith(REVOKED_HANDLE_PREFIX);
}

/** Where a revoked profile's handle goes. Unique per profile, so it cannot collide. */
export function revokedHandleFor(slug: string, profileId: string): string {
  return `${REVOKED_HANDLE_PREFIX}${slug}-${profileId.slice(-8).toLowerCase()}`;
}

/** True when a handle is a live public creator slug (the only kind that can be revoked). */
export function isLiveHandle(handle: string): boolean {
  if (typeof handle !== 'string') return false;
  if (isPendingHandle(handle) || isRevokedHandle(handle) || handle.startsWith(SEED_HANDLE_PREFIX)) return false;
  return parseClaimSlug(handle) === handle;
}

export type RevocationDecision =
  | {
      ok: true;
      slug: string;
      toHandle: string;
      /** Non-null when a displaced seed profile takes the slug back in the same transaction. */
      restoreSeed: { profileId: string; fromHandle: string } | null;
    }
  | { ok: false; status: 409; error: string };

/**
 * Decide a revocation. Only a live handle held by a real account can be
 * revoked: a pending claim is rejected instead, and a seed profile was
 * never a claim (it owns nothing — pageProfileFrom already ignores it).
 * `displacedSeed` is the profile holding seed-<slug>, already checked with
 * isSeedHolder() by the caller; anything else there is left alone.
 */
export function planRevocation(input: {
  profileId: string;
  currentHandle: string;
  holder: HandleHolder;
  displacedSeed: HandleHolder | null;
}): RevocationDecision {
  if (isPendingHandle(input.currentHandle)) {
    return { ok: false, status: 409, error: 'This claim is still pending; reject it instead' };
  }
  if (isRevokedHandle(input.currentHandle)) {
    return { ok: false, status: 409, error: 'This claim is already revoked' };
  }
  if (!isLiveHandle(input.currentHandle)) {
    return { ok: false, status: 409, error: 'Profile does not hold a creator page' };
  }
  if (input.holder.placeholderAccount) {
    return { ok: false, status: 409, error: 'This is a seed profile, not a claim; there is nothing to revoke' };
  }
  const slug = input.currentHandle;
  const seed = input.displacedSeed && input.displacedSeed.id !== input.profileId && isSeedHolder(input.displacedSeed)
    ? input.displacedSeed
    : null;
  return {
    ok: true,
    slug,
    toHandle: revokedHandleFor(slug, input.profileId),
    restoreSeed: seed ? { profileId: seed.id, fromHandle: seedHandleFor(slug) } : null,
  };
}

/** The write a revocation performs on the profile. */
export function revocationData(toHandle: string): { handle: string; isVerified: false } {
  return { handle: toHandle, isVerified: false };
}

/**
 * Restoring a revoked claim (2026-11-29).
 *
 * A revoke can be a mistake: the report was wrong, or the creator proved who
 * they are afterwards. Until now the only way back was a hand-written SQL
 * update, because a revoked account cannot file a new claim. Restore puts
 * the profile back on its page:
 *
 *   - the handle moves from `revoked-<slug>-<id8>` back to `<slug>` and
 *     isVerified is set again (the same write as a promotion);
 *   - a seed profile that took the slug back at revoke time is moved aside to
 *     seed-<slug> again, in the same transaction (E166);
 *   - a real account that has claimed the page since is never displaced: 409.
 *
 * What does not come back: the identity proofs revoke deleted (the account
 * can prove a link again, or the admin grants the badge with `grantBadge`),
 * and the reports revoke closed (they were about the claim as it then was).
 */

/**
 * The creator slug a revoked handle came from, or null. The final segment
 * must be this profile's own id suffix: a handle that merely starts with
 * `revoked-` is not evidence of where it used to live.
 */
export function slugFromRevokedHandle(handle: string, profileId: string): string | null {
  if (typeof handle !== 'string' || typeof profileId !== 'string' || !isRevokedHandle(handle)) return null;
  const suffix = `-${profileId.slice(-8).toLowerCase()}`;
  if (suffix.length < 2 || !handle.endsWith(suffix)) return null;
  const slug = handle.slice(REVOKED_HANDLE_PREFIX.length, handle.length - suffix.length);
  if (!isLiveHandle(slug)) return null;
  // Round trip: only a handle revokedHandleFor() would have written is accepted.
  return revokedHandleFor(slug, profileId) === handle ? slug : null;
}

/**
 * Decide a restoration. Same conflict rules as planPromotion: a seed holder
 * of the slug is moved aside, a real holder is a 409, and so is a taken
 * seed-<slug>. `holder` is the revoked profile's own account.
 */
export function planRestoration(input: {
  profileId: string;
  currentHandle: string;
  holder: HandleHolder;
  conflictingProfileId: string | null;
  conflictingIsSeed?: boolean;
  seedHandleTaken?: boolean;
}): ReviewDecision {
  if (!isRevokedHandle(input.currentHandle)) {
    return { ok: false, status: 409, error: 'Profile is not a revoked claim' };
  }
  const slug = slugFromRevokedHandle(input.currentHandle, input.profileId);
  if (!slug) {
    return { ok: false, status: 409, error: 'Cannot tell which page this revoked profile came from; resolve by hand' };
  }
  if (input.holder.placeholderAccount) {
    return { ok: false, status: 409, error: 'This is a seed profile, not a claim; there is nothing to restore' };
  }
  if (input.conflictingProfileId && input.conflictingProfileId !== input.profileId) {
    if (input.conflictingIsSeed !== true) {
      return { ok: false, status: 409, error: `/creator/${slug}/ has been claimed by another account since; revoke that claim first` };
    }
    if (input.seedHandleTaken !== false) {
      return {
        ok: false,
        status: 409,
        error: `Handle "${slug}" is held by a seed profile and "${seedHandleFor(slug)}" is taken; resolve by hand`,
      };
    }
    return {
      ok: true,
      handle: slug,
      displaceSeed: { profileId: input.conflictingProfileId, toHandle: seedHandleFor(slug) },
    };
  }
  return { ok: true, handle: slug, displaceSeed: null };
}
