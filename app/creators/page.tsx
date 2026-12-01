'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Upload, Package, Download, ArrowRight, Award, FileText } from 'lucide-react';
import {
  BADGE_CTA_EVENT,
  BADGE_CTA_SOURCES,
  type DashboardBadge,
} from '../../lib/creatorBadge';
import {
  CREATOR_SUBMIT_CTA_EVENT,
  CREATOR_SUBMIT_CTA_SOURCES,
  CREATOR_SUBMIT_PATH,
  readCreatorWelcome,
  shouldShowCreatorWelcome,
  type CreatorSubmitCtaSource,
  type CreatorWelcomeState,
} from '../sign-in/creatorWelcome';
import { StatusPill } from './StatusPill';

/** GA4 click on any button that leads to the submit form (Nova, E211). */
function trackSubmitCta(source: CreatorSubmitCtaSource) {
  (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag?.(
    'event',
    CREATOR_SUBMIT_CTA_EVENT,
    { content_type: source }
  );
}

/** GA4 click on the dashboard "Get your badge" card (Nova, E286). */
function trackBadgeCta() {
  (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag?.(
    'event',
    BADGE_CTA_EVENT,
    { content_type: BADGE_CTA_SOURCES.dashboard }
  );
}

interface DashboardStats {
  totalSubmissions: number;
  pendingSubmissions: number;
  approvedMods: number;
  totalDownloads: number;
}

interface Submission {
  id: string;
  modName: string;
  status: string;
  createdAt: string;
  thumbnail: string | null;
  approvedMod?: {
    id: string;
    downloadCount: number;
  };
}

export default function CreatorDashboard() {
  const [stats, setStats] = useState<DashboardStats>({
    totalSubmissions: 0,
    pendingSubmissions: 0,
    approvedMods: 0,
    totalDownloads: 0,
  });
  const [recentSubmissions, setRecentSubmissions] = useState<Submission[]>([]);
  const [badge, setBadge] = useState<DashboardBadge | null>(null);
  const [loading, setLoading] = useState(true);
  const [welcomeState, setWelcomeState] = useState<CreatorWelcomeState>({
    welcome: false,
    from: null,
  });

  useEffect(() => {
    // `?welcome=1` is set only by a creator sign-up (E211). Read on the
    // client so the page needs no Suspense boundary for useSearchParams.
    setWelcomeState(readCreatorWelcome(window.location.search, window.location.origin));
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      // Per-user GET: next.config.js stamps every /api/* response
      // `public, s-maxage=60`, so a per-request nonce keeps one creator's
      // submissions and badge out of another's dashboard (E286).
      const response = await fetch(`/api/creator/submissions/?_=${Date.now()}`, {
        cache: 'no-store',
      });
      const data = await response.json();

      if (data.submissions) {
        const submissions = data.submissions;

        // Calculate stats
        const totalDownloads = submissions
          .filter((s: Submission) => s.approvedMod)
          .reduce((sum: number, s: Submission) => sum + (s.approvedMod?.downloadCount || 0), 0);

        setStats({
          totalSubmissions: data.counts.total,
          pendingSubmissions: data.counts.pending,
          approvedMods: data.counts.approved,
          totalDownloads,
        });

        // Get recent 5 submissions
        setRecentSubmissions(submissions.slice(0, 5));
      }
      setBadge(data.badge ?? null);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="cp-loading" aria-busy="true">
        <span className="cp-loading-label">Loading dashboard...</span>
        <div className="cp-skel" style={{ height: 64 }} />
        <div className="cp-skel" style={{ height: 96 }} />
        <div className="cp-skel" style={{ height: 240 }} />
      </div>
    );
  }

  const showWelcome = shouldShowCreatorWelcome(welcomeState, stats.totalSubmissions);

  return (
    <div>
      <div className="cp-head">
        <div>
          <span className="cp-kicker">Overview</span>
          <h1 className="cp-h1">Creator Dashboard</h1>
          <p className="cp-sub">
            Your submissions, what&apos;s live on the site, and how many Simmers are downloading it.
          </p>
        </div>
        {!showWelcome && (
          <div className="cp-head-actions">
            <Link href="/creators/submissions/" className="cp-btn cp-btn-ghost">
              <FileText aria-hidden="true" />
              View My Submissions
            </Link>
            <Link
              href={CREATOR_SUBMIT_PATH}
              onClick={() => trackSubmitCta(CREATOR_SUBMIT_CTA_SOURCES.quickAction)}
              className="cp-btn cp-btn-primary"
            >
              <Upload aria-hidden="true" />
              Submit New Mod
            </Link>
          </div>
        )}
      </div>

      {/* Welcome for a brand-new creator with nothing submitted (E211) */}
      {showWelcome && (
        <section className="cp-panel cp-welcome" aria-labelledby="cp-welcome-h">
          <div>
            <span className="cp-kicker is-accent">Welcome, creator</span>
            <h2 id="cp-welcome-h" className="cp-h2">Submit your first mod</h2>
            <p>
              Share a mod you made and we&apos;ll review it for the MustHaveMods catalog. Once
              it&apos;s live you can follow its downloads right here.
            </p>
            <div className="cp-welcome-actions">
              <Link
                href={CREATOR_SUBMIT_PATH}
                onClick={() => trackSubmitCta(CREATOR_SUBMIT_CTA_SOURCES.welcome)}
                className="cp-btn cp-btn-primary"
              >
                <Upload aria-hidden="true" />
                Submit your first mod
              </Link>
              {welcomeState.from && (
                <Link href={welcomeState.from} className="cp-btn cp-btn-quiet">
                  Not now, keep browsing
                </Link>
              )}
            </div>
          </div>
          <ol className="cp-steps" aria-label="How it works">
            <li>
              <span className="cp-step-n">01</span>
              <span>
                <span className="cp-step-t">Tell us about the mod</span>
                <span className="cp-step-d">Name, a few screenshots, and the download.</span>
              </span>
            </li>
            <li>
              <span className="cp-step-n">02</span>
              <span>
                <span className="cp-step-t">We review it</span>
                <span className="cp-step-d">Usually within a few days. You can track it here.</span>
              </span>
            </li>
            <li>
              <span className="cp-step-n">03</span>
              <span>
                <span className="cp-step-t">It goes live</span>
                <span className="cp-step-d">Your mod joins the catalog, credited to you.</span>
              </span>
            </li>
          </ol>
        </section>
      )}

      <dl className="cp-stats">
        <Stat label="Total Submissions" value={stats.totalSubmissions} />
        <Stat label="Pending Review" value={stats.pendingSubmissions} />
        <Stat label="Live Mods" value={stats.approvedMods} />
        <Stat label="Total Downloads" value={stats.totalDownloads} />
      </dl>

      {/* "Featured on MustHaveMods" badge (E269 → E286): only when the
          creator's own page renders (decided server-side by dashboardBadge). */}
      {badge && (
        <div className="cp-panel cp-badge" data-testid="dashboard-badge-card">
          <span className="cp-badge-ic" aria-hidden="true">
            <Award />
          </span>
          <div className="cp-badge-body">
            <h3 className="cp-badge-t">Your page is live on MustHaveMods</h3>
            <p className="cp-badge-d">
              Add the &ldquo;Featured on MustHaveMods&rdquo; badge to your Patreon, Tumblr or
              site. It links your followers to all of {badge.displayName}&apos;s mods here.
            </p>
          </div>
          <a href={badge.href} onClick={trackBadgeCta} className="cp-btn cp-btn-ghost">
            Get your badge
            <ArrowRight aria-hidden="true" />
          </a>
        </div>
      )}

      <section className="cp-sec" aria-labelledby="cp-recent-h">
        <div className="cp-sec-head">
          <h2 id="cp-recent-h" className="cp-h2">Recent Submissions</h2>
          {recentSubmissions.length > 0 && (
            <Link href="/creators/submissions/" className="cp-sec-link">
              View all
              <ArrowRight aria-hidden="true" />
            </Link>
          )}
        </div>

        {recentSubmissions.length === 0 ? (
          <div className="cp-empty">
            <span className="cp-empty-ic" aria-hidden="true">
              <Package />
            </span>
            <p className="cp-empty-t">No submissions yet</p>
            <p className="cp-empty-n">
              Mods you submit show up here with their review status and, once live, their downloads.
            </p>
            <Link
              href={CREATOR_SUBMIT_PATH}
              onClick={() => trackSubmitCta(CREATOR_SUBMIT_CTA_SOURCES.emptyState)}
              className="cp-btn cp-btn-primary"
            >
              <Upload aria-hidden="true" />
              Submit Your First Mod
            </Link>
          </div>
        ) : (
          <div className="cp-list">
            {recentSubmissions.map((submission) => (
              <SubmissionRow key={submission.id} submission={submission} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="cp-stat">
      <dt className="cp-stat-label">{label}</dt>
      <dd className="cp-stat-value" style={{ margin: 0 }}>
        {value.toLocaleString()}
      </dd>
    </div>
  );
}

function SubmissionRow({ submission }: { submission: Submission }) {
  const href = submission.approvedMod
    ? `/mods/${submission.approvedMod.id}/`
    : '/creators/submissions/';

  return (
    <Link href={href} className="cp-row">
      <span className="cp-thumb">
        {submission.thumbnail ? (
          <Image
            src={submission.thumbnail}
            alt=""
            fill
            sizes="48px"
            unoptimized
          />
        ) : (
          <Package aria-hidden="true" />
        )}
      </span>
      <span style={{ minWidth: 0 }}>
        <span className="cp-row-title">{submission.modName}</span>
        <span className="cp-row-meta">
          <span>
            Submitted{' '}
            {new Date(submission.createdAt).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
          {submission.approvedMod && (
            <span className="cp-num" title="Downloads">
              <Download aria-hidden="true" />
              <span>{submission.approvedMod.downloadCount.toLocaleString()}</span>
            </span>
          )}
        </span>
      </span>
      <StatusPill status={submission.status} />
    </Link>
  );
}
