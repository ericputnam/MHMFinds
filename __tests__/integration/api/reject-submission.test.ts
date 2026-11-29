import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

import { mockPrismaClient, resetPrismaMocks } from '../../setup/mocks/prisma';

vi.mock('@/lib/middleware/auth', () => ({
  requireAdmin: vi.fn(),
}));

vi.mock('@/lib/services/emailNotifier', () => ({
  emailNotifier: {
    send: vi.fn(),
  },
}));

import { requireAdmin } from '@/lib/middleware/auth';
import { emailNotifier } from '@/lib/services/emailNotifier';
import { POST } from '@/app/api/admin/submissions/[id]/reject/route';

const mockAdminUser = {
  id: 'admin-1',
  email: 'admin@example.com',
  username: 'admin',
};

describe('API /api/admin/submissions/[id]/reject', () => {
  beforeEach(() => {
    resetPrismaMocks();
    vi.clearAllMocks();
    vi.mocked(emailNotifier.send).mockResolvedValue(true);
  });

  it('rejects submission and sends a rejection email', async () => {
    vi.mocked(requireAdmin).mockResolvedValue({
      authorized: true,
      user: mockAdminUser,
    } as any);

    mockPrismaClient.modSubmission.findUnique.mockResolvedValue({
      id: 'submission-1',
      modName: 'Test Mod',
      submitterEmail: 'creator@example.com',
      status: 'pending',
    } as any);

    mockPrismaClient.modSubmission.update.mockResolvedValue({ id: 'submission-1' } as any);

    const request = new NextRequest(
      'http://localhost:3000/api/admin/submissions/submission-1/reject',
      {
        method: 'POST',
        body: JSON.stringify({
          reason: 'This submission is missing required assets.',
        }),
      }
    );

    const response = await POST(request, { params: { id: 'submission-1' } });
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(mockPrismaClient.modSubmission.update).toHaveBeenCalledWith({
      where: { id: 'submission-1' },
      data: {
        status: 'rejected',
        reviewedAt: expect.any(Date),
        reviewedBy: 'admin-1',
        reviewNotes: 'This submission is missing required assets.',
      },
    });
    expect(emailNotifier.send).toHaveBeenCalledWith(
      'creator@example.com',
      expect.stringContaining('Submission update'),
      expect.stringContaining('missing required assets')
    );
  });

  function asAdmin() {
    vi.mocked(requireAdmin).mockResolvedValue({
      authorized: true,
      user: mockAdminUser,
    } as any);
  }

  function pending() {
    mockPrismaClient.modSubmission.findUnique.mockResolvedValue({
      id: 'submission-1',
      modName: 'Test Mod',
      submitterEmail: 'creator@example.com',
      status: 'pending',
    } as any);
    mockPrismaClient.modSubmission.update.mockResolvedValue({ id: 'submission-1' } as any);
  }

  function post(body?: unknown) {
    return POST(
      new NextRequest('http://localhost:3000/api/admin/submissions/submission-1/reject', {
        method: 'POST',
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      { params: { id: 'submission-1' } }
    );
  }

  // The admin page prompts "Rejection reason (optional)". Until 2026-11-29 a
  // blank or short reason got a 400 the page never showed, so the submission
  // silently stayed pending.
  it.each([
    ['blank', { reason: '' }],
    ['whitespace', { reason: '   ' }],
    ['null', { reason: null }],
    ['missing field', {}],
    ['no body', undefined],
  ])('rejects with no reason (%s) and omits the Reason line', async (_label, body) => {
    asAdmin();
    pending();

    const response = await post(body);

    expect(response.status).toBe(200);
    expect(mockPrismaClient.modSubmission.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'rejected', reviewNotes: null }),
      })
    );
    const html = vi.mocked(emailNotifier.send).mock.calls[0][2] as string;
    expect(html).not.toContain('Reason:');
  });

  it('accepts a short reason', async () => {
    asAdmin();
    pending();

    const response = await post({ reason: 'dupe' });

    expect(response.status).toBe(200);
    expect(mockPrismaClient.modSubmission.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ reviewNotes: 'dupe' }) })
    );
  });

  it('returns 400 when the reason is over 1000 characters', async () => {
    asAdmin();

    const response = await post({ reason: 'x'.repeat(1001) });
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(json.error).toBe('Validation failed');
    expect(mockPrismaClient.modSubmission.update).not.toHaveBeenCalled();
    expect(emailNotifier.send).not.toHaveBeenCalled();
  });
});
