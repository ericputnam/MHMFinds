/**
 * Creators who host their mod file here upload the thumbnail and preview
 * images too, instead of linking out. POST /api/creator/upload-image/ issues
 * a Vercel Blob client token: signed-in creators only, same origin only,
 * images only, 15 MB each, only inside the creator's own folder, and a
 * rolling daily cap counted from the Blob store (fails closed).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const { blobList, handleUpload, requireCreator } = vi.hoisted(() => ({
  blobList: vi.fn(),
  handleUpload: vi.fn(),
  requireCreator: vi.fn(),
}));

vi.mock('@vercel/blob', () => ({ list: blobList }));
vi.mock('@vercel/blob/client', () => ({ handleUpload }));
vi.mock('@/lib/auth/creatorAuth', () => ({ requireCreator }));

import { GET, POST } from '../../app/api/creator/upload-image/route';
import {
  CREATOR_IMAGE_UPLOADS_PER_DAY,
  MAX_UPLOAD_IMAGE_BYTES,
  creatorImagePrefix,
  safeImageName,
} from '../../lib/imageUpload';

const ORIGIN = 'http://localhost:3000';
const USER = 'user_abc';
const PREFIX = creatorImagePrefix(USER);

function req(method: 'GET' | 'POST', body?: unknown, origin: string | null = ORIGIN) {
  const headers: Record<string, string> = { 'content-type': 'application/json', host: 'localhost:3000' };
  if (origin) headers.origin = origin;
  return new NextRequest(`${ORIGIN}/api/creator/upload-image/`, {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const tokenBody = (pathname: string) => ({
  type: 'blob.generate-client-token',
  payload: { pathname, callbackUrl: '', clientPayload: null, multipart: false },
});

const blobs = (n: number, ageMs = 60_000) =>
  Array.from({ length: n }, (_, i) => ({
    pathname: `${PREFIX}${i}.png`,
    uploadedAt: new Date(Date.now() - ageMs),
  }));

beforeEach(() => {
  blobList.mockReset();
  handleUpload.mockReset();
  requireCreator.mockReset();
  requireCreator.mockResolvedValue({ authorized: true, user: { id: USER }, isAdmin: false });
  blobList.mockResolvedValue({ blobs: [], hasMore: false });
  handleUpload.mockResolvedValue({ type: 'blob.generate-client-token', clientToken: 'tok' });
});

describe('who may upload', () => {
  it('refuses a POST with no Origin', async () => {
    expect((await POST(req('POST', tokenBody(`${PREFIX}a.png`), null))).status).toBe(403);
  });

  it('refuses a cross-origin request before checking the session', async () => {
    const res = await POST(req('POST', tokenBody(`${PREFIX}a.png`), 'https://evil.example'));
    expect(res.status).toBe(403);
    expect(requireCreator).not.toHaveBeenCalled();
    expect(handleUpload).not.toHaveBeenCalled();
  });

  it('passes through the 401/403 for a visitor who is not a creator', async () => {
    for (const status of [401, 403]) {
      requireCreator.mockResolvedValueOnce({
        authorized: false,
        response: NextResponse.json({ error: 'no' }, { status }),
      });
      const res = await POST(req('POST', tokenBody(`${PREFIX}a.png`)));
      expect(res.status).toBe(status);
    }
    expect(handleUpload).not.toHaveBeenCalled();
  });
});

describe('where an upload may go', () => {
  const bad = [
    'creators/someone_else/images/a.png',
    `${PREFIX}`,
    `${PREFIX}sub/a.png`,
    `${PREFIX}../../mods/uploads/a.png`,
    'mods/uploads/a.png',
    `x${PREFIX}a.png`,
  ];
  it.each(bad)('rejects %s', async (pathname) => {
    const res = await POST(req('POST', tokenBody(pathname)));
    expect(res.status).toBe(400);
    expect(handleUpload).not.toHaveBeenCalled();
  });

  it('rejects anything but a token request', async () => {
    expect((await POST(req('POST', 'not json'))).status).toBe(400);
    expect((await POST(req('POST', { type: 'blob.upload-completed', payload: {} }))).status).toBe(400);
    expect(handleUpload).not.toHaveBeenCalled();
  });

  it('safeImageName never produces a slash or a leading dot', () => {
    for (const name of ['../../etc/passwd.png', 'My Photo (1).PNG', '.hidden.jpg', '////']) {
      const out = safeImageName(name);
      expect(out).not.toContain('/');
      expect(out.startsWith('.')).toBe(false);
      expect(out.length).toBeGreaterThan(0);
    }
  });
});

describe('daily cap', () => {
  it('counts only the last 24 hours and refuses at the cap', async () => {
    blobList.mockResolvedValue({
      blobs: [...blobs(CREATOR_IMAGE_UPLOADS_PER_DAY)],
      hasMore: false,
    });
    const res = await POST(req('POST', tokenBody(`${PREFIX}a.png`)));
    expect(res.status).toBe(429);
    expect(handleUpload).not.toHaveBeenCalled();
    expect(blobList).toHaveBeenCalledWith(expect.objectContaining({ prefix: PREFIX }));
  });

  it('ignores uploads older than a day', async () => {
    blobList.mockResolvedValue({
      blobs: [...blobs(CREATOR_IMAGE_UPLOADS_PER_DAY, 25 * 60 * 60 * 1000), ...blobs(3)],
      hasMore: false,
    });
    const res = await POST(req('POST', tokenBody(`${PREFIX}a.png`)));
    expect(res.status).toBe(200);
  });

  it('fails closed when the store cannot be read', async () => {
    blobList.mockRejectedValue(new Error('blob down'));
    const res = await POST(req('POST', tokenBody(`${PREFIX}a.png`)));
    expect(res.status).toBe(503);
    expect(handleUpload).not.toHaveBeenCalled();
  });

  it('fails closed when the folder is too big to count', async () => {
    blobList.mockResolvedValue({ blobs: [], hasMore: true, cursor: 'c' });
    const res = await POST(req('POST', tokenBody(`${PREFIX}a.png`)));
    expect(res.status).toBe(503);
  });
});

describe('the token', () => {
  it('is images only (no SVG), 15 MB, random suffix, short-lived, and bound to the checked path', async () => {
    const pathname = `${PREFIX}my-thumb.png`;
    const res = await POST(req('POST', tokenBody(pathname)));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');

    const opts = handleUpload.mock.calls[0][0];
    const t = await opts.onBeforeGenerateToken(pathname, null, false);
    expect(t.allowedContentTypes.every((c: string) => c.startsWith('image/'))).toBe(true);
    expect(t.allowedContentTypes).not.toContain('image/svg+xml');
    expect(t.maximumSizeInBytes).toBe(MAX_UPLOAD_IMAGE_BYTES);
    expect(t.addRandomSuffix).toBe(true);
    expect(t.validUntil).toBeGreaterThan(Date.now());
    expect(t.validUntil).toBeLessThanOrEqual(Date.now() + 10 * 60 * 1000);

    await expect(opts.onBeforeGenerateToken('creators/other/images/x.png', null, false)).rejects.toThrow();
  });
});

describe('GET', () => {
  it("returns the creator's folder and what is left today", async () => {
    blobList.mockResolvedValue({ blobs: blobs(5), hasMore: false });
    const res = await GET(req('GET'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      prefix: PREFIX,
      limit: CREATOR_IMAGE_UPLOADS_PER_DAY,
      remaining: CREATOR_IMAGE_UPLOADS_PER_DAY - 5,
    });
  });

  it('reports remaining as null when the count fails', async () => {
    blobList.mockRejectedValue(new Error('down'));
    const res = await GET(req('GET'));
    expect((await res.json()).remaining).toBeNull();
  });

  it('works without an Origin header (browsers omit it on same-origin GETs)', async () => {
    expect((await GET(req('GET', undefined, null))).status).toBe(200);
  });

  it('still needs a creator', async () => {
    requireCreator.mockResolvedValueOnce({
      authorized: false,
      response: NextResponse.json({ error: 'no' }, { status: 401 }),
    });
    expect((await GET(req('GET', undefined, null))).status).toBe(401);
  });
});
