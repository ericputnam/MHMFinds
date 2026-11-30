import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { Prisma } from '@prisma/client';
import { authOptions } from '@/lib/authOptions';
import { verifyTurnstileToken } from '@/lib/services/turnstile';
import { emailNotifier } from '@/lib/services/emailNotifier';
import { escapeHtml } from '@/lib/escapeHtml';
import { getCreatorPageData } from '@/lib/creators';
import { isIdentityReason, parseReport, REPORT_REASONS } from '@/lib/creatorPageReport';
import { storeReport } from '@/lib/creatorPageReportStore';

export const dynamic = 'force-dynamic';

/**
 * POST /api/creator/report/ — "Report this page" on a creator page (2026-11-29).
 *
 * Public: the person with the best reason to use it (the real creator whose
 * page someone else claimed) has no account here. So the protections are the
 * ones the mod submission form uses: a per-IP limit, Turnstile, and a cap on
 * open reports per page (lib/creatorPageReportStore.ts).
 *
 * A report changes nothing on the page. It lands in the admin review queue
 * (/admin/creator-claims), where a human decides whether to revoke the claim.
 * There is deliberately no GET: this route only ever writes.
 */

const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, { count: number; resetAt: number }>();

function allowed(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_PER_WINDOW) return false;
  entry.count++;
  return true;
}

/** The reporter's account, if signed in. A session failure is "nobody", never an error. */
async function sessionUserId(): Promise<string | null> {
  try {
    const session = await getServerSession(authOptions);
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}

/** True when the error says the creator_page_reports table is not there yet. */
function isMissingTable(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2021' || error.code === 'P2022');
}

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
    if (!allowed(ip)) {
      return NextResponse.json({ success: false, message: 'Too many reports. Please try again later.' }, { status: 429 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid request' }, { status: 400 });
    }

    const parsed = parseReport(body);
    if (!parsed.ok) {
      return NextResponse.json({ success: false, message: 'Please check the form', errors: parsed.errors }, { status: 400 });
    }

    const captchaToken = (body as Record<string, unknown>).captchaToken;
    if (typeof captchaToken !== 'string' || !captchaToken) {
      return NextResponse.json({ success: false, message: 'CAPTCHA verification required' }, { status: 400 });
    }
    const captcha = await verifyTurnstileToken(captchaToken, ip);
    if (!captcha.success) {
      return NextResponse.json({ success: false, message: captcha.error || 'CAPTCHA verification failed' }, { status: 400 });
    }

    const report = parsed.report;
    // Only a page that exists can be reported: the table never holds a slug nobody can visit.
    const page = await getCreatorPageData(report.slug);
    if (!page) {
      return NextResponse.json({ success: false, message: 'Unknown creator page', errors: { slug: 'Unknown creator page' } }, { status: 404 });
    }

    let stored;
    try {
      stored = await storeReport(report, await sessionUserId());
    } catch (error) {
      if (isMissingTable(error)) {
        console.error('creator report: table missing (migration not applied)');
        return NextResponse.json({ success: false, message: 'Reports are not available right now. Please try again later.' }, { status: 503 });
      }
      throw error;
    }
    if (!stored.stored) {
      // Already in front of a reviewer. Same answer as a stored report, so the
      // cap cannot be used to learn how many reports a page has.
      return NextResponse.json({ success: true, message: 'Thanks. A person will review this page.' });
    }

    const adminEmail = process.env.SUBMISSIONS_ALERT_EMAIL || process.env.ADMIN_EMAIL;
    if (adminEmail) {
      const urgent = isIdentityReason(report.reason);
      const subject = `${urgent ? 'Creator page claim disputed' : 'Creator page reported'}: ${page.displayName}`;
      const html = `
        <h2>${urgent ? 'A creator page claim was disputed' : 'A creator page was reported'}</h2>
        <ul>
          <li><strong>Page:</strong> /creator/${escapeHtml(report.slug)}/ (${escapeHtml(page.displayName)})</li>
          <li><strong>Reason:</strong> ${escapeHtml(REPORT_REASONS[report.reason])}</li>
          <li><strong>Reply to:</strong> ${escapeHtml(report.contactEmail)}</li>
          <li><strong>Link given:</strong> ${escapeHtml(report.evidenceUrl ?? 'none')}</li>
        </ul>
        <p>${escapeHtml(report.details)}</p>
        <p>Review it at https://musthavemods.com/admin/creator-claims/</p>`;
      // skipLog: the body carries the reporter's address; it must not be copied into NotificationLog.
      void Promise.resolve(emailNotifier.send(adminEmail, subject, html, { skipLog: true })).catch((notifyError) => {
        console.error('creator report: admin notice failed:', notifyError);
      });
    }

    return NextResponse.json({ success: true, message: 'Thanks. A person will review this page.' });
  } catch (error) {
    console.error('creator report failed:', error);
    return NextResponse.json({ success: false, message: 'Could not send the report. Please try again.' }, { status: 500 });
  }
}
