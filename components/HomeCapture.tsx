'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { NewsletterSignup } from './NewsletterSignup';
import {
  HOME_CAPTURE_ARM_LABEL,
  HOME_CAPTURE_ARM_STORAGE_KEY,
  HOME_CAPTURE_COPY,
  HOME_CAPTURE_EVENTS,
  pickHomeCaptureArm,
  type HomeCaptureArm,
} from '@/lib/capture/homeCaptureCopy';

/**
 * Homepage capture strip (Cass, E73, 2026-09-21).
 *
 * The homepage is the largest Next.js page (3,411 sessions/7d, GA4
 * 2026-09-13→09-19) and its only capture surface was the footer form, which
 * produced 1 signup between 09-04 and 09-19. The two other inline blocks that
 * sit at the *bottom* of a page read 0 adds on /mods/[id] (E10, 7,366
 * sessions) and 0.31/1K on collection pages (E6); the one block that sits
 * mid-page where the visitor is already looking (/go/, E4) is the only one
 * that converts (1.30/1K). So this strip sits above the grid, not below it.
 *
 * Two owned-audience paths, each attributed on its own key:
 *   - email: NewsletterSignup source="home-hero" (waitlist.source, GA4
 *     newsletter_signup{source}).
 *   - account: link to sign-up with ?ref=home-hero; GA4 account_cta_click
 *     here, GA4 sign_up{ref} on the sign-in page's success branch.
 *
 * Ad-safety: this is a sibling of the grid row and of aside#secondary, never
 * a child of a .mv-ads container, no modal, nothing hidden on first paint.
 * Guarded by __tests__/unit/home-capture.test.ts.
 *
 * E461 (2026-12-03): copy split a/b, see lib/capture/homeCaptureCopy.ts. SSR
 * renders arm a; the browser's arm is read (or drawn) after mount.
 */
export const HOME_CAPTURE_SOURCE = 'home-hero';

type Gtag = (...args: unknown[]) => void;
const gtag = (...args: unknown[]) => (window as unknown as { gtag?: Gtag }).gtag?.(...args);

export function HomeCapture() {
  const [arm, setArm] = useState<HomeCaptureArm>('a');
  // Read by the form callbacks. Set in the mount effect, which runs before the
  // form's IntersectionObserver can deliver its first (async) callback.
  const armRef = useRef<HomeCaptureArm>('a');

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(HOME_CAPTURE_ARM_STORAGE_KEY);
    } catch {
      // Storage blocked: draw per page view.
    }
    const picked = pickHomeCaptureArm(stored, Math.random());
    try {
      window.localStorage.setItem(HOME_CAPTURE_ARM_STORAGE_KEY, picked);
    } catch {
      // Storage blocked: nothing to persist.
    }
    armRef.current = picked;
    setArm(picked);
  }, []);

  const handleViewed = useCallback(() => {
    gtag('event', HOME_CAPTURE_EVENTS.view, { content_type: HOME_CAPTURE_ARM_LABEL[armRef.current] });
  }, []);

  const handleSubscribed = useCallback(() => {
    gtag('event', HOME_CAPTURE_EVENTS.signup, { content_type: HOME_CAPTURE_ARM_LABEL[armRef.current] });
  }, []);

  const handleAccountClick = () => {
    gtag('event', 'account_cta_click', { content_type: HOME_CAPTURE_SOURCE });
  };

  const copy = HOME_CAPTURE_COPY[arm];

  return (
    <section aria-labelledby="home-capture-heading" className="hero-capture" data-capture-arm={arm}>
      <p id="home-capture-heading" className="hc-title">
        {copy.title}
      </p>
      <p className="ef-copy">
        <span className="ef-wide">{copy.wide}</span>
        <span className="ef-narrow">{copy.narrow}</span>
        <Link
          href={`/sign-in/?mode=signup&ref=${HOME_CAPTURE_SOURCE}`}
          onClick={handleAccountClick}
        >
          create a free account
        </Link>
        <span className="ef-wide">{copy.tail}</span>
      </p>
      <NewsletterSignup source={HOME_CAPTURE_SOURCE}
        variant="strip"
        submitLabel={copy.button}
        onViewed={handleViewed}
        onSubscribed={handleSubscribed}
      />
    </section>
  );
}

export default HomeCapture;
