/**
 * "Report this page" — database half (2026-11-29).
 *
 * The only file that writes `creator_page_reports`. Rules live in
 * lib/creatorPageReport.ts.
 */

import { prisma } from './prisma';
import {
  MAX_OPEN_REPORTS_PER_PAGE_PER_DAY,
  toReportStatus,
  type ReportInput,
  type ReportStatus,
} from './creatorPageReport';

export type StoreReportResult = { stored: true; id: string } | { stored: false; reason: 'page-full' };

/**
 * Store one report. A page that already holds a day's worth of open reports
 * takes no more: an admin is already going to look at it, and the table must
 * not be a place a script can fill.
 */
export async function storeReport(input: ReportInput, reporterUserId: string | null): Promise<StoreReportResult> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recent = await prisma.creatorPageReport.count({
    where: { slug: input.slug, status: 'open', createdAt: { gte: since } },
  });
  if (recent >= MAX_OPEN_REPORTS_PER_PAGE_PER_DAY) return { stored: false, reason: 'page-full' };
  const row = await prisma.creatorPageReport.create({
    data: {
      slug: input.slug,
      reason: input.reason,
      details: input.details,
      contactEmail: input.contactEmail,
      evidenceUrl: input.evidenceUrl,
      reporterUserId,
    },
    select: { id: true },
  });
  return { stored: true, id: row.id };
}

export interface ReportView {
  id: string;
  slug: string;
  reason: string;
  details: string;
  contactEmail: string;
  evidenceUrl: string | null;
  signedIn: boolean;
  status: ReportStatus;
  createdAt: string;
}

/** Open reports, newest first. Admin routes only: this carries the contact email. */
export async function listOpenReports(limit: number): Promise<ReportView[]> {
  const rows = await prisma.creatorPageReport.findMany({
    where: { status: 'open' },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    reason: r.reason,
    details: r.details,
    contactEmail: r.contactEmail,
    evidenceUrl: r.evidenceUrl,
    signedIn: r.reporterUserId !== null,
    status: toReportStatus(r.status),
    createdAt: r.createdAt.toISOString(),
  }));
}

/**
 * Close one open report without acting on the page. Returns false when the
 * report was not open any more (already handled by someone else).
 */
export async function dismissReport(id: string, adminUserId: string | undefined, note: string): Promise<boolean> {
  const done = await prisma.creatorPageReport.updateMany({
    where: { id, status: 'open' },
    data: { status: 'dismissed', resolution: note || null, resolvedBy: adminUserId ?? null, resolvedAt: new Date() },
  });
  return done.count === 1;
}

/** The write that closes every open report for a page when its claim is revoked. */
export function resolveReportsForSlug(slug: string, adminUserId: string | undefined) {
  return prisma.creatorPageReport.updateMany({
    where: { slug, status: 'open' },
    data: { status: 'resolved', resolution: 'claim-revoked', resolvedBy: adminUserId ?? null, resolvedAt: new Date() },
  });
}
