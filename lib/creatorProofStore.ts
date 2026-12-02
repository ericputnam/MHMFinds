/**
 * Creator identity proof — database half (2026-11-22).
 *
 * The only file that writes `creator_proofs`. (lib/creators.ts reads one
 * row for the public badge; it cannot import this file without a cycle.)
 * The rules live in lib/creatorProof.ts; the fetch / HMAC half in
 * lib/creatorProofServer.ts.
 */

import { prisma } from './prisma';
import { getCreatorPageData } from './creators';
import { creatorOfficialLinks } from './creatorOfficialLinks';
import {
  ADMIN_PROOF_TARGET,
  mergeProofStatus,
  proofTargets,
  toProofStatus,
  type ProofMethod,
  type ProofStatus,
  type ProofTarget,
  type ProofView,
} from './creatorProof';

export interface ProofTargetSet {
  /** False when /creator/<slug>/ does not exist: a new creator, nothing to impersonate. */
  hasCatalogPage: boolean;
  targets: ProofTarget[];
}

/**
 * What a claimant of `slug` can prove against: the page's official links,
 * recomputed from the catalog on every call. Never taken from the client.
 */
export async function loadProofTargets(slug: string): Promise<ProofTargetSet> {
  const data = await getCreatorPageData(slug);
  if (!data) return { hasCatalogPage: false, targets: [] };
  // No `exclude` here, unlike the page: the page drops links on the profile
  // website's host only because it renders that website separately. For proof
  // that would remove the creator's own Patreon whenever a seeded profile's
  // website is that Patreon (found on /creator/lumpinou/, 2026-11-29).
  const links = creatorOfficialLinks(data.mods);
  return { hasCatalogPage: true, targets: proofTargets(links) };
}

const VIEW_SELECT = { method: true, platform: true, target: true, status: true, updatedAt: true } as const;

function toView(row: { method: string; platform: string; target: string; status: string; updatedAt: Date }): ProofView {
  return {
    method: row.method as ProofMethod,
    platform: row.platform,
    target: row.target,
    status: toProofStatus(row.status),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listProofs(userId: string, slug: string): Promise<ProofView[]> {
  const rows = await prisma.creatorProof.findMany({
    where: { userId, slug },
    select: VIEW_SELECT,
    orderBy: { updatedAt: 'desc' },
  });
  return rows.map(toView);
}

/** Proofs for many (user, slug) claims at once, keyed `${userId}\n${slug}`. */
export async function listProofsForClaims(
  claims: ReadonlyArray<{ userId: string; slug: string }>,
): Promise<Map<string, ProofView[]>> {
  const out = new Map<string, ProofView[]>();
  if (claims.length === 0) return out;
  const rows = await prisma.creatorProof.findMany({
    where: { OR: claims.map((c) => ({ userId: c.userId, slug: c.slug })) },
    select: { ...VIEW_SELECT, userId: true, slug: true },
    orderBy: { updatedAt: 'desc' },
  });
  for (const row of rows) {
    const key = `${row.userId}\n${row.slug}`;
    const list = out.get(key) ?? [];
    list.push(toView(row));
    out.set(key, list);
  }
  return out;
}

/**
 * Store the result of a check. A matched proof is never downgraded and a
 * could-not-run result never overwrites a verdict (mergeProofStatus).
 * Returns the status now on record.
 */
export async function recordProof(input: {
  userId: string;
  slug: string;
  method: ProofMethod;
  platform: string;
  target: string;
  status: ProofStatus;
  detail?: string | null;
}): Promise<ProofStatus> {
  const key = { userId_slug_target: { userId: input.userId, slug: input.slug, target: input.target } };
  const existing = await prisma.creatorProof.findUnique({ where: key, select: { status: true } });
  const status = mergeProofStatus(existing ? toProofStatus(existing.status) : null, input.status);
  const kept = existing !== null && status !== input.status;
  await prisma.creatorProof.upsert({
    where: key,
    create: {
      userId: input.userId,
      slug: input.slug,
      method: input.method,
      platform: input.platform,
      target: input.target,
      status,
      detail: input.detail ?? null,
    },
    // When the earlier verdict stands, leave its method/detail alone too.
    update: kept ? {} : { method: input.method, platform: input.platform, status, detail: input.detail ?? null },
  });
  return status;
}

/** The write that grants the badge by hand; composed into the promote transaction. */
export function adminProofUpsert(userId: string, slug: string, adminUserId: string | undefined) {
  const data = {
    method: 'admin' satisfies ProofMethod,
    platform: 'admin',
    status: 'matched' satisfies ProofStatus,
    detail: adminUserId ? `granted-by:${adminUserId}` : 'granted',
  };
  return prisma.creatorProof.upsert({
    where: { userId_slug_target: { userId, slug, target: ADMIN_PROOF_TARGET } },
    create: { userId, slug, target: ADMIN_PROOF_TARGET, ...data },
    update: data,
  });
}
