/**
 * E461 (Cass, 2026-12-03): copy split on the homepage capture strip
 * (`HomeCapture`, source `home-hero`).
 *
 * Why this surface: it carries most of the newsletter form views on the site.
 * GA4 2026-11-26→12-02: `newsletter_form_view` home-hero 17,399 events / 5,003
 * users of 23,171 events in total. It converts 11 of those 5,003 users (0.22%).
 * The DB has 14 and 13 home-hero rows in the last two weeks.
 *
 * What changes: arm a is today's copy. Its button says "Notify me", which names
 * no email and no cadence. Arm b applies the E334 result. On the sign-up
 * checkbox, the label that said what the email is and how often it comes beat
 * the vaguer one, 50.0% vs 38.8%. So arm b's title names the content and the
 * cadence, the note says it is free and one click to leave, and the button is
 * a "yes". Both arms keep the free-account link and roughly the same text
 * length, so the hero does not change height between arms.
 *
 * Attribution: both arms keep `waitlist.source = 'home-hero'` and the shared
 * `newsletter_form_view` / `newsletter_signup` events keep content_type
 * 'home-hero', so the scoreboard series does not break. The arm is measured
 * in GA4 only, on `contentType` (param `content_type`):
 *   - `home_capture_view` fires once per mount when the form is ≥50% visible;
 *   - `home_capture_signup` fires on a successful submit.
 * SSR renders arm a. A browser drawn into b swaps after hydration. The text
 * changes and the layout does not.
 */

export type HomeCaptureArm = 'a' | 'b';

export const HOME_CAPTURE_ARMS: readonly HomeCaptureArm[] = ['a', 'b'];

/** localStorage key that keeps one browser in one arm across visits. */
export const HOME_CAPTURE_ARM_STORAGE_KEY = 'mhm_e461_home_capture_arm';

/** GA4 events for the split (both carry `content_type` = the arm's label). */
export const HOME_CAPTURE_EVENTS = {
  view: 'home_capture_view',
  signup: 'home_capture_signup',
} as const;

/** GA4 `content_type` value per arm. Never written to `waitlist.source`. */
export const HOME_CAPTURE_ARM_LABEL: Record<HomeCaptureArm, string> = {
  a: 'home-hero-a',
  b: 'home-hero-b',
};

export interface HomeCaptureCopy {
  title: string;
  /** Copy before the account link, wide screens. */
  wide: string;
  /** Copy before the account link, phones (<480px). */
  narrow: string;
  /** Copy after the account link, wide screens only. */
  tail: string;
  button: string;
}

export const HOME_CAPTURE_COPY: Record<HomeCaptureArm, HomeCaptureCopy> = {
  a: {
    title: 'Get the best new finds by email',
    wide: 'One email every two weeks with new mod & CC lists — or ',
    narrow: 'One email every two weeks, or ',
    tail: ' to save finds as you browse.',
    button: 'Notify me',
  },
  b: {
    title: 'New Sims 4 CC finds, every two weeks',
    wide: 'Free, with the best new CC lists. One-click unsubscribe — or ',
    narrow: 'Free, one click to unsubscribe, or ',
    tail: ' to save finds as you browse.',
    button: 'Yes, send them',
  },
};

export function isHomeCaptureArm(v: unknown): v is HomeCaptureArm {
  return v === 'a' || v === 'b';
}

/**
 * The arm for this browser: the stored one if valid, otherwise a fresh 50/50
 * draw (`rand` in [0, 1)). Pure, so the split can be tested without a DOM.
 */
export function pickHomeCaptureArm(stored: string | null | undefined, rand: number): HomeCaptureArm {
  if (isHomeCaptureArm(stored)) return stored;
  return rand < 0.5 ? 'a' : 'b';
}
