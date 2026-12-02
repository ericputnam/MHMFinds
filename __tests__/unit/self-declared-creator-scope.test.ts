/**
 * User.isCreator is self-declared at sign-up, so it must never be the only
 * gate on a write that reaches the public site without review (2026-11-26).
 *
 * Before this, POST /api/mods created a Mod row for any account holding the
 * flag: an arbitrary download URL at /mods/<id>, no admin in the loop.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

// Comments quote the patterns they warn about, so strip them first.
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const read = (rel: string) => strip(readFileSync(join(process.cwd(), rel), 'utf8'));

function routeFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(process.cwd(), dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(process.cwd(), rel)).isDirectory()) routeFiles(rel, out);
    else if (name === 'route.ts') out.push(rel);
  }
  return out;
}

describe('self-declared creator flag', () => {
  it('sign-up stores it as a strict boolean and never grants admin or premium', () => {
    const src = read('app/api/auth/signup/route.ts');
    expect(src).toContain('isCreator: isCreator === true');
    expect(src).toContain('isAdmin: false');
    expect(src).toContain('isPremium: false');
  });

  it('POST /api/mods refuses a non-admin before it reads the body', () => {
    const src = read('app/api/mods/route.ts');
    const post = src.slice(src.indexOf('export async function POST'));
    expect(post.length).toBeGreaterThan(200);
    const gate = post.indexOf('if (!session.user.isAdmin)');
    expect(gate).toBeGreaterThan(-1);
    expect(gate).toBeLessThan(post.indexOf('request.json()'));
    expect(gate).toBeLessThan(post.indexOf('prisma.mod.create'));
  });

  it('no API route outside /api/admin creates a Mod row behind the creator flag alone', () => {
    const files = routeFiles('app/api').filter((f) => !f.startsWith('app/api/admin/'));
    expect(files.length).toBeGreaterThan(50); // vacuity guard
    const offenders = files.filter((f) => {
      const src = read(f);
      // New rows only: counters (favorites, downloads) legitimately update a Mod.
      return /\.mod\.(create|createMany|upsert)\(/.test(src) && !/isAdmin/.test(src);
    });
    expect(offenders).toEqual([]);
  });
});
