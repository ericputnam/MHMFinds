/**
 * Undo a revoke: the "restore" action on a revoked creator claim (2026-11-29).
 *
 * Red against pre-change origin/main (07b67afe): every case.
 * slugFromRevokedHandle and planRestoration did not exist, parseReviewAction
 * returned null for `restore`, the action route had no restore branch, the
 * list route returned no `revoked`, and the admin screen had no section.
 *
 * Offline: source-level checks strip comments first, because comments in
 * this repo quote the patterns they describe.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

import {
  MAX_REJECT_REASON,
  parseReviewAction,
  planRestoration,
  planRevocation,
  promotionData,
  revokedHandleFor,
  seedHandleFor,
  slugFromRevokedHandle,
} from '../../lib/creatorClaimReview';

const ROOT = path.resolve(__dirname, '../..');
const stripComments = (src: string) =>
  src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const code = (p: string) => stripComments(readFileSync(path.join(ROOT, p), 'utf8'));

const ACTION_ROUTE = 'app/api/admin/creator-claims/[id]/route.ts';
const LIST_ROUTE = 'app/api/admin/creator-claims/route.ts';
const ADMIN_PAGE = 'app/admin/creator-claims/page.tsx';

const PROFILE_ID = 'cmabcdefgh12345678XYZ';
const REAL = { id: PROFILE_ID, placeholderAccount: false, oauthAccounts: 1 };
const revoked = (slug: string) => revokedHandleFor(slug, PROFILE_ID);

describe('parseReviewAction: restore', () => {
  it('needs a reason', () => {
    expect(parseReviewAction({ action: 'restore' })).toBeNull();
    expect(parseReviewAction({ action: 'restore', reason: '   ' })).toBeNull();
    expect(parseReviewAction({ action: 'restore', reason: 7 })).toBeNull();
  });

  it('trims and bounds the reason', () => {
    expect(parseReviewAction({ action: 'restore', reason: '  report was wrong ' })).toEqual({
      action: 'restore',
      reason: 'report was wrong',
    });
    const long = parseReviewAction({ action: 'restore', reason: 'x'.repeat(MAX_REJECT_REASON + 50) });
    expect(long && long.action === 'restore' && long.reason.length).toBe(MAX_REJECT_REASON);
  });

  it('grants the badge only on a literal true', () => {
    expect(parseReviewAction({ action: 'restore', reason: 'r', grantBadge: true })).toEqual({
      action: 'restore',
      reason: 'r',
      grantBadge: true,
    });
    for (const v of ['true', 1, 'yes', {}, null]) {
      expect(parseReviewAction({ action: 'restore', reason: 'r', grantBadge: v })).toEqual({
        action: 'restore',
        reason: 'r',
      });
    }
  });
});

describe('slugFromRevokedHandle', () => {
  it('round-trips every handle revokedHandleFor writes', () => {
    const slugs = ['lumpinou', 'abc', 'my-creator', 'pending', 'has-12345678-inside', 'x-y-z'];
    for (const slug of slugs) {
      expect(slugFromRevokedHandle(revoked(slug), PROFILE_ID)).toBe(slug);
    }
    expect(slugs.length).toBeGreaterThan(4);
  });

  it('refuses a handle that was not written for this profile', () => {
    expect(slugFromRevokedHandle(revoked('lumpinou'), 'cmanotherprofile00000000')).toBeNull();
    expect(slugFromRevokedHandle('revoked-lumpinou', PROFILE_ID)).toBeNull();
    expect(slugFromRevokedHandle('revoked-lumpinou-', PROFILE_ID)).toBeNull();
  });

  it('refuses handles that are not revoked, or whose slug is not a live handle', () => {
    expect(slugFromRevokedHandle('lumpinou', PROFILE_ID)).toBeNull();
    expect(slugFromRevokedHandle('pending-lumpinou-abcdefgh', PROFILE_ID)).toBeNull();
    expect(slugFromRevokedHandle(seedHandleFor('lumpinou'), PROFILE_ID)).toBeNull();
    // A slug that is itself reserved (seed-, pending-, revoked-) is never restored to.
    expect(slugFromRevokedHandle(revoked('seed-lumpinou'), PROFILE_ID)).toBeNull();
    expect(slugFromRevokedHandle(revoked('revoked-lumpinou-abcdefgh'), PROFILE_ID)).toBeNull();
    expect(slugFromRevokedHandle(`revoked--${PROFILE_ID.slice(-8).toLowerCase()}`, PROFILE_ID)).toBeNull();
  });
});

describe('planRestoration', () => {
  const base = { profileId: PROFILE_ID, currentHandle: revoked('lumpinou'), holder: REAL };

  it('restores to the free slug', () => {
    expect(planRestoration({ ...base, conflictingProfileId: null })).toEqual({
      ok: true,
      handle: 'lumpinou',
      displaceSeed: null,
    });
  });

  it('is the inverse of planRevocation', () => {
    const revoke = planRevocation({ profileId: PROFILE_ID, currentHandle: 'lumpinou', holder: REAL, displacedSeed: null });
    expect(revoke.ok).toBe(true);
    if (!revoke.ok) return;
    const back = planRestoration({
      profileId: PROFILE_ID,
      currentHandle: revoke.toHandle,
      holder: REAL,
      conflictingProfileId: null,
    });
    expect(back).toMatchObject({ ok: true, handle: 'lumpinou' });
    expect(promotionData('lumpinou')).toMatchObject({ handle: 'lumpinou', isVerified: true });
  });

  it('moves a seed profile aside again when it took the slug back', () => {
    expect(
      planRestoration({ ...base, conflictingProfileId: 'seed1', conflictingIsSeed: true, seedHandleTaken: false })
    ).toEqual({
      ok: true,
      handle: 'lumpinou',
      displaceSeed: { profileId: 'seed1', toHandle: 'seed-lumpinou' },
    });
  });

  it('never displaces a real account that has claimed the page since', () => {
    for (const conflictingIsSeed of [false, undefined]) {
      const d = planRestoration({ ...base, conflictingProfileId: 'other', conflictingIsSeed, seedHandleTaken: false });
      expect(d).toMatchObject({ ok: false, status: 409 });
    }
  });

  it('refuses when seed-<slug> is taken or was not checked', () => {
    for (const seedHandleTaken of [true, undefined]) {
      const d = planRestoration({ ...base, conflictingProfileId: 'seed1', conflictingIsSeed: true, seedHandleTaken });
      expect(d).toMatchObject({ ok: false, status: 409 });
    }
  });

  it('refuses a profile that is not a revoked claim', () => {
    for (const currentHandle of ['lumpinou', 'pending-lumpinou-abcdefgh', 'seed-lumpinou']) {
      expect(planRestoration({ ...base, currentHandle, conflictingProfileId: null })).toMatchObject({
        ok: false,
        status: 409,
      });
    }
  });

  it('refuses a revoked handle it cannot read back, and a seed account', () => {
    expect(
      planRestoration({ ...base, currentHandle: 'revoked-lumpinou-zzzzzzzz', conflictingProfileId: null })
    ).toMatchObject({ ok: false, status: 409 });
    expect(
      planRestoration({
        ...base,
        holder: { ...REAL, placeholderAccount: true, oauthAccounts: 0 },
        conflictingProfileId: null,
      })
    ).toMatchObject({ ok: false, status: 409 });
  });

  it('treats its own row as no conflict', () => {
    expect(planRestoration({ ...base, conflictingProfileId: PROFILE_ID })).toMatchObject({ ok: true });
  });
});

describe('source guards', () => {
  const restoreFn = () => {
    const src = code(ACTION_ROUTE);
    const start = src.indexOf('async function restore(');
    const end = src.indexOf('async function audit(');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const body = src.slice(start, end);
    // Vacuity guard: the slice is the whole helper, not a stub.
    expect(body.length).toBeGreaterThan(1500);
    return body;
  };

  it('the action route reaches restore only after the admin check', () => {
    const src = code(ACTION_ROUTE);
    const call = src.indexOf('return restore(');
    expect(call).toBeGreaterThan(src.indexOf('isAdmin'));
    expect(src).not.toMatch(/export (async )?function (GET|PUT|PATCH|DELETE)\b/);
  });

  it('the restore write names the revoked handle it read, in one transaction with the seed move', () => {
    const body = restoreFn();
    expect(body).toMatch(/where:\s*\{\s*id:\s*profile\.id,\s*handle:\s*profile\.handle\s*\}/);
    expect(body).toContain('promotionData(decision.handle)');
    expect(body).toMatch(/prisma\.\$transaction\(writes\)/);
    expect(body).toMatch(/\.\.\.seedHolderWhere\(\)/);
    expect(body.indexOf('planRestoration(')).toBeLessThan(body.indexOf('$transaction'));
    expect(body).toContain("'P2025'");
    expect(body).toContain("'P2002'");
  });

  it('restore does not reopen reports, write proofs outside the store, or touch isCreator', () => {
    const body = restoreFn();
    expect(body).not.toMatch(/creatorPageReport|creatorProof\./);
    expect(body).not.toMatch(/isCreator/);
    expect(body).toMatch(/if \(grantBadge\)[\s\S]{0,80}adminProofUpsert\(/);
  });

  it('restore writes an audit row with the reason and no account email', () => {
    const body = restoreFn();
    expect(body).toMatch(/audit\(adminUserId, 'restore'/);
    expect(body).toMatch(/audit\([\s\S]*?reason,/);
    expect(body).not.toMatch(/NextResponse\.json\([^)]*email/i);
    expect(body).not.toMatch(/audit\([^)]*email/i);
  });

  it('the list route returns revoked claims without selecting an email, null on failure', () => {
    const src = code(LIST_ROUTE);
    expect(src).toMatch(/NextResponse\.json\(\{[^}]*\brevoked\b[^}]*\}\)/);
    expect(src).toMatch(/loadRevokedClaims\(\)\.catch\([\s\S]{0,160}return null/);
    const start = src.indexOf('async function loadRevokedClaims(');
    expect(start).toBeGreaterThan(-1);
    const body = src.slice(start);
    expect(body.length).toBeGreaterThan(600);
    expect(body).not.toMatch(/email/i);
    expect(body).toContain('slugFromRevokedHandle(');
  });

  it('the admin screen posts restore with a trailing slash and a required reason', () => {
    const src = code(ADMIN_PAGE);
    expect(src).toContain('data-testid="admin-revoked-claims"');
    expect(src).toMatch(/action: 'restore', reason/);
    const fetches = src.match(/fetch\(`?['"`]?\/api\/[^,)]*/g) ?? [];
    expect(fetches.length).toBeGreaterThan(2);
    for (const f of fetches) expect(f).toMatch(/\/[`'"]?$/);
    expect(src).toContain('Restore needs a reason');
  });
});
