'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import {
  CheckCircle,
  XCircle,
  ExternalLink,
  Calendar,
  Mail,
  User,
  Package,
  Loader2,
  Edit,
  FileArchive,
} from 'lucide-react';
import Image from 'next/image';
import { HostedFileReview, type AdminHostedUpload } from '@/components/admin/HostedFileReview';
import { ImageUploadButton } from '@/components/admin/ImageUploadButton';
import { formatBytes } from '@/lib/modFiles/constants';

/** Creator view of their own hosted file (CREATOR_UPLOAD_SELECT). */
interface CreatorHostedUpload {
  id: string;
  downloadName: string;
  kind: string;
  sizeBytes: number;
  status: string;
  validationError: string | null;
  containsScript: boolean;
}

const CREATOR_UPLOAD_STATUS: Record<string, string> = {
  verified: 'waiting for review',
  approved: 'live on your mod page',
  rejected: 'not approved',
  removed: 'taken down',
  superseded: 'replaced by a newer file',
  expired: 'expired',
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
  images?: string[];
  approvedMod?: {
    id: string;
    title: string;
    downloadCount: number;
  };
  /** Admin endpoint: full review shape. Creator endpoint: their own summary. */
  upload?: (AdminHostedUpload | CreatorHostedUpload) | null;
}

