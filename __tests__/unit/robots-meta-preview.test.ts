/**
 * E476 (Sage, 2026-12-07) — the Next.js templates send the same preview
 * directives as the WordPress guides.
 *
 * On 2026-12-07 a live guide served
 *   <meta name="robots" content="follow, index, max-snippet:-1, max-video-preview:-1, max-image-preview:large">
 * while /mods/[id] and /games/sims-4/hair-cc/ served `index, follow` only.
 * The root layout's `metadata.robots` is what every indexable app route
 * inherits, so this guards that string, and that no indexable route
 * overrides it with a weaker one (a route that sets `robots` at all must be
 * a noindex route).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';

const ROOT = process.cwd();

function stripComments(src: string): string {
  // Drop `//` lines before stripping `/* */` so a `// ... /api/*` comment
  // cannot open a block comment for the stripper.
  return src
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/^(page|layout)\.tsx$/.test(name)) out.push(p);
  }
  return out;
}

describe('root layout robots directives (E476)', () => {
  const layout = stripComments(readFileSync(path.join(ROOT, 'app/layout.tsx'), 'utf8'));
  const m = layout.match(/robots:\s*'([^']+)'/);

  it('declares index, follow with large image previews and unbounded snippets', () => {
    expect(m, 'app/layout.tsx must set metadata.robots as a string').not.toBeNull();
    const directives = (m as RegExpMatchArray)[1].split(',').map((d) => d.trim());
    expect(directives).toContain('index');
    expect(directives).toContain('follow');
    expect(directives).toContain('max-image-preview:large');
    expect(directives).toContain('max-snippet:-1');
    expect(directives).toContain('max-video-preview:-1');
    expect(directives).not.toContain('noindex');
  });
});

describe('no indexable app route weakens the inherited robots value (E476)', () => {
  const files = walk(path.join(ROOT, 'app')).filter((f) => f !== path.join(ROOT, 'app/layout.tsx'));

  it('scans a real tree', () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it('every route-level robots override is a noindex override', () => {
    const offenders: string[] = [];
    for (const f of files) {
      const src = stripComments(readFileSync(f, 'utf8'));
      const matches = src.match(/robots:\s*(\{[^}]*\}|'[^']*')/g) ?? [];
      for (const hit of matches) {
        const isNoindex = /index:\s*false/.test(hit) || /\bnoindex\b/.test(hit);
        if (!isNoindex) offenders.push(`${path.relative(ROOT, f)}: ${hit}`);
      }
    }
    expect(offenders, 'an indexable route sets its own robots and drops the preview directives').toEqual([]);
  });
});
