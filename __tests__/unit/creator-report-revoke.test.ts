/**
 * "Report this page" and "revoke claim" (2026-11-29).
 *
 * Identity proof (#589) is the check before a creator page is claimed. This
 * is the check after: anyone can report a page, and an admin can take a
 * claimed page back from the account that holds it.
 *
 * Red against pre-change origin/main (f8431655): every case — the modules
 * lib/creatorPageReport.ts and lib/creatorPageReportStore.ts, the routes
 * app/api/creator/report/ and app/api/admin/creator-reports/[id]/, the
 * report page, and planRevocation / the revoke action did not exist.
 *
 * Offline: source-level checks strip comments first, because comments in
 * this repo quote the patterns they describe.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import path from 'path';

import { pendingProfileHandle } from '../../lib/creatorClaim';
import {
  isLiveHandle,
  isRevokedHandle,
  MAX_REJECT_REASON,
  parseReviewAction,
  planRevocation,
  REVOKED_HANDLE_PREFIX,
  revocationData,
  revokedHandleFor,
  seedHandleFor,
} from '../../lib/creatorClaimReview';
import {
  isIdentityReason,
  isReportReason,
  MAX_REPORT_DETAILS,
  MAX_REPORT_NOTE,
  MAX_REPORT_URL,
  MIN_REPORT_DETAILS,
  parseEvidenceUrl,
  parseReport,
  parseReportReviewAction,
  REPORT_REASONS,
  reportHref,
  toReportStatus,
} from '../../lib/creatorPageReport';

const ROOT = path.resolve(__dirname, '../..');
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf8');
const stripComments = (src: string) =>
  src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const code = (p: string) => stripComments(read(p));

const REPORT_ROUTE = 'app/api/creator/report/route.ts';
const CLAIM_ACTION_ROUTE = 'app/api/admin/creator-claims/[id]/route.ts';
const CLAIM_LIST_ROUTE = 'app/api/admin/creator-claims/route.ts';
const REPORT_ACTION_ROUTE = 'app/api/admin/creator-reports/[id]/route.ts';
const REPORT_PAGE = 'app/creator/[slug]/report/page.tsx';
const REPORT_FORM = 'components/creator/CreatorReportForm.tsx';
const CREATOR_PAGE = 'app/creator/[slug]/CreatorPageClient.tsx';
const ADMIN_PAGE = 'app/admin/creator-claims/page.tsx';
const STORE = 'lib/creatorPageReportStore.ts';

const GOOD = {
  slug: 'brandysims',
  reason: 'not-me',
  details: 'This is my name and I never made an account here.',
  contactEmail: 'someone@example.com',
  evidenceUrl: '',
};

describe('parseReport', () => {
  it('accepts a complete report and trims it', () => {
    const r = parseReport({ ...GOOD, details: `  ${GOOD.details}  `, contactEmail: ' someone@example.com ' });
    expect(r).toEqual({
      ok: true,
      report: { ...GOOD, evidenceUrl: null },
    });
  });

  it('keeps a valid evidence link', () => {
    const r = parseReport({ ...GOOD, evidenceUrl: 'https://www.patreon.com/brandysims' });
    expect(r.ok && r.report.evidenceUrl).toBe('https://www.patreon.com/brandysims');
  });

  it('names every bad field at once', () => {
    const r = parseReport({ slug: 'Not A Slug', reason: 'nope', details: 'short', contactEmail: 'x', evidenceUrl: 'foo' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['contactEmail', 'details', 'evidenceUrl', 'reason', 'slug']);
  });

  it('enforces the details length at both boundaries', () => {
    const at = (n: number) => parseReport({ ...GOOD, details: 'a'.repeat(n) }).ok;
    expect(at(MIN_REPORT_DETAILS - 1)).toBe(false);
    expect(at(MIN_REPORT_DETAILS)).toBe(true);
    expect(at(MAX_REPORT_DETAILS)).toBe(true);
    expect(at(MAX_REPORT_DETAILS + 1)).toBe(false);
  });

  it('refuses a filled-in evidence link that is not a web address instead of dropping it', () => {
    const r = parseReport({ ...GOOD, evidenceUrl: 'javascript:alert(1)' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.evidenceUrl).toBeTruthy();
  });

  it('does not throw on junk bodies', () => {
    for (const body of [null, undefined, 'x', 7, [], { slug: 5, reason: {}, details: [], contactEmail: null }]) {
      expect(parseReport(body).ok).toBe(false);
    }
  });

  it('never accepts a prototype key as a reason', () => {
    for (const reason of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(isReportReason(reason)).toBe(false);
      expect(parseReport({ ...GOOD, reason }).ok).toBe(false);
    }
    expect(Object.keys(REPORT_REASONS).every(isReportReason)).toBe(true);
  });
});

describe('report helpers', () => {
  it('parseEvidenceUrl accepts only http(s) with a dotted host', () => {
    expect(parseEvidenceUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(parseEvidenceUrl('http://example.com')).toBe('http://example.com/');
    for (const bad of ['', 'example.com', 'ftp://example.com', 'data:text/html,x', 'https://localhost/', 5, null]) {
      expect(parseEvidenceUrl(bad)).toBeNull();
    }
    expect(parseEvidenceUrl(`https://example.com/${'a'.repeat(MAX_REPORT_URL)}`)).toBeNull();
  });

  it('an unreadable status stays in the queue', () => {
    expect(toReportStatus('resolved')).toBe('resolved');
    expect(toReportStatus('dismissed')).toBe('dismissed');
    for (const v of ['closed', '', null, undefined, 3]) expect(toReportStatus(v)).toBe('open');
  });

  it('reportHref ends with a slash (trailingSlash: true)', () => {
    expect(reportHref('brandysims')).toBe('/creator/brandysims/report/');
  });

  it('flags the reasons that question who owns the page', () => {
    expect(isIdentityReason('not-me')).toBe(true);
    expect(isIdentityReason('impersonation')).toBe(true);
    expect(isIdentityReason('wrong-info')).toBe(false);
    expect(isIdentityReason('other')).toBe(false);
  });

  it('parseReportReviewAction only knows dismiss', () => {
    expect(parseReportReviewAction({ action: 'dismiss' })).toEqual({ action: 'dismiss', note: '' });
    expect(parseReportReviewAction({ action: 'dismiss', note: ` ${'n'.repeat(MAX_REPORT_NOTE + 50)}` })!.note).toHaveLength(
      MAX_REPORT_NOTE
    );
    for (const body of [null, {}, { action: 'revoke' }, { action: 'delete' }, 'dismiss']) {
      expect(parseReportReviewAction(body)).toBeNull();
    }
  });
});

describe('parseReviewAction: revoke', () => {
  it('needs a reason', () => {
    expect(parseReviewAction({ action: 'revoke' })).toBeNull();
    expect(parseReviewAction({ action: 'revoke', reason: '   ' })).toBeNull();
    expect(parseReviewAction({ action: 'revoke', reason: 7 })).toBeNull();
  });

  it('trims and caps the reason', () => {
    expect(parseReviewAction({ action: 'revoke', reason: '  not the creator ' })).toEqual({
      action: 'revoke',
      reason: 'not the creator',
    });
    const long = parseReviewAction({ action: 'revoke', reason: 'x'.repeat(MAX_REJECT_REASON + 100) });
    expect(long && long.action === 'revoke' && long.reason.length).toBe(MAX_REJECT_REASON);
  });
});

describe('planRevocation', () => {
  const PROFILE = 'clxprofile0000ABCD1234';
  const real = { id: PROFILE, placeholderAccount: false, oauthAccounts: 1 };
  const seed = { id: 'clxseed00000000SEED0001', placeholderAccount: true, oauthAccounts: 0 };

  it('moves a live claim to a revoked handle', () => {
    const d = planRevocation({ profileId: PROFILE, currentHandle: 'brandysims', holder: real, displacedSeed: null });
    expect(d).toEqual({
      ok: true,
      slug: 'brandysims',
      toHandle: revokedHandleFor('brandysims', PROFILE),
      restoreSeed: null,
    });
  });

  it('gives the slug back to a displaced seed profile', () => {
    const d = planRevocation({ profileId: PROFILE, currentHandle: 'brandysims', holder: real, displacedSeed: seed });
    expect(d.ok && d.restoreSeed).toEqual({ profileId: seed.id, fromHandle: seedHandleFor('brandysims') });
  });

  it('leaves seed-<slug> alone when its holder is a real account or has signed in', () => {
    for (const holder of [
      { ...seed, placeholderAccount: false },
      { ...seed, oauthAccounts: 1 },
      { ...seed, id: PROFILE },
    ]) {
      const d = planRevocation({ profileId: PROFILE, currentHandle: 'brandysims', holder: real, displacedSeed: holder });
      expect(d.ok && d.restoreSeed).toBeNull();
    }
  });

  it('refuses anything that is not a live claim by a real account', () => {
    const refused = (currentHandle: string, holder = real) =>
      planRevocation({ profileId: PROFILE, currentHandle, holder, displacedSeed: null });
    for (const handle of [
      pendingProfileHandle('brandysims', 'clxuser000000USER00001'),
      revokedHandleFor('brandysims', PROFILE),
      seedHandleFor('brandysims'),
      'Brandy Sims',
      '',
    ]) {
      const d = refused(handle);
      expect(d.ok).toBe(false);
      if (!d.ok) expect(d.status).toBe(409);
    }
    expect(refused('brandysims', { ...real, placeholderAccount: true }).ok).toBe(false);
  });

  it('a revoked handle is not live, not pending, and cannot be revoked twice', () => {
    const handle = revokedHandleFor('seoulsoul-sims', PROFILE);
    expect(handle.startsWith(REVOKED_HANDLE_PREFIX)).toBe(true);
    expect(isRevokedHandle(handle)).toBe(true);
    expect(isLiveHandle(handle)).toBe(false);
    expect(isLiveHandle('seoulsoul-sims')).toBe(true);
    // Two profiles revoked from one slug get different handles.
    expect(revokedHandleFor('a', 'clx00000000AAAAAAAA')).not.toBe(revokedHandleFor('a', 'clx00000000BBBBBBBB'));
  });

  it('the write clears the verified flag', () => {
    expect(revocationData('revoked-x-12345678')).toEqual({ handle: 'revoked-x-12345678', isVerified: false });
  });
});

describe('source guards', () => {
  it('the public report route only accepts POST (a GET must never store anything)', () => {
    const src = code(REPORT_ROUTE);
    expect(src).toMatch(/export async function POST\b/);
    expect(src).not.toMatch(/export (async )?function (GET|PUT|PATCH|DELETE)\b/);
    expect(src).toMatch(/export const dynamic = 'force-dynamic'/);
  });

  it('the report route checks the captcha before it stores, and fails closed without a token', () => {
    const src = code(REPORT_ROUTE);
    const captcha = src.indexOf('verifyTurnstileToken(');
    const store = src.indexOf('storeReport(');
    expect(captcha).toBeGreaterThan(-1);
    expect(store).toBeGreaterThan(captcha);
    expect(src).toMatch(/!\s*captchaToken/);
  });

  it('the admin notice about a report is not written to the notifier log', () => {
    const src = code(REPORT_ROUTE);
    expect(src).toContain('emailNotifier.send(');
    expect(src).toMatch(/skipLog:\s*true/);
    expect(src).toContain('escapeHtml(');
  });

  it('only the store writes creator_page_reports', () => {
    const writers: string[] = [];
    let scanned = 0;
    const walk = (dir: string) => {
      for (const name of readdirSync(path.join(ROOT, dir))) {
        const rel = `${dir}/${name}`;
        if (statSync(path.join(ROOT, rel)).isDirectory()) walk(rel);
        else if (/\.(ts|tsx)$/.test(name)) {
          scanned += 1;
          if (/creatorPageReport\.(create|update|upsert|delete)/.test(code(rel))) writers.push(rel);
        }
      }
    };
    for (const dir of ['app', 'lib', 'components']) walk(dir);
    expect(scanned).toBeGreaterThan(200);
    expect(writers).toEqual([STORE]);
  });

  it('every admin route here checks isAdmin before anything else, and is dynamic', () => {
    const routes = [CLAIM_ACTION_ROUTE, CLAIM_LIST_ROUTE, REPORT_ACTION_ROUTE];
    for (const route of routes) {
      const src = code(route);
      expect(src).toMatch(/export const dynamic = 'force-dynamic'/);
      const handler = src.slice(src.search(/export async function (GET|POST)\b/));
      const auth = handler.indexOf('session?.user?.isAdmin');
      expect(auth).toBeGreaterThan(-1);
      for (const call of ['prisma.', 'request.json(', 'dismissReport(', 'listOpenReports(']) {
        const at = handler.indexOf(call);
        if (at !== -1) expect(at).toBeGreaterThan(auth);
      }
    }
    expect(routes).toHaveLength(3);
  });

  it('revoke clears the flag, deletes the proofs and re-asserts the handle, in one transaction', () => {
    const src = code(CLAIM_ACTION_ROUTE);
    const fn = src.slice(src.indexOf('async function revoke('));
    expect(fn.length).toBeGreaterThan(500);
    expect(fn).toContain('planRevocation(');
    const tx = fn.slice(fn.indexOf('$transaction('), fn.indexOf('resolveReportsForSlug('));
    expect(tx).toContain('revocationData(decision.toHandle)');
    expect(tx).toMatch(/where:\s*\{\s*id:\s*profile\.id,\s*handle:\s*decision\.slug\s*\}/);
    expect(tx).toMatch(/creatorProof\.deleteMany\(\{\s*where:\s*\{\s*userId:\s*profile\.userId,\s*slug:\s*decision\.slug\s*\}/);
    expect(tx).toContain('seedHolderWhere()');
    // A revoke never deletes the profile, its mods or the account.
    expect(fn).not.toMatch(/creatorProfile\.delete|mod\.(update|delete)|user\.(update|delete)/);
    expect(fn).toMatch(/audit\(adminUserId, 'revoke'/);
  });

  it('the report form posts to the slash URL and shares the API rules', () => {
    const src = code(REPORT_FORM);
    expect(src).toContain("fetch('/api/creator/report/'");
    expect(src).toContain('parseReport(');
    expect(src).toContain('<Turnstile');
  });

  it('the report page is noindex and declares no ad sidebar', () => {
    const src = code(REPORT_PAGE);
    expect(src).toMatch(/robots:\s*\{\s*index:\s*false/);
    expect(src).not.toContain('id="secondary"');
    expect(src).not.toContain('mv-ads');
    expect(src).toContain('notFound()');
  });

  it('every creator page links to its report form, outside the ad anchor', () => {
    const src = code(CREATOR_PAGE);
    expect(src).toContain('reportHref(data.slug)');
    expect(src).toContain('data-testid="creator-report-link"');
    const link = src.indexOf('creator-report-link');
    const header = src.lastIndexOf('<header', link);
    expect(header).toBeGreaterThan(-1);
    expect(src.slice(header, link)).not.toContain('mv-ads');
    expect(src.slice(header, link)).not.toContain('</header>');
  });

  it('the admin screen calls both actions on slash URLs and says when reports could not load', () => {
    const src = code(ADMIN_PAGE);
    expect(src).toContain("action: 'revoke', reason");
    expect(src).toContain('`/api/admin/creator-reports/${report.id}/`');
    expect(src).toContain('reports === null');
    expect(src).toContain('live === null');
  });

  it('the migration only adds the reports table', () => {
    const sql = read('prisma/migrations/20261129000000_add_creator_page_reports/migration.sql').replace(/^--.*$/gm, '');
    expect(sql).toContain('CREATE TABLE "creator_page_reports"');
    expect(sql).not.toMatch(/\b(DROP|ALTER|DELETE|UPDATE|TRUNCATE)\b/i);
  });
});
