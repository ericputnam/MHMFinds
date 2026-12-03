'use client';

/**
 * Admin: creator claim review (Nova, E129).
 *
 * Lists pending creator claims created by the "Claim this page" form (E122)
 * and lets an admin promote the pending profile to the public creator slug
 * or reject it. Data and decisions come from /api/admin/creator-claims/.
 */

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BadgeCheck, ExternalLink, Flag, Loader2, RotateCcw, ShieldOff, UserCheck, XCircle } from 'lucide-react';
import type { ProofTarget, ProofView } from '@/lib/creatorProof';
import { isIdentityReason, isReportReason, REPORT_REASONS } from '@/lib/creatorPageReport';
import type { ReportView } from '@/lib/creatorPageReportStore';

/** A claimed page: a verified profile on a live creator slug. Revoke applies to these. */
interface LiveClaim {
  id: string;
  slug: string;
  updatedAt: string;
  account: { username: string; displayName: string | null };
  linkedMods: number;
  proofs: ProofView[] | null;
}

/** A revoked claim: a profile a revoke moved off its page. Restore applies to these. */
interface RevokedClaim {
  id: string;
  handle: string;
  /** The page it came from; null when the handle cannot be read back. */
  slug: string | null;
  revokedAt: string;
  account: { username: string; displayName: string | null };
  linkedMods: number;
  slugHeldBy: 'nobody' | 'seed' | 'account';
}

interface ClaimSubmission {
  id: string;
  modName: string;
  modUrl: string;
  author: string | null;
  status: string;
  createdAt: string;
}

interface Claim {
  id: string;
  handle: string;
  claimedSlug: string | null;
  slugTaken: boolean;
  createdAt: string;
  account: { username: string; displayName: string | null; isCreator: boolean };
  linkedMods: number;
  submissions: ClaimSubmission[];
  /** null = the lookup could not run (e.g. migration not applied yet). */
  proofs: ProofView[] | null;
  proofTargets: ProofTarget[] | null;
  hasCatalogPage: boolean | null;
  lookalikes: string[] | null;
}

/** One line of identity evidence for a claim; the tone drives the colour. */
function identityEvidence(claim: Claim): { tone: 'good' | 'warn' | 'neutral'; text: string } {
  if (claim.proofs === null || claim.proofTargets === null) {
    return { tone: 'neutral', text: 'Identity check could not be loaded — treat as not checked.' };
  }
  const matched = claim.proofs.filter((p) => p.status === 'matched');
  if (matched.length > 0) {
    return { tone: 'good', text: `Identity proven: controls ${matched.map((p) => p.target).join(', ')}` };
  }
  if (claim.proofTargets.length > 0) {
    const tried = claim.proofs.filter((p) => p.status === 'not-matched').length;
    return {
      tone: 'warn',
      text: `No identity proof. This page links to ${claim.proofTargets.length} official account(s) the claimant could have proven${
        tried > 0 ? ` and ${tried} attempt(s) did not match` : ''
      }. Check the claim by hand before promoting.`,
    };
  }
  return {
    tone: 'neutral',
    text: claim.hasCatalogPage
      ? 'This page has no official link to prove against — review by hand.'
      : 'New creator: no existing page, so there is nothing to impersonate.',
  };
}

