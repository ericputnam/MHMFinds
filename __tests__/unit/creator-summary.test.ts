/**
 * E477 (Nova, 2026-12-07): /creator/[slug] prints one answer-shaped summary
 * paragraph (who the creator is, what they make, top mods, where they
 * publish) and sets it as the ProfilePage Person's description.
 *
 * Run red first against pre-fix origin/main: section 3 (source guard) fails
 * there — neither file names lib/creatorSummary.ts, the client has no
 * `data-testid="creator-summary"`, and the Person carries no description.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { SUMMARY_TOP_MODS, creatorSummary, officialPlatformsPhrase } from '@/lib/creatorSummary';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
/** Drop `//` lines first, then block comments, so quoted bad patterns in comments cannot match. */
function stripComments(src: string): string {
  return src
    .split('\n')
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
}

// The live /creator/miro/ page on 2026-12-07: 32 mods, tops-led, Tumblr only.
function miro() {
  const mods = [
    { title: 'Ryota Set', contentType: 'tops', isFree: true },
    { title: 'Seung-Min  Set 4', contentType: null, isFree: true },
    { title: 'Yohan Set', contentType: 'tops', isFree: true },
    { title: 'Bennie Set', contentType: 'tops', isFree: true },
    ...Array.from({ length: 5 }, (_, i) => ({ title: `Top ${i}`, contentType: 'tops', isFree: true })),
    ...Array.from({ length: 6 }, (_, i) => ({ title: `Outfit ${i}`, contentType: 'full-body', isFree: true })),
    ...Array.from({ length: 4 }, (_, i) => ({ title: `Shoe ${i}`, contentType: 'shoes', isFree: true })),
  ];
  return {
    displayName: 'MIRO',
    totalMods: 32,
    mods,
    officialLinks: [{ platform: 'tumblr' as const, label: 'Tumblr' }],
  };
}

describe('officialPlatformsPhrase', () => {
  it('joins platform labels naturally and names an own site as such', () => {
    expect(officialPlatformsPhrase(undefined)).toBe('');
    expect(officialPlatformsPhrase([])).toBe('');
    expect(officialPlatformsPhrase([{ platform: 'patreon', label: 'Patreon' }])).toBe('Patreon');
    expect(
      officialPlatformsPhrase([
        { platform: 'patreon', label: 'Patreon' },
        { platform: 'tumblr', label: 'Tumblr' },
        { platform: 'site', label: 'miro-sims.com' },
      ]),
    ).toBe('Patreon, Tumblr and their own site (miro-sims.com)');
  });
});

