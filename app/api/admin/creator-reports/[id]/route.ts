import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import { parseReportReviewAction, REPORT_AUDIT_RESOURCE } from '@/lib/creatorPageReport';
import { dismissReport } from '@/lib/creatorPageReportStore';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/creator-reports/[id]/ (2026-11-29)
 *
 * body { action: 'dismiss', note?: string } → close an open "Report this
 * page" report without changing the page. Acting on a report is a different
 * route: revoke the claim at /api/admin/creator-claims/[id]/, which closes
 * every open report for that page itself.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const action = parseReportReviewAction(body);
    if (!action) {
      return NextResponse.json({ error: 'Invalid report action' }, { status: 400 });
    }

    const closed = await dismissReport(params.id, session.user.id, action.note);
    if (!closed) {
      return NextResponse.json({ error: 'Report not found or already closed; reload' }, { status: 409 });
    }

    if (session.user.id) {
      try {
        await prisma.adminAuditLog.create({
          data: {
            userId: session.user.id,
            action: 'dismiss',
            resource: REPORT_AUDIT_RESOURCE,
            resourceId: params.id,
            details: { note: action.note || null },
          },
        });
      } catch (error) {
        console.error('creator-report audit log failed:', error);
      }
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error reviewing creator page report:', error);
    return NextResponse.json({ error: 'Failed to review report' }, { status: 500 });
  }
}
