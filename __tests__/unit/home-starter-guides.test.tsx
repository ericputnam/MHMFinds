/**
 * E473 (Pip, 2026-12-07): the homepage and /games/sims-4/ link eight evergreen
 * "first install" guides while the holiday starter window is on. Against
 * pre-fix origin/main the `HomeStarterGuides` import is undefined and the
 * December render has no starter section.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import { HomeCollections, HomeStarterGuides } from '@/app/HomeCollections';
import { HOME_STARTER_GUIDES, homeStarterGuides } from '@/lib/homeStarterGuides';
import { HOME_GUIDES, HOME_GUIDES_CONTROL } from '@/lib/homeGuides';
import {
  ALL_TITLE_OVERRIDES,
  E429_CONTROL,
  E444_CONTROL,
} from '@/lib/seo/guideTitleOverrides';
import { HOLIDAY_STARTER_LINKS, SEASONAL_STRIP_LINKS } from '@/lib/seo/guideSeasonalStrip';

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

describe('homeStarterGuides()', () => {
  it('returns the eight guides inside Dec 5 → Jan 15 and nothing outside, across the year boundary', () => {
    expect(homeStarterGuides(at('2026-12-05'))).toHaveLength(8);
    expect(homeStarterGuides(at('2026-12-25'))).toHaveLength(8);
    expect(homeStarterGuides(at('2027-01-01'))).toHaveLength(8);
    expect(homeStarterGuides(at('2027-01-15'))).toHaveLength(8);
    expect(homeStarterGuides(at('2026-12-04'))).toEqual([]);
    expect(homeStarterGuides(at('2027-01-16'))).toEqual([]);
    expect(homeStarterGuides(at('2026-06-15'))).toEqual([]);
  });

  it('every href is an apex path with a trailing slash and a hand-written label', () => {
    expect(HOME_STARTER_GUIDES).toHaveLength(8);
    const hrefs = HOME_STARTER_GUIDES.map((g) => g.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const g of HOME_STARTER_GUIDES) {
      expect(g.href).toMatch(/^\/[a-z0-9-]+\/$/);
      expect(g.label.length).toBeGreaterThan(8);
      expect(g.label.toLowerCase()).not.toBe(g.href.replace(/\//g, '').replace(/-/g, ' '));
    }
    // /sims-4-cc-2/ 308s to /sims-4-cc/ — never link a redirect.
    expect(hrefs).not.toContain('/sims-4-cc-2/');
  });

  it('is disjoint from every running experiment arm (E412, E429, E444, E455 targets, E469 starter set)', () => {
    const arms = new Set<string>([
      ...HOME_GUIDES.map((g) => g.href),
      ...HOME_GUIDES_CONTROL,
      ...Object.keys(ALL_TITLE_OVERRIDES),
      ...E429_CONTROL,
      ...E444_CONTROL,
      ...HOLIDAY_STARTER_LINKS.map((l) => l.href),
      ...Object.values(SEASONAL_STRIP_LINKS).flatMap((ls) => ls.map((l) => l.href)),
    ]);
    expect(arms.size).toBeGreaterThan(60); // vacuity guard
    for (const g of HOME_STARTER_GUIDES) expect(arms.has(g.href), g.href).toBe(false);
  });
});

describe('HomeStarterGuides', () => {
  afterEach(() => vi.useRealTimers());

  const renderAt = (iso: string) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at(iso));
    const { container } = render(<HomeStarterGuides />);
    return {
      section: container.querySelector('[data-testid="home-starter-guides"]'),
      hrefs: Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href') ?? ''),
    };
  };

  it('in the window renders the eight guides as plain anchors in list order', () => {
    const { section, hrefs } = renderAt('2026-12-10');
    expect(section).not.toBeNull();
    expect(hrefs).toEqual(HOME_STARTER_GUIDES.map((g) => g.href));
  });

  it('still renders in January (the window crosses New Year) and nothing after Jan 15', () => {
    expect(renderAt('2027-01-10').section).not.toBeNull();
    const after = renderAt('2027-01-20');
    expect(after.section).toBeNull();
    expect(after.hrefs).toEqual([]);
  });

  it('HomeCollections renders it after the collections grid and the E442 row, outside any ad container', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at('2026-12-10'));
    const { container } = render(<HomeCollections />);
    const html = container.innerHTML;
    const grid = html.indexOf('id="collections"');
    const seasonal = html.indexOf('data-testid="home-seasonal-guides"');
    const starter = html.indexOf('data-testid="home-starter-guides"');
    expect(grid).toBeGreaterThan(-1);
    expect(seasonal).toBeGreaterThan(grid);
    expect(starter).toBeGreaterThan(seasonal);
    expect(html).not.toContain('mv-ads');
    expect(html).not.toContain('id="secondary"');
    expect(html).not.toContain('data-testid="home-guides"');
  });
});
