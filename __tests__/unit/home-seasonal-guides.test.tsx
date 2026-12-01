/**
 * E442 (Pip, 2026-12-01): the homepage and /games/sims-4/ link the in-season
 * hub and its guides while the season is on. Against pre-fix origin/main the
 * `HomeSeasonalGuides` import is undefined and the December render has no
 * seasonal section.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import { HomeCollections, HomeSeasonalGuides } from '@/app/HomeCollections';
import { HOME_GUIDES, HOME_GUIDES_CONTROL } from '@/lib/homeGuides';
import { seasonalGuideLinks } from '@/lib/seasonalGuideLinks';

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

describe('HomeSeasonalGuides', () => {
  afterEach(() => vi.useRealTimers());

  const hrefsAt = (iso: string) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at(iso));
    const { container } = render(<HomeSeasonalGuides />);
    const section = container.querySelector('[data-testid="home-seasonal-guides"]');
    return {
      section,
      hrefs: Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href') ?? ''),
    };
  };

  it('in December links the Christmas hub, its article, its guides and the New Year guide as plain anchors', () => {
    const { section, hrefs } = hrefsAt('2026-12-01');
    expect(section).not.toBeNull();
    expect(hrefs[0]).toBe('/games/sims-4/christmas-cc/');
    expect(hrefs).toContain('/sims-4-christmas-cc/');
    expect(hrefs).toContain('/sims-4-christmas-tree-cc/');
    expect(hrefs).toContain('/sims-4-new-year-cc/');
    for (const h of hrefs) expect(h).toMatch(/^\/[a-z0-9/-]+\/$/);
    const expected = seasonalGuideLinks(null, at('2026-12-01'))!;
    expect(hrefs).toHaveLength(1 + expected.guides.length);
  });

  it('renders nothing out of season', () => {
    const { section, hrefs } = hrefsAt('2026-06-15');
    expect(section).toBeNull();
    expect(hrefs).toEqual([]);
  });

  it('never links an E412 arm (treatment or control) so that read stays clean', () => {
    const { hrefs } = hrefsAt('2026-12-01');
    const arms = new Set([...HOME_GUIDES.map((g) => g.href), ...HOME_GUIDES_CONTROL]);
    for (const h of hrefs) expect(arms.has(h), h).toBe(false);
  });

  it('HomeCollections renders the block after the collections grid, outside any ad container, and not the removed E412 block', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at('2026-12-10'));
    const { container } = render(<HomeCollections />);
    const html = container.innerHTML;
    const grid = html.indexOf('id="collections"');
    const seasonal = html.indexOf('data-testid="home-seasonal-guides"');
    expect(grid).toBeGreaterThan(-1);
    expect(seasonal).toBeGreaterThan(grid);
    // E412's block was removed on its read date (#600); this block must not bring it back.
    expect(html).not.toContain('data-testid="home-guides"');
    expect(html).not.toContain('mv-ads');
    expect(html).not.toContain('id="secondary"');
  });
});
