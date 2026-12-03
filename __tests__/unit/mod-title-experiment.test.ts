/**
 * E457 (2026-12-03): /mods/[id] head-term title RCT.
 *
 * Against pre-fix origin/main the import in section 1 and the "treatment"
 * case in section 2 fail; the "control" and "unlisted type" cases pass on
 * both trees, which is the point — every page outside the treated set
 * carries the E83 title byte for byte.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  E457_HEAD_TERMS,
  E457_SALT,
  e457Arm,
  e457Eligible,
  e457Qualifier,
} from '@/lib/seo/modTitleExperiment';
import { modPageTitle } from '@/lib/seo/modMeta';
import { MOD_META_OVERRIDES } from '@/lib/seo/modMetaOverrides';
import { backfillArm } from '@/scripts/agents/indexnow-backfill-lib';

const IDS = Array.from({ length: 2000 }, (_, i) => `cm${i.toString(36).padStart(10, 'x')}`);
const treated = IDS.find((id) => e457Arm(id) === 'treatment') as string;
const control = IDS.find((id) => e457Arm(id) === 'control') as string;

describe('e457Arm', () => {
  it('splits ids roughly in half and is deterministic', () => {
    const t = IDS.filter((id) => e457Arm(id) === 'treatment').length;
    expect(t).toBeGreaterThan(900);
    expect(t).toBeLessThan(1100);
    expect(e457Arm(treated)).toBe('treatment');
    expect(e457Arm(control)).toBe('control');
  });

  it('is independent of the E411 arm (different salt)', () => {
    expect(E457_SALT).not.toBe('E411');
    const agree = IDS.filter((id) => e457Arm(id) === backfillArm(id)).length;
    // Two independent coin flips agree ~50% of the time; identical salts would be 100%.
    expect(agree).toBeGreaterThan(850);
    expect(agree).toBeLessThan(1150);
  });
});

describe('E457_HEAD_TERMS', () => {
  it('covers the head-query classes and reads like a person wrote it', () => {
    for (const type of ['hair', 'poses', 'furniture', 'full-body', 'tops', 'dresses', 'shoes', 'makeup']) {
      expect(e457Eligible(type)).toBe(true);
    }
    for (const [type, term] of Object.entries(E457_HEAD_TERMS)) {
      expect(term, type).toMatch(/^Sims 4 [A-Z]/);
      expect(term, type).not.toMatch(/-|_|  /);
    }
  });

  it('leaves gameplay, unlisted and null types alone', () => {
    expect(e457Eligible('gameplay-mod')).toBe(false);
    expect(e457Eligible('script-mod')).toBe(false);
    expect(e457Eligible('holidays')).toBe(false);
    expect(e457Eligible(null)).toBe(false);
    expect(e457Eligible(undefined)).toBe(false);
    expect(e457Eligible('toString')).toBe(false);
  });
});

describe('modPageTitle under E457', () => {
  it('names the head term on a treatment page of a listed type', () => {
    expect(e457Qualifier(treated, 'hair')).toBe(' - Sims 4 Hair CC');
    expect(modPageTitle({ id: treated, title: 'Aurora Hair', contentType: 'hair' }))
      .toBe('Aurora Hair - Sims 4 Hair CC | MustHaveMods');
    expect(modPageTitle({ id: treated, title: 'Gallery Pose Pack', contentType: 'poses' }))
      .toBe('Gallery Pose Pack - Sims 4 Poses | MustHaveMods');
  });

  it('keeps the E83 title on control pages, unlisted types, and pages without an id', () => {
    expect(e457Qualifier(control, 'hair')).toBeNull();
    expect(modPageTitle({ id: control, title: 'Aurora Hair', contentType: 'hair' }))
      .toBe('Aurora Hair - Sims 4 CC | MustHaveMods');
    expect(modPageTitle({ id: treated, title: 'Winter Set', contentType: 'holidays' }))
      .toBe('Winter Set - Sims 4 CC | MustHaveMods');
    expect(modPageTitle({ title: 'Aurora Hair', contentType: 'hair' }))
      .toBe('Aurora Hair - Sims 4 CC | MustHaveMods');
  });

  it('never touches gameplay mods, other games, or titles naming the game', () => {
    expect(modPageTitle({ id: treated, title: 'Teen Stories Mod', contentType: 'gameplay-mod' }))
      .toBe('Teen Stories Mod for Sims 4 | MustHaveMods');
    expect(modPageTitle({ id: treated, title: 'Shaders Pack', gameVersion: 'Minecraft', contentType: 'hair' }))
      .toBe('Shaders Pack - Minecraft Mod | MustHaveMods');
    expect(modPageTitle({ id: treated, title: 'Aurora Hair for Sims 4', contentType: 'hair' }))
      .toBe('Aurora Hair for Sims 4 | MustHaveMods');
  });

  it('hand-written overrides (E268/E284) still win', () => {
    // Guard the real constant, not a regex over the source (the file's header
    // table also lists ids that were read and rejected).
    // Only the E284 null-contentType pages override the title; E268 pages
    // override the description and are gameplay mods ("for Sims 4"), so
    // E457 never reaches them either way.
    const ids = Object.keys(MOD_META_OVERRIDES).filter((id) => MOD_META_OVERRIDES[id].title);
    expect(ids.length).toBeGreaterThanOrEqual(1);
    for (const id of ids) {
      const title = modPageTitle({ id, title: 'x', contentType: 'hair' });
      expect(title, id).toBe(MOD_META_OVERRIDES[id].title);
      expect(title, id).not.toContain('Sims 4 Hair CC');
    }
  });
});

describe('wiring', () => {
  it('modMeta consults the experiment only on the Sims 4 CC branch', () => {
    const src = readFileSync(join(process.cwd(), 'lib/seo/modMeta.ts'), 'utf8').replace(/\/\/.*$/gm, '');
    expect(src).toContain("from './modTitleExperiment'");
    expect(src).toMatch(/game === 'Sims 4'\)\s*\{\s*qualifier = e457Qualifier\(mod\.id, mod\.contentType\) \?\? ' - Sims 4 CC';/);
  });
});
