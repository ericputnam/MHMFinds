/**
 * `<title>` overrides for WordPress guides, applied at the proxy
 * (middleware.ts) so no WordPress credential or functions.php change is
 * needed (Tier 0). Three maps share one mechanism and one read rule shape;
 * their keys are disjoint (asserted by __tests__/unit/guide-title-overrides.test.ts).
 *
 * E429 (Sage, 2026-11-17) — randomized cohort 1, GUIDE_TITLE_OVERRIDES.
 * Why: in GSC 2026-10-18→11-14 the 213 single posts that got a click earned
 * 1,112 clicks on 25,206 impressions. Of those, 19 sat at average position
 * ≤20 with ≥100 impressions and a CTR under 4% — 91 clicks on 4,285
 * impressions, 2.1% — while the site's striking posts as a whole convert at
 * 3.5%. Their titles are the long "32+ Best Sims 4 Hats CC To Elevate Your
 * Sim's Wardrobe" shape, some with a " - Must Have Mods" suffix that pushes
 * them past 85 characters. GA4 10-19→11-15 counted ≈2,317 Google+Bing landing
 * sessions on the 19 pages, so doubling CTR across the pool is worth at most
 * ≈ +2,300 sessions/28d; the treated arm alone is worth at most ≈ +1,160.
 *
 * Design: the 18 highest-impression pages of that pool (the 19th,
 * `/sims-4-male-eyebrows-cc/` at 100 impressions, is dropped to make pairs),
 * sorted by impressions and paired consecutively (1–2, 3–4, …); in each pair
 * sha256('E429:' + first path) even → the first is treated, else the second.
 * The 40 E412 homepage-guide arms, the 6 E311 hair guides and the
 * `/sims-4-male-sim(s)-download/` cannibal pair are excluded from the pool so
 * no page carries two treatments. The hash is precomputed here because the
 * Edge runtime has no node:crypto; the test recomputes it. (The id was E428
 * at design time; another agent reserved E428 mid-run, so the salt — and the
 * assignment — are E429's.)
 *
 * Treatment: the head term first, a concrete noun phrase, ≤65 characters, no
 * brand suffix (Google appends the site name itself). Only `<title>` changes;
 * `og:title` is untouched (Pinterest reads it for pin titles, SD-10), and an
 * override applies only while the live title still contains `from`, so a
 * writer's edit in WordPress retires it on its own.
 *
 * E429 read 2026-12-01 (GSC 11-18→11-29 vs 11-04→11-15): treated CTR
 * 2.63% → 3.48% (17/647 → 26/748, ratio 1.32); control 2.08% → 2.42%
 * (14/673 → 18/743, ratio 1.16); treated/control relative +14% against the
 * pre-committed ≥20%, treated clicks 26 ≥ 17. Rule NOT met at n=26 clicks →
 * EXTEND: re-read 2026-12-15 on 11-18→12-13 vs 10-21→11-15 with the same rule;
 * remove the overrides if still <20%.
 *
 * E443 (Sage, 2026-12-01) — SEASONAL_TITLE_OVERRIDES, the December cluster.
 * Not randomized: seasonality makes a same-period control impossible, so the
 * read is year-over-year on the same pages. GA4 landing sessions on the
 * seasonal set (paths matching christmas|winter|holiday|new-year|xmas, hubs
 * included): Dec 1–28 2025 search = 1,926 (bing 1,454, google 331, yahoo 141);
 * Nov 2–29 2026 = 1,100 (bing 865, google 143, yahoo 89). GSC 11-15→11-28:
 * /sims-4-christmas-tree-cc/ 2 clk / 86 impr / pos 8.1, christmas-clothes
 * 2 / 51 / 8.6, christmas-cc 6 / 46 / 17.6, winter-clothes 1 / 31 / 30.7 (pos
 * 9.3 on 335 impr in Dec 2025), holiday-mods 0 / 30 / 21.4, new-year-cc
 * 0 / 18 / 17.1. Sizing: doubling CTR on December demand ≈ +1,900/28d
 * (ceiling); +30% CTR ≈ +580. Read 2026-12-15 (GA4 12-02→12-15 Google+Bing
 * landings on the ten paths vs 11-15→11-28, and GSC CTR same windows): keep
 * if GSC CTR ratio ≥1.2 AND sessions ≥963 (half of Dec 2025); remove the
 * overrides if the CTR ratio is <0.9. Bing is the engine for this cluster
 * (79% of its search landings); IndexNow is pushed after deploy.
 *
 * E444 (Sage, 2026-12-01) — randomized cohort 2, COHORT2_TITLE_OVERRIDES.
 * Pool: GSC 2026-11-01→11-28 single posts at position ≤20, ≥100 impressions,
 * CTR <4%, read through row 420 so the 0-click tail is included (this is how
 * /how-to-use-smapi-in-stardew-valley/ 0 clk / 345 impr was found); E429 and
 * E412 arms, the E311 hair guides (and the other hair articles short-hair,
 * two-tone, curly) and the E443 seasonal set excluded. 28 pages, 14 pairs by
 * impressions (ties by path), sha256('E444:' + first path) first byte even →
 * first treated. Arms: treated 41 clk / 2,083 impr, control 37 / 2,121.
 * GA4 Google+Bing landings 11-01→11-28: treated 767, control 1,194 (Bing
 * concentrates on two control pages, drama 350 and relationships 373 — read
 * sessions as difference-in-differences only). Ceiling ≈ +767/28d.
 * Read 2026-12-15 (GSC 12-02→12-15 vs 11-15→11-28, both arms): keep if the
 * treated CTR ratio beats control's by ≥20% relative with treated clicks not
 * below pre, else remove the cohort.
 */

