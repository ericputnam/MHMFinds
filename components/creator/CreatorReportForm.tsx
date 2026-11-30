'use client';

/**
 * The "Report this page" form for /creator/[slug]/report/ (2026-11-29).
 * Rules (reasons, lengths) come from lib/creatorPageReport.ts, the same
 * module the API validates with.
 */

import React, { useState } from 'react';
import Link from 'next/link';
import { Turnstile } from '@marsidev/react-turnstile';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { creatorHref } from '../../lib/creatorSlug';
import {
  MAX_REPORT_DETAILS,
  MIN_REPORT_DETAILS,
  parseReport,
  REPORT_REASONS,
  type ReportFieldErrors,
  type ReportReason,
} from '../../lib/creatorPageReport';

interface Props {
  slug: string;
  displayName: string;
  claimed: boolean;
}

const INPUT =
  'w-full rounded-lg bg-slate-900 border border-slate-700 px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-sims-pink';

export function CreatorReportForm({ slug, displayName, claimed }: Props) {
  const [reason, setReason] = useState<ReportReason | ''>(claimed ? 'not-me' : '');
  const [details, setDetails] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [errors, setErrors] = useState<ReportFieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const body = { slug, reason, details, contactEmail, evidenceUrl };
    const parsed = parseReport(body);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors({});
    if (!captchaToken) {
      setMessage('Please complete the check below first.');
      return;
    }
    setSending(true);
    try {
      const res = await fetch('/api/creator/report/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, captchaToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setSent(true);
      } else {
        if (data.errors) setErrors(data.errors);
        setMessage(data.message || 'Could not send the report. Please try again.');
      }
    } catch {
      setMessage('Could not send the report. Please try again.');
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-6" data-testid="creator-report-sent">
        <p className="flex items-center gap-2 text-white font-semibold">
          <CheckCircle2 size={18} className="text-emerald-400" />
          Report sent
        </p>
        <p className="mt-2 text-sm text-slate-300">
          A person will look at the {displayName} page. If we need more from you, we will write to the
          address you gave.
        </p>
        <Link href={creatorHref(slug)} className="mt-4 inline-block text-sm text-sims-pink hover:underline">
          ← Back to the {displayName} page
        </Link>
      </div>
    );
  }

  const fieldError = (key: keyof ReportFieldErrors) =>
    errors[key] ? (
      <p className="mt-2 text-sm text-red-400 flex items-center gap-1" role="alert">
        <AlertCircle size={14} />
        {errors[key]}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} className="space-y-6" noValidate data-testid="creator-report-form">
      <fieldset>
        <legend className="block text-sm font-semibold text-white mb-2">What is wrong?</legend>
        <div className="space-y-2">
          {(Object.keys(REPORT_REASONS) as ReportReason[]).map((key) => (
            <label key={key} className="flex items-start gap-3 text-sm text-slate-300 cursor-pointer">
              <input
                type="radio"
                name="reason"
                value={key}
                checked={reason === key}
                onChange={() => setReason(key)}
                className="mt-1 accent-pink-500"
              />
              <span>{REPORT_REASONS[key]}</span>
            </label>
          ))}
        </div>
        {fieldError('reason')}
      </fieldset>

      <div>
        <label htmlFor="report-details" className="block text-sm font-semibold text-white mb-2">
          Tell us what happened
        </label>
        <textarea
          id="report-details"
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          rows={5}
          maxLength={MAX_REPORT_DETAILS}
          className={INPUT}
          placeholder={`At least ${MIN_REPORT_DETAILS} characters.`}
        />
        {fieldError('details')}
      </div>

      <div>
        <label htmlFor="report-email" className="block text-sm font-semibold text-white mb-2">
          Your email
        </label>
        <input
          id="report-email"
          type="email"
          value={contactEmail}
          onChange={(e) => setContactEmail(e.target.value)}
          className={INPUT}
          autoComplete="email"
        />
        <p className="mt-2 text-sm text-slate-500">
          Only used to reply to you about this report. It is not shown on the site.
        </p>
        {fieldError('contactEmail')}
      </div>

      <div>
        <label htmlFor="report-evidence" className="block text-sm font-semibold text-white mb-2">
          A link that shows who you are <span className="font-normal text-slate-500">(optional)</span>
        </label>
        <input
          id="report-evidence"
          type="url"
          value={evidenceUrl}
          onChange={(e) => setEvidenceUrl(e.target.value)}
          className={INPUT}
          placeholder="https://"
        />
        <p className="mt-2 text-sm text-slate-500">
          For example your Patreon or Tumblr, or a post where you say this page is not yours.
        </p>
        {fieldError('evidenceUrl')}
      </div>

      <div className="flex justify-center">
        <Turnstile
          siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '1x00000000000000000000AA'}
          onSuccess={(token) => setCaptchaToken(token)}
          onError={() => setCaptchaToken(null)}
          onExpire={() => setCaptchaToken(null)}
          options={{ theme: 'dark', size: 'normal' }}
        />
      </div>

      {message && (
        <p className="text-sm text-red-400 flex items-center gap-1" role="alert">
          <AlertCircle size={14} />
          {message}
        </p>
      )}

      <button
        type="submit"
        disabled={sending || !captchaToken}
        className="w-full bg-sims-pink hover:bg-sims-pink/90 text-white font-bold px-8 py-3 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {sending ? 'Sending…' : 'Send report'}
      </button>
    </form>
  );
}