describe('creatorSummary', () => {
  it('names the creator, count, real types, top mods, free share and platforms — all true for the input', () => {
    const s = creatorSummary(miro());
    expect(s).toBe(
      'MIRO is a Sims 4 custom content creator with 32 mods on MustHaveMods, mostly tops, outfits and shoes — all of them free.' +
        ' Their most-downloaded CC is Ryota Set, Seung-Min Set 4 and Yohan Set.' +
        " MIRO publishes on Tumblr; every mod below links to the creator's official download page.",
    );
  });

  it('names at most SUMMARY_TOP_MODS titles, in download order, whitespace collapsed', () => {
    const s = creatorSummary(miro());
    expect(SUMMARY_TOP_MODS).toBe(3);
    expect(s).toContain('Ryota Set, Seung-Min Set 4 and Yohan Set');
    expect(s).not.toContain('Bennie Set');
    expect(s).not.toMatch(/\s{2,}/);
  });

  it('is a gameplay "mod creator" when most typed mods are gameplay, and says "mods are"', () => {
    const s = creatorSummary({
      displayName: 'Lumpinou',
      totalMods: 12,
      mods: [
        { title: 'Mood Pack', contentType: 'gameplay-mod', isFree: true },
        { title: 'Open Love Life', contentType: 'gameplay-mod', isFree: true },
        { title: 'Royalty Mod', contentType: 'script-mod', isFree: false },
        { title: 'Decor Rug', contentType: 'rugs', isFree: true },
      ],
      officialLinks: [{ platform: 'patreon', label: 'Patreon' }],
    });
    expect(s).toMatch(/^Lumpinou is a Sims 4 mod creator with 12 mods on MustHaveMods, mostly gameplay mods/);
    expect(s).toContain('— 3 of them free.');
    expect(s).toContain('Their most-downloaded mods are Mood Pack, Open Love Life and Royalty Mod.');
    expect(s).toContain('Lumpinou publishes on Patreon;');
  });

  it('drops the types clause when no type is labelled, the free clause when nothing is free, and the publish sentence when no link', () => {
    const s = creatorSummary({
      displayName: 'Anon',
      totalMods: 5,
      mods: [
        { title: 'A', contentType: 'royals', isFree: false },
        { title: 'B', contentType: null, isFree: false },
      ],
    });
    expect(s).toBe(
      'Anon is a Sims 4 custom content creator with 5 mods on MustHaveMods. Their most-downloaded CC is A and B. Every mod below links to its official download page.',
    );
    expect(s).not.toContain('mostly');
    expect(s).not.toContain('free');
    expect(s).not.toContain('publishes');
  });

  it('singular "mod" for one mod; no top-mods sentence when every title is blank; thousands separators', () => {
    expect(creatorSummary({ displayName: 'Solo', totalMods: 1, mods: [{ title: '   ', isFree: true }] })).toBe(
      'Solo is a Sims 4 custom content creator with 1 mod on MustHaveMods — all of them free. Every mod below links to its official download page.',
    );
    expect(creatorSummary({ displayName: 'Big', totalMods: 1234, mods: [] })).toContain('with 1,234 mods on MustHaveMods.');
  });

  it('never contains an HTML tag or a URL — it is prose, printed as text and copied into JSON-LD', () => {
    const s = creatorSummary({
      ...miro(),
      officialLinks: [{ platform: 'site', label: 'miro-sims.com' }],
    });
    expect(s).not.toMatch(/<[a-z]/i);
    expect(s).not.toMatch(/https?:\/\//);
    expect(s).toContain('their own site (miro-sims.com)');
  });
});

describe('source guard: the page prints the summary in the hero and in the Person', () => {
  const page = stripComments(read('app/creator/[slug]/page.tsx'));
  const client = stripComments(read('app/creator/[slug]/CreatorPageClient.tsx'));

  it('page.tsx builds the summary from lib/creatorSummary and passes it to the client', () => {
    expect(page).toMatch(/from ['"]\.\.\/\.\.\/\.\.\/lib\/creatorSummary['"]/);
    expect(page).toMatch(/const summary = creatorSummary\(/);
    expect(page).toMatch(/<CreatorPageClient[^>]*summary=\{summary\}/);
  });

  it('the Person in the ProfilePage JSON-LD carries the summary as its description', () => {
    const person = page.slice(page.indexOf("'@type': 'Person'"));
    expect(person).toMatch(/description: summary,/);
  });

  it('the client prints it in the hero <header>, before the main grid (so outside every .mv-ads anchor)', () => {
    const marker = client.indexOf('data-testid="creator-summary"');
    expect(marker).toBeGreaterThan(0);
    const headerOpen = client.indexOf('<header');
    const headerClose = client.indexOf('</header>');
    expect(headerOpen).toBeGreaterThan(0);
    expect(marker).toBeGreaterThan(headerOpen);
    expect(marker).toBeLessThan(headerClose);
    // The hero holds no ad anchor; the creator page's only `.mv-ads` is below the header.
    const hero = client.slice(headerOpen, headerClose);
    expect(hero).not.toContain('mv-ads');
    // Printed as text, never dangerouslySetInnerHTML.
    const block = client.slice(marker, marker + 200);
    expect(block).toContain('{summary}');
    expect(block).not.toContain('dangerouslySetInnerHTML');
  });
});
