/**
 * "Report this page" for creator pages — the rules (2026-11-29).
 *
 * Identity proof (lib/creatorProof.ts) is the check before a page is
 * claimed. This is the check after: a way for the real creator, or anyone
 * else, to say "this page is not mine / is not who it says it is", and for
 * an admin to find that report and act on it (revoke the claim —
 * lib/creatorClaimReview.ts, planRevocation).
 *
 * Pure: no Prisma, no server import, so the form and the tests share it.
 * The database half is lib/creatorPageReportStore.ts.
 */

import { parseClaimSlug } from './creatorClaim';
import { creatorHref } from './creatorSlug';

/** Why a page is being reported. The key is what is stored. */
export const REPORT_REASONS = {
  'not-me': 'I am this creator and I did not claim this page',
  impersonation: 'Someone is pretending to be this creator',
  'wrong-info': 'The mods or details on this page are wrong',
  other: 'Something else',
} as const;

export type ReportReason = keyof typeof REPORT_REASONS;

export function isReportReason(value: unknown): value is ReportReason {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(REPORT_REASONS, value);
}

/** Reasons that say the page's current owner may not be the creator. */
export function isIdentityReason(reason: string): boolean {
  return reason === 'not-me' || reason === 'impersonation';
}

export const MIN_REPORT_DETAILS = 20;
export const MAX_REPORT_DETAILS = 2000;
export const MAX_REPORT_EMAIL = 254;
export const MAX_REPORT_URL = 500;

/** Open reports one page may collect in a day before new ones are not stored. */
export const MAX_OPEN_REPORTS_PER_PAGE_PER_DAY = 10;

/** Where the report form for a creator page lives (trailing slash: next.config.js). */
export function reportHref(slug: string): string {
  return `${creatorHref(slug)}report/`;
}

export const REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** Anything unreadable is "open": an unknown status must stay in the admin's queue. */
export function toReportStatus(value: unknown): ReportStatus {
  return (REPORT_STATUSES as readonly string[]).includes(value as string) ? (value as ReportStatus) : 'open';
}

export interface ReportInput {
  slug: string;
  reason: ReportReason;
  details: string;
  contactEmail: string;
  evidenceUrl: string | null;
}

export type ReportFieldErrors = Partial<Record<'slug' | 'reason' | 'details' | 'contactEmail' | 'evidenceUrl', string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** An http(s) URL as the admin will see it, or null. Never "fixes" a bad one. */
export function parseEvidenceUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value || value.length > MAX_REPORT_URL) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!url.hostname.includes('.')) return null;
  return url.toString();
}

/**
 * Validate a report body. Every field is checked here and nowhere else, so
 * the form and the API cannot disagree. An empty evidence link is fine; a
 * filled-in one that is not a web address is an error, not silently dropped.
 */
export function parseReport(body: unknown): { ok: true; report: ReportInput } | { ok: false; errors: ReportFieldErrors } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const errors: ReportFieldErrors = {};

  const slug = parseClaimSlug(b.slug);
  if (!slug) errors.slug = 'Unknown creator page';

  if (!isReportReason(b.reason)) errors.reason = 'Choose what is wrong';

  const details = typeof b.details === 'string' ? b.details.trim() : '';
  if (details.length < MIN_REPORT_DETAILS) {
    errors.details = `Tell us a little more (at least ${MIN_REPORT_DETAILS} characters)`;
  } else if (details.length > MAX_REPORT_DETAILS) {
    errors.details = `Keep it under ${MAX_REPORT_DETAILS} characters`;
  }

  const contactEmail = typeof b.contactEmail === 'string' ? b.contactEmail.trim() : '';
  if (!contactEmail || contactEmail.length > MAX_REPORT_EMAIL || !EMAIL_RE.test(contactEmail)) {
    errors.contactEmail = 'Enter an email address we can reply to';
  }

  const rawEvidence = typeof b.evidenceUrl === 'string' ? b.evidenceUrl.trim() : '';
  const evidenceUrl = rawEvidence ? parseEvidenceUrl(rawEvidence) : null;
  if (rawEvidence && !evidenceUrl) errors.evidenceUrl = 'Enter a full web address (https://…)';

  if (Object.keys(errors).length > 0 || !slug || !isReportReason(b.reason)) {
    return { ok: false, errors };
  }
  return { ok: true, report: { slug, reason: b.reason, details, contactEmail, evidenceUrl } };
}

export const MAX_REPORT_NOTE = 500;

export type ReportReviewAction = { action: 'dismiss'; note: string };

/** Parse the admin's body for a report. Unknown shapes are null (→ 400). */
export function parseReportReviewAction(body: unknown): ReportReviewAction | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (b.action !== 'dismiss') return null;
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, MAX_REPORT_NOTE) : '';
  return { action: 'dismiss', note };
}

/** `AdminAuditLog.resource` for every report review action. */
export const REPORT_AUDIT_RESOURCE = 'creator-page-report';
