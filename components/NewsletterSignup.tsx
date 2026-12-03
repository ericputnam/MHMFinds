'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mail, Loader2, CheckCircle2 } from 'lucide-react';
import {
  NEWSLETTER_FORM_VIEW_EVENT,
  NEWSLETTER_FORM_VIEW_THRESHOLD,
  isFormViewed,
} from '@/lib/capture/newsletterFormView';

interface NewsletterSignupProps {
  source?: string;
  /** 'strip' = the one-line homepage form (styled by components/launcher/launcher.css). */
  variant?: 'default' | 'strip';
  /** Button text override (E461 homepage copy split). Defaults per variant. */
  submitLabel?: string;
  /** Called once, right after this form's `newsletter_form_view` fires. */
  onViewed?: () => void;
  /** Called after a successful submit, right after `newsletter_signup` fires. */
  onSubscribed?: () => void;
}

/**
 * Email capture form backed by /api/waitlist.
 *
 * ~64% of traffic comes from Pinterest — a single-channel dependency.
 * Capturing emails builds an owned audience we can bring back directly
 * if that referral source ever dips.
 */
export function NewsletterSignup({
  source = 'footer',
  variant = 'default',
  submitLabel,
  onViewed,
  onSubscribed,
}: NewsletterSignupProps) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  // E341 (Cass): the viewer denominator for this surface. Fires once per
  // mount when the form is at least half visible; carries the same `source`
  // the waitlist row will. Observes the <form> only, never an ad anchor.
  const formRef = useRef<HTMLFormElement | null>(null);
  const viewFired = useRef(false);
  // Latest callbacks in refs, so the observer effect does not re-subscribe
  // when a parent passes a new closure on each render.
  const onViewedRef = useRef(onViewed);
  const onSubscribedRef = useRef(onSubscribed);
  onViewedRef.current = onViewed;
  onSubscribedRef.current = onSubscribed;

  useEffect(() => {
    const el = formRef.current;
    if (!el || viewFired.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (viewFired.current || !isFormViewed(entries)) return;
        viewFired.current = true;
        observer.disconnect();
        (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag?.(
          'event',
          NEWSLETTER_FORM_VIEW_EVENT,
          { content_type: source }
        );
        onViewedRef.current?.();
      },
      { threshold: NEWSLETTER_FORM_VIEW_THRESHOLD }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [source, status]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === 'submitting') return;

    setStatus('submitting');
    setErrorMessage('');

    try {
      const response = await fetch('/api/waitlist/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setStatus('success');
        setEmail('');
        // Fire GA4 conversion event so signups are visible in the scoreboard
        (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag?.(
          'event',
          'newsletter_signup',
          { content_type: source }
        );
        onSubscribedRef.current?.();
      } else {
        setStatus('error');
        setErrorMessage(data.message || 'Something went wrong. Please try again.');
      }
    } catch {
      setStatus('error');
      setErrorMessage('Something went wrong. Please try again.');
    }
  };

  if (variant === 'strip') {
    if (status === 'success') {
      return (
        <div className="ef-success" role="status">
          <CheckCircle2 size={16} />
          <span>You&apos;re on the list.</span>
        </div>
      );
    }
    return (
      <form ref={formRef} onSubmit={handleSubmit} className="emailform">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="your@email.com"
          aria-label="Email address"
          aria-invalid={status === 'error' || undefined}
          title={status === 'error' ? errorMessage : undefined}
        />
        <button type="submit" disabled={status === 'submitting'}>
          {status === 'submitting' ? 'Joining…' : submitLabel ?? 'Notify me'}
        </button>
        {status === 'error' && <span className="ef-error" role="alert">{errorMessage}</span>}
      </form>
    );
  }

  if (status === 'success') {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-300">
        <CheckCircle2 size={18} className="text-sims-green flex-shrink-0" />
        <span>You&apos;re on the list — the best new finds are headed your way.</span>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="w-full">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Mail
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="your@email.com"
            aria-label="Email address"
            className="w-full pl-9 pr-3 py-2.5 bg-white/5 border border-white/10 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sims-pink/50 transition-colors"
          />
        </div>
        <button
          type="submit"
          disabled={status === 'submitting'}
          className="px-5 py-2.5 bg-sims-pink hover:bg-sims-pink/80 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap inline-flex items-center justify-center gap-2"
        >
          {status === 'submitting' ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              Joining...
            </>
          ) : (
            submitLabel ?? 'Get the best finds'
          )}
        </button>
      </div>
      {status === 'error' && (
        <p className="text-xs text-red-400 mt-2">{errorMessage}</p>
      )}
    </form>
  );
}

export default NewsletterSignup;