export const E429_SALT = 'E429';
export const E444_SALT = 'E444';

export interface GuideTitleOverride {
  /** Substring the live `<title>` must contain for the override to apply. */
  from: string;
  /** Hand-written replacement. Never derived from the slug. */
  title: string;
}

/** E429 treated: `<title>` rewritten at the proxy, in pool (impression) order. */
export const GUIDE_TITLE_OVERRIDES: Readonly<Record<string, GuideTitleOverride>> = {
  '/sims-4-hello-kitty-cc/': {
    from: 'Best Sims 4 Hello Kitty CC',
    title: 'Sims 4 Hello Kitty CC: 27+ Adorable Finds to Download',
  },
  '/sims-4-wicked-whims-exception-error/': {
    from: 'Wicked Whims Exception Error',
    title: 'Wicked Whims Exception Error: How to Fix It in Sims 4 (2026)',
  },
  '/sims-4-hats-cc/': {
    from: 'Best Sims 4 Hats CC',
    title: 'Sims 4 Hats CC: 32+ Caps, Beanies and Fedoras to Download',
  },
  '/sims-4-heels-cc/': {
    from: 'Best Sims 4 Heels CC',
    title: 'Sims 4 Heels CC: 40+ Strappy, Stiletto and Platform Heels',
  },
  '/stardew-valley-quality-of-life-mods/': {
    from: 'Stardew Valley Quality of Life Mods',
    title: 'Best Stardew Valley Quality of Life Mods (2026): 10 Essentials',
  },
  '/sims-4-reshade/': {
    from: 'Sims 4 ReShade Presets',
    title: 'Sims 4 ReShade Presets: 21+ Best Picks for Stunning Graphics',
  },
  '/best-sims-4-wedding-cc/': {
    from: 'Sims 4 Wedding Dresses',
    title: 'Sims 4 Wedding CC: 56+ Best Wedding Dresses and More (2026)',
  },
  '/sims-4-jumpsuit-cc/': {
    from: 'Sims 4 Jumpsuit CC',
    title: 'Sims 4 Jumpsuit CC: 29+ Best One-Piece Outfits to Download',
  },
  '/sims-4-halloween-eyes-cc/': {
    from: 'Sims 4 Halloween Eyes CC',
    title: 'Sims 4 Halloween Eyes CC: 40+ Vampire, Demon and Alien Eyes',
  },
};

/** E429 control: served exactly as WordPress writes them while E429 runs. */
export const E429_CONTROL: readonly string[] = [
  '/best-minecraft-shaders-2026/',
  '/sims-4-jacket-cc/',
  '/sims-4-victorian-cc/',
  '/sims-4-school-uniforms-cc/',
  '/sims-4-gown-cc/',
  '/sims-4-female-suit-cc/',
  '/sims-4-hotel-lots/',
  '/sims-4-blanket-cc/',
  '/sims-4-funeral-mods/',
];

/**
 * The E429 pairs exactly as randomized, [higher-impression, lower-impression]
 * (GSC 2026-10-18→11-14). Lets the test recompute the assignment from the
 * salt instead of trusting the two lists above.
 */
export const E429_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['/sims-4-hello-kitty-cc/', '/best-minecraft-shaders-2026/'],
  ['/sims-4-wicked-whims-exception-error/', '/sims-4-jacket-cc/'],
  ['/sims-4-victorian-cc/', '/sims-4-hats-cc/'],
  ['/sims-4-school-uniforms-cc/', '/sims-4-heels-cc/'],
  ['/sims-4-gown-cc/', '/stardew-valley-quality-of-life-mods/'],
  ['/sims-4-reshade/', '/sims-4-female-suit-cc/'],
  ['/best-sims-4-wedding-cc/', '/sims-4-hotel-lots/'],
  ['/sims-4-jumpsuit-cc/', '/sims-4-blanket-cc/'],
  ['/sims-4-funeral-mods/', '/sims-4-halloween-eyes-cc/'],
];