export default function SubmissionsPage() {
  const { data: session } = useSession();
  const [submissions, setSubmissions] = useState<ModSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [processing, setProcessing] = useState<string | null>(null);
  // Thumbnails uploaded here for submissions that arrived without one, by submission id.
  const [uploadedThumbs, setUploadedThumbs] = useState<Record<string, string>>({});

  /** What the mod's card will show: an upload made here, else the submission's own image. */
  const thumbFor = (s: ModSubmission): string | null =>
    uploadedThumbs[s.id] || s.thumbnail || s.images?.find(Boolean) || null;

  const isAdmin = session?.user?.isAdmin || false;

  const fetchSubmissions = useCallback(async () => {
    try {
      setLoading(true);
      // Use different endpoints based on role
      const endpoint = isAdmin
        ? `/api/admin/submissions/?status=${filter}`
        : `/api/creator/submissions/?status=${filter}`;
      const response = await fetch(endpoint);
      const data = await response.json();
      setSubmissions(data.submissions || []);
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
    // An edit keeps the mod's current thumbnail, so only a new mod needs one here.
    if (!submission.isEdit && !thumbFor(submission)) {
      alert('This submission has no image. Upload a thumbnail before approving.');
      return;
    }
    if (!confirm(`Convert "${submission.modName}" to a mod?`)) return;

    try {
      setProcessing(submission.id);
      const response = await fetch(`/api/admin/submissions/${submission.id}/approve/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ thumbnail: uploadedThumbs[submission.id] ?? null }),
      });

      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        fetchSubmissions();
        alert(
          data.emailSent
            ? 'Submission approved and mod created! The creator has been emailed.'
            : 'Submission approved and mod created, but the email to the creator was NOT sent. Check the mail settings.'
        );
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white mb-2">
          {isAdmin ? 'Mod Submissions' : 'My Submissions'}
        </h1>
        <p className="text-slate-400">
          {isAdmin
            ? 'Review and approve user-submitted mods'
            : 'Track the status of your mod submissions'}
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 bg-slate-900 border border-slate-800 rounded-xl p-2">
        {(['pending', 'approved', 'rejected'] as const).map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`flex-1 px-4 py-2 rounded-lg font-medium transition-all ${
              filter === status
                ? 'bg-sims-pink hover:bg-sims-pink/90 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </button>
        ))}
      </div>

      {/* Submissions List */}
      <div className="space-y-4">
        {loading ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center">
            <Loader2 className="h-8 w-8 text-sims-pink animate-spin mx-auto mb-4" />
            <p className="text-slate-400">Loading submissions...</p>
          </div>
        ) : submissions.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center">
            <Package className="h-16 w-16 text-slate-600 mx-auto mb-4" />
            <p className="text-slate-400">No {filter} submissions</p>
          </div>
        ) : (
          submissions.map((submission) => (
            <div
              key={submission.id}
              className="bg-slate-900 border border-slate-800 rounded-xl p-6 hover:border-slate-700 transition-colors"
            >
              <div className="flex flex-col lg:flex-row gap-6">
                {/* Main Info */}
                <div className="flex-1 space-y-4">
                  <div>
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2 flex-1">
                        <h3 className="text-xl font-bold text-white">{submission.modName}</h3>
                        {submission.isEdit && (
                          <span className="px-3 py-1 bg-purple-500/10 text-purple-500 rounded-full text-xs font-medium flex items-center gap-1">
                            <Edit className="h-3 w-3" />
                            EDIT REQUEST
                          </span>
                        )}
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium ${
                          submission.status === 'pending'
                            ? 'bg-yellow-500/10 text-yellow-500'
                            : submission.status === 'approved'
                            ? 'bg-green-500/10 text-green-500'
                            : 'bg-red-500/10 text-red-500'
                        }`}
                      >
                        {submission.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-slate-400">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-4 w-4" />
                        {new Date(submission.createdAt).toLocaleDateString()}
                      </span>
                      <span className="px-2 py-1 bg-sims-blue/10 text-sims-blue rounded text-xs">
                        {submission.category}
                      </span>
                    </div>
                  </div>

                  <div className="prose prose-invert max-w-none">
                    <p className="text-slate-300 leading-relaxed">{submission.description}</p>
                  </div>

                  <div className="flex items-center gap-4 text-sm">
                    <div className="flex items-center gap-2 text-slate-400">
                      <User className="h-4 w-4" />
                      <span>{submission.submitterName}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-400">
                      <Mail className="h-4 w-4" />
                      <a
                        href={`mailto:${submission.submitterEmail}`}
                        className="hover:text-sims-pink transition-colors"
                      >
                        {submission.submitterEmail}
                      </a>
                    </div>
                  </div>

                  {submission.modUrl && (
                    <div className="flex items-center gap-2">
                      <ExternalLink className="h-4 w-4 text-slate-400" />
                      <a
                        href={submission.modUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sims-blue hover:text-sims-pink transition-colors text-sm truncate"
                      >
                        {submission.modUrl}
                      </a>
                    </div>
                  )}

                  {isAdmin && submission.status === 'pending' && (
                    <div className="flex flex-wrap items-center gap-4">
                      {thumbFor(submission) ? (
                        <Image
                          src={thumbFor(submission) as string}
                          alt={`${submission.modName} thumbnail`}
                          width={96}
                          height={96}
                          unoptimized
                          className="w-24 h-24 object-cover rounded-lg border border-slate-700"
                        />
                      ) : (
                        <p className="text-sm font-semibold text-yellow-400">
                          No image. Save the preview from the creator&apos;s post and upload it before approving.
                        </p>
                      )}
                      <ImageUploadButton
                        label={thumbFor(submission) ? 'Replace thumbnail' : 'Upload thumbnail'}
                        onUploaded={(url) => setUploadedThumbs((prev) => ({ ...prev, [submission.id]: url }))}
                      />
                    </div>
                  )}

                  {submission.upload && isAdmin && 'sha256' in submission.upload && (
                    <HostedFileReview upload={submission.upload} onChanged={fetchSubmissions} />
                  )}
                  {submission.upload && !isAdmin && (
                    <p className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
                      <FileArchive className="h-4 w-4 text-sims-pink" />
                      <span className="break-all">{submission.upload.downloadName}</span>
                      <span>
                        · {formatBytes(submission.upload.sizeBytes)} ·{' '}
                        {CREATOR_UPLOAD_STATUS[submission.upload.status] ?? submission.upload.status}
                      </span>
                      {submission.upload.validationError && submission.upload.status !== 'approved' && (
                        <span className="text-red-400">({submission.upload.validationError})</span>
                      )}
                    </p>
                  )}
                </div>

                {/* Actions - Only shown for admins on pending submissions */}
                {isAdmin && submission.status === 'pending' && (
                  <div className="flex lg:flex-col gap-3 lg:w-48">
                    <button
                      onClick={() => handleApprove(submission)}
                      disabled={processing === submission.id}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-green-500/10 text-green-500 border border-green-500/20 rounded-lg hover:bg-green-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {processing === submission.id ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle className="h-5 w-5" />
                          <span className="font-semibold">Approve</span>
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => handleReject(submission.id)}
                      disabled={processing === submission.id}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-red-500/10 text-red-500 border border-red-500/20 rounded-lg hover:bg-red-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <XCircle className="h-5 w-5" />
                      <span className="font-semibold">Reject</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