export default function CreatorClaimsPage() {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [anonymous, setAnonymous] = useState<ClaimSubmission[]>([]);
  // null = the read could not run (e.g. the reports migration is not applied yet).
  const [reports, setReports] = useState<ReportView[] | null>(null);
  const [live, setLive] = useState<LiveClaim[] | null>(null);
  const [revoked, setRevoked] = useState<RevokedClaim[] | null>(null);
  const [restoreBadge, setRestoreBadge] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Claim ids whose promotion should also grant the Verified creator badge by hand.
  const [grantBadge, setGrantBadge] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/admin/creator-claims/', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load claims');
      setClaims(data.claims || []);
      setAnonymous(data.anonymous || []);
      setReports(Array.isArray(data.reports) ? data.reports : null);
      setLive(Array.isArray(data.live) ? data.live : null);
      setRevoked(Array.isArray(data.revoked) ? data.revoked : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load claims');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const review = async (claim: Claim, action: 'promote' | 'reject') => {
    let payload: Record<string, string | boolean> = { action };
    if (action === 'promote') {
      if (!confirm(`Make this account the public profile for /creator/${claim.claimedSlug}/ ?`)) return;
      if (grantBadge[claim.id]) payload = { action, grantBadge: true };
    } else {
      const reason = prompt('Reason for rejecting this claim (kept in the audit log):');
      if (reason === null) return;
      payload = { action, reason };
    }
    try {
      setProcessing(claim.id);
      setNotice(null);
      const res = await fetch(`/api/admin/creator-claims/${claim.id}/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Review failed');
      setNotice(action === 'promote' ? `Promoted to ${data.page}` : 'Claim rejected');
      // The reviewed profile is no longer pending: drop it now so a slow or
      // failed reload never leaves a live Promote button on it.
      setClaims((prev) => prev.filter((c) => c.id !== claim.id));
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Review failed');
    } finally {
      setProcessing(null);
    }
  };

  const revoke = async (claim: LiveClaim) => {
    const reason = prompt(
      `Revoke the claim on /creator/${claim.slug}/ ?\n\nThe page goes back to unclaimed, the Verified badge and identity proofs are removed, and open reports about it are closed. ${claim.linkedMods} linked mod(s) stay on the revoked profile.\n\nReason (required, kept in the audit log):`
    );
    if (reason === null) return;
    if (!reason.trim()) {
      setNotice('Revoke needs a reason; nothing was changed.');
      return;
    }
    try {
      setProcessing(claim.id);
      setNotice(null);
      const res = await fetch(`/api/admin/creator-claims/${claim.id}/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revoke', reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Revoke failed');
      setNotice(
        `Revoked the claim on ${data.page}. ${data.proofsRemoved} proof(s) removed, ` +
          (data.reportsClosed === null ? 'reports could not be closed' : `${data.reportsClosed} report(s) closed`) +
          (data.seedRestored ? ', original profile restored' : '') +
          (data.linkedMods > 0 ? `. ${data.linkedMods} mod(s) are still linked to the revoked profile.` : '.')
      );
      setLive((prev) => (prev ? prev.filter((c) => c.id !== claim.id) : prev));
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Revoke failed');
    } finally {
      setProcessing(null);
    }
  };

  const restore = async (claim: RevokedClaim) => {
    if (!claim.slug) return;
    const withBadge = Boolean(restoreBadge[claim.id]);
    const reason = prompt(
      `Restore the claim on /creator/${claim.slug}/ ?\n\n@${claim.account.username} gets the page back and it shows as claimed again.` +
        (claim.slugHeldBy === 'seed' ? ' The original (unclaimed) profile is moved aside again.' : '') +
        (withBadge
          ? ' You are also granting the Verified creator badge.'
          : ' The identity proofs removed by the revoke do not come back, so the page has no Verified creator badge until they prove a link again.') +
        '\n\nReason (required, kept in the audit log):'
    );
    if (reason === null) return;
    if (!reason.trim()) {
      setNotice('Restore needs a reason; nothing was changed.');
      return;
    }
    try {
      setProcessing(claim.id);
      setNotice(null);
      const res = await fetch(`/api/admin/creator-claims/${claim.id}/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(withBadge ? { action: 'restore', reason, grantBadge: true } : { action: 'restore', reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Restore failed');
      setNotice(
        `Restored the claim on ${data.page}.` +
          (data.badgeGranted ? ' Verified creator badge granted.' : ' No Verified creator badge (proofs were not restored).') +
          (data.displacedSeedHandle ? ' The original profile was moved aside.' : '')
      );
      setRevoked((prev) => (prev ? prev.filter((c) => c.id !== claim.id) : prev));
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Restore failed');
    } finally {
      setProcessing(null);
    }
  };

  const dismiss = async (report: ReportView) => {
    const note = prompt('Dismiss this report without changing the page. Note (optional, kept in the audit log):');
    if (note === null) return;
    try {
      setProcessing(report.id);
      setNotice(null);
      const res = await fetch(`/api/admin/creator-reports/${report.id}/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'dismiss', note }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dismiss failed');
      setNotice('Report dismissed');
      setReports((prev) => (prev ? prev.filter((r) => r.id !== report.id) : prev));
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Dismiss failed');
    } finally {
      setProcessing(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-white mb-2">Creator Claims</h1>
        <p className="text-slate-400">
          Accounts that used &ldquo;Claim this page&rdquo; on a creator page. Promote to make the
          profile public on that page. The Verified creator badge only appears when the claimant proved
          an official account, or when you tick the box; the claimant&apos;s mod submissions stay in{' '}
          <Link href="/admin/submissions/" className="text-sims-pink hover:underline">
            Submissions
          </Link>
          .
        </p>
      </div>

      {notice && (
        <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 text-slate-200">{notice}</div>
      )}

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center">
          <Loader2 className="h-8 w-8 text-sims-pink animate-spin mx-auto mb-4" />
          <p className="text-slate-400">Loading claims...</p>
        </div>
      ) : error ? (
        <div className="bg-slate-900 border border-red-900 rounded-xl p-6 text-red-400">{error}</div>
      ) : claims.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center">
          <UserCheck className="h-16 w-16 text-slate-600 mx-auto mb-4" />
          <p className="text-slate-400">No pending creator claims</p>
        </div>
      ) : (
        <div className="space-y-4">
          {claims.map((claim) => (
            <div key={claim.id} className="bg-slate-900 border border-slate-800 rounded-xl p-6">
              <div className="flex flex-col lg:flex-row gap-6">
                <div className="flex-1 space-y-2">
                  <h3 className="text-xl font-bold text-white">
                    {claim.claimedSlug ? (
                      <a
                        href={`/creator/${claim.claimedSlug}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-sims-pink inline-flex items-center gap-2"
                      >
                        /creator/{claim.claimedSlug}/ <ExternalLink className="h-4 w-4" />
                      </a>
                    ) : (
                      <span className="text-red-400">Unreadable claim handle</span>
                    )}
                  </h3>
                  <p className="text-sm text-slate-400">
                    Account: <span className="text-slate-200">{claim.account.displayName || claim.account.username}</span>{' '}
                    (@{claim.account.username}) · claimed {new Date(claim.createdAt).toLocaleDateString()} ·{' '}
                    {claim.linkedMods} linked mod(s) · handle <code>{claim.handle}</code>
                  </p>
                  {claim.slugTaken && (
                    <p className="text-sm text-amber-400">
                      Another profile already holds this handle — promotion will be refused.
                    </p>
                  )}
                  {(() => {
                    const evidence = identityEvidence(claim);
                    const tone =
                      evidence.tone === 'good'
                        ? 'text-green-400'
                        : evidence.tone === 'warn'
                          ? 'text-amber-400'
                          : 'text-slate-400';
                    return (
                      <p className={`text-sm break-all ${tone}`} data-testid="claim-identity-evidence">
                        {evidence.text}
                      </p>
                    );
                  })()}
                  {claim.lookalikes && claim.lookalikes.length > 0 && (
                    <p className="text-sm text-amber-400 flex items-start gap-2" data-testid="claim-lookalikes">
                      <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                      <span>
                        Name is close to existing creator page(s):{' '}
                        {claim.lookalikes.map((l, i) => (
                          <React.Fragment key={l}>
                            {i > 0 && ', '}
                            <a href={`/creator/${l}/`} target="_blank" rel="noopener noreferrer" className="underline">
                              {l}
                            </a>
                          </React.Fragment>
                        ))}
                        . Check this is not an impersonation.
                      </span>
                    </p>
                  )}
                  {claim.submissions.length > 0 && (
                    <ul className="text-sm text-slate-300 list-disc pl-5">
                      {claim.submissions.map((s) => (
                        <li key={s.id}>
                          <a href={s.modUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                            {s.modName}
                          </a>{' '}
                          <span className="text-slate-500">({s.status})</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex lg:flex-col gap-2 lg:w-44">
                  <button
                    type="button"
                    disabled={processing === claim.id || !claim.claimedSlug || claim.slugTaken}
                    onClick={() => review(claim, 'promote')}
                    className="flex-1 px-4 py-2 rounded-lg bg-green-600 hover:bg-green-500 disabled:opacity-40 text-white font-medium inline-flex items-center justify-center gap-2"
                  >
                    <BadgeCheck className="h-4 w-4" /> Promote
                  </button>
                  <button
                    type="button"
                    disabled={processing === claim.id || claim.linkedMods > 0}
                    onClick={() => review(claim, 'reject')}
                    className="flex-1 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-medium inline-flex items-center justify-center gap-2"
                  >
                    <XCircle className="h-4 w-4" /> Reject
                  </button>
                  {!(claim.proofs ?? []).some((p) => p.status === 'matched') && (
                    <label className="flex items-start gap-2 text-xs text-slate-400">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={Boolean(grantBadge[claim.id])}
                        onChange={(e) => setGrantBadge((prev) => ({ ...prev, [claim.id]: e.target.checked }))}
                      />
                      <span>Also show the Verified creator badge (I confirmed who this is)</span>
                    </label>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6" data-testid="admin-creator-reports">
          <h2 className="text-lg font-semibold text-white mb-2 flex items-center gap-2">
            <Flag className="h-4 w-4 text-amber-400" /> Page reports{reports ? ` (${reports.length})` : ''}
          </h2>
          <p className="text-sm text-slate-400 mb-4">
            Sent from &ldquo;Report this page&rdquo; on a creator page. A report changes nothing by itself. If
            the claim is wrong, revoke it under Claimed pages; that closes the page&apos;s reports too.
          </p>
          {reports === null ? (
            <p className="text-sm text-amber-400">
              Reports could not be loaded — treat as not checked. (Has the creator_page_reports migration been
              applied?)
            </p>
          ) : reports.length === 0 ? (
            <p className="text-sm text-slate-500">No open reports</p>
          ) : (
            <ul className="space-y-4">
              {reports.map((r) => {
                const claim = live?.find((c) => c.slug === r.slug) ?? null;
                return (
                  <li key={r.id} className="border border-slate-800 rounded-lg p-4">
                    <div className="flex flex-col lg:flex-row gap-4">
                      <div className="flex-1 space-y-1 min-w-0">
                        <p className="text-white font-medium">
                          <a
                            href={`/creator/${r.slug}/`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-sims-pink"
                          >
                            /creator/{r.slug}/
                          </a>{' '}
                          <span className={`text-sm ${isIdentityReason(r.reason) ? 'text-amber-400' : 'text-slate-400'}`}>
                            — {isReportReason(r.reason) ? REPORT_REASONS[r.reason] : r.reason}
                          </span>
                        </p>
                        <p className="text-sm text-slate-300 whitespace-pre-wrap break-words">{r.details}</p>
                        <p className="text-xs text-slate-500 break-all">
                          {new Date(r.createdAt).toLocaleString()} · reply to {r.contactEmail} ·{' '}
                          {r.signedIn ? 'signed in' : 'not signed in'}
                          {r.evidenceUrl && (
                            <>
                              {' · '}
                              <a href={r.evidenceUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline">
                                {r.evidenceUrl}
                              </a>
                            </>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">
                          {live === null
                            ? 'Claim state could not be loaded.'
                            : claim
                              ? `Claimed by @${claim.account.username}.`
                              : 'This page is not claimed, so there is no claim to revoke.'}
                        </p>
                      </div>
                      <div className="flex lg:flex-col gap-2 lg:w-44">
                        {claim && (
                          <button
                            type="button"
                            disabled={processing !== null}
                            onClick={() => revoke(claim)}
                            className="flex-1 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-medium inline-flex items-center justify-center gap-2"
                          >
                            <ShieldOff className="h-4 w-4" /> Revoke claim
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={processing !== null}
                          onClick={() => dismiss(r)}
                          className="flex-1 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white font-medium inline-flex items-center justify-center gap-2"
                        >
                          <XCircle className="h-4 w-4" /> Dismiss
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {!loading && !error && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6" data-testid="admin-claimed-pages">
          <h2 className="text-lg font-semibold text-white mb-2">Claimed pages{live ? ` (${live.length})` : ''}</h2>
          <p className="text-sm text-slate-400 mb-4">
            Creator pages an account owns. Revoke takes the page away from that account: it goes back to
            unclaimed and the Verified badge and proofs are removed. The account keeps its login.
          </p>
          {live === null ? (
            <p className="text-sm text-amber-400">Claimed pages could not be loaded — treat as not checked.</p>
          ) : live.length === 0 ? (
            <p className="text-sm text-slate-500">No claimed pages</p>
          ) : (
            <ul className="divide-y divide-slate-800">
              {live.map((c) => {
                const matched = (c.proofs ?? []).filter((p) => p.status === 'matched');
                const openReports = reports ? reports.filter((r) => r.slug === c.slug).length : 0;
                return (
                  <li key={c.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-white">
                        <a
                          href={`/creator/${c.slug}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-sims-pink"
                        >
                          /creator/{c.slug}/
                        </a>
                        {openReports > 0 && (
                          <span className="ml-2 text-xs text-amber-400">{openReports} open report(s)</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500 break-all">
                        @{c.account.username} · {c.linkedMods} linked mod(s) ·{' '}
                        {c.proofs === null
                          ? 'identity check could not be loaded'
                          : matched.length > 0
                            ? `identity proven: ${matched.map((p) => p.target).join(', ')}`
                            : 'no identity proof'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={processing !== null}
                      onClick={() => revoke(c)}
                      className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
                    >
                      <ShieldOff className="h-4 w-4" /> Revoke
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {!loading && !error && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6" data-testid="admin-revoked-claims">
          <h2 className="text-lg font-semibold text-white mb-2">Revoked claims{revoked ? ` (${revoked.length})` : ''}</h2>
          <p className="text-sm text-slate-400 mb-4">
            Claims an admin took away. Restore undoes the revoke: the account gets its page back. Identity
            proofs and reports that the revoke removed or closed do not come back.
          </p>
          {revoked === null ? (
            <p className="text-sm text-amber-400">Revoked claims could not be loaded — treat as not checked.</p>
          ) : revoked.length === 0 ? (
            <p className="text-sm text-slate-500">No revoked claims</p>
          ) : (
            <ul className="divide-y divide-slate-800">
              {revoked.map((c) => {
                const blocked = !c.slug || c.slugHeldBy === 'account';
                return (
                  <li key={c.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-white">
                        {c.slug ? `/creator/${c.slug}/` : c.handle}
                        <span className="ml-2 text-xs text-slate-500">
                          revoked {new Date(c.revokedAt).toLocaleDateString()}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 break-all">
                        @{c.account.username} · {c.linkedMods} linked mod(s) ·{' '}
                        {!c.slug
                          ? 'cannot tell which page this came from; resolve by hand'
                          : c.slugHeldBy === 'account'
                            ? 'another account has claimed this page since; revoke that claim first'
                            : c.slugHeldBy === 'seed'
                              ? 'page is unclaimed (original profile will be moved aside)'
                              : 'page is free'}
                      </p>
                    </div>
                    {!blocked && (
                      <label className="flex items-center gap-2 text-xs text-slate-400">
                        <input
                          type="checkbox"
                          checked={Boolean(restoreBadge[c.id])}
                          onChange={(e) => setRestoreBadge((prev) => ({ ...prev, [c.id]: e.target.checked }))}
                        />
                        Grant Verified badge
                      </label>
                    )}
                    <button
                      type="button"
                      disabled={processing !== null || blocked}
                      onClick={() => restore(c)}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="h-4 w-4" /> Restore
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {!loading && anonymous.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-white mb-2">
            Anonymous claim submissions ({anonymous.length})
          </h2>
          <p className="text-sm text-slate-400 mb-3">
            Sent from a creator page while signed out, so no profile exists. Ask the submitter to sign
            in and claim again; review the mods themselves in Submissions.
          </p>
          <ul className="text-sm text-slate-300 list-disc pl-5">
            {anonymous.map((s) => (
              <li key={s.id}>
                /creator/{s.author}/ — {s.modName} <span className="text-slate-500">({s.status})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
