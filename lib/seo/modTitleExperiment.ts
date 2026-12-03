/**
 * E457 (Sage, 2026-12-03): /mods/[id] title qualifier names the head term.
 *
 * Every Sims 4 CC page reads "<name> - Sims 4 CC | MustHaveMods" (E83). The
 * head queries the site loses to CurseForge/TSR are phrased with the content
 * class — "sims 4 hair cc" (pos 42.9), "sims 4 poses" (35.2), "sims 4
 * furniture cc" (38.1), "sims 4 clothes cc" (29.0), "sims 4 build cc" (32.2)
 * — and the one on-page field Google quotes in the SERP never says the
 * class. 2,157 hair pages carry a title that says "CC" but not "hair".
 *
 * Randomized by mod id so the read is an A/B, not a before/after: arm =
 * low bit of sha256("E457:<id>"), the same rule as E411 so the two salts
 * are independent. Treatment pages whose contentType is in
 * `E457_HEAD_TERMS` get " - <head term>" instead of " - Sims 4 CC"; every
 * other page, and every control page, keeps the E83 title. Gameplay mods
 * ("for Sims 4") and titles that already name the game are untouched in
 * both arms. Hand-written overrides (E268/E284) still win.
 *
 * Pure, no I/O. `lib/seo/modMeta.ts` is the only production consumer;
 * `scripts/agents/e457-title-grade.ts` grades it from GA4 landings.
 * Never change the salt mid-experiment — it re-randomizes every page.
 */

import { createHash } from 'node:crypto';

export const E457_SALT = 'E457';

export type E457Arm = 'treatment' | 'control';

/**
 * contentType → the qualifier a treated page carries. Phrased the way the
 * queries are phrased (GSC 2026-11-01→11-28), not the way the detector
 * names the type. Types with no head query (holidays, loading-screen,
 * ui-preset, cas-background, …) are deliberately absent: a treated page of
 * an unlisted type keeps the control title, so the grade reads only the
 * listed types (see `e457Eligible`). Counts are SFW Sims 4 rows on 12-03.
 */
export const E457_HEAD_TERMS: Readonly<Record<string, string>> = {
  hair: 'Sims 4 Hair CC', // 2,157
  'full-body': 'Sims 4 Clothes CC', // 1,546
  tops: 'Sims 4 Clothes CC', // 865
  bottoms: 'Sims 4 Clothes CC', // 439
  dresses: 'Sims 4 Dress CC', // 671
  furniture: 'Sims 4 Furniture CC', // 1,437
  poses: 'Sims 4 Poses', // 904
  shoes: 'Sims 4 Shoes CC', // 803
  decor: 'Sims 4 Decor CC', // 793
  clutter: 'Sims 4 Clutter CC', // 262
  makeup: 'Sims 4 Makeup CC', // 523
  lipstick: 'Sims 4 Makeup CC', // 43
  eyeliner: 'Sims 4 Makeup CC', // 32
  blush: 'Sims 4 Makeup CC', // 31
  jewelry: 'Sims 4 Jewelry CC', // 462
  skin: 'Sims 4 Skin CC', // 392
  accessories: 'Sims 4 Accessories CC', // 326
  tattoos: 'Sims 4 Tattoo CC', // 284
  hats: 'Sims 4 Hat CC', // 280
  nails: 'Sims 4 Nails CC', // 167
  eyes: 'Sims 4 Eyes CC', // 147
  eyebrows: 'Sims 4 Eyebrows CC', // 128
  glasses: 'Sims 4 Glasses CC', // 109
  lashes: 'Sims 4 Lashes CC', // 25
  beard: 'Sims 4 Facial Hair CC', // 60
  'facial-hair': 'Sims 4 Facial Hair CC', // 28
  'body-preset': 'Sims 4 Body Preset', // 118
  lot: 'Sims 4 Lot', // 395
  residential: 'Sims 4 Lot', // 296
  builds: 'Sims 4 Build CC', // 18
};

/** Arm by id. Low bit of the first sha256 byte, salted so it is independent of E411. */
export function e457Arm(id: string, salt: string = E457_SALT): E457Arm {
  const first = createHash('sha256').update(`${salt}:${id}`).digest()[0];
  return (first & 1) === 0 ? 'treatment' : 'control';
}

/** True when the page's contentType has a head term, i.e. the arms can differ. */
export function e457Eligible(contentType: string | null | undefined): boolean {
  return Boolean(contentType && Object.prototype.hasOwnProperty.call(E457_HEAD_TERMS, contentType));
}

/**
 * The treated qualifier (" - Sims 4 Hair CC") for a treatment-arm page of a
 * listed type, otherwise null — the caller falls back to the E83 rule.
 */
export function e457Qualifier(id: string | null | undefined, contentType: string | null | undefined): string | null {
  if (!id || !e457Eligible(contentType)) return null;
  if (e457Arm(id) !== 'treatment') return null;
  return ` - ${E457_HEAD_TERMS[contentType as string]}`;
}
