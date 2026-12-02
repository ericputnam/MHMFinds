// Every page that POSTs an approve/reject action must check the response.
// Until 2026-11-29 both submissions pages ignored the reject response, so a 400
// looked like "nothing happened" and the submission silently stayed pending.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import path from 'path';

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== 'api' && name !== 'node_modules') walk(full, out);
    } else if (/\.tsx?$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const ACTION_FETCH =
  /(?:const\s+(\w+)\s*=\s*)?await\s+fetch\(\s*`\/api\/admin\/submissions\/\$\{[^}]+\}\/(?:approve|reject)\/?`/g;

describe('submission approve/reject calls check the response', () => {
  const files = walk(path.join(process.cwd(), 'app'));
  const hits: { file: string; varName: string | undefined; rest: string }[] = [];
  for (const file of files) {
    const src = stripComments(readFileSync(file, 'utf8'));
    for (const m of Array.from(src.matchAll(ACTION_FETCH))) {
      hits.push({ file: path.relative(process.cwd(), file), varName: m[1], rest: src.slice(m.index!, m.index! + 1500) });
    }
  }

  it('finds the action calls (vacuity guard)', () => {
    // admin + creators pages × approve + reject
    expect(hits.length).toBeGreaterThanOrEqual(4);
  });

  it.each(hits.map((h) => [`${h.file} (${h.rest.match(/\/(approve|reject)\//)?.[1]})`, h]))(
    '%s keeps the response and checks .ok',
    (_label, h) => {
      expect(h.varName, 'the fetch result is thrown away').toBeTruthy();
      expect(h.rest).toMatch(new RegExp(`\\b${h.varName}\\.ok\\b`));
    }
  );
});
