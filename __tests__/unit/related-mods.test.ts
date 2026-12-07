/**
 * E475 — "You Might Also Like" is server-resolved and links to neighbours.
 *
 * Two guards:
 * 1. pickNeighbours() is pure and picks half newer / half older, back-fills
 *    a short side, drops excluded ids (the creator block's cards), and never
 *    repeats an id.
 * 2. components/RelatedMods.tsx contains no fetch — the pre-E475 version
 *    loaded via useEffect → /api/mods/[id]/related and none of its links
 *    were in the server HTML. Comments are stripped before the assertion
 *    because the file's own comment quotes the banned pattern.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { pickNeighbours, RELATED_MODS_LIMIT } from '@/lib/relatedMods';

const card = (id: string) => ({ id });
const ids = (xs: Array<{ id: string }>) => xs.map((x) => x.id);

describe('pickNeighbours (E475)', () => {
  it('takes half from each side, newest first', () => {
    const newer = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'].map(card); // nearest first
    const older = ['o1', 'o2', 'o3', 'o4', 'o5', 'o6'].map(card);
    expect(ids(pickNeighbours(newer, older))).toEqual(['n3', 'n2', 'n1', 'o1', 'o2', 'o3']);
    expect(RELATED_MODS_LIMIT).toBe(6);
  });

  it('back-fills from the older side when there is nothing newer (the newest mod)', () => {
    const older = ['o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7'].map(card);
    expect(ids(pickNeighbours([], older))).toEqual(['o1', 'o2', 'o3', 'o4', 'o5', 'o6']);
  });

  it('back-fills from the newer side when there is nothing older (the oldest mod)', () => {
    const newer = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'].map(card);
    expect(ids(pickNeighbours(newer, []))).toEqual(['n6', 'n5', 'n4', 'n3', 'n2', 'n1']);
  });

  it('back-fills a short older side from the newer side', () => {
    const newer = ['n1', 'n2', 'n3', 'n4', 'n5'].map(card);
    const older = ['o1'].map(card);
    expect(ids(pickNeighbours(newer, older))).toEqual(['n5', 'n4', 'n3', 'n2', 'n1', 'o1']);
  });

  it('drops ids the creator block already shows and never repeats an id', () => {
    const newer = ['n1', 'c1', 'n2'].map(card);
    const older = ['c2', 'o1', 'n1'].map(card);
    const out = pickNeighbours(newer, older, 6, new Set(['c1', 'c2']));
    expect(ids(out)).toEqual(['n2', 'n1', 'o1']);
  });

  it('returns [] when both sides are empty', () => {
    expect(pickNeighbours([], [])).toEqual([]);
  });
});

describe('components/RelatedMods.tsx has no client fetch (E475)', () => {
  const src = readFileSync(path.join(process.cwd(), 'components/RelatedMods.tsx'), 'utf8')
    // Drop `//` lines before stripping `/* */` so a `// ... /api/...` comment
    // cannot open a block comment for the stripper.
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

  it('does not fetch or use an effect', () => {
    expect(src).not.toMatch(/\bfetch\s*\(/);
    expect(src).not.toMatch(/useEffect|useState/);
    expect(src).not.toContain('/api/mods/');
  });

  it('is wired from the server page', () => {
    const page = readFileSync(path.join(process.cwd(), 'app/mods/[id]/page.tsx'), 'utf8');
    expect(page).toContain('getRelatedMods(');
    expect(page).toContain('relatedMods={relatedMods}');
  });
});
