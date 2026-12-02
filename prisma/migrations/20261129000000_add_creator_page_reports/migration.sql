-- Creator page reports (2026-11-29). Additive only: one new table, no change
-- to any existing table and no backfill. Apply with `npm run db:deploy` BEFORE
-- deploying the code that writes it. Until then the report form answers 503
-- and the admin screen says the reports could not be loaded; nothing else reads it.

-- CreateTable
CREATE TABLE "creator_page_reports" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "evidenceUrl" TEXT,
    "reporterUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "resolution" TEXT,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_page_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "creator_page_reports_status_createdAt_idx" ON "creator_page_reports"("status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "creator_page_reports_slug_idx" ON "creator_page_reports"("slug");