/**
 * E443 seasonal set (not randomized; YoY read). Live titles curled
 * 2026-12-01; `from` is the head phrase each one carries today.
 */
export const SEASONAL_TITLE_OVERRIDES: Readonly<Record<string, GuideTitleOverride>> = {
  '/sims-4-christmas-cc/': {
    from: 'Best Sims 4 Christmas CC',
    title: 'Sims 4 Christmas CC: Best Trees, Decor, Outfits and Poses',
  },
  '/sims-4-christmas-tree-cc/': {
    from: 'Sims 4 Christmas Tree CC',
    title: 'Sims 4 Christmas Tree CC: Best Festive Trees to Download',
  },
  '/sims-4-christmas-clothes-cc/': {
    from: 'Sims 4 Christmas Clothes CC',
    title: 'Sims 4 Christmas Clothes CC: Best Sweaters, Dresses and Pajamas',
  },
  '/sims-4-winter-clothes-cc/': {
    from: 'Sims 4 Winter Clothes CC',
    title: 'Sims 4 Winter Clothes CC: Best Coats, Sweaters, Scarves and Boots',
  },
  '/sims-4-holiday-mods/': {
    from: 'Sims 4 Holiday Mods',
    title: 'Sims 4 Holiday Mods: Best Winterfest, Christmas and Seasonal Mods',
  },
  '/sims-4-christmas-cas-background/': {
    from: 'Sims 4 Christmas CAS Backgrounds',
    title: 'Sims 4 Christmas CAS Background CC: Best Festive Backgrounds',
  },
  '/sims-4-new-year-cc/': {
    from: 'Sims 4 New Year CC',
    title: "Sims 4 New Year's Eve CC: Best Party Outfits, Decor and Poses",
  },
  '/sims-4-winter-loading-screens/': {
    from: 'Sims 4 Winter Loading Screens',
    title: 'Sims 4 Winter Loading Screens: Best Cozy and Snowy Backgrounds',
  },
  '/sims-4-christmas-decor-cc/': {
    from: 'Sims 4 Christmas Decor',
    title: 'Sims 4 Christmas Decor CC: Best Wreaths, Lights and Clutter',
  },
  '/sims-4-christmas-poses/': {
    from: 'Sims 4 Christmas Poses',
    title: 'Sims 4 Christmas Poses: Best Festive Family and Couple Pose Packs',
  },
};

/** E444 treated, in pool (impression) order. Live titles curled 2026-12-01. */
export const COHORT2_TITLE_OVERRIDES: Readonly<Record<string, GuideTitleOverride>> = {
  '/how-to-use-smapi-in-stardew-valley/': {
    from: 'How to Use SMAPI in Stardew Valley',
    title: 'How to Install and Use SMAPI in Stardew Valley (Step by Step)',
  },
  '/how-to-edit-pre-existing-sims/': {
    from: 'How to Edit Pre-Existing Sims',
    title: 'How to Edit Pre-Existing Sims in Sims 4 (Cheats and Mods Guide)',
  },
  '/best-visual-stardew-valley-mods/': {
    from: 'Best Visual Stardew Valley Mods',
    title: 'Best Visual Stardew Valley Mods: 10 Graphics and Texture Upgrades',
  },
  '/sims-4-perfume-cc/': {
    from: 'Sims 4 Perfume CC',
    title: 'Sims 4 Perfume CC: 26+ Best Bottles, Vanity Clutter and Decor',
  },
  '/sims-4-male-accessories-cc/': {
    from: 'Sims 4 Male Accessories CC',
    title: 'Sims 4 Male Accessories CC: 32+ Best Finds for Your Male Sims',
  },
  '/minecraft-farming-mods/': {
    from: 'Minecraft Farming Mods',
    title: 'Best Minecraft Farming Mods: 20 Picks to Grow Bigger Farms (2026)',
  },
  '/sims-4-stockings-cc/': {
    from: 'Sims 4 Stockings CC',
    title: 'Sims 4 Stockings CC: 37+ Best Tights, Leggings and Socks',
  },
  '/sims-4-eyes-cc/': {
    from: 'Sims 4 Eyes CC',
    title: 'Sims 4 Eyes CC: 34+ Best Realistic Eyes to Download',
  },
  '/sims-4-chanel-cc/': {
    from: 'Sims 4 Chanel CC',
    title: 'Sims 4 Chanel CC: 26+ Best Clothes, Hair and Accessories',
  },
  '/sims-4-athletic-body-presets/': {
    from: 'Sims 4 Athletic Body Preset',
    title: 'Sims 4 Athletic Body Presets: Best Fit and Muscular Options',
  },
  '/sims-4-pottery-cc/': {
    from: 'Sims 4 Pottery CC',
    title: 'Sims 4 Pottery CC: Best Pottery Mods, Lots and Studio Decor',
  },
  '/sims-4-shower-cc/': {
    from: 'Sims 4 Shower CC',
    title: 'Sims 4 Shower CC: 28+ Best Showers for Your Bathroom Build',
  },
  '/sims-4-kids-clothing-cc/': {
    from: 'Sims 4 Kids Clothing CC',
    title: 'Sims 4 Kids Clothing CC: 36+ Best Dresses, Pants, Hats and Shoes',
  },
  '/sims-4-fireplace-cc/': {
    from: 'Sims 4 Fireplace CC',
    title: 'Sims 4 Fireplace CC: Best Cozy Fireplaces for Your Living Room',
  },
};

