/**
 * E327 (Cass, 2026-11-04) — copy split-test on the sign-up form's email opt-in
 * checkbox (E86, `/sign-in/` sign-up mode).
 *
 * Why this surface: `signup-optin` is 245 of the 299 subscribers. Of the 100
 * human-shaped form sign-ups 2026-10-21→11-03, 42 ticked the box (42.0%); the
 * 32 scripted-shaped ones (E260 rule) all ticked it and are excluded from every
 * send. Arm a is today's copy, unchanged. Arm b names the cadence and what the
 * email is ("new Sims 4 CC finds, every two weeks") and makes the label a "yes".
 *
 * Attribution: both arms keep `waitlist.source = 'signup-optin'`. That source is
 * what the E270 scripted-sign-up exclusion keys on (`sendExclusions.ts`), so a
 * new source value would leak scripted rows into the sendable list. The arm is
 * measured in GA4 only, on `contentType` (param `content_type`; `customEvent:source`
 * before the E426 deploy on 2026-11-17 — sum both across that date):
 *   - `signup_optin_exposure` fires once the account is created (denominator:
 *     people who submitted the form and so read the checkbox);
 *   - `signup_optin_tick` fires when that sign-up created a NEW waitlist row.
 * The shared `newsletter_signup` event is unchanged (surface `signup-optin`).
 *
 * Consent is unchanged: the box starts unticked in both arms.
 */

export type SignupOptInArm = 'a' | 'b';

export const SIGNUP_OPTIN_ARMS: readonly SignupOptInArm[] = ['a', 'b'];

/** localStorage key that keeps one browser in one arm across visits. */
export const SIGNUP_OPTIN_ARM_STORAGE_KEY = 'mhm_e327_signup_optin_arm';

/** GA4 events for the split (both carry `content_type` = the arm's label). */
export const SIGNUP_OPTIN_EVENTS = {
  exposure: 'signup_optin_exposure',
  tick: 'signup_optin_tick',
} as const;

/** GA4 `content_type` value per arm. Never written to `waitlist.source`. */
export const SIGNUP_OPTIN_ARM_LABEL: Record<SignupOptInArm, string> = {
  a: 'signup-optin-a',
  b: 'signup-optin-b',
};

export interface SignupOptInCopy {
  label: string;
  note: string;
}

/**
 * E334 result (Cass, read 2026-12-01; pre-committed rule "B ≥ A +10 pts with
 * ≥40 exposures/arm AND DB human tick ≥40%"): GA4 users ticked ÷ exposed,
 * 2026-11-05→11-30 (`customEvent:source` to 11-17, `contentType` after E426):
 *   a 52/134 = 38.8%   b 67/134 = 50.0%   (+11.2 pts, z ≈ 1.8)
 * DB leg: 39 signup-optin rows of 86 human-shaped form sign-ups 7d = 45.3%.
 * So every sign-up now sees arm b (E446). Arm a stays here as the record of
 * the losing copy: do not re-propose it, or any label that does not name what
 * the email is and how often it comes, without saying what changed.
 */
export const SIGNUP_OPTIN_WINNER: SignupOptInArm = 'b';

export const SIGNUP_OPTIN_COPY: Record<SignupOptInArm, SignupOptInCopy> = {
  a: {
    label: 'Email me the best new Sims 4 CC finds.',
    note: 'No spam, unsubscribe anytime.',
  },
  b: {
    label: 'Yes, send me new Sims 4 CC finds every two weeks.',
    note: 'Free. One click to unsubscribe.',
  },
};

export function isSignupOptInArm(v: unknown): v is SignupOptInArm {
  return v === 'a' || v === 'b';
}

/**
 * The arm for this browser: the stored one if valid, otherwise a fresh 50/50
 * draw (`rand` in [0, 1)). Pure, so the split can be tested without a DOM.
 */
export function pickSignupOptInArm(stored: string | null | undefined, rand: number): SignupOptInArm {
  if (isSignupOptInArm(stored)) return stored;
  return rand < 0.5 ? 'a' : 'b';
}

/**
 * The arm the sign-up page shows. Since E446 (2026-12-01) this is the E334
 * winner for every browser, including browsers that stored arm a during the
 * split: the stored key is ignored, not read. `pickSignupOptInArm` stays
 * exported for the next copy split on this checkbox.
 */
export function resolveSignupOptInArm(): SignupOptInArm {
  return SIGNUP_OPTIN_WINNER;
}
