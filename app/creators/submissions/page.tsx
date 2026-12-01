'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useCreatorPortalView } from '../creatorView';
import Link from 'next/link';
import Image from 'next/image';
import {
  Check,
  X,
  ExternalLink,
  Mail,
  Package,
  Loader2,
  Upload,
  Eye,
} from 'lucide-react';
import { StatusPill } from '../StatusPill';

type Filter = 'pending' | 'approved' | 'rejected';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'pending', label: 'In review' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

const EMPTY_COPY: Record<Filter, { creator: string; admin: string }> = {
  pending: {
    creator: 'Nothing waiting on review. New submissions land here until an admin looks at them.',
    admin: 'The queue is clear.',
  },
  approved: {
    creator: 'Approved mods appear here with their downloads once they go live.',
    admin: 'No approved submissions yet.',
  },
  rejected: {
    creator: 'Nothing here, and hopefully it stays that way.',
    admin: 'No rejected submissions.',
  },
};

interface ModSubmission {
  id: string;
  modUrl: string;
  modName: string;
  description: string;
  category: string;
  submitterName: string;
  submitterEmail: string;
  status: string;
  createdAt: string;
  isEdit?: boolean;
  thumbnail?: string | null;
  reviewNotes?: string | null;
  approvedMod?: {
    id: string;
    title: string;
    downloadCount: number;
  };
}

type Counts = Partial<Record<Filter, number>>;

