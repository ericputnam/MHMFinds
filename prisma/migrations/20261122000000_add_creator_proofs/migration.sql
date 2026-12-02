-- Creator identity proof (2026-11-22). Additive only: one new table, no change
-- to any existing table. Apply with `npm run db:deploy` BEFORE deploying the
-- code that reads it (the creator page falls back to the old badge rule while
-- the table is missing, so the order is safe either way).

-- CreateTable
CREATE TABLE "creator_proofs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "creator_proofs_slug_idx" ON "creator_proofs"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "creator_proofs_userId_slug_target_key" ON "creator_proofs"("userId", "slug", "target");

-- AddForeignKey
ALTER TABLE "creator_proofs" ADD CONSTRAINT "creator_proofs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Grandfather: every creator page an admin already promoted keeps its
-- "Verified creator" badge. Those were reviewed by hand, so they are recorded
-- as admin-granted proof. Pending claims and displaced seed rows get nothing.
INSERT INTO "creator_proofs" ("id", "userId", "slug", "method", "platform", "target", "status", "detail", "updatedAt")
SELECT 'grandfather_' || cp."id", cp."userId", cp."handle", 'admin', 'admin', 'admin', 'matched', 'grandfathered-2026-11-22', CURRENT_TIMESTAMP
FROM "creator_profiles" cp
WHERE cp."isVerified" = true
  AND cp."handle" NOT LIKE 'pending-%'
  AND cp."handle" NOT LIKE 'seed-%'
ON CONFLICT DO NOTHING;
