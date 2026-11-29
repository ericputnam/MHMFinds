'use client';

/**
 * Creator identity proof — the claimant's panel (2026-11-22).
 *
 * Shown inside the claim box on /submit-mod/?creator=<slug> to a signed-in
 * claimant. Lists the accounts the creator page already links to and lets
 * the claimant prove control of one: sign in with Patreon, or paste a
 * one-time code into the linked profile and have it checked. The claimant
 * never types a username; the page names the accounts. Rules:
 * lib/creatorProof.ts. Endpoints: /api/creator/verify/.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import type { ProofStatus, ProofTarget, ProofView } from '../../lib/creatorProof';

/** `?proof=` values the Patreon callback redirects back with. */
export const PROOF_OUTCOME_PARAM = 'proof';

export const PROOF_OUTCOME_MESSAGES: Record<string, string> = {
  'patreon-matched': 'Patreon confirmed: you own the Patreon page this creator page links to.',
  'patreon-not-matched':
    'That Patreon account does not own the Patreon page this creator page links to. Sign in with the creator account and try again.',
  'patreon-unknown': 'Patreon could not be checked just now. Nothing was recorded against you; try again.',
  'patreon-cancelled': 'Patreon sign-in was cancelled. Nothing was recorded.',
  'patreon-expired': 'That Patreon sign-in took too long or was started in another browser. Start it again.',
};

interface TargetWithCode extends ProofTarget {
  code: string | null;
}

interface VerifyResponse {
  hasCatalogPage: boolean;
  patreonAvailable: boolean;
  targets: TargetWithCode[];
  proofs: ProofView[];
}

function StatusLine({ status }: { status: ProofStatus | undefined }) {
  if (status === 'matched') {
    return (
      <span className="inline-flex items-center gap-1 text-green-400" data-testid="proof-status-matched">
        <CheckCircle2 className="h-4 w-4" /> Confirmed
      </span>
    );
  }
  if (status === 'not-matched') {
    return (
      <span className="inline-flex items-center gap-1 text-amber-400" data-testid="proof-status-not-matched">
        <XCircle className="h-4 w-4" /> Not confirmed yet
      </span>
    );
  }
  if (status === 'unknown') {
    return (
      <span className="inline-flex items-center gap-1 text-slate-400" data-testid="proof-status-unknown">
        <HelpCircle className="h-4 w-4" /> Could not be checked — try again
      </span>
    );
  }
  return null;
}

export function CreatorProofPanel({ slug }: { slug: string }) {
  const [data, setData] = useState<VerifyResponse | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/creator/verify/?slug=${encodeURIComponent(slug)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as VerifyResponse);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [slug]);

  useEffect(() => {
    const outcome = new URLSearchParams(window.location.search).get(PROOF_OUTCOME_PARAM);
    if (outcome && PROOF_OUTCOME_MESSAGES[outcome]) setMessage(PROOF_OUTCOME_MESSAGES[outcome]);
    load();
  }, [load]);

  const checkCode = async (href: string) => {
    setChecking(href);
    setMessage(null);
    try {
      const res = await fetch('/api/creator/verify/code/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, href }),
      });
      const body = (await res.json()) as { status?: ProofStatus; checked?: ProofStatus; error?: string };
      if (!res.ok) {
        setMessage(body.error || 'The check could not be run. Try again.');
      } else if (body.status === 'matched') {
        setMessage('Confirmed: we found your code on that page. You can remove it now.');
      } else if (body.checked === 'unknown') {
        setMessage('We could not read that page just now. Nothing was recorded against you; try again in a minute.');
      } else {
        setMessage('We read the page but did not find your code. Save it in your public bio or description, then check again.');
      }
      await load();
    } catch {
      setMessage('The check could not be run. Try again.');
    } finally {
      setChecking(null);
    }
  };

  if (loadError) {
    return (
      <p className="mt-4 text-slate-400" data-testid="creator-proof-panel">
        We could not load the ownership check. You can still submit your mod; our team reviews every claim.
      </p>
    );
  }
  if (!data) {
    return (
      <p className="mt-4 text-slate-400 inline-flex items-center gap-2" data-testid="creator-proof-panel">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading ownership check…
      </p>
    );
  }

  const statusFor = (href: string) => data.proofs.find((p) => p.target === href)?.status;
  const anyMatched = data.proofs.some((p) => p.status === 'matched');

  if (data.targets.length === 0) {
    return (
      <div className="mt-4 border-t border-white/10 pt-4 text-slate-400" data-testid="creator-proof-panel">
        <p>
          {data.hasCatalogPage
            ? 'This page has no Patreon, Tumblr or site link on file to check against, so there is nothing to prove here. Our team reviews the claim by hand.'
            : 'New here? No proof needed. Submit your mod and our team reviews it.'}
        </p>
      </div>
    );
  }

  return (
    <div className="mt-4 border-t border-white/10 pt-4" data-testid="creator-proof-panel">
      <p className="flex items-center gap-2 font-semibold text-white mb-1">
        <ShieldCheck className="h-4 w-4 text-sims-pink" /> Prove this page is yours
      </p>
      <p className="text-slate-400 mb-3">
        {anyMatched
          ? 'Ownership confirmed. Our team will finish the review once your mod is approved.'
          : 'This creator page links to the accounts below. Show you control one of them and your claim is reviewed first, with a Verified creator badge on the page. You only need one.'}
      </p>

      {message && (
        <p className="mb-3 rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-slate-200" role="status">
          {message}
        </p>
      )}

      <ul className="space-y-3">
        {data.targets.map((t) => {
          const status = statusFor(t.href);
          return (
            <li key={t.href} className="rounded-lg bg-white/5 border border-white/10 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a href={t.href} target="_blank" rel="noopener noreferrer" className="text-sims-pink hover:underline break-all">
                  {t.label}
                </a>
                <StatusLine status={status} />
              </div>

              {status === 'matched' ? null : t.method === 'patreon-oauth' ? (
                data.patreonAvailable ? (
                  <form method="post" action="/api/creator/verify/patreon/start/" className="mt-2">
                    <input type="hidden" name="slug" value={slug} />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-sims-pink hover:bg-sims-pink/90 text-white font-medium"
                    >
                      Sign in with Patreon to confirm
                    </button>
                    <p className="mt-1 text-xs text-slate-500">
                      We only read which Patreon page you own. We do not see your patrons or earnings.
                    </p>
                  </form>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">Patreon confirmation is not available right now.</p>
                )
              ) : t.code ? (
                <div className="mt-2 space-y-2">
                  <p className="text-slate-400">
                    Paste this code anywhere in the public bio or description of that page, save it, then check:
                  </p>
                  <code className="block select-all rounded bg-black/40 px-3 py-2 text-slate-100 break-all">{t.code}</code>
                  <button
                    type="button"
                    disabled={checking !== null}
                    onClick={() => checkCode(t.href)}
                    className="px-3 py-1.5 rounded-lg bg-sims-pink hover:bg-sims-pink/90 disabled:opacity-50 text-white font-medium inline-flex items-center gap-2"
                  >
                    {checking === t.href && <Loader2 className="h-4 w-4 animate-spin" />}
                    Check now
                  </button>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">Code confirmation is not available right now.</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