export default function SubmissionsPage() {
  const { actAsAdmin: isAdmin } = useCreatorPortalView();
  const [submissions, setSubmissions] = useState<ModSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('pending');
  const [processing, setProcessing] = useState<string | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);

  const fetchSubmissions = useCallback(async () => {
    try {
      setLoading(true);
      // Use different endpoints based on role
      const endpoint = isAdmin
        ? `/api/admin/submissions/?status=${filter}`
        : `/api/creator/submissions/?status=${filter}`;
      const response = await fetch(endpoint, { cache: 'no-store' });
      const data = await response.json();
      setSubmissions(data.submissions || []);
      // Only the creator endpoint returns per-status counts.
      setCounts(data.counts ?? null);
    } catch (error) {
      console.error('Failed to fetch submissions:', error);
    } finally {
      setLoading(false);
    }
  }, [filter, isAdmin]);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  const handleApprove = async (submission: ModSubmission) => {
    if (!confirm(`Convert "${submission.modName}" to a mod?`)) return;

    try {
      setProcessing(submission.id);
      const response = await fetch(`/api/admin/submissions/${submission.id}/approve/`, {
        method: 'POST',
      });

      if (response.ok) {
        fetchSubmissions();
        alert('Submission approved and mod created!');
      } else {
        const data = await response.json();
        alert(`Failed to approve: ${data.error}`);
      }
    } catch (error) {
      console.error('Approval failed:', error);
      alert('Failed to approve submission');
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt('Rejection reason (optional):');
    if (reason === null) return; // User cancelled

    try {
      setProcessing(id);
      const response = await fetch(`/api/admin/submissions/${id}/reject/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        alert(`Failed to reject: ${data.error || `HTTP ${response.status}`}`);
        return;
      }
      fetchSubmissions();
    } catch (error) {
      console.error('Rejection failed:', error);
      alert('Failed to reject submission');
    } finally {
      setProcessing(null);
    }
  };

  const empty = EMPTY_COPY[filter];

  return (
    <div>
      <div className="cp-head">
        <div>
          <span className="cp-kicker">{isAdmin ? 'Review queue' : 'Your work'}</span>
          <h1 className="cp-h1">{isAdmin ? 'Mod Submissions' : 'My Submissions'}</h1>
          <p className="cp-sub">
            {isAdmin
              ? 'Review and approve user-submitted mods'
              : 'Track the status of your mod submissions'}
          </p>
        </div>
        {!isAdmin && (
          <div className="cp-head-actions">
            <Link href="/creators/submit/" className="cp-btn cp-btn-primary">
              <Upload aria-hidden="true" />
              Submit a mod
            </Link>
          </div>
        )}
      </div>

      <div className="cp-toolbar">
        <div className="cp-seg" role="tablist" aria-label="Filter by status">
          {FILTERS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
              {counts?.[key] !== undefined && (
                <span className="cp-seg-count">{counts[key]}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="cp-loading" aria-busy="true">
          <span className="cp-loading-label">Loading submissions...</span>
          <div className="cp-skel" style={{ height: 132 }} />
          <div className="cp-skel" style={{ height: 132 }} />
        </div>
      ) : submissions.length === 0 ? (
        <div className="cp-empty">
          <span className="cp-empty-ic" aria-hidden="true">
            <Package />
          </span>
          <p className="cp-empty-t">No {filter} submissions</p>
          <p className="cp-empty-n">{isAdmin ? empty.admin : empty.creator}</p>
          {!isAdmin && (
            <Link href="/creators/submit/" className="cp-btn cp-btn-primary">
              <Upload aria-hidden="true" />
              Submit a mod
            </Link>
          )}
        </div>
      ) : (
        <div className="cp-cards">
          {submissions.map((submission) => (
            <article key={submission.id} className="cp-card">
              <span className="cp-thumb">
                {submission.thumbnail ? (
                  <Image src={submission.thumbnail} alt="" fill sizes="64px" unoptimized />
                ) : (
                  <Package aria-hidden="true" />
                )}
              </span>

              <div style={{ minWidth: 0 }}>
                <div className="cp-card-top">
                  <h3 className="cp-card-title">{submission.modName}</h3>
                  {submission.isEdit && <span className="cp-tag">Edit request</span>}
                  <span style={{ marginLeft: 'auto' }}>
                    <StatusPill status={submission.status} />
                  </span>
                </div>

                <div className="cp-card-meta">
                  <span>
                    {new Date(submission.createdAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                  {submission.category && <span>{submission.category}</span>}
                  {isAdmin && (
                    <span>
                      by <b>{submission.submitterName}</b>
                    </span>
                  )}
                  {submission.approvedMod && (
                    <span>
                      <b>{submission.approvedMod.downloadCount.toLocaleString()}</b> downloads
                    </span>
                  )}
                </div>

                {submission.description && (
                  <p className="cp-card-desc">{submission.description}</p>
                )}

                {submission.status === 'rejected' && submission.reviewNotes && (
                  <p className="cp-card-review">
                    <b>Reviewer note</b>
                    {submission.reviewNotes}
                  </p>
                )}

                <div className="cp-card-foot">
                  <div className="cp-card-links">
                    {submission.approvedMod && (
                      <Link href={`/mods/${submission.approvedMod.id}/`} className="cp-card-link">
                        <Eye aria-hidden="true" />
                        <span>View live mod</span>
                      </Link>
                    )}
                    {submission.modUrl && (
                      <a
                        href={submission.modUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="cp-card-link"
                        title={submission.modUrl}
                      >
                        <ExternalLink aria-hidden="true" />
                        <span>{submission.modUrl.replace(/^https?:\/\//, '')}</span>
                      </a>
                    )}
                    {isAdmin && submission.submitterEmail && (
                      <a href={`mailto:${submission.submitterEmail}`} className="cp-card-link">
                        <Mail aria-hidden="true" />
                        <span>{submission.submitterEmail}</span>
                      </a>
                    )}
                  </div>

                  {/* Actions - Only shown for admins on pending submissions */}
                  {isAdmin && submission.status === 'pending' && (
                    <div className="cp-card-actions">
                      <button
                        type="button"
                        onClick={() => handleReject(submission.id)}
                        disabled={processing === submission.id}
                        className="cp-btn cp-btn-ghost cp-btn-sm cp-reject"
                      >
                        <X aria-hidden="true" />
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprove(submission)}
                        disabled={processing === submission.id}
                        className="cp-btn cp-btn-primary cp-btn-sm"
                      >
                        {processing === submission.id ? (
                          <Loader2 className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Check aria-hidden="true" />
                        )}
                        Approve
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