/** E444 control: served exactly as WordPress writes them while E444 runs. */
export const E444_CONTROL: readonly string[] = [
  '/sims-4-hospital-lots/',
  '/what-computer-can-i-play-sims-4-on/',
  '/how-to-add-a-sim-to-a-household-in-sims-4/',
  '/best-minecraft-mods-2026/',
  '/minecraft-animal-mods/',
  '/sims-4-drama-mods/',
  '/sims-4-male-suit-cc/',
  '/sims-4-choker-cc/',
  '/sims-4-restaurant/',
  '/how-to-edit-townies-in-sims-4/',
  '/sims-4-jeans-cc-female/',
  '/sims-4-skincare-cc/',
  '/sims-4-mods-for-realistic-relationships/',
  '/sims-4-gym-lots/',
];

/**
 * The E444 pairs exactly as randomized, [higher-impression, lower-impression]
 * (GSC 2026-11-01→11-28; ties by path).
 */
export const E444_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['/how-to-use-smapi-in-stardew-valley/', '/sims-4-hospital-lots/'],
  ['/what-computer-can-i-play-sims-4-on/', '/how-to-edit-pre-existing-sims/'],
  ['/how-to-add-a-sim-to-a-household-in-sims-4/', '/best-visual-stardew-valley-mods/'],
  ['/sims-4-perfume-cc/', '/best-minecraft-mods-2026/'],
  ['/sims-4-male-accessories-cc/', '/minecraft-animal-mods/'],
  ['/sims-4-drama-mods/', '/minecraft-farming-mods/'],
  ['/sims-4-stockings-cc/', '/sims-4-male-suit-cc/'],
  ['/sims-4-eyes-cc/', '/sims-4-choker-cc/'],
  ['/sims-4-chanel-cc/', '/sims-4-restaurant/'],
  ['/how-to-edit-townies-in-sims-4/', '/sims-4-athletic-body-presets/'],
  ['/sims-4-jeans-cc-female/', '/sims-4-pottery-cc/'],
  ['/sims-4-shower-cc/', '/sims-4-skincare-cc/'],
  ['/sims-4-mods-for-realistic-relationships/', '/sims-4-kids-clothing-cc/'],
  ['/sims-4-fireplace-cc/', '/sims-4-gym-lots/'],
];

/** Every active override, keyed by path. The three maps never share a key. */
export const ALL_TITLE_OVERRIDES: Readonly<Record<string, GuideTitleOverride>> = {
  ...GUIDE_TITLE_OVERRIDES,
  ...SEASONAL_TITLE_OVERRIDES,
  ...COHORT2_TITLE_OVERRIDES,
};

function escapeTitle(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const HEAD_TITLE_RE = /<title>([^<]*)<\/title>/;

/**
 * Replace the first `<title>` inside `<head>` when `pathname` has an override
 * and the live title still contains the override's `from`. Everything else —
 * og:title, meta description, body — is returned byte-for-byte. Edge-safe:
 * no node imports.
 */
export function applyGuideTitleOverride(pathname: string, html: string): string {
  const path = pathname.endsWith('/') ? pathname : `${pathname}/`;
  const override = ALL_TITLE_OVERRIDES[path];
  if (!override) return html;

  const headEnd = html.indexOf('</head>');
  if (headEnd === -1) return html;
  const head = html.substring(0, headEnd);
  const match = HEAD_TITLE_RE.exec(head);
  if (!match || !match[1].includes(override.from)) return html;

  const start = match.index;
  const end = start + match[0].length;
  return `${html.substring(0, start)}<title>${escapeTitle(override.title)}</title>${html.substring(end)}`;
}
