import React from 'react';

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending Review',
  approved: 'Approved',
  rejected: 'Rejected',
};

/** Review status as a dot + label (portal.css `.cp-status`). Unknown status → nothing. */
export function StatusPill({ status }: { status: string }) {
  const label = STATUS_LABEL[status];
  if (!label) return null;
  return <span className={`cp-status is-${status}`}>{label}</span>;
}
