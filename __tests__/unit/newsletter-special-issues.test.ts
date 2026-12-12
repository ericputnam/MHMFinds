/**
 * Special (hand-built) newsletter issues — `lib/services/newsletterSpecialIssues.ts` —
 * and the `special` option on `sendWeeklyNewsletter`, which sends one through the same
 * exclusions, hard cap and ledger as the biweekly issue.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {}, default: {} }));

import { ISSUE_01, isAllowedImageUrl, renderIssue, type IssueData } from '@/lib/services/newsletterIssue';
import { SPECIAL_ISSUES, specialIssue } from '@/lib/services/newsletterSpecialIssues';

const ORIGINAL_ENV = { ...process.env };
const NOW = new Date('2026-12-03T15:00:00Z');
const CTX = { unsubscribeUrl: 'https://musthavemods.com/api/unsubscribe/?e=abc&t=def', postalAddress: '123 Test St' };

function hrefs(html: string): string[] {
  return Array.from(html.matchAll(/href="([^"]+)"/g), (m) => m[1].replace(/&amp;/g, '&'));
}
function imgs(html: string): string[] {
  return Array.from(html.matchAll(/<img[^>]+src="([^"]+)"/g), (m) => m[1].replace(/&amp;/g, '&'));
}

describe('leadLabel', () => {
  it('defaults to the regular issue label', () => {
    const { html } = renderIssue(ISSUE_01, CTX);
    expect(html).toContain('New since the last issue');
  });

  it('is overridden and escaped when set', () => {
    const issue: IssueData = { ...ISSUE_01, leadLabel: 'Felister\'s <b>picks</b> & more' };
    const { html } = renderIssue(issue, CTX);
    expect(html).not.toContain('New since the last issue');
    expect(html).toContain("Felister's &lt;b&gt;picks&lt;/b&gt; &amp; more");
    expect(html).not.toContain('<b>picks</b>');
  });
});

describe('thumbHeight', () => {
  const rowImg = (html: string, src: string) => html.match(new RegExp(`<img src="${src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`))?.[0] ?? '';

  it('defaults list rows to 150x100', () => {
    const { html } = renderIssue(ISSUE_01, CTX);
    const tag = rowImg(html, ISSUE_01.posts[1].image);
    expect(tag).toContain('height="100"');
    expect(tag).toContain('height:100px');
  });

  it('sets the row height when given', () => {
    const posts = ISSUE_01.posts.map((p, i) => (i === 1 ? { ...p, thumbHeight: 113 } : p));
    const { html } = renderIssue({ ...ISSUE_01, posts }, CTX);
    const tag = rowImg(html, posts[1].image);
    expect(tag).toContain('height="113"');
    expect(tag).toContain('height:113px');
  });

  it('refuses a height that is not an integer in 60..200', () => {
    for (const bad of [0, 59, 201, 112.5]) {
      const posts = ISSUE_01.posts.map((p, i) => (i === 1 ? { ...p, thumbHeight: bad } : p));
      expect(() => renderIssue({ ...ISSUE_01, posts }, CTX), String(bad)).toThrow(/thumbHeight/);
    }
  });
});

describe('specialIssue', () => {
  it('throws on an unknown key, naming the known ones', () => {
    expect(() => specialIssue('nope', NOW)).toThrow(/unknown special issue "nope".*november-2026/);
  });

  it('every registered key builds an issue whose campaign is its key', () => {
    expect(Object.keys(SPECIAL_ISSUES).length).toBeGreaterThan(0);
    for (const key of Object.keys(SPECIAL_ISSUES)) {
      expect(specialIssue(key, NOW).campaign).toBe(key);
    }
  });
});

describe.each(Object.keys(SPECIAL_ISSUES))('special issue %s', (key) => {
  const { campaign, issue } = specialIssue(key, NOW);
  const { html, text, subject } = renderIssue(issue, { ...CTX, homeUrl: `https://musthavemods.com/?utm_source=newsletter&utm_medium=email&utm_campaign=${campaign}` });

  it('renders with its subject and lead label', () => {
    expect(subject).toBe(issue.subject);
    expect(html).toContain(issue.posts[0].title);
    if (issue.leadLabel) expect(html).toContain(issue.leadLabel);
    expect(text.length).toBeGreaterThan(200);
  });

  it('uses only allowed image hosts', () => {
    const srcs = imgs(html);
    expect(srcs.length).toBeGreaterThanOrEqual(issue.posts.length); // vacuity guard
    for (const src of srcs) expect(isAllowedImageUrl(src), src).toBe(true);
  });

  it(`tags every on-site link with utm_campaign=${key}`, () => {
    const onSite = hrefs(html).filter((h) => /^https:\/\/(blog\.)?musthavemods\.com\//.test(h) && !h.includes('/api/unsubscribe'));
    expect(onSite.length).toBeGreaterThanOrEqual(issue.posts.length + issue.saved.length); // vacuity guard
    for (const h of onSite) expect(new URL(h).searchParams.get('utm_campaign'), h).toBe(campaign);
  });

  // The operator's rule: issues speak as MustHaveMods and never name a writer.
  // Upload filenames (e.g. Felister-Blog-Post-Images-…) are URLs, not copy, so
  // src/href values are dropped before the check.
  it('never names a writer in the subject, copy or alt text', () => {
    const copy = html.replace(/\s(?:src|href)="[^"]*"/g, '');
    expect(copy).toContain(issue.posts[0].title); // vacuity guard: the strip kept the copy
    for (const s of [subject, copy, text.replace(/https?:\/\/\S+/g, '')]) expect(s).not.toMatch(/felister/i);
  });

  it('has at most 4 saved mods and at least one post', () => {
    expect(issue.saved.length).toBeLessThanOrEqual(4);
    expect(issue.posts.length).toBeGreaterThan(0);
  });
});

describe('sendWeeklyNewsletter({ special })', () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.doUnmock('@/lib/services/bulkMailer');
    vi.doUnmock('fs');
    vi.resetModules();
  });

  it('sends the special issue under its own campaign/kind and never builds the weekly issue', async () => {
    vi.resetModules();
    delete process.env.NEWSLETTER_WEEKLY_ENABLED;
    vi.doMock('fs', async (orig) => {
      const actual = await orig<typeof import('fs')>();
      const patched = { ...actual, appendFileSync: vi.fn(), mkdirSync: vi.fn() };
      return { ...patched, default: patched };
    });
    const fsm = await import('fs');
    const appendFileSync = fsm.appendFileSync as unknown as ReturnType<typeof vi.fn>;
    // Refuse to run against the real fs — a dry run would append to the tracked ledger.
    expect(vi.isMockFunction(appendFileSync)).toBe(true);
    appendFileSync.mockClear();

    let renderedHtml = '';
    const sendBulk = vi.fn(async (opts: any) => {
      renderedHtml = opts.build({ email: opts.recipients[0], unsubscribeUrl: CTX.unsubscribeUrl, index: 0 }).html;
      return { attempted: opts.recipients.length, sent: 0, failed: 0, skipped: [], deferred: [], transport: 'none', batches: 1, hourlyLimit: 100 };
    });
    vi.doMock('@/lib/services/bulkMailer', () => ({ sendBulk, resolvePostalAddress: () => '123 Test St' }));

    const client = {
      mod: { findMany: vi.fn(), count: vi.fn() },
      favorite: { groupBy: vi.fn() },
      waitlist: { findMany: vi.fn().mockResolvedValue([{ email: 'one@example.com' }, { email: 'two@example.com' }]) },
      notificationLog: { create: vi.fn() },
    };

    const { sendWeeklyNewsletter } = await import('@/lib/services/newsletterWeekly');
    const { specialIssue: freshSpecial } = await import('@/lib/services/newsletterSpecialIssues');
    const special = freshSpecial('november-2026', NOW);
    const result = await sendWeeklyNewsletter({ dryRun: true, prisma: client as any, source: 'script', now: NOW, special });

    expect(result.campaign).toBe('november-2026');
    expect(result.subject).toBe(special.issue.subject);
    expect(result.recipients).toBe(2);
    expect(client.mod.findMany).not.toHaveBeenCalled();
    expect(client.favorite.groupBy).not.toHaveBeenCalled();
    expect(client.notificationLog.create).not.toHaveBeenCalled();
    expect(renderedHtml).toContain(special.issue.posts[0].title);
    expect(renderedHtml).not.toContain('weekly-issue-');
    const line = String(appendFileSync.mock.calls[0][1]);
    expect(line).toContain('"kind":"november-2026"');
    expect(line).not.toMatch(/@example\.com/);
  });
});
