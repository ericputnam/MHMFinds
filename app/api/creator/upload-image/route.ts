import { NextRequest, NextResponse } from 'next/server';
import { list } from '@vercel/blob';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { requireCreator } from '@/lib/auth/creatorAuth';
import { isSameOrigin } from '@/lib/modFiles/requestGuards';
import {
  ALLOWED_UPLOAD_IMAGE_TYPES,
  CREATOR_IMAGE_UPLOADS_PER_DAY,
  MAX_UPLOAD_IMAGE_BYTES,
  creatorImagePrefix,
} from '@/lib/imageUpload';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };
const DAY_MS = 24 * 60 * 60 * 1000;
/** Pages of 1,000 we read before giving up. Past that we refuse rather than guess. */
const MAX_LIST_PAGES = 5;
/** A token only has to outlive one upload. Short, so unused tokens cannot pile up. */
const TOKEN_TTL_MS = 10 * 60 * 1000;

type Count = { ok: true; used: number } | { ok: false };

/**
 * Images this creator uploaded in the last 24 hours, counted from the Blob
 * store itself (no table to drift). Fails closed: a store we cannot read, or
 * a folder too big to read, is not a count of zero.
 */
async function uploadsInLastDay(prefix: string): Promise<Count> {
  const since = Date.now() - DAY_MS;
  let used = 0;
  let cursor: string | undefined;
  try {
    for (let page = 0; page < MAX_LIST_PAGES; page++) {
      const res = await list({ prefix, limit: 1000, cursor });
      used += res.blobs.filter((b) => new Date(b.uploadedAt).getTime() >= since).length;
      if (!res.hasMore) return { ok: true, used };
      cursor = res.cursor;
    }
  } catch (error) {
    console.error('creator upload-image: could not count uploads', error);
  }
  return { ok: false };
}

type Authorized = { ok: true; userId: string } | { ok: false; response: NextResponse };

async function authorize(
  request: NextRequest,
  { mutating }: { mutating: boolean }
): Promise<Authorized> {
  // Browsers send no Origin on a same-origin GET, so only the token request
  // (which mints write access) is origin-checked. GET reads the caller's own
  // quota and is unreadable cross-origin anyway.
  if (mutating && !isSameOrigin(request)) {
    return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: NO_STORE }) };
  }
  const auth = await requireCreator(request);
  if (!auth.authorized || !auth.user) {
    if (auth.response) return { ok: false, response: auth.response };
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE }) };
  }
  return { ok: true, userId: auth.user.id };
}

/**
 * GET /api/creator/upload-image/
 * Where this creator's images go and how many uploads are left today. The
 * form asks before uploading so it can build the path and warn early.
 */
export async function GET(request: NextRequest) {
  const who = await authorize(request, { mutating: false });
  if (!who.ok) return who.response;

  const prefix = creatorImagePrefix(who.userId);
  const count = await uploadsInLastDay(prefix);
  return NextResponse.json(
    {
      prefix,
      limit: CREATOR_IMAGE_UPLOADS_PER_DAY,
      remaining: count.ok ? Math.max(0, CREATOR_IMAGE_UPLOADS_PER_DAY - count.used) : null,
    },
    { headers: NO_STORE },
  );
}

/**
 * POST /api/creator/upload-image/
 * Issue a Vercel Blob client-upload token so a creator can upload a mod
 * thumbnail or preview straight from the browser. Images only (no SVG), 15 MB
 * each, only under this creator's own folder, and at most
 * CREATOR_IMAGE_UPLOADS_PER_DAY in a rolling day.
 *
 * No onUploadCompleted: the form gets the URL back from upload(), and
 * Vercel's callback would carry no session.
 */
export async function POST(request: NextRequest) {
  const who = await authorize(request, { mutating: true });
  if (!who.ok) return who.response;

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400, headers: NO_STORE });
  }
  if (body?.type !== 'blob.generate-client-token') {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400, headers: NO_STORE });
  }

  const prefix = creatorImagePrefix(who.userId);
  const pathname = body.payload?.pathname;
  if (
    typeof pathname !== 'string' ||
    !pathname.startsWith(prefix) ||
    pathname.length <= prefix.length ||
    pathname.slice(prefix.length).includes('/') ||
    pathname.includes('..')
  ) {
    return NextResponse.json({ error: 'Invalid upload path' }, { status: 400, headers: NO_STORE });
  }

  const count = await uploadsInLastDay(prefix);
  if (!count.ok) {
    return NextResponse.json(
      { error: 'Image uploads are unavailable right now. Try again in a few minutes.' },
      { status: 503, headers: NO_STORE },
    );
  }
  if (count.used >= CREATOR_IMAGE_UPLOADS_PER_DAY) {
    return NextResponse.json(
      {
        error: `You've uploaded ${CREATOR_IMAGE_UPLOADS_PER_DAY} images in the last 24 hours, the daily limit. Try again tomorrow, or paste an image address instead.`,
      },
      { status: 429, headers: NO_STORE },
    );
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (signedPath) => {
        // handleUpload signs the pathname it was given; re-check it here so the
        // token can never cover a path outside this creator's folder.
        if (signedPath !== pathname) throw new Error('Invalid upload path');
        return {
          allowedContentTypes: [...ALLOWED_UPLOAD_IMAGE_TYPES],
          maximumSizeInBytes: MAX_UPLOAD_IMAGE_BYTES,
          addRandomSuffix: true,
          validUntil: Date.now() + TOKEN_TTL_MS,
        };
      },
    });
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    console.error('creator upload-image: token failed', error);
    return NextResponse.json({ error: 'Upload failed. Try again.' }, { status: 400, headers: NO_STORE });
  }
}
