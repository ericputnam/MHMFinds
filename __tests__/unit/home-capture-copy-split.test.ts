/**
 * E461 (Cass, 2026-12-03): copy split on the homepage capture strip.
 *
 * What this protects:
 *   1. The split is real: a fresh browser lands in either arm close to 50/50,
 *      and a stored arm is kept.
 *   2. Arm a is the pre-test copy, word for word. The control is the series.
 *   3. Attribution: the waitlist source and the shared GA4 events stay
 *      'home-hero'. The arm lives only on its own two events, and its labels
 *      are new values that never reach `waitlist.source`.
 *   4. Truth: neither arm promises a weekly email (E184 → biweekly).
 *   5. Wiring: HomeCapture renders the arm's copy, and NewsletterSignup calls
 *      onViewed / onSubscribed right after its own shared events.
 *
 * Red against origin/main 75831288: lib/capture/homeCaptureCopy.ts does not
 * exist, so the import fails the whole file.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  HOME_CAPTURE_ARM_LABEL,
  HOME_CAPTURE_COPY,
  HOME_CAPTURE_EVENTS,
  pickHomeCaptureArm,
} from '../../lib/capture/homeCaptureCopy';
import { HOME_CAPTURE_SOURCE } from '../../components/HomeCapture';

const ROOT = join(__dirname, '..', '..');
const stripComments = (src: string) =>
  src
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const home = stripComments(readFileSync(join(ROOT, 'components/HomeCapture.tsx'), 'utf8'));
const form = stripComments(readFileSync(join(ROOT, 'components/NewsletterSignup.tsx'), 'utf8'));

describe('pickHomeCaptureArm', () => {
  it('keeps a stored arm and ignores garbage', () => {
    expect(pickHomeCaptureArm('a', 0.99)).toBe('a');
    expect(pickHomeCaptureArm('b', 0.01)).toBe('b');
    expect(pickHomeCaptureArm('c', 0.01)).toBe('a');
    expect(pickHomeCaptureArm(null, 0.99)).toBe('b');
  });

  it('splits fresh browsers about 50/50', () => {
    let b = 0;
    const n = 10_000;
    for (let i = 0; i < n; i++) if (pickHomeCaptureArm(null, i / n) === 'b') b++;
    expect(b).toBe(n / 2);
  });
});

describe('arm copy', () => {
  it('arm a is the pre-test copy, word for word', () => {
    expect(HOME_CAPTURE_COPY.a).toEqual({
      title: 'Get the best new finds by email',
      wide: 'One email every two weeks with new mod & CC lists — or ',
      narrow: 'One email every two weeks, or ',
      tail: ' to save finds as you browse.',
      button: 'Notify me',
    });
  });

  it('arm b names the content and the cadence, and differs from a', () => {
    expect(HOME_CAPTURE_COPY.b.title).toMatch(/every two weeks/);
    expect(HOME_CAPTURE_COPY.b.button).not.toBe(HOME_CAPTURE_COPY.a.button);
  });

  it('neither arm promises a weekly email', () => {
    for (const arm of Object.values(HOME_CAPTURE_COPY)) {
      expect(Object.values(arm).join(' ')).not.toMatch(/\bweekly\b|\bevery week\b|\bonce a week\b/i);
    }
  });

  it('arm b is within 15% of arm a in wide copy length (no hero height jump)', () => {
    const len = (k: 'a' | 'b') => (HOME_CAPTURE_COPY[k].title + HOME_CAPTURE_COPY[k].wide).length;
    expect(Math.abs(len('b') - len('a')) / len('a')).toBeLessThanOrEqual(0.15);
  });
});

describe('attribution', () => {
  it('arm labels are new values, never the waitlist source', () => {
    expect(HOME_CAPTURE_SOURCE).toBe('home-hero');
    expect(Object.values(HOME_CAPTURE_ARM_LABEL)).not.toContain(HOME_CAPTURE_SOURCE);
    expect(new Set(Object.values(HOME_CAPTURE_ARM_LABEL)).size).toBe(2);
  });

  it('the form still posts and reports the surface source, not the arm', () => {
    expect(home).toMatch(/<NewsletterSignup source=\{HOME_CAPTURE_SOURCE\}/);
    expect(form).toMatch(/body: JSON\.stringify\(\{ email, source \}\)/);
    expect(form).toMatch(/NEWSLETTER_FORM_VIEW_EVENT,\s*\{ content_type: source \}/);
    expect(form).toMatch(/'newsletter_signup',\s*\{ content_type: source \}/);
  });

  it('arm events carry the arm label on content_type, never a traffic-source param', () => {
    expect(home).toMatch(/HOME_CAPTURE_EVENTS\.view, \{ content_type: HOME_CAPTURE_ARM_LABEL\[armRef\.current\] \}/);
    expect(home).toMatch(/HOME_CAPTURE_EVENTS\.signup, \{ content_type: HOME_CAPTURE_ARM_LABEL\[armRef\.current\] \}/);
    expect(home).not.toMatch(/\bsource:\s/);
    expect(HOME_CAPTURE_EVENTS).toEqual({ view: 'home_capture_view', signup: 'home_capture_signup' });
  });
});

describe('wiring', () => {
  it('HomeCapture renders the arm copy and passes the button label', () => {
    expect(home).toMatch(/HOME_CAPTURE_COPY\[arm\]/);
    expect(home).toMatch(/\{copy\.title\}/);
    expect(home).toMatch(/submitLabel=\{copy\.button\}/);
    expect(home).toMatch(/onViewed=\{handleViewed\}/);
    expect(home).toMatch(/onSubscribed=\{handleSubscribed\}/);
  });

  it('SSR renders arm a (the arm is drawn after mount)', () => {
    expect(home).toMatch(/useState<HomeCaptureArm>\('a'\)/);
  });

  it('NewsletterSignup fires the callbacks after its shared events', () => {
    const view = form.indexOf('NEWSLETTER_FORM_VIEW_EVENT,');
    const viewed = form.indexOf('onViewedRef.current?.()');
    const signup = form.indexOf("'newsletter_signup'");
    const subscribed = form.indexOf('onSubscribedRef.current?.()');
    expect(view).toBeGreaterThan(0);
    expect(viewed).toBeGreaterThan(view);
    expect(signup).toBeGreaterThan(0);
    expect(subscribed).toBeGreaterThan(signup);
  });
});
