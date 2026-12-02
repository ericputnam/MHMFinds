// Which of a creator's own submissions /creators shows (2026-12-01).
//
// Deleting a mod clears ModSubmission.approvedModId (onDelete: SetNull) but
// leaves status "approved", so the dashboard kept listing and counting a mod
// that no longer exists. Hide those rows from the creator; the row itself is
// kept for history and the admin views still see it.
export const HIDE_DELETED_MOD_SUBMISSIONS = {
  NOT: { status: 'approved', approvedModId: null },
} as const;
