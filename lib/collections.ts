/**
 * Collection Pages Registry
 *
 * Defines the curated topic-based landing pages at
 * `/games/[game]/[topic]`. Each collection is a pre-filtered view
 * of the mod finder matching a Pinterest-friendly search intent,
 * with editorial intro, related collections, and a structured-data
 * ItemList for AI search surfaces.
 *
 * See tasks/prd-revenue-pivot/PRD-revenue-pivot.md for the full
 * strategic plan. These 10 collections are Initiative 1 of the
 * Revenue Pivot.
 *
 * Topic counts were verified against the prod DB on 2026-04-09 via
 * `scripts/phase0-gate0-facet-counts.ts`. Counts here are the
 * expected floor — actual queries may return more as the database
 * grows.
 */

import type { Prisma } from '@prisma/client';

/**
 * A facet query is a structured Prisma where-clause fragment that
 * will be merged into the base query (`gameVersion: 'Sims 4'` etc.)
 * by the collection page renderer.
 *
 * Using a structured object instead of raw Prisma WhereInput lets
 * us validate it statically and serialize it safely.
 */
export type CollectionFacetQuery = {
  /** Single contentType value (e.g., "hair") */
  contentType?: string;
  /** Multiple contentTypes OR'd together (e.g., ["tops", "bottoms"]) */
  contentTypeIn?: string[];
  /** Visual style (single) */
  visualStyle?: string;
  /** Themes that MUST all be present (AND) */
  themesAll?: string[];
  /** At least one of these themes must be present (OR via hasSome) */
  themesAny?: string[];
  /** At least one of these gender options */
  genderOptionsAny?: string[];
  /** At least one of these age groups */
  ageGroupsAny?: string[];
  /** At least one of these occult types (e.g., ["vampire"]) */
  occultTypesAny?: string[];
};

export type CollectionDefinition = {
  /** URL slug under /games/[game]/ */
  slug: string;
  /** Game this collection belongs to (matches gameVersion in DB) */
  game: string;
  /** Game slug for URL building (matches lib/gameRoutes.ts GAME_SLUGS key) */
  gameSlug: string;
  /** Short title for nav, cards, breadcrumbs */
  title: string;
  /** H1 on the collection page */
  heading: string;
  /** <title> tag / OG title */
  metaTitle: string;
  /** <meta description> */
  metaDescription: string;
  /** One-line tagline shown under the heading */
  tagline: string;
  /**
   * Editorial intro — 200-400 words. Phase 1 ships with a
   * placeholder; Phase 2 replaces with humanizer-generated copy
   * voice-matched to the blog.
   */
  intro: string;
  /** Facet query that filters the mod DB to this topic */
  filter: CollectionFacetQuery;
  /** Expected floor mod count from Phase 0 Gate 0 audit */
  expectedCount: number;
  /**
   * Slugs of related collections for internal linking — exactly three, and
   * this is a *graph*, not a per-page list. `related` is the only topical
   * link between collection pages (the homepage block, the `/games/[game]/`
   * hub and the `/mods/[id]` breadcrumbs link to all of them equally), and
   * until 2026-09-19 it was only ever maintained outbound: `female-clothes`
   * had collected 12 of the 63 edges while `body-presets`, `witch-cc`,
   * `loading-screens` and `jewelry-cc` had **zero** inbound links.
   *
   * When you add a collection or edit this array, add the new page to the
   * `related` of a topically adjacent collection too.
   * `__tests__/unit/collection-link-graph.test.ts` enforces the inbound side
   * (min 2, max 8, no tail hanging off an under-linked source).
   */
  related: string[];
  /**
   * Optional cross-link to the legacy blog article covering the same
   * topic. Part of the legacy-vs-collection differentiation strategy
   * (2026-07-03): the blog article keeps the editorial "best X" list
   * intent, the collection page targets browse/filter intent, and the
   * two cross-link instead of competing. Relative path (same domain —
   * legacy pages are WordPress proxied at the apex by middleware.ts).
   */
  blogUrl?: string;
  /**
   * Further editorial guides this hub should link (E203, 2026-10-14).
   *
   * Why a second field and not a longer `blogUrl`: `blogUrl` is the one
   * differentiated twin of this hub (same head term, editorial vs browse
   * intent, reciprocal link). `guides` are adjacent articles that have no
   * hub of their own and need an inbound link from a page Google already
   * ranks for the neighbouring query. The first use is the blog.* → apex
   * host split: `/sims-4-hospital-lots/` earned 111 clicks/28d on
   * blog.musthavemods.com (pos 7.6), the apex twin it now 301s to had
   * 2 referring URLs and sat at pos 9–26, and that one URL was 40% of
   * the −80 click WoW Google drop (GSC 10-05→10-11 vs 09-28→10-04).
   * Relative apex path with a trailing slash, same as `blogUrl`; never a
   * path that 301s (see canonical-trailing-slash.test.ts) and never a
   * `/games/` collection — those go in `related`.
   */
  guides?: ReadonlyArray<{ href: string; label: string }>;
  /**
   * Parent hub over every other collection in the game (E182, `cc`).
   *
   * A hub page renders a "browse by category" link to every non-hub
   * collection above its grid, and it is deliberately **not** a mod-level
   * membership: `getCollectionsForMod()` skips it, so no `/mods/[id]`
   * breadcrumb, "Also in" row or BreadcrumbList changes because a hub
   * exists. (Its union matches ~13.6K mods; as a membership it would have
   * added an "Also in" row to the sticky header of ~10K mod pages.)
   */
  hub?: boolean;
};

/**
 * Sims 4 collection topics. Finalized 2026-04-09 after Phase 0
 * Gate 0 audit. Three topics swapped from the original list:
 *   - Trait mods → Holidays/Seasonal (trait facet empty in prod)
 *   - Urban tattoos → Tattoos (streetwear theme too thin)
 *   - Woohoo mods → Poses (ad policy risk + thin pool)
 */
export const SIMS4_COLLECTIONS: CollectionDefinition[] = [
  {
    slug: 'pregnancy-mods',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Pregnancy Mods',
    heading: 'Sims 4 Pregnancy Mods & CC',
    metaTitle: 'Sims 4 Pregnancy Mod Finder — Browse 100+ Maternity CC | MustHaveMods',
    metaDescription:
      'Browse every Sims 4 pregnancy mod and maternity CC find in one place. Filter belly overlays, maternity clothes, and gameplay tweaks, sorted by downloads.',
    tagline: 'Maternity clothes, gameplay tweaks, and realistic belly CC',
    intro:
      'Vanilla Sims 4 pregnancy is fine for five minutes. After that you notice the morning-sickness animation loops twice and the belly overlay is basically a beach ball. If you want your pregnancy storylines to actually feel like something — morning sickness that changes how your sim moves, a maternity wardrobe that doesn\'t cap out at three recolored tees, or a belly mesh that grows in more than two stages — you need mods.\n\nThis collection pulls together the pregnancy and maternity CC we keep coming back to. Gameplay tweaks like Lumpinou\'s RPO expansion and MC Command Center get most of the attention, but the maternity wardrobe picks are where the collection really earns its place. Belly overlays from creators like NoirSims and Elza rework what pregnancy actually looks like on a sim, and the maternity dresses pull from MM and alpha creators so you can stay in whatever art style you already build around.\n\nEverything here is filtered to Sims 4 only, checked for a working download link, and skipped if it\'s flagged NSFW. Sort by downloads if you want the mods everyone already trusts, or scroll for the smaller finds that the big listicles miss.',
    filter: {
      // Pregnancy facet doesn't exist yet — Phase 1a adds it and
      // backfills the ~115 keyword-matching mods. Until then this
      // uses a temporary title/description keyword filter that the
      // server component handles explicitly (see buildWhereClause).
      // The "pregnancy" magic value below is intercepted there.
      contentType: '__pregnancy_keyword__',
    },
    expectedCount: 115,
    // skin-details -> kids-cc (2026-09-21): pregnancy is the one topic whose
    // visitors reliably need the *next* thing, and skin-details was the most
    // linked page in the graph at 7 inbound.
    // 2026-11-13 (E404): 'poses' → 'nursery-cc' (poses keeps vampire-cc and
    // gallery-poses; a pregnancy save's next build is the nursery).
    // 2026-11-15 (E418): 'kids-cc' → 'gameplay-mods' (the gameplay hub this
    // page's gameplay visitors had no route to; kids-cc keeps its other sources).
    related: ['body-presets', 'nursery-cc', 'gameplay-mods'],
    // Consolidated 2026-07-03 (legacy article 301'd here), un-redirected
    // 2026-09: Google refused this page as the canonical and indexed the
    // blog-subdomain copy of the article instead (pos 10.95, 93 clicks
    // per 28d) while this page sat at pos 33 with 2 clicks. Same call as
    // body-presets — DIFFERENTIATED pair, reciprocal link below.
    blogUrl: '/sims-4-pregnancy-mods/',
    // E203 (2026-10-14): the hospital-lots guide is where pregnancy
    // visitors go to give birth (Pandasama's hospital lot + childbirth
    // mod are its top queries). See the `guides` doc on the type.
    // E376 (Pip, 2026-11-09): the ten WordPress guides that lost the most
    // organic search landings (GA4, all engines) with no inbound link from
    // any Next.js page: 10-11→10-24 3,231 → 10-25→11-07 2,811 (−13.0%)
    // while site organic went 41,898 → 41,575 (−0.8%). The life-sim gameplay
    // guides sit here, the only gameplay hub. Test: collection-guides.test.ts.
    guides: [
      { href: '/sims-4-hospital-lots/', label: 'Sims 4 hospital lots and builds' },
      { href: '/sims-4-health-mods/', label: 'Sims 4 health and illness mods' },
      { href: '/sims-4-romance-mods/', label: 'Sims 4 romance and dating mods' },
      { href: '/sims-4-drama-mods/', label: 'Sims 4 drama and storytelling mods' },
      { href: '/sims-4-career-mods/', label: 'Sims 4 career mods' },
    ],
  },
  {
    slug: 'holidays-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Holidays & Seasonal CC',
    heading: 'Sims 4 Holiday & Seasonal CC',
    metaTitle: 'Sims 4 Holiday CC Finder — Browse 500+ Seasonal Mods | MustHaveMods',
    metaDescription:
      'Browse every Sims 4 holiday and seasonal CC find in one filterable grid — Christmas, Halloween, Valentine\'s, and Easter decor, clothes, and gameplay sorted by downloads.',
    tagline: 'Christmas, Halloween, Easter, and every season in between',
    intro:
      'Seasons expansion gave us weather. It did not give us holiday CC. If you want a sim house that actually looks like December — garland on the banister, a tree with presents that aren\'t recolored vanilla meshes, a dining table that reads "Thanksgiving" instead of "generic spread" — you need community CC.\n\nThis collection holds 500-odd mods, and every one names its holiday in its own title — Christmas decor, Halloween costumes and yard setups, Valentine\'s clutter, Thanksgiving tables, New Year\'s Eve outfits and the Winterfest pieces people forget exist. A plain winter coat or an autumn sweater lives in its own category, not here. Creators like Syboubou, Felixandre, and HarrieCC come up a lot here, but the strength of the Sims holiday scene is really the volume of smaller builders shipping one good pumpkin set or one good Thanksgiving table a year.\n\nUse it as a seasonal swap — archive half of it in the spring, swap back in October. The grid is sorted by downloads first, so the evergreen picks rise to the top, and seasonal one-offs live further down for the specific occasion you\'re building for.',
    filter: {
      // 'holidays' is a real contentType in the prod DB even though it's not
      // in seed-facet-definitions.ts. E154 (2026-10-01): 923 rows, only 491
      // titles named a holiday ("Mary Dress", "Sony Wall Mounted TV" were
      // cards #2-#3). Kept only where the title names one
      // (lib/holidaysContentTypeRules.ts; ingest guard in contentTypeDetector);
      // 420 re-decided by title or NULL → 503.
      contentType: 'holidays',
    },
    expectedCount: 503,
    // 'furniture' was a dangling slug until 2026-09-07 (the real slug is
    // 'furniture-cc'); the renderer silently dropped it.
    // E307 (2026-10-31): 'witch-cc' → 'christmas-cc' (the seasonal child page);
    // witch-cc keeps 2 inbound (cottagecore-cc, halloween-cc).
    related: ['clutter', 'halloween-cc', 'christmas-cc'],
    blogUrl: '/sims-4-holiday-mods/',
    // E375 (Pip, 2026-11-09): seasonal WordPress guides with no inbound link
    // from any Next.js page, linked from the hub Google/Bing already rank for
    // the neighbouring query, two weeks ahead of the Thanksgiving→Christmas
    // peak. Treated set: 13 guides, organic search landings (GA4) 10-25→11-07
    // = 191 (site organic 41,575); same window last year 183, and 282 in
    // 11-10→11-23 last year. Test: collection-guides.test.ts (E375 block).
    guides: [
      { href: '/sims-4-thanksgiving-cc/', label: 'Sims 4 Thanksgiving CC and decor' },
      { href: '/sims-4-holiday-ideas/', label: 'Sims 4 holiday ideas for your sims' },
      { href: '/sims-4-holiday-traditions/', label: 'Sims 4 holiday traditions guide' },
      // E441 (Pip, 2026-12-01): the New Year guide was the one December
      // seasonal article with no Next.js inbound link and no E433 hub box.
      // GA4 landings: Dec 2025 organic 14 / direct 4; 2026-11-01→28 organic
      // 15, social 235 (the writer's pins carry it). Peaks the week after
      // Christmas; the link gives Bing a crawl path before then.
      { href: '/sims-4-new-year-cc/', label: "Sims 4 New Year's Eve CC" },
    ],
  },
  {
    slug: 'clutter',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Clutter & CC Finds',
    heading: 'Sims 4 Clutter CC',
    metaTitle: 'Sims 4 Clutter CC Finder — Browse 140+ Finds | MustHaveMods',
    metaDescription:
      'Browse Sims 4 clutter CC in one filterable grid — books, trinkets, kitchen bits, and shelf essentials sorted by downloads, with verified links only.',
    tagline: 'Books, trinkets, and the tiny details that make a build',
    intro:
      'Clutter is what separates a finished build from a staged one. A shelf without stacked books looks empty. A kitchen counter without coffee mugs, a half-eaten bagel, and the one random takeout menu looks like a showroom. Vanilla Sims 4 gives you maybe a dozen usable clutter meshes. The community has made thousands.\n\nWe lean heavily on the usual build suspects here — Felixandre, Pierisim, HeyHarrie, and Severinka\'s sets pop up repeatedly because their clutter reads at the size Sims 4 cameras actually see. But the finds further down the grid are where it gets interesting: single-set releases from creators who built one perfect witch altar or one perfect apothecary shelf and then disappeared for a year.\n\nFilter by theme on the main mod finder if you want clutter that matches the room you\'re already building. Everything in this collection is live-link checked and cleared of the NSFW flag, so you can grab anything from the grid without vetting the link.',
    filter: { contentType: 'clutter' },
    expectedCount: 148,
    // 'furniture' and 'decor' were dangling slugs until 2026-09-07 — the
    // renderer silently drops related entries that don't resolve, so this
    // page rendered exactly one related collection instead of three.
    // 2026-09-25: 'furniture-cc' → 'kitchen-cc' — kitchen clutter is the
    // second-largest slice of the kitchen grid (furniture-cc keeps 5 inbound:
    // decor-cc, cottagecore-cc, kids-cc, bedroom-cc, kitchen-cc).
    related: ['kitchen-cc', 'holidays-cc', 'decor-cc'],
    blogUrl: '/sims-4-clutter/',
  },
  {
    slug: 'decor-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Decor CC',
    heading: 'Sims 4 Decor CC',
    metaTitle: 'Sims 4 Decor CC Finder — Browse 700+ Finds | MustHaveMods',
    metaDescription:
      'Browse 700+ Sims 4 decor CC finds in one filterable grid — wall art, posters, plants, rugs, and full room decor sets sorted by downloads, links checked.',
    tagline: 'Wall art, posters, plants, and rugs that finish a room',
    intro:
      'There is a specific moment in every Sims 4 build where the walls are up, the furniture is placed, and the room still looks like a showroom nobody has ever walked through. Decor is what fixes it. Not the sofa — the thing above the sofa. The rug under it. The plant in the corner that stops the room reading as a rectangle with objects in it.\n\nBase-game decor is the weakest catalog in Build mode by a distance. There are maybe a dozen paintings worth using, four plants, and rugs that all look like the same rug rotated. This collection pulls together over 700 decor finds across the four categories that actually change how a room reads: wall art and posters (including override sets that replace EA\'s paintings wholesale), plants — the potted, hanging, and oversized-monstera variety that builders lean on constantly — rugs, and general room decor sets that ship as a themed bundle.\n\nThe strongest picks here tend to be the full sets rather than single objects, because decor works by density: one poster looks like a mistake, six posters look like a person lives there. Room-decor bundles from the aesthetic-CC end of the community show up near the top of the grid for exactly that reason, alongside the mural and canvas sets that give kids\' rooms and studios something other than the default landscape print.\n\nDecor sits between the clutter and furniture collections and works best stacked with both — clutter for the small surface details, furniture for the anchor pieces, decor for the walls and floors that tie them together. Everything in the grid is Sims 4 only, link-checked, and filtered to SFW. Sort by downloads for the sets everyone already uses, or scroll for the smaller single-set finds the big roundups never get to.',
    filter: {
      // decor (600) + plants (62) + rugs (39) + wall-art (30) = 731 SFW
      // Sims 4 mods, verified against prod 2026-09-07. 'lighting' and
      // 'curtains' were deliberately left out: both facets are badly
      // mis-tagged (the top 'lighting' rows include a GShade preset, a
      // skin overlay and a police car), so including them would put
      // obvious junk at the top of the grid.
      contentTypeIn: ['decor', 'plants', 'rugs', 'wall-art'],
    },
    expectedCount: 731,
    // 2026-09-26: 'holidays-cc' → 'bathroom-cc' so the new page has an
    // anchored inbound source (holidays-cc keeps 2 inbound: clutter,
    // halloween-cc).
    related: ['clutter', 'furniture-cc', 'bathroom-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial
    // "best decor CC" intent, this page owns browse/filter intent.
    // Verified live and not redirected on 2026-09-07.
    blogUrl: '/sims-4-decor-cc/',
  },
  {
    slug: 'hair-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Hair CC',
    // Sage, 2026-11-01 (E311, Tier 0 — head-term retitle in the E210
    // skin-details pattern). GSC 10-02→10-29: 414 impressions / 4 clicks /
    // position 37.7 on this hub, and every query is the bare family —
    // "sims 4 cc hair" 14, "sims 4 hair cc" 10, "sims 4 hair mods" 9,
    // "mods sims 4 hair" 6, "sims 4 hair mod" 5, "custom content hair /
    // hairstyles" 8 — at positions 35–53. Neither "hair mods", "hairstyles"
    // nor "custom content" appeared in the title or H1. The facet supports
    // the count: 2,099 SFW Sims 4 hair rows on 2026-11-01, 1,859 (88.6%)
    // title-supported. Only 16 titles say "maxis match" and 1 says "alpha",
    // so those words stay in the tagline and never become a count claim.
    heading: 'Sims 4 Hair CC & Hair Mods',
    metaTitle: 'Sims 4 Hair CC — 2,000+ Hairstyles, Hair Mods & Custom Content | MustHaveMods',
    metaDescription:
      'Browse 2,000+ Sims 4 hair CC and hair mods in one filterable finder — alpha, maxis match, curly, braids, buns, short cuts and male hairstyles, sorted by downloads.',
    tagline: 'Alpha, maxis match, and every style in between',
    intro:
      'Hair is where most Sims 4 CC journeys start, and for good reason — the base game has maybe six hairstyles you can look at without flinching. Everything else gets a recolor pass and that\'s the wardrobe.\n\nThe 2,000+ hair CC picks in this collection split roughly in half between alpha (Simpliciaty, Anto, Stealthic territory — shiny, high-detail, the aesthetic most gameplay YouTubers use) and maxis match (Sentate, SimStrouds, Aharris00britney — matches EA\'s art style without sticking out). We also pulled in the curly and textured hair creators worth knowing by name — NaevysSims and Ebonix come up constantly because they\'re some of the few people shipping hair that actually looks like Black hair instead of a texture slapped on a straight mesh.\n\nSort by downloads for the known quantities and scroll for the less-obvious picks. Every hair in the collection is Sims 4 specifically — no cross-game mixups — and the grid is filtered to verified, SFW mods only.',
    filter: { contentType: 'hair' },
    expectedCount: 2099, // prod count 2026-11-01 (was 1780)
    // skin-details -> kids-cc (2026-09-21): hair is the biggest category
    // inside the kids grid (164 of 686), so this is the strongest topical
    // edge available, and skin-details keeps 5 inbound without it.
    // Sage, 2026-11-07 (E369: female-clothes -> facial-hair-cc; the old target keeps enough inbound).
    related: ['kids-cc', 'facial-hair-cc', 'male-clothes'],
    blogUrl: '/sims-4-hairstyles-cc/',
    // E311 (2026-11-01): the hair articles that already rank for this
    // family, GSC 10-02→10-29 clicks / impressions / position:
    // /sims-4-male-long-hair-cc/ 27 / 552 / 6.6, /sims-4-short-hair-cc/
    // 7 / 194 / 11.6, /sims-4-black-hair/ 5 / 124 / 24.7 (34 AI landings in
    // 28d), /afro-hair-sims-4/ 4 / 27 / 20.0, /sims-4-cc-curly-hair/
    // 1 / 67 / 14.3, /best-sims-4-hair-cc/ 0 / 63 / 21.9 (pos 5–10 on the
    // head terms). All six live 200, self-canonical on the apex. Only two
    // of them (hairstyles-cc, hair-mods) link back to this hub from the
    // functions.php crosslink map; the other six are a Tier 2 package.
    guides: [
      { href: '/best-sims-4-hair-cc/', label: 'Best Sims 4 hair CC right now' },
      { href: '/sims-4-male-long-hair-cc/', label: 'Sims 4 male long hair CC' },
      { href: '/sims-4-short-hair-cc/', label: 'Sims 4 short hair CC' },
      { href: '/sims-4-cc-curly-hair/', label: 'Sims 4 curly hair CC' },
      { href: '/sims-4-black-hair/', label: 'Sims 4 Black hair CC' },
      { href: '/afro-hair-sims-4/', label: 'Sims 4 afro hair CC' },
      // E376 (Pip, 2026-11-09): organic-losing guide with no Next.js inbound link; see the pregnancy-mods comment.
      { href: '/sims-4-urban-hair-cc/', label: 'Sims 4 urban hair CC' },
    ],
  },
  {
    // Sage, 2026-11-07 (E369, Tier 0 — registry entry in the existing
    // pattern). `beard` and `facial-hair` (87 SFW rows) were in no collection
    // except the `cc` hub, which is not a membership, so every one of these
    // mod pages had no collection breadcrumb at all. Placement is free:
    // neither type appears in any other entry's filter.
    //
    // Demand: GA4 2026-10-23 → 11-05 landing sessions on the facial-hair
    // articles: /sims-4-facial-hair-cc/ 60 search + 72 social,
    // /sims-4-male-urban-facial-hair/ 13 search + 135 social. No catalog page
    // currently answers browse intent for beards.
    //
    // Eligibility: all 92 rows read by hand on 11-07; 5 off-type (a skin
    // pack, two Sim downloads, a commercial lot, a full-body outfit) were
    // pinned and applied (hand-audited-content-types.ts § E369, ledger
    // 10d4444d), so 87 rows, 0 adult titles. Inbound: male-clothes and
    // hair-cc (both repointed from female-clothes, which keeps 4).
    slug: 'facial-hair-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Beards & Facial Hair',
    heading: 'Sims 4 Beards & Facial Hair CC',
    metaTitle: 'Sims 4 Beard & Facial Hair CC — Browse 85+ Beards, Goatees & Stubble | MustHaveMods',
    metaDescription:
      'Browse 85+ Sims 4 beard and facial hair CC in one grid: full beards, goatees, stubble, moustaches, curly and braided beards, and beard-and-hair sets, sorted by downloads.',
    tagline: 'Full beards, goatees, stubble and moustaches',
    intro:
      'Facial hair is the part of a male Sim the base game does least with. There are a few beards, a couple of goatees and some stubble, all in the same handful of textures, and they sit on the face like a sticker. Beard CC is how people get a beard that looks grown rather than painted on: thicker meshes, real texture, and shapes the game never shipped.\n\nThis page is only beards and facial hair, 87 of them sorted by downloads. A skin pack, two full Sim downloads, a lot and an outfit used to sit in this facet, and we moved them out, so every card here is something you add in the facial hair slot. The shelf runs from short stubble and heavy stubble to goatees, full beards, long wizard and Viking beards, a Santa beard and a single moustache, plus curly beards and sets that pair a beard with braided locs, twists or cornrows.\n\nIgorStory and MagicHand made nearly a fifth of the page between them, with Seleng, David Mtv2, Veiga Sims and LEXEL S next.\n\nTwo practical notes. Check each creator\'s page for style before you download, because a high-detail alpha beard can look out of place on a smooth maxis match skin. And if a beard looks wrong in the CAS preview, try its other swatches before giving up on it, since colour is usually the problem.\n\nEverything in this grid is Sims 4 only and filtered to SFW. Sort by downloads for the beards everyone already uses, or scroll for the one-off sets the big roundups miss.',
    filter: { contentTypeIn: ['beard', 'facial-hair'] },
    expectedCount: 87,
    // Sage, 2026-11-09 (E377): 'skin-details' → 'eyebrows-cc' (male brows
    // sit next to beards in CAS, and skin-details keeps its other inbound edges).
    related: ['hair-cc', 'male-clothes', 'eyebrows-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // facial hair" intent; this page owns browse intent.
    // /sims-4-facial-hair-cc/ is live (HTTP 200, verified 2026-11-07) and is
    // not in vercel.json.
    blogUrl: '/sims-4-facial-hair-cc/',
    guides: [
      { href: '/sims-4-male-urban-facial-hair/', label: 'Sims 4 male urban facial hair' },
    ],
  },
  {
    slug: 'tattoos',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Tattoos',
    heading: 'Sims 4 Tattoo CC',
    metaTitle: 'Sims 4 Tattoo CC Finder — Browse 100+ Designs | MustHaveMods',
    metaDescription:
      'Browse Sims 4 tattoo CC in one filterable grid — sleeves, back pieces, small minimal ink, and full body coverage sorted by downloads.',
    tagline: 'Sleeves, back pieces, small ink, and full coverage',
    intro:
      'Sims 4 ships with a handful of tattoos that haven\'t been updated since 2014. They look it. If you want ink that actually reads as a real design at CAS distance — a fine-line flower on the collarbone, a sleeve that wraps properly, a single small piece that doesn\'t pixelate when you zoom in — you need community tattoo CC.\n\nThis collection is smaller than the hair or clothing grids (about a hundred mods) because tattoo CC is a narrower niche, but it\'s one of the categories where the drop in quality between vanilla and community content is most obvious. Creators like Pralinesims, Sims3Melancholic, and remussirion have basically carried the scene for years.\n\nYou\'ll find sleeves, back pieces, small minimalist ink, and a handful of full-body sets. If you build story-heavy sims, tattoos are one of the cheapest character-building details you can add — a single well-chosen piece communicates more about a sim than half the traits panel.',
    filter: { contentType: 'tattoos' },
    expectedCount: 107,
    // 2026-11-01 (E316): 'female-clothes' → 'piercings-cc' (female-clothes
    // is the most-linked page in the graph; tattoos and piercings share a
    // reader).
    related: ['skin-details', 'jewelry-cc', 'piercings-cc'],
    blogUrl: '/sims-4-tattoos/',
  },
  {
    slug: 'skin-details',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Skin Details',
    heading: 'Sims 4 Skin CC & Skin Overlays',
    // Head-term title: the legacy article /sims-4-cc-skin-details/
    // 301s here (2026-07-03), so this page owns the query.
    //
    // E210 (Sage, 2026-10-15): retitled from "Sims 4 Skin Details CC —
    // 270+ Overlays & Freckles". GSC 09-15→10-12 put this page at pos 25.1
    // on 723 impressions / 26 clicks, and most of those impressions are the
    // generic skin family ("sims 4 skins" 13, "sims 4 skin" 10, skinblend
    // 13, "sims 4 skin cc" 7, skintones ~10) and the bare "skin overlay"
    // family (~45, one of the 7 competitor-gap terms) — neither phrase was
    // in the title or H1. The facet supports the claim by title alone:
    // 295/348 rows (84.8%) name skin/overlay/freckle/etc., 70 say
    // "overlay", 26 say skintone/skinblend (prod 2026-10-15). "270+" was
    // stale (348 live). `title` (nav/crumb label) deliberately unchanged.
    metaTitle: 'Sims 4 Skin CC — 340+ Skin Overlays, Skintones & Details | MustHaveMods',
    metaDescription:
      'Browse 340+ Sims 4 skin overlays, skintones, freckles, moles and body blush CC in one filterable grid — sorted by downloads, link-checked, no dead pages.',
    tagline: 'Overlays, freckles, moles, and body blush for realism',
    intro:
      'Skin details are the CAS layer most people skip and then wonder why their sims look slightly uncanny. Vanilla skin is flat. No freckles, no moles, no cheek blush that actually sits on the face, no body hair that looks like anything other than a shadow. Community skin overlays fix all of this with a few CAS clicks.\n\nWe\'ve pulled together nearly 350 skin picks: full skin overlays and skintones that replace the base texture, freckle maps, mole placement sets, nose bridge details, cheek blushes, body hair, pregnancy stretch marks, and the specialty stuff like aging details and sunspots. Pralinesims and Obscurus-Sims turn up a lot here because they\'ve been shipping realistic skin overlays for years, but there\'s a long tail of smaller skin creators doing great work on specific features.\n\nMost of these stack — you can layer a skin overlay, freckles, a blush, and a nose detail all on one sim. The trick is stopping before you over-CAS them into looking like a different art style than the hair and clothes you\'re using.',
    filter: { contentType: 'skin' },
    // 387 on prod 2026-10-16 (Sims 4, SFW), after E214 (+40 skins) and E221
    // (+2 scars). It read 276 while E210's copy already said "340+"; the
    // copy-vs-count test in collection-copy-counts.test.ts now catches that.
    expectedCount: 387,
    // 2026-10-18 (E231): 'hair-cc' → 'eyes-cc' so the new eyes/brows/lashes
    // hub has an anchored inbound source (hair-cc keeps 4 inbound).
    related: ['eyes-cc', 'tattoos', 'body-presets'],
    // NOT /sims-4-cc-skin-details/ — that article 301s here. The
    // skin-overlay article is the still-live editorial companion.
    blogUrl: '/sims-4-skin-overlay/',
    // E376 (Pip, 2026-11-09): organic-losing guide with no Next.js inbound link; see the pregnancy-mods comment.
    guides: [{ href: '/sims-4-skin-details/', label: 'More Sims 4 skin details: freckles, moles and blush' }],
  },
  {
    // Deliberately placed BEFORE male-clothes / female-clothes. Both of
    // those are composite `contentTypeIn` filters that already include
    // `shoes`, and `filterSpecificity()` scores all three the same, so
    // registry order decides which collection a shoe mod gets as its
    // primary breadcrumb. "Shoes CC" is the more accurate crumb for a
    // pair of boots than "Female Clothes CC", and it gives the new page
    // ~633 inbound internal links from mod detail pages on day one.
    slug: 'shoes-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Shoes CC',
    heading: 'Sims 4 Shoes CC',
    // Sage, 2026-11-05 (E339, Tier 0 — query-word retitle; browse intent
    // kept, the legacy /sims-4-shoes-cc/ twin is live). GSC 10-06→11-02:
    // 238 impr / 5 clk / pos 22.1. The largest named family on the page is
    // Jordans — "sims 4 jordan shoes" 3 / pos 24.3, "jordans shoes cc" 2 /
    // 25, "jordan", "jordan shoes cc", "jordans cc" = 8 impr at pos 24–33,
    // 0 clicks — and sneakers lead the query mix ("sims 4 sneakers cc" 3 /
    // 19, "sims 4 sneakers" 1 / 10), while the old title led with heels.
    // The grid supports the order: of the top 48 by downloads (673 SFW
    // rows, prod 2026-11-05) 4 are Jordans (#3 Retro Jordans Shoes CC, #6,
    // #12, #44) and the top 8 hold 5 sneakers (ASICS, Nike AF1, Dunks).
    // Off-type in that 48, handed to Rowan: #9 cmim8zmls019moxy8t9vqudcj
    // "Shorty French Pedi" (nails), #24 cmijp0gzp00tpoxc8iab4hkwx "Luxury
    // Custom Closet" (furniture), #30 cmim8zak9016zoxy8zigyk4eq "'Jordan'
    // Curly Curls" (hair). Baseline search+AI landings 14d (10-22→11-04):
    // 21 (bing 9 · chatgpt 6 · google 4 · yahoo 2).
    metaTitle: 'Sims 4 Shoes CC Finder — 600+ Sneakers, Jordans, Heels & Boots | MustHaveMods',
    metaDescription:
      'Browse 600+ Sims 4 shoes CC in one filterable grid — sneakers, Jordans, Nike and New Balance, heels, boots and sandals, sorted by downloads, links checked.',
    tagline: 'Heels, sneakers, boots, and sandals for every sim',
    intro:
      'Shoes are the last thing you pick in CAS and the first thing that ruins an outfit. Base-game Sims 4 footwear is a short list of chunky sandals, two pairs of sneakers that look like the same sneaker, and heels with a mesh that clips through half the community pants CC people actually wear. Once you have a wardrobe built out of downloaded tops and bottoms, EA shoes stop matching anything.\n\nThis collection is every pair of Sims 4 shoes CC in our catalog in one filterable grid — 633 finds as of today. The split is roughly 137 boots, 71 heels, 66 sneakers, and 47 sandals, plus slides, loafers, slippers, and a surprisingly deep bench of toddler and child shoes (86 pairs tagged for kids, which is more than the base game gives you across every age).\n\nThe creators who show up most are the ones who have basically specialised in footwear: Madlen, whose heels and boots are the reason half the Sims fashion screenshots on Tumblr look the way they do, Mermalade for sneakers and everyday shoes, Arltos, Jius-sims, LVNDRCC, and Dissia. Streetwear sneakers — Jordans, Air Force 1s, Converse Run Star Hikes, ASICS Gel-1130s — are their own micro-scene here and consistently sit near the top of the download counts.\n\nA practical note: shoes are the CC category most likely to clip. Alpha-style heels rarely sit right on a maxis-match body preset, and platform boots and wide-leg pants argue with each other constantly. Use the main finder\'s visual-style filter to stay inside one art style, and check the creator\'s notes for a required slider or HQ mod before you install a set.\n\nEverything in this grid is Sims 4 only, checked for a working download link, and filtered to SFW. Sort by downloads for the pairs everyone already has installed, or scroll for the single-set releases the big roundups never reach.',
    filter: {
      // 633 SFW Sims 4 mods on the `shoes` facet, verified against prod
      // 2026-09-13. Spot-checked: the top 15 by downloads and a 15-row
      // sample from the middle of the grid are all genuinely footwear —
      // unlike `hats` / `glasses` / `accessories`, which are badly
      // mis-tagged (top `hats` rows include a Coach bag, two hairstyles
      // and a kitchen set) and are deliberately not paged yet.
      contentType: 'shoes',
    },
    expectedCount: 633,
    // 2026-11-06 (E362): 'hair-cc' → 'heels-cc' (hair-cc keeps y2k-cc, eyes-cc, cc).
    related: ['y2k-cc', 'male-clothes', 'heels-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial
    // "best shoes CC" intent, this page owns browse/filter intent.
    // /sims-4-shoes-cc/ is live and does not 301 (verified 2026-09-13);
    // it holds 445 impressions / 1 click at position 37.7 over the 28d
    // to 2026-09-10, so it is not a page this collection can cannibalise.
    blogUrl: '/sims-4-shoes-cc/',
  },
  {
    slug: 'male-clothes',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Male Clothes CC',
    // Head-term title: the legacy article /sims-4-male-clothes-cc/
    // 301s here (2026-07-03), so this page owns the query.
    //
    // Sage, 2026-11-05 (E338, Tier 0 — head-term retitle, E330 pattern).
    // GSC 10-06→11-02: 525 impr / 27 clk / pos 19.2. The words people type
    // that no on-page field said: "pack(s)" — "sims 4 male clothes pack"
    // 11 impr / 2 clk / pos 10, "sims 4 cc male clothes pack" 5 / 1 / 8.2,
    // "male cc packs" 1 / pos 10 (3 of the page's 13 visible clicks) — and
    // "male cc" / "men" — "sims 4 male cc" 13 / pos 30.2, "sims 4 cc men"
    // 5 / 26.6, "men clothes", "mens cc". The grid supports both: 410 SFW
    // rows (prod 2026-11-05), and the top 48 by downloads carry 9 sets /
    // packs / collections (Men's Winter Clothing Collection #4, KK Basic
    // Set 32 #6, Sims 4 CC Clothes Pack Collab #9 …). Two hairstyles sit
    // in that 48 tagged full-body (#7 cmikkd71t008box33oh47jz1b "Mario
    // Hairstyle", #15 cmikkcp86007yox33xrpjf379 "Barrel Twists") — handed
    // to Rowan, not retagged here. Baseline search+AI landings 14d
    // (10-22→11-04): 134 (bing 60 · chatgpt 51 · google 15 · yahoo 7 ·
    // gemini 1). Rejected the same day: vampire-cc "CC & Mods" — the
    // "vampire mod(s)" family is ~20 impr at pos 11–73, but 1 of the top 20
    // grid rows is a gameplay mod, so the word would promise what the page
    // does not hold.
    heading: 'Sims 4 Male Clothes CC & Packs',
    metaTitle: "Sims 4 Male Clothes CC & Packs — 380+ Men's Outfits | MustHaveMods",
    metaDescription:
      "Sims 4 male CC for men's wardrobes: 380+ tops, jeans, streetwear, full outfits, sneakers and clothing packs, sorted by downloads, links checked.",
    tagline: 'Streetwear, formal, casual, and everything in between',
    intro:
      'Male Sims 4 CC has a reputation problem that isn\'t really its fault: the creator scene skews toward feminine fashion because that\'s where the download counts are, so the male side ends up feeling thinner. It\'s not thinner so much as harder to find. This collection does the hunting.\n\nThe 380+ picks here pull from the creators who actually take male CAS seriously — Darte77, Rona Sims, Sentate\'s male lines, Magnolia-C, and Aharris00britney\'s menswear pieces. Expect streetwear (hoodies, oversized tees, cargo shorts, chunky sneakers), tailored formalwear that doesn\'t look like it was clipped out of the base game, and casual sets built around real outfits instead of "shirt tucked into jeans" for the hundredth time.\n\nThe filter here is composite: any tops, bottoms, dresses, full-body outfits, or shoes tagged for masculine sims. Because gender options in Sims 4 CC are frequently mis-tagged, a handful of "unisex" pieces show up too — which is honestly where some of the best menswear lives.',
    filter: {
      contentTypeIn: ['tops', 'bottoms', 'dresses', 'full-body', 'shoes'],
      genderOptionsAny: ['masculine'],
    },
    expectedCount: 389, // prod count 2026-11-13, after the E399 tops pins (was 404); copy 400+ → 380+
    // 2026-10-02 (E157): 'hair-cc' → 'clothes-cc' so the unified clothes hub
    // has an anchored inbound source (hair-cc keeps 4 inbound: skin-details,
    // shoes-cc, y2k-cc, makeup-cc).
    // Sage, 2026-11-07 (E369: female-clothes -> facial-hair-cc; the old target keeps enough inbound).
    // 2026-11-09 (E382): 'shoes-cc' → 'hats-cc' (shoes-cc keeps female-clothes + heels-cc).
    // 2026-11-11 (E389): 'facial-hair-cc' → 'bottoms-cc' (facial-hair-cc keeps hair-cc + eyebrows-cc).
    // 2026-12-05 (E471): 'bottoms-cc' → 'jackets-coats-cc' (bottoms-cc keeps 3).
    related: ['jackets-coats-cc', 'hats-cc', 'clothes-cc'],
    // No blogUrl: /sims-4-male-clothes-cc/ 301s here (2026-07-03).
  },
  {
    slug: 'female-clothes',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Female Clothes CC',
    heading: 'Sims 4 Female Clothes CC',
    // Head-term title: the legacy article /sims-4-female-clothes-cc/
    // 301s here (2026-07-03), so this page owns the query.
    metaTitle: 'Sims 4 Female Clothes CC — 1,500+ Outfits & Dresses | MustHaveMods',
    metaDescription:
      'Over 1,500 Sims 4 female clothes CC picks. Dresses, tops, bottoms, full outfits, and shoes for every style.',
    tagline: 'Dresses, tops, bottoms, outfits, and shoes',
    intro:
      'Female Sims 4 CC is the deepest category in the whole community. There\'s more of it than anyone could ever install, which means the real problem isn\'t "is there CC for this?" — it\'s "which of the 400 options for a cropped cardigan is actually worth downloading?"\n\nThis collection runs past 1,500 picks and still feels curated, because we sort by what people are actually downloading and filter out the mis-tagged, the broken-link, and the NSFW-flagged submissions. You\'ll find the big creators — Rimings, Trillyke, Sentate, Pipco, Simstrouds, Madlen for shoes — plus a lot of mid-tier names whose dresses and tops stack up with anything in the top downloads list.\n\nThe filter is composite: tops, bottoms, dresses, full-body outfits, and shoes tagged feminine. Use this as a starting surface and lean on the main mod finder\'s visual-style and theme filters if you want to narrow to alpha CC, maxis match, goth, streetwear, or whatever aesthetic you\'re building toward.',
    filter: {
      contentTypeIn: ['tops', 'bottoms', 'dresses', 'full-body', 'shoes'],
      genderOptionsAny: ['feminine'],
    },
    expectedCount: 1573, // prod count 2026-11-13, after the E399 tops pins (was 1,600); copy 1,600+ → 1,500+
    // 2026-10-02 (E157): 'hair-cc' → 'clothes-cc' (see male-clothes note).
    // 2026-11-06 (E362): 'clothes-cc' → 'heels-cc' so the new heels page is
    // linked from the busiest collection page (clothes-cc keeps male-clothes + cc).
    // 2026-11-11 (E388): 'male-clothes' → 'dresses-cc' (male-clothes keeps 5).
    // 2026-12-03 (E459): 'shoes-cc' → 'pajamas-cc' (shoes-cc keeps winter-cc
    // and heels-cc, 2). The composite filter already includes full-body and
    // tops, so most of the pajamas page is a subset of this one.
    related: ['dresses-cc', 'pajamas-cc', 'heels-cc'],
    // No blogUrl: /sims-4-female-clothes-cc/ 301s here (2026-07-03).
  },
  {
    // Sage, 2026-11-11 (E388, Tier 0 — registry entry in the existing
    // pattern). `dresses` (608 SFW rows after the audit) had no page of its
    // own. 222 of the rows carry no gender tag, so they never reach
    // female-clothes, and their only crumb was the clothes-cc union.
    //
    // Placement: AFTER female-clothes and male-clothes, so a gender-tagged
    // dress keeps the gendered page as its primary crumb, and BEFORE
    // clothes-cc, the union that contains it
    // (collection-primary-crumb-order.test.ts).
    //
    // Demand: GA4 2026-10-14 → 11-10 organic + referral landings on the
    // legacy dress articles: /sims-4-dress-cc/ 228, /sims-4-gown-cc/ 85,
    // /sims-4-wedding-dress/ 24. No catalog page answered browse intent.
    //
    // Eligibility: all 682 rows were read by hand on 11-11. 74 were off-type
    // (33 shoes, then accessories, jewelry, hair, swimsuits) and were pinned
    // and applied (hand-audited-content-types.ts § E388, ledger 5a2a53b1),
    // which leaves 608. Inbound: female-clothes (was male-clothes, keeps 5),
    // wedding-cc (was poses, keeps 3) and bottoms-cc.
    slug: 'dresses-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Dresses CC',
    heading: 'Sims 4 Dress CC',
    metaTitle: 'Sims 4 Dress CC — Browse 600+ Gowns, Mini, Maxi & Wedding Dresses | MustHaveMods',
    metaDescription:
      'Browse 600+ Sims 4 dress CC in one grid: gowns, mini and maxi dresses, wedding dresses, ruffled and maternity styles from RIMINGS, Madlen, Sentate and more, sorted by downloads.',
    tagline: 'Gowns, minis, maxis and wedding dresses',
    intro:
      'Dresses are where the base game shows its age fastest. There are a few sundresses, a few formal gowns, and a wedding dress or two, and most of them look stiff next to anything the community has made since. Dress CC is how people get a gown with a real silhouette, a mini that sits right, or a wedding dress that is not the one every other Sim gets married in.\n\nThis page is only dresses: 630 of them, sorted by downloads. We read every row before it went live. About one in ten of the old dress listings were shoes, tights, wings, jewelry or hairstyles whose descriptions said "dress your Sim", and we moved them out. So every card here is a dress, or a set or collection built around dresses. The grid has more than 40 gowns, about 25 wedding dresses, mini and maxi dresses, ruffled and coquette styles, and a few maternity collections.\n\nThe creators with the most dresses on the page are Madlen, RIMINGS, Mably Store, Joan Campbell Beauty, Sentate and Talarian. Camuflaje\'s knit, wedding and maternity collections are near the top of the download counts.\n\nTwo practical notes. Long gowns and full skirts are the dresses most likely to clip through a Sim\'s legs in walk and sit animations, so check the creator\'s preview pictures before you install a big set. Also, about a third of these dresses have no gender tag at all. That is why they never appeared in the female clothes grid, and it is also why some of them work on any frame.\n\nEverything in this grid is Sims 4 only and filtered to SFW. Sort by downloads for the dresses everyone already has, or scroll for the single releases the big roundups miss.',
    filter: { contentType: 'dresses' },
    expectedCount: 630, // prod count 2026-11-13: 608 + 22 dresses moved in by the E399 tops audit
    // 2026-11-13 (E399): 'female-clothes' → 'tops-cc', the new hub's second
    // anchored inbound (female-clothes keeps 4).
    related: ['tops-cc', 'bottoms-cc', 'wedding-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // dress CC" intent; this page owns browse intent. /sims-4-dress-cc/,
    // /sims-4-gown-cc/ and /sims-4-wedding-dress/ are live (HTTP 200,
    // verified 2026-11-11) and are not in vercel.json.
    blogUrl: '/sims-4-dress-cc/',
    guides: [
      { href: '/sims-4-gown-cc/', label: 'Sims 4 gown CC' },
      { href: '/sims-4-wedding-dress/', label: 'Sims 4 wedding dress CC' },
    ],
  },
  {
    // Sage, 2026-11-11 (E389, Tier 0 — same pattern and placement as
    // dresses-cc above). `bottoms` (396 SFW rows after the audit) had no page
    // of its own. 111 of the rows carry no gender tag.
    //
    // Demand: GA4 2026-10-14 → 11-10 organic + referral landings on the
    // legacy bottoms articles: /sims-4-jeans-cc-female/ 62,
    // /sims-4-male-jeans-cc/ 45, /sims-4-male-shorts-cc/ 34,
    // /sims-4-skirt-cc/ 32.
    //
    // Eligibility: all 443 rows were read by hand on 11-11. 48 were off-type
    // (21 shoes, then belts, socks, tattoos) and were pinned and applied
    // (hand-audited-content-types.ts § E389, ledger ed0a7134). One dresses row
    // (Sugar Wide Leg Pants) moved in, so the page has 396 rows. Inbound:
    // male-clothes (was facial-hair-cc, which keeps 2), y2k-cc (was
    // loading-screens, keeps 3) and dresses-cc.
    slug: 'bottoms-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Bottoms CC',
    heading: 'Sims 4 Pants, Jeans, Skirts & Shorts CC',
    metaTitle: 'Sims 4 Bottoms CC — Browse 390+ Jeans, Pants, Skirts & Shorts | MustHaveMods',
    metaDescription:
      'Browse 390+ Sims 4 bottoms CC in one grid: jeans, pants, skirts, shorts and leggings for male and female Sims, from Pinkzombiecupcakes, Trillyke and more, sorted by downloads.',
    tagline: 'Jeans, pants, skirts and shorts',
    intro:
      'Bottoms are the part of the base-game wardrobe people notice last and complain about longest. Every Sim ends up in the same few pairs of jeans, and the skirts and shorts come in a handful of cuts. Bottoms CC fixes that: different rises and fits, real denim washes, cargo pants, pleated and mini skirts, and shorts that are not just cut-off jeans.\n\nThis page is only bottoms: 438 of them, sorted by downloads. We read every row before it went live. About one in ten of the old listings were shoes, belts, socks or tattoos, and we moved them out. So every card here goes in the bottoms slot, or is a set that includes a pair. Jeans are the biggest group with over 100 pairs. There are more than 50 skirts, about 50 pairs of shorts, and a long run of pants, from wide-leg and cargo to sweatpants.\n\nAbout half the grid is tagged for female Sims, around 75 pieces are tagged for male Sims, and more than a hundred have no gender tag. Untagged pieces never show up on the gendered clothes pages. Pinkzombiecupcakes, Trillyke, Solistair and RIMINGS made the most of them.\n\nOne practical note. Bottoms are the clothes most likely to clip with tops and shoes, especially high-waisted jeans under a cropped top or flared pants over boots. Check the creator\'s preview pictures for the body they built on before you install a big set.\n\nEverything in this grid is Sims 4 only and filtered to SFW. Sort by downloads for the jeans everyone already uses, or scroll for the single releases the big roundups miss.',
    filter: { contentType: 'bottoms' },
    expectedCount: 438, // prod count 2026-11-13: 396 + 42 pants/skirts moved in by the E399 tops audit
    // 2026-11-13 (E399): 'male-clothes' → 'tops-cc', the new hub's first
    // anchored inbound (male-clothes keeps 5).
    related: ['dresses-cc', 'clothes-cc', 'tops-cc'],
    // Differentiated pair: the legacy listicles keep the editorial intent;
    // this page owns browse intent. All four articles are live (HTTP 200,
    // verified 2026-11-11) and are not in vercel.json.
    blogUrl: '/sims-4-jeans-cc-female/',
    guides: [
      { href: '/sims-4-male-jeans-cc/', label: 'Sims 4 male jeans CC' },
      { href: '/sims-4-male-shorts-cc/', label: 'Sims 4 male shorts CC' },
      { href: '/sims-4-skirt-cc/', label: 'Sims 4 skirt CC' },
    ],
  },
  {
    // Sage, 2026-11-13 (E399, Tier 0 — same pattern and placement as
    // dresses-cc / bottoms-cc above, before the clothes-cc union). `tops`
    // was the largest clothing facet with no page of its own. 463 of the 855
    // rows carry no gender tag, so they never appear on either gendered page.
    //
    // Demand: GA4 2026-10-14 → 11-10 organic + referral + AI landings on the
    // legacy tops articles (all HTTP 200 on the apex, none in vercel.json):
    // /sims-4-male-shirts-cc/ 69, /sims-4-tops-cc/ 55, /sims-4-jacket-cc/ 49,
    // /sims-4-corset-cc/ 42, /sims-4-sweater-cc/ 25, /sims-4-graphic-tees/ 23,
    // /sims-4-leather-jacket-cc/ 22, /sims-4-trench-coat-cc/ 22,
    // /sims-4-cardigan-cc/ 19 = 326.
    //
    // Eligibility: all 1,083 rows were read by hand on 11-13. 228 (21.1%)
    // were off-type (42 bottoms, 32 hair, 22 dresses, 22 full-body, 16 shoes,
    // 16 furniture, 15 accessories, 19 NULL and others) and were pinned and
    // applied (hand-audited-content-types.ts § E399, ledger e9d33f3d), which
    // leaves 855. Inbound: bottoms-cc (was male-clothes, which keeps 5) and
    // dresses-cc (was female-clothes, keeps 4).
    slug: 'tops-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Tops CC',
    heading: 'Sims 4 Tops, Shirts, Sweaters & Jackets CC',
    metaTitle: 'Sims 4 Tops CC — Browse 850+ Shirts, Sweaters, Jackets & Corsets | MustHaveMods',
    metaDescription:
      'Browse 850+ Sims 4 tops CC in one grid: tees, shirts, sweaters, cardigans, hoodies, jackets and corsets for male and female Sims, from McLayneSims, Camuflaje and more, sorted by downloads.',
    tagline: 'Shirts, sweaters, jackets and corsets',
    intro:
      'Tops are where a Sim\'s outfit starts. The base game gives you plenty of them, but most are plain tees and button-ups in a few prints. Tops CC adds the rest: oversized graphic tees, chunky knits, cropped cardigans, corsets, blazers, and jackets that look like real outerwear.\n\nThis page is only tops: 855 of them, sorted by downloads. We read every row before it went live. About one in five of the old listings were not tops at all. They were pants, hairstyles, dresses, full outfits, shoes and even furniture, and we moved them out. So every card here goes in the top slot, or is a set that includes one. Jackets, coats and blazers are the biggest group with about 190. There are around 130 shirts and tees, about 120 sweaters, knits and cardigans, and smaller runs of hoodies, crop tops and corsets.\n\nAbout 260 pieces are tagged for female Sims and about 130 for male Sims. More than half have no gender tag at all. Untagged pieces never show up on the gendered clothes pages, so this is the only grid where you will find them. McLayneSims, Camuflaje, Gorilla Gorilla Gorilla, backtrackcc, Belaloallure, Trillyke and Garfiel made the most of them.\n\nOne practical note. Tops are the clothes most likely to clash with what is below them. A tucked shirt needs high-waisted bottoms that were built for it, and long jackets can clip through a full skirt. Check the creator\'s preview pictures before you install a big set.\n\nEverything in this grid is Sims 4 only and filtered to SFW. Sort by downloads for the tops everyone already uses, or scroll for the single releases the big roundups miss.',
    filter: { contentType: 'tops' },
    expectedCount: 855, // prod count 2026-11-13, after the E399 pins (was 1,083)
    // 2026-12-05 (E471): 'male-clothes' → 'jackets-coats-cc' (male-clothes keeps 6 via the new page).
    // 2026-12-07 (E480): 'clothes-cc' → 'sweaters-cc' (clothes-cc keeps 3).
    related: ['bottoms-cc', 'jackets-coats-cc', 'sweaters-cc'],
    // Differentiated pair: the legacy listicles keep the editorial intent;
    // this page owns browse intent. All five articles are live (HTTP 200,
    // verified 2026-11-13) and are not in vercel.json.
    blogUrl: '/sims-4-tops-cc/',
    guides: [
      { href: '/sims-4-male-shirts-cc/', label: 'Sims 4 male shirts CC' },
      { href: '/sims-4-jacket-cc/', label: 'Sims 4 jacket CC' },
      { href: '/sims-4-sweater-cc/', label: 'Sims 4 sweater CC' },
      { href: '/sims-4-corset-cc/', label: 'Sims 4 corset CC' },
    ],
  },
  {
    // Deliberately placed AFTER shoes-cc / male-clothes / female-clothes.
    // This is the ungendered union of the clothing facets, so for the
    // ~1,780 gender-tagged clothing mods the more specific gendered page
    // must keep winning the primary breadcrumb; registry order is the
    // tie-break when `filterSpecificity()` scores equal. The ~640 clothing
    // mods with no gender tag had no clothes crumb at all before this page.
    //
    // Why this page exists (E157, 2026-10-02): competitor read
    // (reports/funnel/competitors-2026-10.md) shows CurseForge/TSR in the
    // top 5 for the bare "sims 4 clothes cc" cluster while neither gendered
    // hub surfaced once in GSC 09-02→09-29 (cluster ≈53 impressions / 1
    // click, all landing on legacy blog posts or the homepage at pos
    // 32–67). The gendered pages answer "male clothes" / "female clothes";
    // nothing answered the ungendered head term.
    slug: 'clothes-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Clothes CC',
    heading: 'Sims 4 Clothes CC',
    metaTitle: 'Sims 4 Clothes CC Finder — Browse 3,400+ Tops, Dresses & Outfits | MustHaveMods',
    metaDescription:
      'Browse 3,400+ Sims 4 clothes CC in one filterable grid — tops, bottoms, dresses, and full outfits for every sim, sorted by downloads with verified download links.',
    tagline: 'Tops, bottoms, dresses, and full outfits for every sim',
    intro:
      'Clothes are the reason most people install their first piece of Sims 4 CC. The base-game wardrobe runs out fast: a few dozen tops, the same three pairs of jeans in four washes, and formalwear that reads as 2014 the moment you put it next to anything the community has made since. Expansion packs add outfits, but they add them in the pack\'s theme, so you end up with a sim who owns a full snowboarding kit and nothing to wear to a Tuesday.\n\nThis collection is every piece of Sims 4 clothes CC in our catalog in one grid — 3,452 finds as of today. Roughly 1,530 are full-body outfits and sets, 855 are tops, 630 are dresses, and 440 are bottoms. Shoes have their own collection, so this page stays focused on what goes on the body rather than the feet.\n\nIt is deliberately ungendered. We also keep separate female and male clothes pages, and if you are dressing one specific sim those are the faster route. But a large slice of the best clothing CC — oversized tees, tracksuits, graphic hoodies, denim, knitwear — is made for whichever frame you put it on, and creators tag those pieces inconsistently or not at all. Around 420 of the finds here carry no gender tag, which means they never showed up on either gendered page. They show up here.\n\nThe names that recur most are the ones who have effectively made clothing their whole output: Madlen, Trillyke, Dissia, Talarian, Busra Tr, DanSimsFantasy, McLayneSims, Garfiel, and Mermalade. Streetwear sets and Y2K pieces sit near the top of the download counts; further down you hit the single-release dresses and tops from smaller creators that the big roundup posts never reach.\n\nOne practical note: clothes CC is where the alpha-versus-maxis-match split matters most, because a photoreal denim jacket on a clay-hair sim looks wrong in a way a photoreal rug does not. Use the main finder\'s visual-style filter to stay inside one art style, and check creator notes for required body presets or sliders before you install a full set.\n\nEverything in this grid is Sims 4 only, checked for a working download link, and filtered to SFW. Sort by downloads for the pieces half the community already wears, or scroll for the ones nobody has written up yet.',
    filter: {
      // 2026-11-13 (E399): tops 855 + bottoms 438 + dresses 630 +
      // full-body 1,529 = 3,452 after the tops off-type pins (128 of the
      // 228 moved to another clothing facet; 416 rows carry no gender tag).
      // 2026-11-11 (E388/E389): tops 1,083 + bottoms 396 + dresses 608 +
      // full-body 1,507 = 3,594 after the dress/bottoms off-type pins.
      // Original count: tops (1,054) + bottoms (439) + dresses (675) + full-body (1,497) =
      // 3,665 SFW Sims 4 mods, verified against prod 2026-10-02 (3,664 of
      // them isVerified). Spot-checked: the top 15 by downloads and a
      // 15-row sample from the middle of the grid are all genuinely
      // clothing. `shoes` is deliberately excluded — shoes-cc owns it, and
      // the union with shoes would be 4,315.
      contentTypeIn: ['tops', 'bottoms', 'dresses', 'full-body'],
    },
    expectedCount: 3452, // prod count 2026-11-13, after the E399 pins (was 3,594)
    // 2026-10-11 (E182): 'shoes-cc' → 'cc', the second anchored inbound
    // source for the CC hub (shoes-cc keeps 2: male-clothes, female-clothes).
    // 2026-12-01 (E448): 'female-clothes' → 'winter-cc' (female-clothes keeps
    // 3 inbound). The seasonal child page: 98 of winter-cc's 168 rows are
    // clothing, and this page already lists /sims-4-winter-clothes-cc/.
    related: ['winter-cc', 'male-clothes', 'cc'],
    // Differentiated pair: the legacy editorial post keeps the "best CC
    // clothes" picks intent, this page owns browse/filter intent.
    // /sims-4-cc-clothes/ is live (200) and not redirected (verified
    // 2026-10-02); /sims-4-clothes-cc/ and /sims-4-cc-clothes-packs/ are
    // also live listicles and were left alone.
    blogUrl: '/sims-4-cc-clothes/',
    // E366 (Pip, 2026-11-07): Bing-losing guide with no inbound link from any
    // Next.js page. Bing-index sessions (bing/yahoo/ddg/ecosia/brave organic,
    // GA4) 10-09→10-22 → 10-23→11-05: /sims-4-urban-cc/ 85 → 63,
    // /sims-4-cowboy-cc/ 37 → 28 (both mostly clothing roundups).
    guides: [
      { href: '/sims-4-urban-cc/', label: 'Sims 4 urban CC for city sims' },
      { href: '/sims-4-cowboy-cc/', label: 'Sims 4 cowboy and ranch CC' },
      // E375 (Pip, 2026-11-09): seasonal guide, see the holidays-cc comment.
      { href: '/sims-4-winter-clothes-cc/', label: 'Sims 4 winter clothes CC' },
    ],
  },
  {
    slug: 'furniture-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Furniture CC',
    heading: 'Sims 4 Furniture CC',
    metaTitle: 'Sims 4 Furniture CC Finder — Browse 900+ Build & Buy Finds | MustHaveMods',
    metaDescription:
      'Browse 900+ Sims 4 furniture CC finds in one filterable grid — sofas, beds, dining sets, shelves, and statement pieces sorted by downloads.',
    tagline: 'Sofas, beds, shelves, and statement pieces',
    intro:
      'If you\'ve ever tried to build a cohesive living room with just base-game furniture, you already know the problem: every sofa looks like every other sofa, and the "design" options are a color swatch. Furniture CC is what turns Sims 4 Build mode from a chore into the reason people actually play.\n\nThis is a 900+ mod collection covering the full stack: sofas and armchairs, beds, dining sets, shelves, desks, kitchen islands, vanities, outdoor seating, and the statement pieces (clawfoot tubs, chesterfield couches, old-world wardrobes) that anchor a whole room. The heavy hitters here are the build CC creators everyone knows — Felixandre, Pierisim, HarrieCC, Myshunosun, and Syboubou — because they\'ve been shipping cohesive sets for long enough that you can build an entire house from a single creator\'s catalog.\n\nSort by downloads for the already-popular picks, or scroll for smaller sets that pair well with the staples. Everything here is Sims 4 specifically, verified, and SFW — grab what you want and go build.',
    filter: { contentType: 'furniture' },
    expectedCount: 901,
    // holidays-cc -> kids-cc (2026-09-21): nurseries, cribs and kid bedrooms
    // are 39 of the kids grid and 58 of it is furniture. holidays-cc keeps 2
    // inbound (clutter, decor-cc), the floor.
    // 2026-09-24: 'clutter' → 'bedroom-cc' so the new page has an anchored
    // inbound source (clutter keeps 2 inbound: decor-cc, holidays-cc).
    // 2026-09-25: 'kids-cc' → 'kitchen-cc' so the new page has an anchored
    // inbound source (kids-cc keeps 3 inbound: pregnancy-mods, hair-cc,
    // bedroom-cc).
    // 2026-10-04 (E171): 'decor-cc' → 'build-cc' so the build hub has an
    // anchored inbound source (decor-cc keeps 4 inbound: clutter,
    // kitchen-cc, bathroom-cc, build-cc).
    // 2026-11-11 (E393): 'build-cc' → 'victorian-cc' (build-cc keeps
    // bedroom-cc, bathroom-cc and cc; /sims-4-victorian-furniture-cc/ is the
    // largest of the three Victorian legacy articles by landings).
    // 2026-11-17 (E425): 'kitchen-cc' → 'living-room-cc' (kitchen-cc keeps
    // clutter and bathroom-cc; the living room is furniture's biggest room).
    related: ['bedroom-cc', 'living-room-cc', 'victorian-cc'],
    blogUrl: '/sims-4-furniture-cc/',
  },
  {
    slug: 'body-presets',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Body Presets',
    // Sage, 2026-11-02 (E320, Tier 0 — head-term retitle in the E311
    // hair-cc pattern). GSC 10-03→10-30: this hub is the top /games/* page
    // by clicks (1,113 impr / 55 clicks / pos 10.7), but the "body preset"
    // query family on it is 119 impr / 2 clicks / 1.7% CTR at pos 13.3 while
    // /sims-4-male-body-presets-cc/ takes 1,528 impr / 115 clicks / 7.5% on
    // the same family. The head term is the plural ("sims 4 body presets"
    // 26 impr / pos 15.5, "the sims 4 body presets" 8, "body presets sims 4"
    // 7); the old title said "Body Preset Finder — Browse 90+ CAS Presets",
    // singular and with none of the modifiers people type ("curvy body
    // preset" 11 / pos 7.5, "plus size athletic" 9 / 5.3, "body diversity
    // mod" 8 / 8.1, "thick body preset" 7 / 11.0, "bbl body preset" 5 / 7.8).
    // The grid supports every word in the title: 30 of the top 30 by
    // downloads are body presets (prod 2026-11-02), with curvy, BBL, thick,
    // athletic, petite and male presets all in that 30.
    heading: 'Sims 4 Body Presets',
    metaTitle: 'Sims 4 Body Presets — 90+ Curvy, Plus-Size, Athletic & Male CAS Presets | MustHaveMods',
    metaDescription:
      'Browse 90+ Sims 4 body presets in one filterable finder — curvy, plus-size, thick, athletic and male CAS presets for real body diversity, sorted by downloads.',
    tagline: 'Curvy, plus-size, athletic, and male presets for realistic sims',
    intro:
      'CAS sliders will only take a sim\'s body so far. Vanilla Sims 4 bodies converge on the same two or three silhouettes no matter how long you drag, because the sliders move a handful of regions and leave the rest alone. Body presets fix this at the mesh level: one click in CAS and the whole body shape changes — hip-to-waist ratios the sliders can\'t reach, shoulders that actually vary, soft bodies that look like people instead of mannequins.\n\nThis collection pulls together 90+ body presets across the full range: curvy and plus-size presets (consistently the most-downloaded category), athletic and muscular builds, male body presets — chronically under-served in CAS content — and the subtle "slightly more realistic than vanilla" presets that you\'ll end up applying to half your saves. Presets are also the cheapest diversity tool in the game: a household where every sim shares the same body reads as generated; one where bodies actually vary reads as written.\n\nTwo tips before you download: presets stack with skin details (a body preset plus a skin overlay is the standard realism combo — see the skin details collection), and most presets are found under the body type icons in CAS, not in a catalog category, so check the creator\'s install note if you can\'t find one in-game.',
    filter: { contentType: 'body-preset' },
    // 139 → 93 on 2026-10-21 (E256): 57 nose/eye presets moved to `preset`
    // (face presets are not body presets); copy 130+ → 90+.
    expectedCount: 92, // prod count 2026-11-02 (was 93)
    // 2026-10-25 (E272): 'male-clothes' → 'gshade-presets' (male-clothes
    // keeps 4 inbound; the GShade page needs a second source that itself
    // clears MIN_INBOUND). Visual presets sit next to CAS presets in search.
    // 2026-10-30 (E296): 'skin-details' → 'gallery-poses' (skin-details keeps
    // 5 inbound). A body preset is shown off in CAS, where gallery poses live.
    related: ['gallery-poses', 'pregnancy-mods', 'gshade-presets'],
    // The four legacy body-preset listicles were un-redirected (2026-07
    // revert — they outrank this page) and are now DIFFERENTIATED pairs.
    blogUrl: '/sims-4-body-presets/',
    // E320 (2026-11-02): the three other body-preset articles already rank
    // for the family and get no link from this hub. GSC 10-03→10-30
    // clicks / impressions / position: /sims-4-male-body-presets-cc/
    // 115 / 1,528 / 9.2, /sims-4-plus-size-body-presets/ 15 / 210 / 11.2,
    // /sims-4-athletic-body-presets/ 6 / 116 / 13.8. All three live 200 on
    // the apex (curl 2026-11-02). Same E311 hair-cc pattern: the hub names
    // the family, the guides hold the modifier intents.
    guides: [
      { href: '/sims-4-male-body-presets-cc/', label: 'Sims 4 male body presets' },
      { href: '/sims-4-plus-size-body-presets/', label: 'Sims 4 plus-size body presets' },
      { href: '/sims-4-athletic-body-presets/', label: 'Sims 4 athletic body presets' },
      // E366 (Pip, 2026-11-07): Bing-losing guide with no inbound link from any
      // Next.js page. Bing-index sessions (bing/yahoo/ddg/ecosia/brave organic,
      // GA4) 10-09→10-22 → 10-23→11-05: /sims-4-sliders/ 159 → 9.
      { href: '/sims-4-sliders/', label: 'Sims 4 sliders for body, height and face' },
    ],
  },
  {
    slug: 'goth-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Goth CC',
    heading: 'Sims 4 Goth CC',
    metaTitle: 'Sims 4 Goth CC — 150+ Dark & Alt Finds | MustHaveMods',
    metaDescription:
      'The best Sims 4 goth CC. Dark clothing, alt hair, dramatic makeup, and gothic decor for your alternative sims.',
    tagline: 'Dark clothing, alt hair, and dramatic makeup for alternative sims',
    intro:
      'EA\'s idea of goth is one black dress and the Goth family. If your sim\'s whole personality is dark eyeliner, silver jewelry, and a wardrobe with no colors in it, base-game CAS runs out of options in about ninety seconds. The community\'s alt scene, on the other hand, has been dressing goth sims properly for a decade.\n\nThis collection rounds up 150+ goth picks across the full look: black-heavy clothing from fishnets to platform boots, dramatic makeup (dark lips, heavy liner, pale skin overlays), alt hairstyles, chokers and silver jewelry, and the darker build/buy pieces — candelabras, ouija coffee tables, the works — that turn a build from "modern farmhouse" into something with actual atmosphere.\n\nGoth CC overlaps heavily with the tattoo and skin-detail categories, so if you\'re building a full alt sim, hit those collections next. Everything here is filtered to Sims 4, link-checked, and SFW.',
    filter: { themesAny: ['goth'] },
    expectedCount: 157,
    // 'nails-cc' takes 'hair-cc''s slot here 2026-09-20 rather than being
    // appended: #120 fixed outbound degree at exactly 3, so a new page is
    // wired in by *repointing* an edge that led to a hub, never by growing an
    // array. 'hair-cc' is one of the two 7-inbound hubs and loses nothing;
    // 5 of the 145 nail sets carry the goth theme tag and the goth-nails
    // article is the best-positioned page in the nail cluster (position 6.3).
    // 2026-11-01 (E316): 'halloween-cc' → 'piercings-cc' (halloween-cc keeps
    // christmas-cc, holidays-cc and witch-cc; nails-cc stays because it has
    // only one other inbound link; goth-cc is the 119-sessions/7d sibling
    // that sends the new page its first-week traffic).
    // 2026-11-11 (E393): 'nails-cc' → 'victorian-cc' (nails-cc keeps
    // makeup-cc + hello-kitty-cc; "Modern Victorian Gothic" is the largest
    // creator set on the new page, so goth is its closest sibling).
    related: ['vampire-cc', 'piercings-cc', 'victorian-cc'],
  },
  {
    slug: 'cottagecore-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Cottagecore CC',
    // Sage, 2026-11-04 (E330, Tier 0 — head-term retitle, E311/E320
    // pattern). GSC 10-04→10-31: the hub is 241 impr / 7 clicks / pos 14.1,
    // and the single biggest query on it is "sims 4 cottagecore mods" —
    // 67 impr, pos 14.5, 0 clicks — a word the old title, H1 and description
    // never said. The cottage query family on the page is 116 impr / 3 clicks
    // (2.6%); "sims 4 cottage cc" 7 / pos 13.1 and "cottage living cc" also
    // appear. The legacy /sims-4-cottagecore-cc/ 301s here, so this page owns
    // the head term (CONSOLIDATED in canonical-trailing-slash.test.ts).
    heading: 'Sims 4 Cottagecore CC & Mods',
    metaTitle: 'Sims 4 Cottagecore CC & Mods — 270+ Cozy Cottage Finds | MustHaveMods',
    metaDescription:
      'The best Sims 4 cottagecore CC and mods: 270+ cozy cottage furniture sets, prairie dresses, kitchen clutter and garden decor to stretch Cottage Living.',
    tagline: 'Prairie dresses, cozy kitchens, and garden clutter for soft rural sims',
    intro:
      'Cottage Living gave us the setting; it didn\'t give us nearly enough stuff. If your sim\'s aesthetic is linen dresses, a kitchen full of dried herbs, and a garden that looks lived-in rather than landscaped, you burn through the pack\'s catalog fast. Cottagecore is one of the biggest CC aesthetics in the community, and it shows in the depth available.\n\nThe 270+ picks here cover both halves of the aesthetic: CAS (prairie and milkmaid dresses, knit cardigans, braided hair, soft floral everything) and build/buy (farmhouse kitchens, quilted bedding, canned-goods clutter, cottage garden decor). It pairs naturally with the clutter and furniture collections — most cottagecore builds are really clutter-density projects wearing a floral apron.\n\nEverything is Sims 4 only, link-checked, and SFW. Sort by downloads for the staples, or dig into the long tail where single-set creators do some of the best cottage clutter in the community.',
    filter: { themesAny: ['cottagecore'] },
    expectedCount: 276,
    related: ['witch-cc', 'furniture-cc', 'female-clothes'],
  },
  {
    slug: 'y2k-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Y2K CC',
    heading: 'Sims 4 Y2K CC',
    metaTitle: 'Sims 4 Y2K CC Finder — Browse 140+ 2000s Fashion Finds | MustHaveMods',
    metaDescription:
      'Browse every Sims 4 Y2K CC find in one place. Filter low-rise jeans, baby tees, butterfly clips, and 2000s-era fashion, sorted by downloads.',
    tagline: 'Low-rise jeans, baby tees, and butterfly clips for 2000s sims',
    intro:
      'Y2K came back everywhere at once — TikTok, the runways, and the Sims CC scene, where creators had been quietly making low-rise jeans and baby tees for years before the revival made them cool again. Base-game Sims 4 has essentially nothing from this era; the game skipped from generic-modern to generic-modern.\n\nThis collection pulls together 140+ Y2K picks: the fashion staples (low-rise everything, cropped baby tees, velour sets, cargo skirts, platform sandals), the accessories that sell the look (butterfly clips, tinted sunglasses, chunky rings, shoulder bags), and the hair — face-framing highlights, crimped textures, and the tiny-clips-everywhere styles that scream 2003.\n\nY2K works best layered with the female-clothes and hair collections for the full wardrobe rebuild. As always: Sims 4 only, links checked, NSFW filtered out.',
    filter: { themesAny: ['y2k'] },
    expectedCount: 147,
    // 2026-11-11 (E389): 'loading-screens' → 'bottoms-cc' (low-rise and wide Y2K jeans; loading-screens keeps 3).
    related: ['bottoms-cc', 'hair-cc', 'makeup-cc'],
    // Un-redirected 2026-09 alongside pregnancy-mods: the legacy article
    // ranks pos 10.2 on the blog subdomain (20 clicks/28d) vs this page
    // at pos 29.8 (4 clicks). DIFFERENTIATED pair.
    blogUrl: '/sims-4-y2k-cc/',
  },
  {
    slug: 'vampire-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Vampire CC',
    heading: 'Sims 4 Vampire CC',
    // Browse-intent title: the legacy article /sims-4-vampire-cc/
    // stays live (differentiated pair — it ranks ~pos 10 for the head
    // term) and cross-links here via blogUrl.
    metaTitle: 'Sims 4 Vampire CC Finder — Browse 55+ Occult Finds | MustHaveMods',
    metaDescription:
      'Browse Sims 4 vampire CC in one filterable grid — vampire eyes, fangs, coffins, lair decor, and dark clothing sorted by downloads.',
    tagline: 'Eyes, fangs, coffins, and lair decor for your creatures of the night',
    intro:
      'The Vampires game pack gave us the occult itself — the powers, the dark form, Vladislaus showing up uninvited — but the CAS and build catalog runs out fast. Two coffin styles, a handful of gothic pieces, and eyes that don\'t glow quite right. If your vampire looks like a regular sim with pale skin, the community has been fixing that for years.\n\nThis collection pulls together the vampire CC we\'ve tagged so far: glowing and blood-red default eye replacements, fang sets for every age (yes, including toddler vampires), coffins and coffin recolors, full lair decor, CAS background rooms styled like a vampire\'s study, victim and couple pose packs for storytelling, and the dramatic clothing — capes, gowns, and high-collared shirts — that separates a proper vampire from a sim in a black hoodie. A few pop-culture picks made the cut too, from Twilight-inspired hair to a Dracula\'s Castle build.\n\nVampire CC overlaps heavily with the goth collection — most vampire wardrobes are goth wardrobes with better teeth — so hit that next if you\'re building a full creature of the night. Everything here is filtered to Sims 4, link-checked, and SFW. Sort by downloads for the staples, or scroll for the single-set finds the big listicles miss.',
    filter: { occultTypesAny: ['vampire'] },
    expectedCount: 57,
    related: ['goth-cc', 'skin-details', 'poses'],
    blogUrl: '/sims-4-vampire-cc/',
  },
  {
    slug: 'witch-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Witch CC',
    heading: 'Sims 4 Witch CC',
    metaTitle: 'Sims 4 Witch CC — Browse Spellcaster & Occult Finds | MustHaveMods',
    metaDescription:
      'Browse Sims 4 witch and spellcaster CC in one filterable grid — witchy clothes, broomsticks, cauldrons, potion clutter, and dark magic decor sorted by downloads.',
    tagline: 'Broomsticks, cauldrons, spell books, and spellcaster fashion',
    intro:
      'Realm of Magic gave us spellcasters. It did not give us nearly enough stuff. The cauldron is a prop. The wand is the same wand in three colors. The spellcaster outfit options run out before you finish one sim. If you want a witch save that actually feels like a witch save — shelves of potion bottles, a wardrobe that reads dark-academia without being goth cosplay, a cottage that smells like herbs and old books — you need community CC.\n\nThis collection pulls together the witch and spellcaster CC we\'ve tagged so far: cauldrons and spell-book clutter that make a build feel inhabited, broomstick recolors and broom CC for the ones who like the travel option, witchy clothing from flowing robes to modern dark-academia cardigans, hat CC that isn\'t the same pointed cone, and potion-shelf deco sets that build out a proper apothecary. A few creators have built entire witchy room sets — Syboubou and Felixandre come up in the build-mode picks, while the CAS side leans on creators who work the dark-academic and cottagecore overlap.\n\nWitch CC sits right at the intersection of goth, cottagecore, and fantasy — so if this collection runs short for what you\'re building, those three collections extend it. Everything here is Sims 4, link-checked, and SFW.',
    // The `witch` theme tag is sparse (0 verified mods on 2026-09-02), so
    // this uses the same temporary keyword-fallback pattern as pregnancy
    // until a witch/spellcaster facet backfill lands (~344 keyword matches).
    filter: { contentType: '__witch_keyword__' },
    expectedCount: 60,
    // 2026-11-13 (E400): 'goth-cc' → 'houses-lots' (26 witch cottages live
    // there; goth-cc keeps 3).
    related: ['houses-lots', 'cottagecore-cc', 'vampire-cc'],
    blogUrl: '/sims-4-witch-cc/',
  },
  {
    slug: 'poses',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Pose Packs',
    heading: 'Sims 4 Pose Packs',
    // Head-term title: the legacy article /sims-4-gallery-poses/
    // 301s here (2026-07-03), so this page owns the query.
    metaTitle: 'Sims 4 Gallery Poses & Pose Packs — 850+ Poses | MustHaveMods',
    metaDescription:
      'Browse 850+ Sims 4 pose packs and gallery poses for CAS, couples, and storytelling — sorted by downloads, hand-picked from top creators.',
    tagline: 'Screenshot-ready poses for CAS, couples, and stories',
    intro:
      'Poses are what Sims 4 storytellers and CAS screenshotters use instead of the default "sim stands awkwardly with hands at sides" loop. If you\'ve ever looked at a Sims Instagram or a machinima YouTube channel and wondered how the sims look like they\'re actually posing, the answer is almost always a pose pack and the Pose Player mod.\n\nWe\'ve pulled together over 850 pose picks here, leaning on the creators who basically built the Sims pose community — Katverse, Helgatisha, Natalia Auditore, Ratboysims — along with a long list of smaller pose makers whose single-pack releases are often better than the big comprehensive sets. Expect CAS poses (for the character sheets people love to make), couple poses for story beats, family poses, maternity poses, and individual storytelling poses that cover everything from quiet character moments to dramatic screenshots.\n\nYou\'ll need Pose Player and Teleport Any Sim to actually use these in-game. Once you\'ve got those two mods installed, the rest is just picking which pose pack matches the scene you\'re trying to tell.',
    filter: { contentType: 'poses' },
    // 573 → 902 on 2026-10-28 (E281): the facet had grown to 922 under copy
    // that still said "570+" / "nearly 600"; 20 non-poses pinned out by id
    // (hand-audited-content-types.ts § E281). Copy 570+ → 850+ (52 of headroom).
    expectedCount: 902,
    // 2026-10-25 (E272): 'female-clothes' → 'gshade-presets' (female-clothes
    // keeps 5 inbound). Screenshotters run a pose pack and a GShade preset
    // together, so this is the natural first inbound for the new page.
    // 2026-10-30 (E296): 'pregnancy-mods' → 'gallery-poses' (pregnancy-mods
    // keeps 2 inbound: body-presets, kids-cc). The gallery/CAS sub-page is
    // the narrower answer to the queries this head-term title owns.
    // Sage, 2026-11-07 (E368: wedding-cc -> cas-backgrounds; the old target keeps enough inbound).
    related: ['gshade-presets', 'cas-backgrounds', 'gallery-poses'],
    // NOT /sims-4-gallery-poses/ — that article 301s here. The
    // general poses article is the still-live editorial companion.
    blogUrl: '/sims-4-poses/',
  },
  {
    // Sage, 2026-11-09 (E377, Tier 0 — registry entry in the existing
    // pattern). The narrow page inside the eyes-cc union, the way
    // facial-hair-cc and cas-backgrounds sit inside theirs. It must stay
    // BEFORE eyes-cc and makeup-cc (collection-primary-crumb-order.test.ts),
    // or the union keeps the primary crumb on these 127 mod pages.
    //
    // Demand: GA4 2026-10-26 → 11-08 landing sessions on the brow articles:
    // /sims-4-eyebrows-cc/ 79 search + 1,202 social, /sims-4-male-eyebrows-cc/
    // 62 search + 32 social, /sims-4-eyebrows/ 3 search. The eyes-cc union
    // drew 12 search + 2 AI in the same window, so nobody is searching for
    // "eyes, brows and lashes" as one page. Brows are the deepest shelf in it.
    //
    // Eligibility: all 130 SFW `eyebrows` rows read on 11-09; 126 name a brow
    // in the title. Three Caroll Design makeup-and-genetics sets were pinned
    // to `makeup` and applied (hand-audited-content-types.ts § E377, rollback
    // reports/funnel/catalog-e377-apply-2026-11-09.json), so 127 rows, 0
    // adult titles. Inbound: eyes-cc (repointed from hair-cc) and
    // facial-hair-cc (repointed from skin-details). Male brows sit next to
    // beards in CAS.
    slug: 'eyebrows-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Eyebrows CC',
    heading: 'Sims 4 Eyebrows CC',
    metaTitle: 'Sims 4 Eyebrows CC — Browse 125+ Brows, Natural to Bushy | MustHaveMods',
    metaDescription:
      'Browse 125+ Sims 4 eyebrows CC in one grid: natural and brushed brows, thin arched sets, male and bushy brows, maxis match and alpha, sorted by downloads.',
    tagline: 'Natural, arched, bushy and male brows in one grid',
    intro:
      "Brows do more to a Sim's face than almost anything else in CAS, and the base game gives you very little to work with: a short list of shapes, most of them thin, all in the same flat texture. Eyebrow CC is the quickest way to make a Sim look like a person rather than a default: fuller brows with visible hairs, softer arches, heavier brows for male Sims, and shades that actually match the hair.\n\nThis page is only eyebrows, 127 of them sorted by downloads. Three makeup sets that happened to include a brow swatch used to sit here, and we moved them to the makeup page, so every card is something you add in the eyebrow slot. Expect natural and brushed brows that work on almost any Sim, thin arched sets for harder makeup looks, bushy and masculine sets for male Sims, and a few maxis match sets for people who keep their CAS cartoony.\n\nMagicHand made close to one in five of the brows on this page, with Seleng, Sims3Melancholic, TwistedCat and Msqsims next.\n\nTwo practical notes. Most brow CC comes in a dozen or more shades, so check the swatches before deciding a set doesn't match your Sim's hair. And realistic brows can look busy on a smooth maxis match skin, so read each creator's page for the style before you download.\n\nEverything here is Sims 4 only and filtered to SFW. Sort by downloads for the brows half the community already has, or scroll for single sets the big roundups missed. If you're building a whole face, the eyes and makeup pages are the next two stops.",
    filter: { contentType: 'eyebrows' },
    expectedCount: 127,
    related: ['eyes-cc', 'makeup-cc', 'facial-hair-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // eyebrows" intent, and this page owns browse intent.
    // /sims-4-eyebrows-cc/ is live (HTTP 200, verified 2026-11-09) and is
    // not in vercel.json.
    blogUrl: '/sims-4-eyebrows-cc/',
    guides: [
      { href: '/sims-4-male-eyebrows-cc/', label: 'Sims 4 male eyebrows CC' },
      { href: '/sims-4-eyebrows/', label: 'Best Sims 4 eyebrows for your CC folder' },
    ],
  },
  {
    // Sage, 2026-10-18 (E231, Tier 1 — new structural page). The next
    // category hub after build-cc (E171) and cc (E182). Decision rule,
    // printed before the read: rank bare-term families with no
    // /games/sims-4/ hub by GSC impressions 09-18→10-15, eligible only if
    // the facet has ≥20 SFW verified Sims 4 mods whose top 30 by downloads
    // read on-type. The three larger families all failed the eligibility
    // leg and are recorded so nobody re-derives them: "sims 4 mods" /
    // gameplay (≈570 impr, 294 on `/` at pos 41.5) — the `gameplay-mod` +
    // `script-mod` facet (550 rows) has 8 adult-themed SFW-flagged titles
    // in its top 25 (Wicked Whims #6, MC WooHoo #4, Prostitution Mod #8,
    // Basemental #22 …), a Mediavine exposure on first paint that needs a
    // catalog data change (isNSFW) before a hub, not a registry entry;
    // lots/houses (≈170 impr) — `residential` (568) + `lot` (353) is
    // description-polluted, 9 of the top 30 are CAS or objects ("Wash'n
    // Wear Essentials", "Functional Pacifier"), same class as the build-cc
    // comment above; male hair / male cc (≈220 + 415 impr) — `genderOptions`
    // is empty on hair, unbuildable from facets. Toddler is kids-cc; hats
    // already ranks 11–13 on /sims-4-hats-cc/, a hub would compete with it.
    //
    // This family: "eyelashes sims 4 (cc)", "lashes for sims 4", "sims 4
    // eyebrows cc", "sims 4 cc eyes", "default eyes sims 4" ≈100 impressions
    // / 0 clicks in 09-18→10-15, every one landing on a listicle at position
    // 16–57 (/sims-4-eyelashes-cc/ 24–48, /sims-4-eyebrows/ 20–34,
    // /sims-4-eyes/ 36–57). Nothing on the site answers the browse intent.
    //
    // Sits BEFORE makeup-cc because makeup-cc's union already contains
    // `eyebrows`, `eyes` and `lashes` — the narrower page must precede the
    // union or makeup-cc keeps the primary crumb for these 269 mods
    // (collection-primary-crumb-order.test.ts).
    slug: 'eyes-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Eyes, Brows & Lashes CC',
    heading: 'Sims 4 Eyes, Eyebrows & Lashes CC',
    metaTitle: 'Sims 4 Eyes CC Finder — Browse 260+ Eyes, Eyebrows & Lashes | MustHaveMods',
    metaDescription:
      'Browse 260+ Sims 4 eyes, eyebrows and eyelashes CC in one filterable grid — default replacements, maxis match brows, 3D lashes, contacts — sorted by downloads, links checked.',
    tagline: 'Default eyes, maxis match brows, and 3D lashes in one grid',
    intro:
      "The face is where base-game CAS gives up first. The default eyes are flat, the eyebrow catalog is a dozen variations on the same two shapes, and the lashes are painted onto the eyelid texture — which is why the first three downloads in most people's Mods folder are an eye replacement, a brow set and a 3D lash pack. They are also the three categories that never get a roundup of their own because each one is too small to fill a listicle.\n\nThis page is all three in one grid — 269 finds as of today, every one of them free. Eyebrows are the deepest shelf at 130: the natural and brushed sets that go on every sim, a handful of masculine and bushy sets for male sims, and the thin arched brows that pair with the harder makeup looks. Eyes are 116 — default replacements that swap the base-game irises for every sim in the save, non-default sets that show up as extra swatches, contacts, and the heterochromia and fantasy sets for occult households. Lashes are the smallest at 23, and almost all of them are 3D meshes rather than texture overlays, because that is the one thing the base game cannot do at all.\n\nThe names that come up most are MagicHand and Seleng, who between them account for one in six finds here, then TwistedCat, Pralinesims, Msqsims and Cosimetic. The 3D lash packs near the top are the ones half the community already runs; the eye sets further down are where the realistic and maxis-match camps split.\n\nTwo practical notes. Default replacements override the base-game eyes, so install one at a time or the last one loaded wins. And 3D lashes sit in the glasses or skin-detail slot depending on the creator, so if a pack is not where you expect it in CAS, check the creator's note before assuming it failed to load.\n\nEverything here is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the sets half the community already has installed, or scroll for the single releases the big roundups never got to. If you are building a whole face, the makeup and skin details pages are the next two stops.",
    filter: {
      // eyebrows 130 + eyes 116 + lashes 23 = 269 SFW Sims 4 mods, verified
      // against prod 2026-10-18 (269 isVerified, 269 free). Spot-checked:
      // top 30 by downloads read 30/30 as eyes / brows / lashes; a 15-row
      // stride sample across the whole facet is 15/15; 0 adult-pattern
      // titles. Excluded on purpose: `eyeliner` (30), `blush`, `lipstick`,
      // `makeup` — makeup-cc owns those and still lists these three types
      // too, as the wider union; `glasses` (108) is accessories.
      contentTypeIn: ['eyebrows', 'eyes', 'lashes'],
    },
    expectedCount: 269,
    // Inbound edges come from makeup-cc and skin-details (both swapped a
    // hair-cc edge for this page — hair-cc keeps 4). Outbound returns one
    // to hair-cc so the swap is net-neutral on the hair hub.
    // Sage, 2026-11-09 (E377): 'hair-cc' → 'eyebrows-cc', the brows-only
    // page inside this union (hair-cc keeps its other inbound edges).
    related: ['makeup-cc', 'skin-details', 'eyebrows-cc'],
    // Differentiated pair: "34+ Best Sims 4 Eyes CC" keeps the editorial
    // picks intent, this page owns browse/filter intent. Live 200,
    // self-canonical, not redirected (checked 2026-10-18); position 16–39
    // on "sims 4 cc eyes" / "realistic eyes sims 4" in GSC 09-18→10-15.
    // URL map reads it as `eyes`, one of this page's own types (E228 test).
    blogUrl: '/sims-4-eyes-cc/',
    // E203 pattern: the two listicles Google already shows for the other two
    // thirds of this family, at positions where one more inbound link
    // matters (/sims-4-eyebrows/ 20–34, /sims-4-eyelashes-cc/ 24–48).
    guides: [
      { href: '/sims-4-eyebrows/', label: 'Best Sims 4 eyebrows for your CC folder' },
      { href: '/sims-4-eyelashes-cc/', label: 'Best Sims 4 eyelashes CC' },
    ],
  },
  {
    slug: 'makeup-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Makeup CC',
    heading: 'Sims 4 Makeup CC',
    metaTitle: 'Sims 4 Makeup CC Finder — Browse 800+ Looks | MustHaveMods',
    metaDescription:
      'Browse 800+ Sims 4 makeup CC picks in one filterable grid — lashes, eyeshadow, lipstick, blush, and full makeup sets sorted by downloads.',
    tagline: 'Lashes, eyeshadow, lipstick, and full sets for every look',
    intro:
      'Base-game Sims 4 makeup has not kept up with the rest of CAS. The lipstick options reuse the same two shine levels. The eyeshadow palette runs out of interesting choices in about three swatches. The lashes are a single flat mesh that looks like a crescent moon pasted to the eyelid. Community makeup CC fixes all of this — and the Sims makeup creator scene is one of the deepest in the whole CC ecosystem.\n\nThis collection pulls together over 800 makeup picks across every category: 3D lash sets (the most-downloaded single item on this site is a lash CC), eyeshadow and full eye looks, lipstick and lipgloss, blush, and full skin-detail-adjacent eye CC including default eye replacements and colored contacts. Creators like Pralinesims and Nords-Sims show up in the blush and skin-overlay end of the spectrum; the lash and makeup-specific end has its own ecosystem of creators — Moonflower-cc, Kiara24, and Okruee among them — building CAS-ready looks that stack cleanly on top of skin overlays.\n\nThe filter here is composite: makeup, lashes, eyebrows, eyeliner, blush, lipstick, and eyes content types together. Use the main finder\'s visual-style filter if you want to narrow to alpha-style or maxis-match makeup specifically. Everything here is Sims 4 only, link-checked, and SFW.',
    filter: {
      // `lashes` added 2026-10-16 (E221). The copy has always promised lash
      // sets, but the 41 `lashes` rows never reached this grid; E207 had to
      // pin 10 lash sets to `makeup` just to keep them here. Before adding it
      // every `lashes` row was read: 18 of 41 were not lashes (Kosmo Grillz
      // would have been card #18), pinned off in E221; 23 remain, all lashes.
      // Count, prod 2026-10-16, Sims 4 + SFW: 828 without lashes, 851 with
      // (makeup 494, eyebrows 130, eyes 116, lipstick 32, eyeliner 30,
      // blush 26, lashes 23). Top 48 by downloads: 0 off-type. It was 938
      // and the copy said "900+" until E214 moved 110 rows out on 10-15.
      contentTypeIn: ['makeup', 'lashes', 'eyebrows', 'eyeliner', 'blush', 'lipstick', 'eyes'],
    },
    expectedCount: 851,
    // 'nails-cc' takes 'skin-details''s slot here 2026-09-20 — makeup is the
    // nearest neighbour to nails in CAS, and 'skin-details' is the other
    // 7-inbound hub, so the edge is worth more pointed at the new page. With
    // goth-cc that gives nails-cc the two inbound links #120's graph test
    // requires, from sources that are themselves linked.
    // 2026-10-18 (E231): 'hair-cc' → 'eyes-cc' — second anchored inbound
    // edge for the eyes/brows/lashes hub, from a page that is itself linked.
    related: ['nails-cc', 'eyes-cc', 'jewelry-cc'],
    // Missing since this collection shipped (PR #32, 2026-09-04) — the
    // legacy article is live and does not 301 here, so the differentiated
    // pair was simply never wired up. Added 2026-09-07.
    blogUrl: '/sims-4-makeup-cc/',
  },
  {
    // Sage, 2026-11-07 (E368, Tier 0 — registry entry in the existing
    // pattern). The narrow page inside the loading-screens union, the way
    // eyes-cc sits inside makeup-cc. It must stay BEFORE loading-screens
    // (collection-primary-crumb-order.test.ts), or the union keeps the
    // primary crumb on these 102 mod pages.
    //
    // Demand: five live CAS-background articles and no browse page. GA4
    // 2026-10-23 → 11-05 landing sessions: /sims-4-cas-background-cc/ 457
    // social + 9 search, /sims-4-cas-mirror-background/ 416 + 38,
    // /sims-4-cas-background/ 221 + 17, /how-to-change-sims-4-cas-backgrounds/
    // 13 search, the Valentine and Christmas CAS-background posts 60 + 12.
    // GSC 10-08 → 11-04: "<colour/season> background cc" queries ≈215
    // impressions at position 26–78, 82 of them on /sims-4-cas-background-cc/
    // at 41.1 — a grid sorted by downloads answers that browse intent and an
    // article cannot. The parent union draws 154 search + 9 AI landings in
    // the same window.
    //
    // Eligibility: all 107 SFW `cas-background` rows read by hand on
    // 11-07; 5 off-type (4 loading/main-menu screens, 1 nail set) were pinned
    // and applied (hand-audited-content-types.ts § E368, ledger 10d4444d), so
    // 102 rows, 0 adult titles. Inbound: poses (repointed from wedding-cc,
    // which keeps jewelry-cc + heels-cc) and gshade-presets (repointed from
    // poses, which keeps 5) — the screenshot pages, where a CAS backdrop is
    // the next thing people swap.
    slug: 'cas-backgrounds',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'CAS Backgrounds',
    heading: 'Sims 4 CAS Backgrounds',
    metaTitle: 'Sims 4 CAS Backgrounds — Browse 100+ CAS Rooms & Backdrops | MustHaveMods',
    metaDescription:
      'Browse 100+ Sims 4 CAS backgrounds in one grid: plain studio backdrops, styled CAS rooms with mirrors, Y2K, Sanrio, winter and Valentine sets that replace the grey Create-A-Sim room, sorted by downloads.',
    tagline: 'Studio backdrops, mirror rooms and seasonal sets for Create-A-Sim',
    intro:
      'The CAS background is the room your Sim stands in while you build them, and the base game gives you one: a flat grey-blue void with a soft spotlight. It is fine for judging a skin tone, and it is the reason so many CAS screenshots look unfinished. A CAS background replacement swaps that room for something else, from a clean single-colour studio to a fully furnished bedroom with a mirror on the wall.\n\nThis page is only CAS backgrounds: 102 of them, sorted by downloads. Loading screens and main-menu overrides used to sit in the same pile, and we moved them to the loading screens page, so everything here changes the CAS room and nothing else. The grid splits roughly three ways. Plain backdrops: solid pinks, greens, pastels, black and white, and pattern walls for people who want the Sim and nothing else in frame. Styled rooms: closets, attics, bedrooms, a library, a recording studio, a vinyl store and beaches, several of them with a mirror so you can see the back of an outfit. And themed sets: Y2K, Sanrio, anime, Disney, pride, and a seasonal run of winter and Valentine\'s Day rooms.\n\nEllcrze and PILARLEON23 made nearly a fifth of the page between them, with Katverse and Shasims next.\n\nTwo practical notes. Most CAS backgrounds replace the same game file, so only one works at a time. If you install two, the one that loads last wins. And a busy room with coloured lighting makes a skin overlay or a makeup swatch harder to judge, so a lot of people keep a plain backdrop for building and a styled room for the screenshot.\n\nEverything in this grid is Sims 4 only and filtered to SFW. Sort by downloads for the rooms people already use, or scroll for the single-file finds.',
    filter: { contentType: 'cas-background' },
    expectedCount: 102,
    related: ['loading-screens', 'gallery-poses', 'gshade-presets'],
    // Differentiated pair: the legacy listicle keeps the editorial "best CAS
    // backgrounds" intent; this page owns browse intent.
    // /sims-4-cas-background-cc/ is live (HTTP 200, verified 2026-11-07) and
    // is not in vercel.json.
    blogUrl: '/sims-4-cas-background-cc/',
    guides: [
      { href: '/sims-4-cas-mirror-background/', label: 'Sims 4 CAS backgrounds with a mirror' },
      { href: '/sims-4-cas-background/', label: 'More Sims 4 CAS background picks' },
      { href: '/how-to-change-sims-4-cas-backgrounds/', label: 'How to change your Sims 4 CAS background' },
      // E375 (Pip, 2026-11-09): seasonal guide, see the holidays-cc comment.
      { href: '/sims-4-christmas-cas-background/', label: 'Sims 4 Christmas CAS backgrounds' },
    ],
  },
  {
    // Placement: `cas-background` is also in cas-backgrounds above, the
    // narrower page, which must stay earlier in the registry so it keeps the
    // primary crumb on those mods (E368). `loading-screen` appears nowhere
    // else.
    slug: 'loading-screens',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Loading Screens & CAS Backgrounds',
    heading: 'Sims 4 Loading Screens & CAS Backgrounds',
    // "Finder — Browse" is the house browse-intent signal for a differentiated
    // pair; the legacy listicle keeps the "best loading screens" head term.
    // Asserted by canonical-trailing-slash.test.ts:278.
    metaTitle: 'Sims 4 Loading Screen Finder — Browse 260+ Screens & CAS Backgrounds | MustHaveMods',
    metaDescription:
      'Browse 260+ Sims 4 loading screens and CAS background replacements in one filterable grid — aesthetic, seasonal, and minimalist, sorted by downloads.',
    tagline: 'Replace the two screens you stare at most',
    intro:
      'The loading screen and the CAS background are the two screens you look at more than any build you will ever make, and both of them ship as the same washed-out default you have been staring at since 2014. Every time you travel to a lot, switch households, or open Create-A-Sim, there it is again. Swapping them is a five-minute drop-in that changes the whole feel of a playthrough — no gameplay risk, no conflicts, nothing to update after a patch.\n\nThis collection pulls together 269 picks across both: 169 loading screens and 100 CAS background replacements. The loading screen side runs from clean minimalist gradients and pastel plumbob art to full illustrated scenes, anime-styled panels, and a deep seasonal bench — Halloween, fall, winter, Christmas, and Valentine\'s sets that a lot of people swap in and out through the year. The CAS background side is mostly the two things people actually want: a plain neutral studio backdrop that does not fight the sim you are building, or a properly styled room — bedroom, café, bathroom, greenhouse — that makes CAS screenshots look composed instead of floating in grey.\n\nThe names that come up most on loading screens are cassie1900, ghostlycc, Simmerciara, StarrySimsie, TiniSimsCC and Katverse; on CAS backgrounds it is Ellcrze, Shasims, PILARLEON23 and Katverse again. Most of these are single-file drops: one package into Mods, no script mod required, no CC manager needed.\n\nTwo practical notes. Loading screens and CAS backgrounds both override the same game assets, so pick one of each rather than installing five and wondering which won. And if you use a CAS background with a busy room, keep your sim-preview lighting in mind — the busier backdrops look great in screenshots and make it harder to judge a skin overlay while you are building.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the ones half the community already has installed, or scroll for the seasonal and one-off sets the big roundups never get to.',
    filter: {
      // 269 SFW Sims 4 mods: 169 `loading-screen` + 100 `cas-background`,
      // verified against prod 2026-09-14. Audited before ranking, per the
      // 09-13 rule: top 15 by downloads + 15 mid-grid rows on each facet
      // = 29/30 on loading-screen and 29/30 on cas-background. Rejected
      // alternatives the same day: the builds cluster (`residential` +
      // `lot` + `commercial` + `builds`, 957 rows) fails at ~53% — the
      // `lot` top 15 holds five CAS clothing packs and the `residential`
      // top 15 holds a UI mod, a career mod and an Amazon retail listing;
      // `nails` (149) passes the audit at 90% but carries only 174 GSC
      // impressions / 1 click, against 1,609 / 26 for this cluster.
      contentTypeIn: ['loading-screen', 'cas-background'],
    },
    expectedCount: 269,
    // 2026-11-05 (E343): 'poses' → 'plumbob-overrides' (poses keeps 5
    // inbound). Loading-screen sets ship matching plumbob recolors, and 11
    // of the 26 plumbob rows are typed loading-screen.
    related: ['plumbob-overrides', 'cottagecore-cc', 'y2k-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial
    // "best loading screens" intent, this page owns browse/filter intent.
    // /sims-4-loading-screen/ is live and appears in neither
    // mhm_consolidated_post_map() nor vercel.json (verified 2026-09-14).
    // It holds 620 impressions / 2 clicks at position 55.7 over the 28d
    // to 2026-09-11, so there is nothing here to cannibalise.
    blogUrl: '/sims-4-loading-screen/',
    // E375 (Pip, 2026-11-09): seasonal guide, see the holidays-cc comment.
    guides: [{ href: '/sims-4-winter-loading-screens/', label: 'Sims 4 winter loading screens' }],
  },
  {
    // Placement is free: neither `jewelry` nor `watches` appears in any other
    // entry's `contentType` / `contentTypeIn`, so `filterSpecificity()` has
    // nothing to tie-break and all 439 mod detail pages get a first-ever
    // collection breadcrumb. Appended at the end.
    slug: 'jewelry-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Jewelry & Piercings',
    heading: 'Sims 4 Jewelry & Piercings CC',
    // "Finder — Browse" is the house browse-intent signal for a differentiated
    // pair; the legacy listicle keeps the "best jewelry cc" head term.
    metaTitle: 'Sims 4 Jewelry CC Finder — Browse 430+ Piercings, Earrings & Necklaces | MustHaveMods',
    metaDescription:
      'Browse 430+ Sims 4 jewelry and piercing CC picks in one filterable grid — septums, nose rings, earrings, necklaces, rings, bracelets and watches, sorted by downloads.',
    tagline: 'Piercings, earrings, necklaces, rings — the details that finish a sim',
    intro:
      'Jewelry is the last five percent of a sim, and the base game is close to useless at it. There are a handful of earrings, one necklace that reads as a necklace, and no piercings at all beyond what a couple of packs added. So the first thing most people do after installing a hair and a skin overlay is go looking for a septum ring.\n\nThis collection pulls together 439 jewelry and piercing picks in one grid: roughly 95 necklaces, pendants and chokers, 92 earring sets from tiny studs to the chunky hoops that turn up in every lookbook, 82 piercing packs — septums, nostril and bridge piercings, lip studs, ear gauges and stretched lobes, belly bars, back dermals — 66 bracelets, bangles and anklets, 56 rings including a deep bench of engagement and wedding sets, and 24 watches.\n\nThe creators who show up most here are the ones who specialise: Feyona has the largest single shelf (43 pieces across two spellings of the name) and owns the fine-jewelry end — diamond settings, pearl duos, engagement rings; Glitterberryfly, Suzue, WisteriaSims and Pitted0live cover the everyday CAS pieces; Pralinesims and Taüve are the names to look for on piercings specifically, and Kosmokhaos\'s Grillz Collection is the single most-downloaded item in this whole grid.\n\nTwo practical notes. Most piercings occupy CAS accessory slots that other CC also wants — a septum and a pair of glasses can fight over the same slot, and the usual symptom is one of them vanishing in-game rather than an error. And jewelry is one of the few CC categories where a mesh with a bad LOD is genuinely noticeable, because the camera spends so much time near the face; if a piece looks blocky at normal zoom, it will look worse in a screenshot.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the pieces half the community already has, or scroll for the small single-set releases the big roundups never reach.',
    filter: {
      // 439 SFW Sims 4 mods: 415 `jewelry` + 24 `watches`, verified against
      // production on 2026-09-18 *after* the same-PR facet repair. Audited
      // before ranking, per the 09-13 rule: top 20 by downloads is 20/20 real
      // jewelry, and four 10-row samples at 25/50/75/100% of the grid are
      // 40/40. Only 6 of 439 titles lack a jewelry word and all six are
      // hand-audited entries in scripts/lib/hand-audited-content-types.ts
      // (Goth is Rock, Van Cleef Set, Elara Petite, Circle Of Life, Jayla,
      // Sacred Metal) — every one verified against its own description.
      //
      // Before the repair the facet was 77.0% keyword-clean and would have
      // shipped a page whose grid held a dining room, a set of walls, a
      // Samsung TV and "Funeral Home CC". Rejected the same day: `accessories`
      // (863) is worse — its top rows are 100 Base Game Traits, SimDa Dating
      // App and MC Command Center, and its mid-grid is freckles and moles;
      // `nails` (149) passes the audit at ~92% but carries 167 GSC
      // impressions / 2 clicks against 1,293 / 6 for this cluster.
      contentTypeIn: ['jewelry', 'watches'],
    },
    expectedCount: 439,
    // 2026-11-01 (E316): 'makeup-cc' → 'piercings-cc' (makeup-cc keeps
    // nails-cc and more; the 82-piercing shelf described above now has its
    // own page).
    // 2026-11-09 (E382): 'tattoos' → 'hats-cc' (tattoos keeps skin-details + piercings-cc).
    related: ['hats-cc', 'wedding-cc', 'piercings-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // jewelry cc" intent, this page owns browse/filter intent.
    // /sims-4-jewelry-cc/ is live (HTTP 200, no redirect, verified
    // 2026-09-18) and appears in neither mhm_consolidated_post_map() nor
    // vercel.json. It holds 61 impressions / 1 click at position 47.3 over
    // the 28d to 2026-09-15, so there is nothing here to cannibalise.
    blogUrl: '/sims-4-jewelry-cc/',
  },
  {
    // Placement is free: `nails` appears in no other entry's `contentType` /
    // `contentTypeIn`, so `filterSpecificity()` has nothing to tie-break and
    // all 145 mod detail pages get a first-ever collection breadcrumb.
    // Appended at the end.
    slug: 'nails-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Nails CC',
    heading: 'Sims 4 Nails CC',
    // "Finder — Browse" is the house browse-intent signal for a differentiated
    // pair; the legacy listicle keeps the "best nails cc" head term.
    metaTitle: 'Sims 4 Nails CC Finder — Browse 140+ Nail Sets | MustHaveMods',
    metaDescription:
      'Browse 140+ Sims 4 nails CC sets in one filterable grid — stiletto, coffin, almond, french, and press-on nail packs sorted by downloads, links checked.',
    tagline: 'Stiletto, coffin, almond, and french sets for every hand',
    intro:
      'Nails are the CAS slot nobody thinks about until they zoom in. The base game gives you a handful of flat polish swatches painted onto the default hand mesh — no length, no shape, no art — so the moment you install a good skin overlay and a decent hair, the hands are the thing that still looks like 2014.\n\nThis collection is every Sims 4 nail set in our catalog in one grid: 145 finds, sorted by downloads. Shape is the thing most people filter for and it is well covered here — long stiletto, coffin and ballerina, almond, square, and the shorter natural sets for sims who are not supposed to look like they just left a salon. Around a dozen sets are built specifically around an aesthetic (y2k, goth, coquette), there is a small bench of french-tip and solid-polish packs for the ones you want to be invisible, and a handful of seasonal sets — Valentine\'s, Christmas, summer — that people swap in and out through the year.\n\nThe creators who show up most are the ones who basically only make nails: LVNDRCC has the biggest single shelf here, Feyona covers the fine, realistic end, and VICCS, WisteriaSims, VELYSEA, Joliebean and frenchiesimgirl fill in the everyday CAS sets. The single most-downloaded item in the grid is a striped Hello Kitty set, which tells you roughly everything about what this category is for.\n\nTwo practical notes. Nail CC is split between sets that live in the nail-polish slot and sets that ship as a glove or ring accessory to get the length — the accessory kind will fight with bracelets and with some gloves, and the usual symptom is one of them disappearing in-game. And long nails clip through a lot of animations and hand poses; if you are shooting screenshots with a pose pack, a shorter set almost always renders cleaner than the XL claws.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the sets half the community already has installed, or scroll for the single-pack releases the big roundups never reach.',
    filter: {
      // 145 SFW Sims 4 mods on the `nails` facet, verified against production
      // 2026-09-20 *after* the same-PR repair of six junk rows. Audited before
      // ranking, per the 09-13 rule: the top 12 by downloads are 12/12 real
      // nail sets and two 8-row mid-grid samples are 16/16; 141 of 145 titles
      // carry a nail word (97.2%), up from 92.7% before the repair, and the
      // four that do not were each read against their own description.
      //
      // Before the repair the second card on this grid was "Feet 1V Remaster",
      // a feet body mod with 121 downloads; two villas, a pair of wedge
      // sandals and two ring sets sat further down. All six are now on their
      // right facet (see scripts/lib/hand-audited-content-types.ts, 09-20).
      //
      // Rejected the same day, with reasons, so they are not re-proposed:
      // `gameplay-mod` + `script-mod` + `career` (511 rows, by far the biggest
      // un-paged cluster and the biggest head term) — the top 20 by downloads
      // includes WickedWhims, MC WooHoo, a prostitution mod, Basemental Drugs
      // and two body sliders, and Phase 0 already dropped "Woohoo mods" from
      // the topic list for ad-policy risk; kids/toddler/infant via
      // `ageGroupsAny` (752 rows, and the best demand left at 1,795 GSC
      // impressions across 22 articles) — only 45.9% of titles carry a kid
      // word and the age tags are visibly blanket-applied ("Nike Af1" tagged
      // infant+elder, a vampire choker tagged toddler), so it needs an
      // ageGroups repair first; `hats` (202) at 51.5% and `workout` + `gym`
      // (194) at 42.8% are junk-tagged the same way.
      contentType: 'nails',
    },
    expectedCount: 145,
    // 2026-11-07 (E373): 'skin-details' → 'hello-kitty-cc' (skin-details
    // keeps 3 inbound). Hello Kitty / Sanrio nail sets are the most
    // downloaded rows on that page (4 of its 29).
    related: ['makeup-cc', 'jewelry-cc', 'hello-kitty-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best nails
    // cc" intent, this page owns browse/filter intent. /sims-4-nails-cc/ is
    // live (HTTP 200, no redirect, verified 2026-09-20) and appears in neither
    // mhm_consolidated_post_map() nor vercel.json. It holds 66 impressions /
    // 0 clicks at position 40.5 over the 28d to 2026-09-17, so there is
    // nothing here to cannibalise. (/sims-4-cc-nails/, 72 impressions at
    // position 36.1, is the second article in the cluster and also live.)
    blogUrl: '/sims-4-nails-cc/',
    // E375 (Pip, 2026-11-09): seasonal guide, see the holidays-cc comment.
    guides: [{ href: '/sims-4-christmas-nails-cc/', label: 'Sims 4 Christmas nails CC' }],
  },
  {
    // Appended last on purpose. This is the registry's first `ageGroupsAny`
    // entry, so `filterSpecificity()` scores it 1 (a style/axis, not a thing
    // the mod *is*) — it sorts behind every contentType collection and, on the
    // `i` tie-break, behind every existing specificity-1 entry too. No mod
    // loses the breadcrumb it has today; 686 mods gain a second one.
    slug: 'kids-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Kids CC',
    heading: 'Sims 4 Kids CC',
    metaTitle: 'Sims 4 Kids CC Finder — Browse 680+ Toddler, Child & Infant Finds | MustHaveMods',
    metaDescription:
      'Browse 680+ Sims 4 kids CC finds in one filterable grid — toddler, child and infant hair, clothes, shoes, furniture and poses, sorted by downloads, links checked.',
    tagline: 'Toddler, child, and infant finds in one grid',
    intro:
      "Kid sims age out of the base game fast. Toddlers get a handful of outfits and about four hairstyles, children get hand-me-down meshes that look like shrunken adult clothes, and infants — added years after launch — got almost nothing at all. So the moment you play a household with children in it, the kids are the ones who look unfinished while the adults look great.\n\nThis collection is every kid find in our catalog in one grid: 686 mods across all three young ages, sorted by downloads. Toddlers are the deepest shelf by a wide margin (362), children next (266), and infants the thinnest (81) for the obvious reason — that age is the newest and creators are still catching up. Hair is the single biggest category here at 164 sets, which tracks: it is the slot with the worst base-game coverage and the one people notice first. After that it is everyday clothing (92 full outfits, 61 tops, 31 dresses, 17 bottoms), 46 pairs of shoes, 58 furniture pieces, and 59 pose packs — the poses being mostly family and sibling shots, which is what people actually photograph kids for.\n\nA few creators basically live in this category. casteru has the largest single shelf (toddler swimwear, formalwear and CAS poses), PowLuna makes matched toddler outfit sets, RavenSim and Lewbertsn00tles do the hair — including child and infant conversions of hairs you already have for adults — Flystone covers child shoes, and Madlen and Talarian fill in the school-uniform-and-tee end of the wardrobe.\n\nTwo things worth knowing before you download. Ages are separate meshes in this game, so a set made for children is not automatically available to toddlers, and a lot of the packs here say so in the title (\"Child and Toddler\") precisely because converting takes extra work. And infant CC needs the infant update installed; if a download looks empty in CAS, check the age it was actually built for before assuming the file is broken.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link — 562 of the 686 are free. Sort by downloads for the sets most households already run, or scroll for the single releases the big roundups skip.",
    filter: {
      // 686 SFW Sims 4 mods on infant / toddler / child, verified against
      // production 2026-09-21 *after* the same-PR repair of the column.
      //
      // The 09-20 entry rejected this cluster: 752 rows, only 45.6% of titles
      // carrying a kid word, "Nike Af1" tagged infant+elder. The cause was a
      // single class bug, not heterogeneous junk — `extractFacetsFromKeywords`
      // matched `'ya' -> young-adult` and `'tot' -> toddler` as bare
      // substrings over title + description + tags. That is now fixed at the
      // source (`lib/ageGroupRules.ts`, imported by the extractor) and the
      // column re-derived from titles only: 362 added, 428 stripped, 35
      // rewritten. 686 of 686 titles now support their tag.
      //
      // Audited before ranking, per the 09-13 rule: the top 40 by downloads
      // are 40/40 real kid content, four 12-row mid-grid samples are 48/48,
      // and the 90 rows whose only evidence is the bare word "child" are
      // 90/90. Two rows were caught in the simulation and excluded by name:
      // "Baby Face Kit" (2,878 downloads, an adult lips preset) and "Child
      // Birth Mod" (1,383) would each have been card #1.
      ageGroupsAny: ['infant', 'toddler', 'child'],
    },
    expectedCount: 686,
    // 2026-09-24: 'hair-cc' → 'bedroom-cc' (kids/toddler/teen bedroom sets
    // are the second-largest slice of that page; hair-cc keeps 6 inbound).
    // 2026-11-13 (E404): 'furniture-cc' → 'nursery-cc' (furniture-cc keeps
    // 6 inbound; the nursery is the kids page's missing room).
    // E438 (2026-11-19): bedroom-cc → career-mods (teen career packs live
    // there; bedroom-cc keeps 3 other inbound links).
    related: ['career-mods', 'pregnancy-mods', 'nursery-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best kids
    // cc" intent, this page owns browse/filter intent. /sims-4-kids-cc/ is
    // live (HTTP 200, no redirect, verified 2026-09-21) and appears in neither
    // mhm_consolidated_post_map() nor vercel.json. It holds 153 impressions /
    // 0 clicks at position 43.3 over the 28d to 2026-09-18 — the cluster's 23
    // articles together take ~1,836 impressions and 12 clicks at positions
    // 21.9-52.3, so there is demand and nothing here to cannibalise.
    blogUrl: '/sims-4-kids-cc/',
    // E366 (Pip, 2026-11-07): Bing-losing guide with no inbound link from any
    // Next.js page. Bing-index sessions (bing/yahoo/ddg/ecosia/brave organic,
    // GA4) 10-09→10-22 → 10-23→11-05: /sims-4-infant-cc/ 217 → 180.
    guides: [
      { href: '/sims-4-infant-cc/', label: 'Sims 4 infant CC: clothes, cribs and accessories' },
      // E376 (Pip, 2026-11-09): organic-losing guides with no Next.js inbound link; see the pregnancy-mods comment.
      { href: '/sims-4-nursery-cc/', label: 'Sims 4 nursery CC' },
      { href: '/sims-4-school-uniforms-cc/', label: 'Sims 4 school uniforms CC' },
      { href: '/sims-4-school-mods/', label: 'Sims 4 school mods' },
      // E458 (Sage, 2026-12-03): the second host-split casualty. The blog.*
      // twin of /sims-4-pregnancy-mods/ took 62 Google clicks at pos 10.1 in
      // Sep 2026; the apex URL took 4 clicks / 112 impr at pos 45.7 in Nov.
      // Its only Next.js source was the pregnancy-mods hub's own twin link.
      { href: '/sims-4-pregnancy-mods/', label: 'Sims 4 pregnancy mods' },
    ],
  },
  {
    // Appended last on purpose: a `themesAny` entry scores specificity 1 in
    // `filterSpecificity()`, so it sorts behind every contentType collection
    // (125 of its 190 mods keep `holidays-cc` as their first breadcrumb) and
    // gains a second one. Seasonal page shipped five weeks before its peak.
    slug: 'halloween-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Halloween CC',
    heading: 'Sims 4 Halloween CC',
    metaTitle: 'Sims 4 Halloween CC Finder — Browse 190 Spooky Finds | MustHaveMods',
    metaDescription:
      'Browse 190 Sims 4 Halloween CC finds in one filterable grid — costumes, spooky makeup, haunted houses, Simblreen gifts, decor and loading screens, links checked.',
    tagline: 'Costumes, haunted houses, and Simblreen gifts in one grid',
    intro:
      "Spooky Day is the one holiday the base game actually commits to, and it still runs out of ideas by the second October. You get a handful of costumes, a few pumpkins to carve and a party that looks the same every year — so the moment your households start celebrating it more than once, everything Halloween in your game is coming from custom content.\n\nThis collection is every Halloween find in our catalog in one grid: 190 mods, sorted by downloads, and every one of them says Halloween (or spooky, haunted, zombie, trick-or-treat, Simblreen) in its own title. That last part is deliberate. Seasonal tags are the easiest facet to get wrong — a generic witch mod or a pair of sneakers that happened to appear in a Halloween roundup is not Halloween CC — so this grid only holds items whose creator called them that.\n\nThe shelf splits roughly three ways. Costumes and CAS: full Halloween outfits (adult and toddler), face paint and zombie makeup, Halloween eyes, lashes and nails, and a stack of Simblreen gifts — the fandom's October gift-exchange event, which is where a lot of the best free sets come from. Build and decor: carved pumpkins, porch clutter, candles, framed posters and full decor sets, plus more than a dozen haunted-house lots ready to drop into a world. And the finishing touches: Halloween loading screens and CAS backgrounds, trick-or-treat and zombie pose packs for the screenshots.\n\nTwo practical notes. Plenty of these are dated sets (\"Halloween 2022\", \"Halloween 2025\") that creators re-release every year — the older ones generally still work, but check the creator page for a newer version before you install both. And costume sets marked for toddlers or children are separate meshes, so an adult costume will not show up on a kid sim.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link — 182 of the 190 are free. Sort by downloads for the sets everyone already runs, or scroll for the one-off Simblreen gifts the big roundups never reach.",
    filter: {
      // 190 SFW Sims 4 mods on the `halloween` theme, verified against
      // production 2026-09-23 *after* the same-PR repair of the theme.
      //
      // Before the repair the theme had 547 rows and only 190 said Halloween
      // in the title (34.7%): the top two cards would have been "Infatuated
      // Pose Pack" and "Cannibalism", with "Nike Air Force 1s" and "Vince
      // T-shirt" in the top 25. Cause: THEME_KEYWORDS mapped witch / vampire /
      // ghost / pumpkin to `halloween` over title + description. Fixed at the
      // source (`lib/halloweenThemeRules.ts`, imported by the extractor) and
      // re-derived from titles only: 53 added, 410 stripped
      // (`scripts/retag-halloween-theme.ts`, backup in
      // reports/catalog/halloween-theme-retag-2026-09-23.csv).
      //
      // Audited before ranking: 190 of 190 titles carry Halloween evidence;
      // the top 40 by downloads read 38/40 as Halloween content, the two
      // arguable ones being a zombie-survival gameplay mod and a "Horror
      // Games Override".
      themesAny: ['halloween'],
    },
    expectedCount: 190,
    // E307 (2026-10-31): 'goth-cc' → 'christmas-cc' (the next seasonal page
    // after the October peak); goth-cc keeps 2 inbound (vampire-cc, witch-cc).
    related: ['holidays-cc', 'witch-cc', 'christmas-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // halloween cc" intent, this page owns browse/filter intent.
    // /sims-4-halloween-cc/ is live (HTTP 200, no redirect, verified
    // 2026-09-23) and is not in vercel.json. It holds 180 impressions / 0
    // clicks at position 39.3 over the 28d to 2026-09-20; the nine Halloween
    // articles together take ~519 impressions and 4 clicks (eyes 138 at 21.9,
    // makeup 50 at 23.4) — before the October peak.
    blogUrl: '/sims-4-halloween-cc/',
  },
  {
    // Rowan, 2026-09-24 (E100). Second `themesAny` page; appended last
    // because themesAny scores specificity 1. Demand: GSC 28d to 09-21 puts
    // the bedroom cluster of legacy listicles (/sims-4-beds/, toddler /
    // teen / kids bedroom, bedroom clutter) at ~394 impressions / 7 clicks,
    // and the query set ("sims 4 bed frame cc" pos 16.8, "sims 4 teen
    // bedroom cc" pos 21.9, "sims 4 bed cc", "sims 4 beds cc") lands on
    // no browse page at all. /games/sims-4/furniture-cc/ is the busiest
    // build/buy collection (911 landing sessions 28d) and gains a sibling.
    slug: 'bedroom-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Bedroom CC',
    heading: 'Sims 4 Bedroom CC',
    metaTitle: 'Sims 4 Bedroom CC Finder — Browse 250 Beds & Bedroom Sets | MustHaveMods',
    metaDescription:
      'Browse 250 Sims 4 bedroom CC finds in one filterable grid — full bedroom sets, beds and bed frames, kids, toddler and teen rooms, dressers, nightstands and bedroom clutter, links checked.',
    tagline: 'Full bedroom sets, beds, and kids’ rooms in one grid',
    intro:
      "The bedroom is the room every household actually uses, and it is the one Maxis furnishes worst: a handful of bed frames that all sit at the same height, mattresses that clip through them, and a teen room that looks exactly like the adult one with a poster on the wall. Most builders replace the whole lot within a week of starting a save — so bedroom CC is the largest build/buy category on the site after generic furniture, and this grid is all of it in one place.\n\nEvery item here says bedroom, bed, bed frame, mattress, dresser or nightstand in its own title. That is deliberate. Room tags are easy to get wrong when a whole blog post shares one description — a pyjama set or a pose pack that appeared in a bedroom roundup is not bedroom furniture — so this collection only holds items whose creator called them that. When we repaired the tag, more than half the rows it used to carry were whole-house lots, sleep animations and a lingerie collection; none of those are here.\n\nWhat is here splits three ways. Full bedroom sets are the bulk of it: bed, dresser, nightstand and clutter in one download, in every style the community builds — Y2K and 2000s rooms, coquette and boho, goth and Victorian gothic, punk, cozy cottage, modern, hotel suites and a Christmas bedroom for December saves. Standalone beds and frames: bunk beds, a TV bed, Murphy beds, a sofa bed, king-size and double frames, functional mattresses, and mid-century and Scandinavian bedframes that come in eight or more swatches. And rooms for the rest of the household: infant and toddler bedrooms, kids' rooms from castles to meadows, and teen rooms — all separate meshes, so check the age group before you download a bed for a toddler.\n\nTwo practical notes. Many sets ship as one large package; if you only want the bed, most creators list the individual pieces on their download page. And a lot of these are older uploads that creators re-release with new swatches — the original still works, but look for a newer version before installing both.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the sets everyone already runs, or scroll for the one-off bedframes the big roundups never reach.",
    filter: {
      // 250 SFW Sims 4 mods on the `bedroom` theme, verified against
      // production 2026-09-24 *after* the same-PR repair of the theme.
      //
      // Before the repair the theme had 523 rows and only 195 said bedroom
      // in the title (37.3%): 133 were whole-house lots/builds, 26 pose
      // packs; card #3 was "Victoria's Secret Sleepwear Collection" and
      // "Wake Up Animation" / "Sleeping Animation Pack" sat in the top 20.
      // Cause: ROOM_THEME_RULES in contentTypeDetector.ts matched
      // 'bedroom' / 'sleeping' by substring over title + DESCRIPTION, and the
      // description is shared by every mod scraped from one blog post.
      // Fixed at the source (`lib/bedroomThemeRules.ts`, imported by the
      // detector) and re-derived from titles only: 39 added, 312 stripped
      // (`scripts/retag-bedroom-theme.ts`, backup in
      // reports/catalog/bedroom-theme-retag-2026-09-24.csv).
      //
      // Audited before ranking: 250 of 250 titles carry bedroom evidence;
      // the top 40 by downloads read 40/40 as bedroom content. Two rows
      // whose description says bedroom but whose title does not ("Teen
      // Space", 7,998 downloads; "Set Shaggy") were stripped on purpose —
      // titles only.
      themesAny: ['bedroom'],
    },
    expectedCount: 250,
    // 2026-10-04 (E171): 'decor-cc' → 'build-cc' (the room page links up to
    // the build hub, which contains every decor-cc mod anyway).
    // 2026-12-03 (E459): 'furniture-cc' → 'pajamas-cc' (furniture-cc keeps 6;
    // build-cc contains every furniture-cc mod anyway, same logic as E171).
    related: ['pajamas-cc', 'build-cc', 'kids-cc'],
    // Differentiated pair: /sims-4-beds/ keeps the editorial "best beds"
    // intent, this page owns browse/filter intent. It is live (HTTP 200,
    // no redirect, verified 2026-09-24) and not in vercel.json; 204
    // impressions / 5 clicks at position 36.8 over the 28d to 2026-09-21.
    blogUrl: '/sims-4-beds/',
  },
  {
    // Rowan, 2026-09-25 (E109). Third `themesAny` page; appended last
    // because themesAny scores specificity 1. Demand: GSC 28d to 09-22 puts
    // the kitchen cluster of legacy listicles (/sims-4-fridge-cc/ 111,
    // /sims-4-kitchen-clutter-cc/ 46, /best-sims-4-appliance-cc/ 37) at 194
    // impressions / 2 clicks at positions 33.9-45.7, and the query set
    // ("sims 4 fridge cc" pos 21.5, "sims 4 kitchen stuff cc", "sims 4
    // kitchen appliances" pos 24, "kitchen cc") lands on no browse page.
    // /sims-4-kitchen-cc/ does not exist (404, checked 2026-09-25).
    slug: 'kitchen-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Kitchen CC',
    heading: 'Sims 4 Kitchen CC',
    metaTitle: 'Sims 4 Kitchen CC Finder — Browse 160 Kitchen Sets & Appliances | MustHaveMods',
    metaDescription:
      'Browse 160 Sims 4 kitchen CC finds in one filterable grid — full kitchen sets, fridges and appliances, pantry shelves and kitchen clutter, links checked.',
    tagline: 'Full kitchen sets, fridges, appliances, and clutter in one grid',
    intro:
      "The kitchen is the room your sims use more than any other — every meal, every party, every 3 a.m. cereal run goes through it — and it is the room where the base game's catalog runs thinnest. A few counter styles, fridges that all share one silhouette and a stove that looks the same in a farmhouse as it does in a penthouse. Kitchen CC is how builders make that room look like somebody actually cooks in it, and this grid is all of it in one place.\n\nEvery item here says kitchen, kitchenware, fridge, refrigerator, appliance, dishwasher or pantry in its own title. That is deliberate. Room tags are easy to get wrong when a whole blog post shares one description — a recipe mod, a breakfast-food clutter pack or an apron that appeared in a kitchen roundup is not kitchen build CC — so this collection only holds items whose creator called them that. When we repaired the tag, more than half of the rows it used to carry turned out not to be kitchen CC at all — cooking gameplay mods, custom food, aprons and whole-house lots; none of those are here.\n\nWhat is here splits three ways. Full kitchen sets are the bulk of it: counters, cabinets, islands and the clutter to match, in every style the community builds — modern and minimalist, farmhouse and cottage, pink and pastel, 1950s retro, mid-century, grunge, medieval and Japandi. Fridges and appliances: stand-alone refrigerators (built-in, mini, retro and wine fridges), functional appliance sets with stoves, dishwashers and coffee makers, and a rice cooker. And the finishing layer: pantry shelves and pantry food, backsplashes, and kitchen clutter packs that fill a counter without a single placement cheat.\n\nTwo practical notes. Functional appliances can depend on a specific pack, so check the requirements on the download page before you build a kitchen around one. And big sets often ship as several parts (\"Part 1\", \"Part 3\"); the parts are separate downloads, so grab them together if you want the full look.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link — 134 of the 160 are free. Sort by downloads for the sets everyone already runs, or scroll for the one-off fridges and pantry packs the big roundups never reach.",
    filter: {
      // 160 SFW Sims 4 mods on the `kitchen` theme, verified against
      // production 2026-09-25 *after* the same-PR repair of the theme.
      //
      // Before the repair the theme had 345 rows and only 118 said kitchen
      // in the title (34.2%): "Realistic Cooking Mod" (a gameplay mod) was
      // card #2, "Soul food", "Breakfast Foods", "Kellogg's Set" and a
      // freelance-chef career sat in the top 20, and 47 rows were lots.
      // Cause: ROOM_THEME_RULES in contentTypeDetector.ts matched 'kitchen'
      // / 'cooking' / 'chef' / 'culinary' by substring over title +
      // DESCRIPTION, and the description is shared by every mod scraped from
      // one blog post. Fixed at the source (`lib/kitchenThemeRules.ts`,
      // imported by the detector) and re-derived from titles only: 31 added
      // (all fridges / appliance sets), 216 stripped
      // (`scripts/retag-kitchen-theme.ts`, backup in
      // reports/funnel/kitchen-theme-retag-2026-09-25.csv).
      //
      // Audited before ranking: 160 of 160 titles carry kitchen evidence;
      // the top 40 by downloads read 40/40 as kitchen content.
      themesAny: ['kitchen'],
    },
    expectedCount: 160,
    // 2026-09-26: 'clutter' → 'bathroom-cc' (clutter keeps 2 inbound:
    // decor-cc, holidays-cc).
    // 2026-11-17 (E425): 'decor-cc' → 'living-room-cc' (decor-cc keeps
    // clutter, bathroom-cc, christmas-cc and living-room-cc).
    related: ['furniture-cc', 'bathroom-cc', 'living-room-cc'],
    // Differentiated pair: /sims-4-kitchen-clutter-cc/ keeps the editorial
    // "best kitchen clutter" intent, this page owns browse/filter intent. It
    // is live (HTTP 200, no redirect, checked 2026-09-25) and not in
    // vercel.json; 46 impressions / 0 clicks at position 45.7 over the 28d
    // to 2026-09-22.
    blogUrl: '/sims-4-kitchen-clutter-cc/',
  },
  {
    // Rowan, 2026-09-26 (E112). Fourth `themesAny` page; appended last
    // because themesAny scores specificity 1. Demand: GSC 28d to 09-23 puts
    // /sims-4-bathroom-cc/ at 95 impressions / 1 click at position 43.9, and
    // the query set ("sims 4 cc bathroom" 9, "sims bathroom cc" 7, "sims 4
    // bathroom cc" 6, "maxis match bathroom cc" pos 37) lands on no browse
    // page. Thin, like kitchen — shipped because the repair is the durable part.
    slug: 'bathroom-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Bathroom CC',
    heading: 'Sims 4 Bathroom CC',
    metaTitle: 'Sims 4 Bathroom CC Finder — Browse 123 Bathroom Sets & Showers | MustHaveMods',
    metaDescription:
      'Browse 123 Sims 4 bathroom CC finds in one filterable grid — full bathroom sets, showers and tubs, bathroom clutter, bath mats and towel racks, links checked.',
    tagline: 'Full bathroom sets, showers, tubs, and clutter in one grid',
    intro:
      "The bathroom is the room every build needs and almost nobody enjoys decorating in the base game. A handful of toilets, showers that all share one glass box, and a sink that looks the same in a cottage as it does in a penthouse. Bathroom CC is how builders make that small room look finished instead of functional, and this grid is all of it in one place.\n\nEvery item here says bathroom, bath, shower, tub, toilet, washroom or restroom in its own title. That is deliberate. Room tags are easy to get wrong when a whole blog post shares one description — a skincare gameplay mod, a baby shower party set or a hot tub that appeared in a bathroom roundup is not bathroom build CC — so this collection only holds items whose creator called them that. When we repaired the tag, nearly three quarters of the rows it used to carry turned out not to be bathroom CC at all — baby and bridal shower events, skincare mods, a tube-top dress and whole-house lots; none of those are here.\n\nWhat is here splits three ways. Full bathroom sets are the bulk of it: vanities, sinks, toilets, tubs and the storage to match, in the styles the community keeps building — modern and luxury, boho and coastal, pink and kawaii, country, Korean retro and a kids' ducky set. Showers and tubs: glass cubicles, rainfall heads, a build-your-own shower kit, corner showers and a medieval shower stall. And the finishing layer: bathroom clutter packs (including a set that makes the clutter functional), bath mats and toilet rugs, towel racks, wall art and restroom door signs for community lots.\n\nTwo practical notes. A few showers and tubs depend on a specific pack, so check the requirements on the download page before you build around one. And big sets often ship as several parts (\"Part 1\", \"Part 2: Clutter\"); the parts are separate downloads, so grab them together if you want the full look.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link — 99 of the 123 are free. Sort by downloads for the sets everyone already runs, or scroll for the one-off showers and clutter packs the big roundups never reach.",
    filter: {
      // 123 SFW Sims 4 mods on the `bathroom` theme, verified against
      // production 2026-09-26 *after* the same-PR repair of the theme.
      //
      // Before the repair the theme had 456 rows and only 154 (33.8%) had
      // even the old keywords in the title — 24 of those baby/bridal
      // showers. Wicked Whims (a script mod) was card #1, then "Functional
      // Skincare Mod", "Love Language Mod" and "Pregnancy Test & Birth
      // Control Clutter". Cause: ROOM_THEME_RULES in contentTypeDetector.ts
      // matched 'bath' / 'shower' / 'tub' by substring over title +
      // DESCRIPTION. Fixed at the source (`lib/bathroomThemeRules.ts`,
      // imported by the detector) and re-derived from titles only: 2 added,
      // 335 stripped (`scripts/retag-bathroom-theme.ts`, backup in
      // reports/funnel/bathroom-theme-retag-2026-09-26.csv).
      //
      // Audited before ranking: 123 of 123 titles carry bathroom evidence;
      // the top 24 by downloads read 24/24 as bathroom content.
      themesAny: ['bathroom'],
    },
    expectedCount: 123,
    // 2026-10-04 (E171): 'furniture-cc' → 'build-cc' (furniture-cc keeps 6
    // inbound, build-cc included).
    related: ['build-cc', 'decor-cc', 'kitchen-cc'],
    // Differentiated pair: /sims-4-bathroom-cc/ keeps the editorial "best
    // bathroom CC" intent, this page owns browse/filter intent. 95
    // impressions / 1 click at position 43.9 over the 28d to 2026-09-23.
    blogUrl: '/sims-4-bathroom-cc/',
  },
  {
    // Deliberately LAST. This is the union of every build/buy object facet,
    // so it must never take the primary breadcrumb from the narrower
    // furniture-cc / decor-cc / clutter pages that already own those mods —
    // registry order is the tie-break when `filterSpecificity()` scores two
    // contentType collections equal (both 0). Enforced by
    // __tests__/unit/collection-primary-crumb-order.test.ts. The 51
    // `lighting` + `pet-furniture` mods had no contentType collection before
    // this page; this becomes their primary crumb.
    //
    // Why this page exists (E171, 2026-10-04): the first category hub from
    // the competitor read (reports/funnel/competitors-2026-10.md, move 1).
    // "sims 4 build cc" is one of 7 bare category terms where CurseForge
    // holds #1 and we do not surface at all — GSC 09-03→09-30 has zero
    // impressions on the bare term while the long tail ranks
    // ("sims 4 hospital build cc" pos 6.2, "sims 4 hospital build" pos 7.4).
    // Of the 7 terms, hair / clothes / poses / skin overlay already have a
    // collection; build cc, custom content and cc finds had none, and build
    // cc is the only one that maps to a facet union rather than to a new
    // page type (a top-level CC hub would be a new structural page — Tier 1).
    // No build-cc legacy article: /sims-4-build-cc/, /sims-4-build-mode-cc/
    // and /sims-4-build-buy-cc/ all 404 (checked 2026-10-04). blogUrl points
    // at the closest editorial picks post instead (see below).
    slug: 'build-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Build CC',
    heading: 'Sims 4 Build CC',
    metaTitle: 'Sims 4 Build CC Finder — Browse 2,200+ Furniture, Decor & Clutter Finds | MustHaveMods',
    metaDescription:
      'Browse 2,200+ Sims 4 build and buy CC in one filterable grid — furniture sets, decor, clutter, plants, rugs, and lighting sorted by downloads, links checked.',
    tagline: 'Furniture, decor, clutter, and lighting for every room',
    intro:
      "Build CC is the half of the Sims 4 custom content scene that never shows up in a CAS screenshot. It is the sofa, the shelf above it, the rug under the coffee table and the lamp that stops a living room looking like a furniture showroom at closing time. Base-game Buy mode covers the basics; it does not cover the room you actually had in mind when you started the build.\n\nThis page is every build and buy find in our catalog in one grid — 2,207 of them as of today. Furniture is the bulk at 1,149: full bedroom, living room, dining and kitchen sets, plus the single statement pieces like bunk beds, TV beds and desk nooks. Decor is 672 more, and then the finishing layer: 192 clutter packs, 68 plants, 42 rugs, 33 wall art sets, 26 lighting sets and 25 pieces of pet furniture. 1,912 of them are free.\n\nThe names that come up most are the ones who build whole rooms rather than single objects — Severinka, SIMcredible!, Syboulette, Soloriya and Ravasheen — and their sets tend to sit near the top of the download counts because one download furnishes a room. Further down the grid are the one-off lamps, rugs and plants that the big roundup posts never get to.\n\nIf you already know what you are looking for, the narrower pages are faster: furniture, decor and clutter each have their own collection, and the bedroom, kitchen and bathroom pages are cut by room. Whole houses and lots are not in this grid — it holds the objects, not the builds.\n\nTwo practical notes. Big sets often ship in parts, so check the creator's page if a set looks incomplete. And functional objects can depend on a specific pack — read the requirements before you build a room around one.\n\nEverything here is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the sets half the community already has installed, or scroll for the ones nobody has written up yet.",
    filter: {
      // furniture 1,149 + decor 672 + clutter 192 + plants 68 + rugs 42 +
      // wall-art 33 + lighting 26 + pet-furniture 25 = 2,207 SFW Sims 4 mods,
      // verified against prod 2026-10-04 (2,207 isVerified, 1,912 free).
      // Spot-checked: top 20 by downloads read 18/20 as build/buy (#7
      // "Functional Skincare Mod" and #20 "Mini Pochette Bags" are existing
      // mis-tags on the `furniture` facet that furniture-cc already shows —
      // handed to Rowan, not fixed here); a 15-row sample at offset 1,000 is
      // 15/15; `lighting` 12/12 and `pet-furniture` 12/12 by title.
      // Excluded on purpose: `builds` (18, mostly whole houses plus a tooth
      // gem and a grill), `residential` / `lot` / `commercial` / `community`
      // (lots, not objects), `outdoor` (1 row), `holidays` (mixed CAS and
      // build — holidays-cc owns it).
      contentTypeIn: [
        'furniture',
        'decor',
        'clutter',
        'plants',
        'rugs',
        'wall-art',
        'lighting',
        'pet-furniture',
      ],
    },
    expectedCount: 2207,
    // 2026-10-11 (E182): 'clutter' → 'cc' so the new top-level CC hub has an
    // anchored inbound source (clutter keeps 2: holidays-cc, decor-cc).
    // 2026-11-13 (E400): 'decor-cc' → 'houses-lots' so the new lots page has
    // an anchored inbound source from the page that excludes lots by design
    // (decor-cc keeps 4).
    related: ['furniture-cc', 'houses-lots', 'cc'],
    // Differentiated pair: "30+ Sims 4 CC Furniture Packs" keeps the editorial
    // picks intent, this page owns browse/filter intent. Live 200, self-
    // canonical, not redirected (checked 2026-10-04); 34 impressions at pos
    // 41.9 in GSC 09-03→09-30. Distinct from furniture-cc's
    // /sims-4-furniture-cc/, so the two hubs do not share one cross-link.
    blogUrl: '/sims-4-cc-furniture/',
    // E203 (2026-10-14): the intro says "whole houses and lots are not in
    // this grid" — this is where they are. "sims 4 hospital build cc" is on
    // the competitor list this hub was built from (pos 6.2 on the blog.*
    // twin before the host split). See the `guides` doc on the type.
    guides: [
      { href: '/sims-4-hospital-lots/', label: 'Sims 4 hospital lots and builds' },
      // E376 (Pip, 2026-11-09): organic-losing guide with no Next.js inbound link; see the pregnancy-mods comment.
      { href: '/sims-4-build-cheats/', label: 'Sims 4 build mode cheats' },
    ],
  },
  {
    // Rowan, 2026-10-25 (E272, Tier 0 — new entry in the existing registry
    // pattern). Demand proven before building: GSC 28d 09-27→10-24, the
    // gshade/reshade query family is 53 queries / 203 impressions / 41 clicks,
    // all of it landing on the two blog listicles (/sims-4-gshade-presets/
    // 202 impressions / 12 clicks at position 17.1; /sims-4-reshade/ 162 / 8
    // at 21.3) and on one creator's mod page (28 of the clicks are the brand
    // query "nekoswirl gshade"). The non-brand tail (~121 impressions / 8
    // clicks, positions 24–29) had no browse page at all: the catalog typed
    // every GShade/ReShade preset `preset`, the facet that is otherwise nose,
    // eye and lip CAS presets, so no page could filter to them. GA4 28d:
    // the two listicles drew 2,214 + 1,559 sessions.
    //
    // Placed after build-cc so registry order keeps it behind every older
    // single-contentType page; before the `cc` hub, which is appended last.
    slug: 'gshade-presets',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'GShade & ReShade Presets',
    heading: 'Sims 4 GShade & ReShade Presets',
    metaTitle: 'Sims 4 GShade & ReShade Presets — Browse 90+ Visual Presets | MustHaveMods',
    metaDescription:
      'Browse 90+ Sims 4 GShade and ReShade presets in one grid — soft, warm, cinematic and CAS-only looks from Nekoswirl, Sangillis, kindlespice and more, sorted by downloads, links checked.',
    tagline: 'Soft, warm, cinematic and CAS-only looks for screenshots and gameplay',
    intro:
      "A GShade or ReShade preset is the single download that changes how your whole game looks. It does not touch a sim or a build — it sits between the game and your screen and recolours everything: softer shadows, warmer skin, a film grain, a blur behind the sim in CAS. If you have ever wondered why someone's screenshots look like a photograph and yours look like a video game, the answer is almost always one of these.\n\nThis grid holds 95 of them, every one named GShade or ReShade in its own title — 67 GShade and 28 ReShade. That is deliberate. Until this page existed the catalog filed visual presets under the same tag as nose and body presets, so a search for a GShade preset turned up CAS sliders and a search for CAS presets turned up shaders. We split them by title only, and any preset whose creator did not call it GShade or ReShade is not here. CAS face and body presets have their own collection.\n\nThe names at the top are the ones the community already runs: Nekoswirl's preset is the most-downloaded by a wide margin, then Sangillis (Magnolia), kindlespice (Dove), Malixa's milk-tea series, ellcrze, Cozy Days and a long tail of single releases — Hallow Glow, Milk Chocolate, Dark Chery, Love Shade Vogue. Expect warm and soft everyday looks, a few high-contrast cinematic presets, and a handful built only for CAS, where a clean background and a shallow depth of field matter more than in-game performance.\n\nTwo practical notes. You need GShade or ReShade itself installed first — the preset is just a settings file it loads — and a GShade preset will usually need converting or a GShade-compatible build to run under plain ReShade, so read the creator's install note. And presets are heavier than CC: if your game stutters after installing one, turn off the depth-of-field or ambient-occlusion effects before you blame the preset.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link — all 95 are free. Sort by downloads for the presets everyone already uses, or scroll for the small single-release looks the roundup posts never reach.",
    filter: {
      // 95 SFW Sims 4 mods typed `ui-preset`, counted on production
      // 2026-10-25 immediately after the same-PR retag.
      //
      // Before: `ui-preset` was a FACET_VALUES value with 0 rows; the 95
      // GShade/ReShade rows were 90 `preset` + 5 NULL, sharing a facet with
      // 180 nose/eye/lip CAS presets. The detector's `preset` rule even
      // listed reshade/gshade/shader as negatives, so these rows only reached
      // `preset` through the blog-URL fallback (/sims-4-gshade-presets/ →
      // preset). Fixed at the source: `lib/uiPresetRules.ts` (title-only
      // `\b(?:g-?shade|re-?shade)\b`, imported by the detector ahead of the
      // keyword rules; URL map now reads both posts as ui-preset) and
      // re-derived from titles (`scripts/retag-ui-preset-content-type.ts`:
      // add 95, strip 0, pinned conflicts 0; backup in
      // reports/funnel/ui-preset-retag-2026-10-25.csv).
      //
      // Audited before ranking: 95 of 95 titles carry the evidence; the top
      // 48 by downloads graded 0 off-type (`collection-hub-eligibility.ts
      // --slug=gshade-presets --family=ui-preset`). Rejected candidate words
      // and their catalog counts are in the header of lib/uiPresetRules.ts.
      contentType: 'ui-preset',
    },
    expectedCount: 95,
    // Inbound: poses and body-presets (both ≥2 inbound themselves) link
    // here; see the dated swaps on those entries.
    // 2026-11-05 (E343): 'skin-details' → 'plumbob-overrides' (skin-details
    // keeps 4 inbound). Both are screen-look swaps a screenshotter installs
    // together; this page is the second inbound that clears MIN_INBOUND.
    // Sage, 2026-11-07 (E368: poses -> cas-backgrounds; the old target keeps enough inbound).
    related: ['cas-backgrounds', 'loading-screens', 'plumbob-overrides'],
    // Differentiated pair: /sims-4-gshade-presets/ keeps the editorial
    // "best presets" intent (202 impressions / 12 clicks at 17.1 over the
    // 28d to 2026-10-24), this page owns browse/filter intent. The sibling
    // listicle /sims-4-reshade/ (162 / 8 at 21.3) is the other half of the
    // family; the type carries one blogUrl, so the GShade post — the larger
    // of the two — is the twin.
    blogUrl: '/sims-4-gshade-presets/',
    // E366 (Pip, 2026-11-07): Bing-losing guide with no inbound link from any
    // Next.js page. Bing-index sessions (bing/yahoo/ddg/ecosia/brave organic,
    // GA4) 10-09→10-22 → 10-23→11-05: /sims-4-reshade/ 442 → 442 (the other half of
    // the family named in the comment above).
    guides: [{ href: '/sims-4-reshade/', label: 'Best Sims 4 ReShade presets' }],
  },
  {
    // Rowan, 2026-10-30 (E289, Tier 0 — registry entry in the existing
    // pattern). The EA-pack page for My Wedding Stories. GSC 09-29→10-27:
    // ~170 impressions / ~5 clicks on wedding queries ("sims 4 wedding dress
    // cc" 11 at 17.7, "… maxis match" 7 at 15.1, "sims 4 wedding cc" 6 at
    // 20.5, "wedding mods sims 4" 6 at 36.2) with no page matching browse
    // intent. The theme is TITLE-ONLY (lib/weddingThemeRules.ts, keyword
    // counts and rejections in its comment); 0 rows carried it before.
    // Inbound: poses (wedding pose packs are 20 of the rows) and jewelry-cc
    // (wedding/engagement rings), repointed from loading-screens and goth-cc,
    // which keep 2 and 3 inbound.
    slug: 'wedding-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Wedding CC',
    heading: 'Sims 4 Wedding CC',
    // 2026-10-30 (E296): "Browse" added — canonical-trailing-slash.test.ts
    // requires browse/finder intent on every differentiated page and this
    // row (E289, #403) merged red on main against that rule.
    metaTitle: 'Sims 4 Wedding CC — Browse 100+ Dresses, Poses & Venues | MustHaveMods',
    metaDescription:
      'Browse Sims 4 wedding CC in one place: wedding dresses, veils, suits, rings, arches, cakes, venues and wedding pose packs, sorted by downloads.',
    tagline: 'Wedding dresses, suits, rings, venues and wedding-day pose packs',
    intro:
      'My Wedding Stories gave the game a proper ceremony: the arch, the vows, the cake cutting. What it did not give you is much to wear. There is a small rack of gowns, a couple of suits, and one bouquet, so every wedding in your save starts to look like the same wedding.\n\nThis collection is the wedding day as the community builds it. There are wedding dresses from sleek satin sheaths to cathedral-length gowns with veils, suits and tuxedos for the groom, bridesmaid dresses, and engagement and wedding rings. The build side has arches, wedding cakes, decor sets and whole ready-made venues, from a rustic barn to a beach ceremony. Storytellers get the pose packs: first look, the kiss, group portraits, and the bridal party.\n\nEvery mod here was picked because its own title says it is wedding CC. Nothing gets in because a blog post happened to mention a wedding. Everything is filtered to Sims 4, link-checked and SFW. Sort by downloads for the sets everyone already uses, or scroll for the smaller finds.',
    filter: { themesAny: ['wedding'] },
    expectedCount: 118,
    // 2026-11-11 (E388): 'poses' → 'dresses-cc' (poses keeps 3).
    related: ['female-clothes', 'jewelry-cc', 'dresses-cc'],
    blogUrl: '/sims-4-wedding-cc/',
    // E366 (Pip, 2026-11-07): Bing-losing guide with no inbound link from any
    // Next.js page. Bing-index sessions (bing/yahoo/ddg/ecosia/brave organic,
    // GA4) 10-09→10-22 → 10-23→11-05: /best-sims-4-wedding-cc/ 205 → 189, while the
    // blogUrl twin above gets 1 → 1 — Bing ranks this one for the head term.
    guides: [{ href: '/best-sims-4-wedding-cc/', label: 'Best Sims 4 wedding dresses and wedding CC' }],
  },
  {
    // Rowan, 2026-10-30 (E296, Tier 0 — registry entry in the existing
    // pattern). GSC 10-02→10-29: the "gallery poses sims 4" family (≈20
    // queries — "gallery poses sims 4" 47 impr / 1 click at 7.7, "ts4 gallery
    // poses" 26 / 1 at 8.3, "sims 4 cas poses for gallery" 25 / 0 at 8.0,
    // "the sims 4 gallery poses" 20 / 1 at 6.6, "gallery pose pack sims 4"
    // 18 / 0 at 7.8) = ≈227 impressions / 12 clicks, every one landing on the
    // 900-row /games/sims-4/poses/ at position 6–9. The legacy article
    // /sims-4-gallery-poses/ 301s to that page (vercel.json), so nothing on
    // the site answers the narrow intent. The theme is TITLE-ONLY
    // (lib/galleryPoseThemeRules.ts, keyword counts and rejections in its
    // comment); 0 rows carried it before the 2026-10-30 retag (88 added,
    // 0 stripped, every row read). Inbound: poses and body-presets,
    // repointed from pregnancy-mods and skin-details, which keep 2 and 5.
    slug: 'gallery-poses',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Gallery Poses',
    heading: 'Sims 4 Gallery Poses',
    metaTitle: 'Sims 4 Gallery Poses — Browse 80+ CAS Poses for the Gallery | MustHaveMods',
    metaDescription:
      'Browse 80+ Sims 4 gallery poses and CAS pose packs: single, couple, family, toddler, pet and male gallery poses that replace the default CAS stance, sorted by downloads.',
    tagline: 'CAS and Gallery card poses for singles, couples, families and pets',
    intro:
      'Every sim and household you upload to the Gallery gets one still: the pose they strike in Create-A-Sim. By default that is the same hands-at-sides stance for everyone, which is why the sims on the Gallery front page never look like they came out of the base game. They did — they just have a gallery pose pack installed.\n\nGallery poses are different from Pose Player packs. They replace the CAS idle, so they show up in Create-A-Sim and on the Gallery card with no extra mod, and most of them come as a set you pick from with the CAS trait or an in-pack override. This collection is only those: single-sim poses for a portrait, couple and fiancé poses, family poses with newborns, toddlers and teens, group poses for roommates and friends, poses with cats, dogs and horses, and male, child and toddler sets for the ages the default stance serves worst.\n\nEvery pack here was picked because its own title says it is a gallery or CAS pose. In-game Pose Player packs live on the pose packs page. Everything is filtered to Sims 4, link-checked and SFW. Sort by downloads for the sets people actually upload with, or scroll for the smaller finds.',
    filter: { themesAny: ['gallery-pose'] },
    expectedCount: 88,
    related: ['poses', 'body-presets', 'gshade-presets'],
    // The gallery-poses article 301s to /games/sims-4/poses/; the CAS-poses
    // article (29 of these rows) is the still-live editorial companion.
    blogUrl: '/sims-4-cas-poses/',
  },
  {
    // Rowan, 2026-10-31 (E307). Seasonal `themesAny` page, appended after
    // the other theme pages (specificity 1 sorts behind every contentType
    // collection, so 232 of its rows keep `holidays-cc` as their first
    // breadcrumb and gain this one). Shipped eight weeks before the peak,
    // the same lead halloween-cc had (15 → 53 landing sessions Sep → Oct).
    //
    // Demand: the legacy Christmas articles already land traffic before the
    // season — GA4 Oct 2026: /sims-4-christmas-clothes-cc/ 188 social + 28
    // search, /sims-4-christmas-cc/ 134 social + 130 search, christmas-poses
    // 76 + 9, christmas-tree-cc 42 + 26 — and GSC 10-03→10-30 has 18
    // Christmas queries (≈43 impressions, 0 clicks) with no browse page:
    // "christmas tree sims 4 cc" pos 11.8, "sims 4 christmas cc" 14.5,
    // "sims 4 christmas poses" 17.5, "sims 4 christmas clothes cc" 23.8.
    //
    // The `christmas` theme was repaired in the same PR, the halloween-cc
    // way: 312 rows, 186 title-supported (59.6%) — "Beard N3" and "FSP
    // Family Portrait" were cards #3–#4 — because THEME_KEYWORDS mapped
    // holiday / santa / festive to it over the shared description. Now
    // title-only (lib/christmasThemeRules.ts, counts and rejections in its
    // comment); scripts/retag-christmas-theme.ts: 46 added, 96 stripped,
    // every row of both lists read; backup
    // reports/funnel/christmas-theme-retag-2026-10-31.csv. Inbound:
    // holidays-cc and halloween-cc (both keep 2 inbound themselves).
    slug: 'christmas-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Christmas CC',
    heading: 'Sims 4 Christmas CC',
    metaTitle: 'Sims 4 Christmas CC Finder — Browse 250+ Trees, Decor & Outfits | MustHaveMods',
    metaDescription:
      'Browse 250+ Sims 4 Christmas CC finds in one filterable grid — trees, lights and Winterfest decor, Santa outfits, Christmas sweaters and nails, loading screens and pose packs, links checked.',
    tagline: 'Trees, Winterfest decor, Santa outfits, and holiday pose packs in one grid',
    intro:
      "Winterfest is the one holiday every Sims 4 save celebrates whether you planned it or not, and the base game gives it exactly one tree, one wreath and a Father Winter who turns up uninvited. If December in your game is going to look like December — a tree with presents under it, garland and lights on the build, a household in matching pyjamas for the gift opening — that all comes from custom content.\n\nThis collection is every Christmas find in our catalog in one grid: 250-odd mods, sorted by downloads, and every one of them says Christmas (or Xmas, Winterfest, Santa, mistletoe, gingerbread, candy cane) in its own title. That last part is deliberate. Seasonal tags are the easiest facet to get wrong — a beard or a family portrait that happened to appear in a Christmas roundup is not Christmas CC — so this grid only holds items whose creator called them that. Generic holiday sets, New Year's outfits and plain winter coats live on the holiday and seasonal page instead.\n\nThe shelf splits roughly three ways. Build and decor is the biggest: Christmas trees (in baskets, flocked, Scandinavian, mountain-cabin), lighting and decor sets dated by year from the big build creators, fireplaces, Winterfest lots and whole holiday houses. CAS: Santa outfits and beards, Christmas sweaters, pyjama sets and dresses for adults, kids and infants, Christmas and candy-cane nails, and the Winterfest hair sets. Finishing touches: Christmas loading screens, main-menu overrides and CAS backgrounds, plus Santa and Merry Christmas pose packs for the holiday card.\n\nTwo practical notes. Many of these are dated sets (\"Christmas 2019 Decor\", \"Christmas 2022 Lighting Set\") that creators re-release every year — the older ones generally still work, but check the creator page for a newer version before you install both. And the Winterfest decor from the base game and the Seasons pack is not replaced by any of this; it is added to, so you can mix.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the trees and decor sets everyone already runs, or scroll for the one-off nail sets and loading screens the big roundups never reach.",
    filter: {
      // 262 SFW Sims 4 mods on the `christmas` theme, verified against
      // production 2026-10-31 *after* the same-PR title-only repair
      // (see the comment above the slug).
      themesAny: ['christmas'],
    },
    expectedCount: 262,
    // 2026-12-01 (E448): 'decor-cc' → 'winter-cc' (decor-cc keeps 3 inbound).
    // The December sibling: Christmas readers browsing coats and snowy lots.
    // 2026-12-03 (E459): 'holidays-cc' → 'pajamas-cc' (holidays-cc keeps 3).
    // Christmas-morning PJs are on both pages; the parent holidays hub is
    // still one click away via winter-cc.
    related: ['pajamas-cc', 'halloween-cc', 'winter-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // christmas cc" intent (130 organic-search landing sessions in Oct 2026,
    // GSC 38 impressions at position 28.3 over 10-03→10-30), this page owns
    // browse/filter intent. /sims-4-christmas-cc/ is live (HTTP 200,
    // verified 2026-10-31) and is not in vercel.json.
    blogUrl: '/sims-4-christmas-cc/',
    // E375 (Pip, 2026-11-09): seasonal guide, see the holidays-cc comment.
    guides: [
      { href: '/sims-4-christmas-tree-cc/', label: 'Sims 4 Christmas tree CC' },
      { href: '/sims-4-christmas-decor-cc/', label: 'Sims 4 Christmas decor CC' },
      { href: '/sims-4-christmas-clothes-cc/', label: 'Sims 4 Christmas clothes CC' },
      { href: '/sims-4-christmas-houses/', label: 'Sims 4 Christmas houses and lots' },
      { href: '/sims-4-christmas-poses/', label: 'Sims 4 Christmas poses' },
      { href: '/sims-4-santa-cc/', label: 'Sims 4 Santa CC and outfits' },
    ],
  },
  {
    // Rowan, 2026-12-01 (E448, Tier 0 — registry entry in the existing
    // pattern). December demand with no browse page: GA4 landing sessions on
    // the legacy guide /sims-4-winter-clothes-cc/ were 1,649 in Dec 2025 and
    // 1,076 over 11-03→11-30 2026 (Pinterest 892, Bing 89, Google 7);
    // /sims-4-winter-loading-screens/ 160 / 196 (Bing 45). The nearest hub,
    // christmas-cc, drew ≈146 organic+AI landings in its first 28 days
    // (11-03→11-30: Bing 101, Google 15, Yahoo 18, ChatGPT 12). Before this
    // page the `winter` theme was description-inferred — 278 rows, 20.9%
    // title-supported, "Teen Lifestyle Gamepack Mod" and "Bed Cuddle" in the
    // top 4. It is TITLE-ONLY now (lib/winterThemeRules.ts, keyword counts
    // and rejections in its comment); 104 added / 213 stripped on 2026-12-01,
    // every ADD row read, top 30 by downloads hand-read 30/30.
    // Inbound: christmas-cc and clothes-cc, repointed from decor-cc and
    // female-clothes, which keep 3 each.
    slug: 'winter-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Winter CC',
    heading: 'Sims 4 Winter CC',
    metaTitle: 'Sims 4 Winter CC Finder — Browse 160+ Winter Clothes, Puffers & Snow Boots | MustHaveMods',
    metaDescription:
      'Browse 160+ Sims 4 winter CC finds in one grid: winter clothes and coats, puffer jackets, snow boots, earmuffs and ski suits, plus snowy loading screens, CAS backgrounds and winter lots, sorted by downloads.',
    tagline: 'Winter clothes, puffers, snow boots and snowy loading screens in one grid',
    intro:
      "Seasons gave The Sims 4 snow, and with it a problem: the base-game winter wardrobe is a handful of parkas and one pair of boots, so every Sim in a snowstorm ends up in the same coat. Winter CC fixes the wardrobe first — and then the rest of the season, from the loading screen you stare at while the save opens to the lodge your household spends the cold months in.\n\nThis collection is every winter find in our catalog in one grid: 160-odd mods, sorted by downloads, and every one of them says so in its own title — winter, snow, ski, puffer, parka, down jacket, earmuffs or ushanka. That rule is deliberate. Seasonal tags are the easiest facet to get wrong: a bed set or a gameplay mod that happened to appear in a winter roundup is not winter CC, and a plain sweater or trench coat is worn three seasons of the year. If the creator did not call it winter, it is not in this grid.\n\nThe shelf is mostly clothes. Coats and jackets lead — puffers (including The North Face, Nike and Moncler-inspired ones), down jackets, winter trench coats and parkas — followed by winter boots and snow boots, scarves, earmuffs, knitted gloves, ski suits and full winter outfit sets for adults, kids, toddlers and infants. Then the screens: animated falling-snow loading screens, winter main-menu overrides and CAS backgrounds. And the builds: a winter log mansion, a lodge, ski cabins and a cosy winter house, plus a handful of snowy decor sets.\n\nTwo practical notes. Christmas and Winterfest pieces live on the Christmas page, not here — a few sets that say both (\"Winter SZN Christmas Set\") appear on both. And the clothes are made for the Seasons weather system: assign them to your Sims' cold-weather outfit category in Create a Sim and they will change into them automatically when the temperature drops.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the coats everyone already runs, or scroll for the single-item finds the big roundups never reach.",
    filter: {
      // 168 SFW Sims 4 mods on the `winter` theme, verified against
      // production 2026-12-01 *after* the same-PR title-only repair.
      themesAny: ['winter'],
    },
    expectedCount: 168,
    // 2026-12-05 (E471): 'holidays-cc' → 'jackets-coats-cc' (holidays-cc keeps 2).
    related: ['christmas-cc', 'jackets-coats-cc', 'shoes-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // winter clothes" intent (1,076 landing sessions 11-03→11-30, mostly
    // Pinterest), this page owns browse/filter intent.
    // /sims-4-winter-clothes-cc/ is live (HTTP 200, verified 2026-12-01) and
    // is not in vercel.json.
    blogUrl: '/sims-4-winter-clothes-cc/',
    guides: [{ href: '/sims-4-winter-loading-screens/', label: 'Sims 4 winter loading screens' }],
  },
  {
    // Rowan, 2026-12-03 (E459, Tier 0 — registry entry in the existing
    // pattern). December demand with no browse page: GA4 landing sessions on
    // the legacy guide /sims-4-pajamas-cc/ were 1,640 in Dec 2025 and 1,054
    // over 11-05→12-02 2026 (Pinterest 881, Bing 125, Google 11, Yahoo 8).
    // The sets were spread across full-body, tops, bottoms, dresses, holidays
    // and null contentType — `pajamas` / `sleepwear` were contentType
    // keywords only. The `pajamas` theme is NEW and TITLE-ONLY from its first
    // row (lib/pajamasThemeRules.ts, keyword counts and rejections in its
    // comment; not in FACET_VALUES.themes, so the AI facet extractor cannot
    // emit it): 95 rows tagged on 2026-12-03 (ledger row the same hour),
    // every ADD row read, top 30 by downloads hand-read 30/30.
    // Inbound: christmas-cc (from holidays-cc, keeps 3), female-clothes
    // (from shoes-cc, keeps 2) and bedroom-cc (from furniture-cc, keeps 6).
    slug: 'pajamas-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Pajamas CC',
    heading: 'Sims 4 Pajamas CC',
    metaTitle: 'Sims 4 Pajamas CC Finder — Browse 90+ Pajama Sets, Nightgowns & Sleepwear | MustHaveMods',
    metaDescription:
      'Browse 90+ Sims 4 pajamas CC finds in one grid: pajama sets for adults, kids, toddlers and infants, silk nightgowns, Christmas PJs, sleepwear and loungewear, sorted by downloads.',
    tagline: 'Pajama sets, nightgowns, sleepwear and loungewear',
    intro:
      "Every Sim sleeps, and the base game dresses all of them in the same six pajama sets. The sleepwear outfit slot is the one most players never open in Create a Sim, which is exactly why the pajamas CC scene is bigger than it looks: matching family sets for the Winterfest morning, silk nightgowns for a story screenshot, and two-piece cotton sets that are nicer than anything your Sim wears in daylight.\n\nThis collection is every pajamas find in our catalog in one grid: 90-odd mods, sorted by downloads, and every one of them says so in its own title — pajamas, PJs, pyjamas, nightgown, nightdress, sleepwear or loungewear. That rule is deliberate. A slipper is a shoe, a robe is as often a graduation gown as a bathrobe, and a toddler onesie is daywear, so none of those are tagged pajamas unless the creator called them that. If the title does not say sleepwear, it is not in this grid.\n\nThe shelf splits three ways. Adult sets lead: Camuflaje's Victoria's Secret sleepwear collection is the most downloaded item on the page, and Rimings' romantic, ruffle, cotton-poplin and two-piece pajama sets fill much of the top 30. Then kids and family: toddler and infant pajamas, matching family and mom-and-baby sets, slumber-party packs, and the Christmas, gingerbread and New Year PJs that also live on the holiday pages. And the nightgowns: silk nightdresses, vintage granny nightgowns and a few princess sleepwear sets, with loungewear sets at the end for Sims who work from home.\n\nTwo practical notes. Most of these are made for the sleepwear outfit category, so assign them there in Create a Sim and your Sims will change into them at bedtime on their own; a few of the sets are tagged everyday too, which is how the loungewear is meant to be worn. And many pajama sets are split into a top and a bottom in the catalog, so check the creator page for the matching half before you install one piece.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the sets people already run, or scroll for the single-item finds the big roundups never reach.",
    filter: {
      // 93 SFW Sims 4 mods on the `pajamas` theme, verified against
      // production 2026-12-03 *after* the same-PR title-only tagging.
      themesAny: ['pajamas'],
    },
    expectedCount: 93,
    // female-clothes 3 → 4, kids-cc 4 → 5, winter-cc 2 → 3 inbound.
    related: ['female-clothes', 'kids-cc', 'winter-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // pajamas cc" intent (1,054 landing sessions 11-05→12-02, mostly
    // Pinterest), this page owns browse/filter intent.
    // /sims-4-pajamas-cc/ is live (HTTP 200, verified 2026-12-03) and is not
    // in vercel.json.
    blogUrl: '/sims-4-pajamas-cc/',
  },
  {
    // Rowan, 2026-12-05 (E471, Tier 0 — registry entry in the existing
    // pattern; B3 December pages). Four legacy guides pull the traffic and no
    // catalog page answers the browse intent: GA4 landing sessions 11-07→12-04
    // 2026 were /sims-4-leather-jacket-cc/ 466, /sims-4-jacket-cc/ 335,
    // /sims-4-cardigan-cc/ 159, /sims-4-trench-coat-cc/ 114 = 1,074
    // (Pinterest 908, Bing 54, Google 44); Dec 2025 the same four drew ~1,412.
    // GSC 11-05→12-02: "sims 4 cardigan cc" 11 impr at 6.7, "sims 4 trench
    // coat cc" 7 at 12.9 (1 click), jacket family ~30 impr at 5–10, every
    // landing a legacy guide. The pieces sat under tops (236), full-body
    // (45), dresses, bottoms and one furniture row — `jacket` / `coat` /
    // `cardigan` were contentType keywords only. The `outerwear` theme is
    // NEW and TITLE-ONLY from its first row (lib/outerwearThemeRules.ts,
    // keyword counts, vetoes and rejections in its comment; not in
    // FACET_VALUES.themes): 293 rows tagged on 2026-12-05 (ledger row the
    // same hour), 0 stripped, every ADD row read, top 30 by downloads
    // hand-read 30/30.
    // Inbound: tops-cc (from male-clothes, which keeps 6 via this page's
    // related), winter-cc (from holidays-cc, keeps 2) and male-clothes
    // (from bottoms-cc, keeps 3).
    slug: 'jackets-coats-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Jackets & Coats CC',
    heading: 'Sims 4 Jackets & Coats CC',
    metaTitle: 'Sims 4 Jackets & Coats CC Finder — Browse 290+ Leather Jackets, Puffers, Trench Coats & Cardigans | MustHaveMods',
    metaDescription:
      'Browse 290+ Sims 4 jacket and coat CC finds in one grid: leather and biker jackets, puffer and down jackets, trench coats, fur coats, cardigans and blazers for every age, sorted by downloads.',
    tagline: 'Leather jackets, puffers, trench coats, fur coats, cardigans and blazers',
    intro:
      "Outerwear is the gap in the Sims 4 wardrobe. The base game gives every Sim the same handful of hoodies and one sad windbreaker, and the Cold Weather outfit slot usually ends up as a copy of Everyday with a scarf. Jacket and coat CC is how players fix that: a cropped leather jacket for the biker storyline, a long puffer for Mt. Komorebi, a camel trench for the Sim who runs the fashion label.\n\nThis collection is every jacket, coat, cardigan, blazer and puffer in our catalog in one grid: 290-odd mods, sorted by downloads, and each one says so in its own title. That rule is deliberate. The old roundups shared one description across dozens of mods, so a page built on descriptions fills with unrelated finds; this page only trusts the creator's own words. A coat dress, a blazer dress and a jacket dress are dresses, so they stay out; a fur coat sold with a dress is a coat, so it stays in. Hoodies and sweaters are knitwear and live on the Tops page.\n\nThe shelf splits four ways. Jackets lead, and they are most of the page: padded and down jackets, leather and biker jackets in both alpha and Maxis Match, bomber, varsity, denim and sukajan jackets, and the branded puffers from The North Face, Moncler and Nike recolors. Then coats: short wool coats, long trench coats, shearling and fur coats, and a few overcoats for suit Sims. Cardigans are the third shelf, from short cropped knits to maxi cardigans and the dress-and-cardigan sets, with toddler and male cardigans mixed in. Blazers close it out, including a couple of jacket-and-pants suit sets.\n\nTwo practical notes. Many of these jackets are accessory items, not tops, so they layer over whatever shirt your Sim already wears; look for ACC or accessory in the title and find them under gloves or bracelets in Create a Sim. And a set that lists a jacket with pants or a top usually ships as separate packages, so check the creator page for the matching piece before you install one half.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the jackets people already run, or scroll for the single-coat finds the big roundups never reach.",
    filter: {
      // 292 SFW Sims 4 mods on the `outerwear` theme, verified against
      // production 2026-12-05 *after* the same-PR title-only tagging (293
      // tagged; one row is Sims 4 NSFW and is filtered out here).
      themesAny: ['outerwear'],
    },
    expectedCount: 292,
    // tops-cc 2 → 3, winter-cc 3 → 4, male-clothes 5 → 6 inbound.
    // 2026-12-07 (E480): 'male-clothes' → 'sweaters-cc' (male-clothes keeps 5).
    related: ['tops-cc', 'winter-cc', 'sweaters-cc'],
    // Differentiated pair: the legacy listicles keep the editorial "best
    // jacket cc" intent (1,074 landing sessions 11-07→12-04, mostly
    // Pinterest), this page owns browse/filter intent. All four are live
    // (HTTP 200, verified 2026-12-05) and none is in vercel.json.
    blogUrl: '/sims-4-jacket-cc/',
    guides: [
      { href: '/sims-4-leather-jacket-cc/', label: 'Sims 4 leather jacket CC' },
      { href: '/sims-4-trench-coat-cc/', label: 'Sims 4 trench coat CC' },
      { href: '/sims-4-cardigan-cc/', label: 'Sims 4 cardigan CC' },
    ],
  },
  {
    // Rowan, 2026-12-07 (E480, Tier 0 — registry entry in the existing
    // pattern; B3 December pages). One legacy guide pulls the traffic and no
    // catalog page answers the browse intent: GA4 landing sessions on
    // /sims-4-sweater-cc/ were 690 over 11-09→12-06 2026 (Pinterest 652,
    // organic search 19, direct 17). GSC 11-07→12-04: "sims 4 sweater cc" and
    // "sweater sims 4 cc" at positions 28–31, the guide the only landing.
    // `sweater` was a contentType keyword only (it maps to `tops`), so the
    // pieces sat under tops (69), full-body (21), dresses (7), holidays (7),
    // bottoms (2) and single decor / pet / workout / NULL rows. E471 measured
    // `sweater` (111 hits) and rejected it for jackets-coats-cc as "a
    // candidate for its own page"; this is that page. The `sweater` theme is
    // NEW and TITLE-ONLY from its first row (lib/sweaterThemeRules.ts,
    // keyword counts, the 'sweater dress' veto and rejections in its comment;
    // not in FACET_VALUES.themes). Dry run 2026-12-07: add 101 / strip 0 /
    // no-op 10 (the ten sweater dresses), every ADD row read, top 30 by
    // downloads hand-read 30/30. The apply is held for Quinn under the
    // 12-07 RED-RPM incident rule (ledger row on apply).
    // Inbound: tops-cc (from clothes-cc, keeps 3) and jackets-coats-cc (from
    // male-clothes, keeps 5); winter-cc's inbound is left alone mid-E448.
    slug: 'sweaters-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Sweaters CC',
    heading: 'Sims 4 Sweaters CC',
    metaTitle: 'Sims 4 Sweaters CC Finder — Browse 100 Knit, Oversized, Turtleneck & Christmas Sweaters | MustHaveMods',
    metaDescription:
      'Browse 100 Sims 4 sweater CC finds in one grid: oversized and cropped knits, turtleneck and cowl-neck sweaters, sweater vests, Christmas sweaters and sweater-and-skirt sets for adults, kids and toddlers, sorted by downloads.',
    tagline: 'Oversized knits, turtlenecks, sweater vests and Christmas sweaters',
    intro:
      "A sweater is the one piece of clothing every Sim wears for half the year, and the base game gives them maybe a dozen, most of them plain crewnecks in flat colours. Sweater CC is where the Sims 4 wardrobe gets its texture: a chunky oversized knit for the autumn storyline, a cropped turtleneck for the fashion Sim, a Fair Isle pullover for Winterfest morning, an argyle sweater vest for the one who works at the library.\n\nThis collection is every sweater in our catalog in one grid: 100 mods, sorted by downloads, and each one says sweater in its own title. That rule is deliberate. The old roundups shared one description across dozens of mods, so a page built on descriptions fills with unrelated finds; this page only trusts the creator's own words. A sweater dress is a dress and lives on the dresses page; cardigans are on the Jackets & Coats page; hoodies and sweatshirts are fleece, not knitwear, and stay on the Tops page. A jeans-and-sweater set or a jacket sold with a sweater stays in, because the sweater is in the download.\n\nThe shelf splits three ways. Everyday knits lead, and they are most of the page: Camuflaje's Back To Basic Sweater is the most downloaded item here, followed by the Addison, Ivy and oversized knit sweaters, cropped and super-cropped sweaters, half-zips, polo-collar and crochet sweaters, and the sweater-and-skirt sets. Then the necklines: turtleneck, mock-neck and cowl-neck sweaters, including the pumpkin-spice cowl necks and the Maxis Match turtlenecks. And the seasonal shelf: Christmas, Santa and family Christmas sweaters that also live on the Christmas page, the Snowy Escape recolours, and the fall sweater sets.\n\nTwo practical notes. Most of these are tops, but a few are full-body outfits or sets split into a top and a bottom in the catalog, so check the creator page for the matching half before you install one piece. And many knits are made for the Cold Weather outfit category: assign them there in Create a Sim and your Sims will change into them when Seasons drops the temperature.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the sweaters people already run, or scroll for the single-item finds the big roundups never reach.",
    filter: {
      // 100 SFW Sims 4 mods on the `sweater` theme per the 2026-12-07 dry run
      // (101 tagged; one row is Sims 4 NSFW and is filtered out here).
      // Re-verify against production after Quinn's --apply.
      themesAny: ['sweater'],
    },
    expectedCount: 100,
    // tops-cc 3 → 4, jackets-coats-cc 3 → 4, winter-cc 4 → 5 inbound.
    related: ['tops-cc', 'jackets-coats-cc', 'winter-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // sweater cc" intent (690 landing sessions 11-09→12-06, mostly
    // Pinterest), this page owns browse/filter intent. /sims-4-sweater-cc/ is
    // live (HTTP 200, verified 2026-12-07) and is not in vercel.json.
    blogUrl: '/sims-4-sweater-cc/',
  },
  {
    // Rowan, 2026-11-01 (E316, Tier 0 — registry entry in the existing
    // pattern). GSC 10-02→10-29: a 41-query piercing family ("sims 4 cc
    // piercings" 6 impr, "sims 4 belly piercing" 5, "sims 4 navel piercing"
    // 4, "sims 4 lip piercing cc" 3, "sims 4 eyebrow piercing cc" 3 …) =
    // 81 impressions / 0 clicks at position 8–31, every landing one of four
    // legacy articles (/sims-4-piercings/ holds the head terms at 24–50;
    // belly, lip and nose articles the narrow ones at 8–22). The only browse
    // page touched was jewelry-cc: 1 impression at 52 — 439 rows bury the
    // piercings under necklaces and earrings. The four articles carry 982
    // landing sessions / 7d (GA4 10-24→10-30: belly 624, piercings 215,
    // nose 86, lip 57). The theme is TITLE-ONLY (lib/piercingThemeRules.ts,
    // keyword counts and rejections in its comment); 0 rows carried it
    // before the 2026-11-01 retag (100 added, 0 stripped, every row read).
    // Inbound: jewelry-cc, goth-cc and tattoos, each repointed from a slot
    // whose target keeps ≥2 inbound links.
    slug: 'piercings-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Piercings',
    heading: 'Sims 4 Piercings CC',
    metaTitle: 'Sims 4 Piercings CC — Browse 90+ Septum, Nose, Lip & Belly Piercings | MustHaveMods',
    metaDescription:
      'Browse 90+ Sims 4 piercing CC picks in one grid: septums, nose rings and studs, lip piercings and snake bites, belly bars, ear piercing sets and full face sets, sorted by downloads.',
    tagline: 'Septums, nose rings, lip studs, belly bars and ear sets',
    intro:
      'The base game has no piercings to speak of — a couple of packs added a nose stud and a few earrings, and that is the whole shelf. Every septum, snake bite and belly bar you see on a Gallery sim is custom content, and most of it is scattered across a dozen single-set creator releases that the big jewelry roundups mention once and move on from.\n\nThis collection is every piercing in our catalog in one grid: 100 sets, sorted by downloads, and every one of them says piercing (or septum, nose ring, nose stud, belly ring, lip ring, lip stud) in its own title. That last part is deliberate — a hoop earring or an ear cuff is jewelry, not a piercing, and those live on the jewelry page instead. Roughly a third of the grid is nose and septum work (diamond butterflies, stretched septums, captive beads, high-nostril sets), a quarter is belly and navel bars including the skin-matched "basic skins" versions, and the rest splits between lip studs, angel bites and snake bites, multi-slot ear sets, and the big all-in-one collections like Carly Piercings and the Piercing Ultimate Collection that cover a whole face at once.\n\nTwo practical notes. Most piercings occupy CAS accessory slots that other CC also wants — a septum and a pair of glasses can fight over the same slot, and the usual symptom is one of them vanishing in-game rather than an error. And belly piercings are usually skin overlays rather than accessories, so check the creator\'s page for which skin tones a set was painted for before you install it on a dark-skinned sim.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link. Sort by downloads for the sets half the community already has, or scroll for the single-slot releases the roundups never reach.',
    filter: { themesAny: ['piercing'] },
    expectedCount: 100,
    related: ['jewelry-cc', 'goth-cc', 'tattoos'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // piercings" intent (215 landing sessions / 7d, GSC head terms at
    // position 24–50 with 0 clicks over 10-02→10-29), this page owns
    // browse/filter intent. /sims-4-piercings/ is live (HTTP 200, verified
    // 2026-11-01) and is not in vercel.json.
    blogUrl: '/sims-4-piercings/',
  },
  {
    // Rowan, 2026-11-05 (E343, Tier 0 — registry entry in the existing
    // pattern). GSC 10-06→11-02: the "plumbob override / replacement" family
    // (35 queries — "plumbob override sims 4" 70 impr, "sims 4 plumbob
    // override" 63, "plumbob replacement sims 4" 46, "sims 4 plumbob
    // replacement" 26, "star plumbob" 11, "2d plumbob" 11) = ≈310
    // impressions / 15 clicks, 295 of them on the legacy article
    // /sims-4-plumbob-replacements/ at position 9.1 (5.4% CTR). GA4
    // 10-29→11-04: that article 156 landing sessions, plus 8 organic landings
    // on /games/sims-4/?search=plumbob — people already arrive wanting a
    // browse grid. No page existed; 0 rows carried a plumbob tag (12 of the
    // 26 are contentType NULL, so no type facet could ever have backed it).
    // The theme is TITLE-ONLY (lib/plumbobThemeRules.ts, keyword counts and
    // rejections in its comment); 26 added / 0 stripped on 2026-11-05, every
    // row read. Inbound: loading-screens and gshade-presets, repointed from
    // poses and skin-details, which keep 5 and 4.
    slug: 'plumbob-overrides',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Plumbob Overrides',
    heading: 'Sims 4 Plumbob Overrides',
    metaTitle: 'Sims 4 Plumbob Overrides — Browse 25+ Custom Plumbob Replacements | MustHaveMods',
    metaDescription:
      'Browse 25+ Sims 4 plumbob overrides and recolors in one grid: 2D, star, Sanrio, animal and loading-screen plumbob replacements that swap the green diamond over your Sim, sorted by downloads.',
    tagline: 'Custom plumbobs, recolors and loading-screen plumbob swaps',
    intro:
      'The plumbob is the one piece of the Sims 4 interface you see in every single frame of play, and the base game gives you exactly one: a green diamond that turns yellow or red with your Sim\'s mood. A plumbob override swaps that diamond for something else — a different colour, a flat 2D version, or a completely different shape floating over your active Sim\'s head — without touching anything else in the game.\n\nThis collection is every plumbob override in our catalog in one grid, and every one of them says plumbob in its own title. That last part is deliberate: a plumbob T-shirt or a plumbob-shaped desk ornament is merch, not a mod, and is left off. The shelf splits two ways. Shape swaps: stars, angel wings, paw prints, fish cakes and leaves, Hello Kitty, My Melody, Pochacco and other Sanrio characters, and one-offs like a golden card from Sultan\'s Game. Recolors: white, baby pink, dark green, Valentine and fruit-themed plumbobs, plus the loading-screen plumbob recolors that creators release alongside a matching loading screen.\n\nTwo practical notes. Plumbob overrides replace the same game asset, so only one works at a time — if you install two, the one that loads last wins, and the usual symptom is the "wrong" one showing up rather than an error. And some overrides only affect the colour of the active Sim\'s plumbob if you change the playeractivecolor values in the [Plumbob] section of Default.ini in your Bin folder; the creator page says when that applies.\n\nEverything in this grid is Sims 4 only and filtered to SFW. Sort by downloads for the ones people already run, or scroll for the single-file finds the big roundups never reach.',
    filter: { themesAny: ['plumbob'] },
    expectedCount: 26,
    // 2026-11-07 (E373): 'poses' → 'hello-kitty-cc' (poses keeps 5
    // inbound). 5 of the 26 plumbobs are Sanrio (Hello Kitty, My Melody,
    // Pochacco, Sanrio ramen bowl) and all of them are on that page too.
    related: ['loading-screens', 'gshade-presets', 'hello-kitty-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // plumbob replacements" intent (156 landing sessions / 7d, position 9.1),
    // this page owns browse intent. /sims-4-plumbob-replacements/ is live
    // (HTTP 200, verified 2026-11-05) and is not in vercel.json.
    blogUrl: '/sims-4-plumbob-replacements/',
  },
  {
    // Rowan, 2026-11-06 (E362, Tier 0 — registry entry in the existing
    // pattern). A browse page for heels, the sub-type the shoes-cc hub's own
    // title and meta already promise (E339) but whose 633-row grid buries:
    // the top 48 by downloads hold 4 heels. Demand: the legacy article
    // /sims-4-heels-cc/ drew 256 impressions / 12 clicks at position 10.8
    // (GSC 2026-10-07 → 11-03; "sims 4 heels cc", "high heels", "platform",
    // "pleaser" and "stripper heels" variants at pos 4.5–26). The theme is
    // TITLE-ONLY (lib/heelsThemeRules.ts, accepted and rejected words with
    // counts in its comment); 121 rows tagged / 0 stripped on 2026-11-06,
    // 118 SFW Sims 4; top 30 by downloads hand-read 30/30 heeled footwear.
    // Inbound: female-clothes (651 landing sessions 10-23 → 11-05, the
    // busiest collection page; repointed from clothes-cc, which keeps
    // male-clothes + cc) and shoes-cc (repointed from hair-cc, which keeps
    // y2k-cc, eyes-cc and cc). Appended after the contentType pages because
    // a themesAny entry scores specificity 1, so every heel keeps its shoes /
    // clothes breadcrumb and gains this one as "Also in".
    slug: 'heels-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Heels CC',
    heading: 'Sims 4 Heels CC',
    metaTitle: 'Sims 4 Heels CC — Browse 110+ Stilettos, Platforms, Pumps & Heeled Boots | MustHaveMods',
    metaDescription:
      'Browse 110+ Sims 4 heels CC in one grid: stilettos, platform heels, pumps, wedges, strappy sandals, Mary Janes and heeled boots from Mermalade, Madlen and more, sorted by downloads.',
    tagline: 'Stilettos, platforms, pumps, wedges and heeled boots',
    intro:
      'Heels are the shoe category EA keeps getting wrong. The base game has a handful of pumps with a mesh that clips through flared trousers, a couple of strappy sandals, and nothing that looks like what people actually wear on a night out. That is why heels are one of the most downloaded kinds of Sims 4 CC, and also why they are hard to find: in a general shoes grid they sit between hundreds of sneakers, boots and slippers.\n\nThis collection is only heels: 118 pairs, sorted by downloads, and every one of them says heel, stiletto or pumps in its own title. That rule is deliberate. A dress whose description mentions "the perfect heels to go with it" is not a pair of shoes, and stiletto nails are a nail shape, so neither shows up here. About a fifth of the grid is heeled boots (knee-high, over-the-knee, ankle and cowboy-heel styles). There are a dozen platforms, eight wedges, and a run of Mary Janes, mules, peep-toes and strappy heeled sandals. The rest is classic stilettos and pumps.\n\nMermalade made 23 of these, more than anyone else on the page, with Madlen, LVNDRCC, ShakeProductions and VentaStudio next.\n\nTwo practical notes. Heels are the shoes most likely to clip. An alpha-style stiletto rarely sits flat on a maxis-match body preset, and very high platforms can push a Sim\'s feet through the floor in some animations. Check the creator\'s page for which body or slider a pair was built on. And many of these are swatch-heavy single releases, so sort by downloads for the pairs everyone already has, then scroll for the finds the big roundups never mention.\n\nEverything in this grid is Sims 4 only and filtered to SFW.',
    filter: { themesAny: ['heels'] },
    expectedCount: 118,
    related: ['shoes-cc', 'female-clothes', 'wedding-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // heels" intent (256 impr / 12 clk, pos 10.8, 28d to 11-03); this page
    // owns browse intent. /sims-4-heels-cc/ is live (HTTP 200, verified
    // 2026-11-06) and is not in vercel.json.
    blogUrl: '/sims-4-heels-cc/',
  },
  {
    // Rowan, 2026-11-07 (E373, Tier 0 — registry entry in the existing
    // pattern). GSC 10-07→11-04: the legacy article /sims-4-hello-kitty-cc/
    // drew 1,230 impressions / 18 clicks at position 7.9 (1.5% CTR) on the
    // "hello kitty sims 4 cc" / "sims 4 sanrio cc" family. No browse page
    // existed; 0 rows carried a Sanrio tag and the 29 rows sit in 13 content
    // types, so no type facet could back it. The theme is TITLE-ONLY
    // (lib/sanrioThemeRules.ts, keyword counts and rejections in its
    // comment); 29 added / 0 stripped on 2026-11-07, every row read.
    // Inbound: nails-cc (was skin-details, keeps 3) and plumbob-overrides
    // (was poses, keeps 5) — 4 of the 29 are nail sets and 4 are plumbobs.
    slug: 'hello-kitty-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Hello Kitty CC',
    heading: 'Sims 4 Hello Kitty & Sanrio CC',
    metaTitle: 'Sims 4 Hello Kitty CC — Browse 25+ Sanrio Clothes, Nails, Decor & Plumbobs | MustHaveMods',
    metaDescription:
      'Browse 25+ Sims 4 Hello Kitty and Sanrio CC in one grid: My Melody, Cinnamoroll, Pompompurin and Pochacco nails, outfits, vanities, posters, CAS backgrounds and plumbob overrides, sorted by downloads.',
    tagline: 'Hello Kitty, My Melody, Cinnamoroll and the rest of the Sanrio crew',
    intro:
      'Hello Kitty CC is one of those niches every Sims player either ignores completely or collects obsessively. The base game has nothing Sanrio in it, so every bow-wearing vanity, pastel fridge and Cinnamoroll pajama set in a Sims 4 save comes from a custom content creator, and they are scattered across dozens of Patreon posts, Tumblr pages and nail-set roundups.\n\nThis collection puts them in one grid. Every item here names Hello Kitty, Sanrio or a Sanrio character in its own title: My Melody, Cinnamoroll, Pompompurin, Pochacco and friends. That rule is deliberate. A generic cat-ear headband or a "kitty" print dress is not Hello Kitty, and "kawaii" is an aesthetic, not the brand, so neither shows up here. If you want the wider pastel look, the Y2K page is the next stop.\n\nThe shelf splits three ways. Build/buy: a Hello Kitty makeup vanity with a matching chair, a desk set with a PC, mirror and plush head, a fridge, posters, a My Melody wallpaper and a set of Sanrio plushies. CAS: Hello Kitty and Sanrio nail sets (the most downloaded items on the page), sweaters, tops, a swimsuit, jeans, bucket hats, bags, Pompompurin and Cinnamoroll sleepwear, plus Sanrio-themed CAS backgrounds for your Create-a-Sim screen. Interface: Hello Kitty, My Melody, Pochacco and Sanrio ramen-bowl plumbob overrides, and a My Melody phone override.\n\nTwo practical notes. Plumbob overrides replace the same game file, so only one works at a time; pick a favourite. And most of these are single releases from small creators, so sort by downloads to see what other players already use, then scroll for the one-off finds.\n\nEverything in this grid is Sims 4 only and filtered to SFW.',
    filter: { themesAny: ['sanrio'] },
    expectedCount: 29,
    related: ['plumbob-overrides', 'nails-cc', 'y2k-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // Hello Kitty CC" intent (1,230 impr / 18 clk, pos 7.9, 28d to 11-04);
    // this page owns browse intent. /sims-4-hello-kitty-cc/ is live (HTTP
    // 200, verified 2026-11-07) and is not in vercel.json.
    blogUrl: '/sims-4-hello-kitty-cc/',
  },
  {
    // Rowan, 2026-11-09 (E382, Tier 0 — registry entry in the existing
    // pattern). A browse page for hats. The `hats` CONTENT TYPE cannot back
    // it: 276 rows, only 64.5% with a hat word in the title, and 10 of its
    // top 24 are not hats (a Coach bag at #2, map replacements, hairstyles).
    // The theme is TITLE-ONLY (lib/headwearThemeRules.ts, accepted, excluded
    // and rejected words with counts in its comment); 153 rows tagged / 0
    // stripped on 2026-11-09, 152 SFW Sims 4, every ADD row read.
    // Demand: the legacy article /sims-4-hats-cc/ drew 201 impressions / 4
    // clicks at position 11.7 (GSC 2026-10-09 → 11-05) and 281 GA4 landing
    // sessions 2026-10-26 → 11-08.
    // Inbound: male-clothes (739 landing sessions 10-26 → 11-08; repointed
    // from shoes-cc, which keeps female-clothes + heels-cc) and jewelry-cc
    // (repointed from tattoos, which keeps skin-details + piercings-cc).
    // Appended after the contentType pages because a themesAny entry scores
    // specificity 1, so every hat keeps its own breadcrumb.
    slug: 'hats-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Hats CC',
    heading: 'Sims 4 Hats CC',
    metaTitle: 'Sims 4 Hats CC — Browse 150+ Caps, Beanies, Cowboy Hats & Bonnets | MustHaveMods',
    metaDescription:
      'Browse 150+ Sims 4 hats CC in one grid: baseball and trucker caps, beanies, cowboy and witch hats, bucket hats, silk bonnets and snapbacks, sorted by downloads.',
    tagline: 'Caps, beanies, cowboy hats, witch hats and bonnets',
    intro:
      'Hats are the accessory the base game forgets. Create a Sim has a few baseball caps, a beanie or two and whatever a pack happened to ship with, which is why a cowboy hat for a ranch save or a silk bonnet for a bedtime routine almost always means a trip to a creator\'s Patreon or Tumblr. And hats are hard to find once you go looking, because a general accessories list buries them between bags, glasses and earrings.\n\nThis collection is only headwear: 152 finds, sorted by downloads, and every one of them says hat, cap, beanie, bonnet, snapback, visor, helmet, bandana or headwear in its own title. That rule is deliberate. A dress whose description mentions \"a matching hat\" is not a hat, a lamp called Lamp Of Many Hats is a lamp, and crowns and tiaras are jewelry, so none of them show up here. When the hat is one piece of a costume or an outfit set, it stays off the page too.\n\nCaps are the deepest shelf at 29 (baseball, trucker, snapback, flat and skull caps), followed by 23 cowboy and western hats, 13 witch hats, 12 beanies, 7 bucket hats and 7 sleep and silk bonnets. Nine are made for toddlers, children or infants, and the rest of the grid is one-off sun hats, newsboys, fur hats, novelty animal hats and a few riding helmets. The most downloaded item is a Nike skull cap.\n\nTwo practical notes. Most hats hide part of the hair, and a hat built on one hairline can clip through a long or voluminous style, so check the creator\'s page for a hat-compatible hair or a hair-hider version. And hats occupy one CAS slot, so a hat and a hair accessory from a different creator can fight over the same space.\n\nEverything in this grid is Sims 4 only and filtered to SFW. Sort by downloads for the hats everyone already has, then scroll for the single releases the big roundups never mention.',
    filter: { themesAny: ['headwear'] },
    expectedCount: 152,
    related: ['male-clothes', 'jewelry-cc', 'witch-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // hats" intent (201 impr / 4 clk, pos 11.7, 28d to 11-05); this page
    // owns browse intent. /sims-4-hats-cc/ is live (HTTP 200, verified
    // 2026-11-09) and is not in vercel.json.
    blogUrl: '/sims-4-hats-cc/',
  },
  {
    // Rowan, 2026-11-11 (E393, Tier 0 — registry entry in the existing
    // pattern). A browse page for Victorian-era CC. No content type or AI
    // theme covered it; the theme is TITLE-ONLY (lib/victorianThemeRules.ts,
    // accepted and rejected words with counts in its comment). 44 rows
    // tagged / 0 stripped on 2026-11-11, 44 SFW Sims 4, every ADD row read.
    // Demand: three legacy articles with no browse page. GSC 2026-10-12 →
    // 11-08: /sims-4-victorian-cc/ 232 impr / 4 clk (pos 10.9),
    // /sims-4-victorian-furniture-cc/ 83 / 2 (pos 10.2),
    // /sims-4-victorian-house/ 28 / 1. GA4 landing sessions 10-28 → 11-10:
    // 102 + 137 + 34.
    // Inbound: goth-cc (repointed from nails-cc) and furniture-cc (repointed
    // from build-cc).
    // Appended after the contentType pages because a themesAny entry scores
    // specificity 1, so every Victorian mod keeps its own breadcrumb.
    slug: 'victorian-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Victorian CC',
    heading: 'Sims 4 Victorian CC',
    metaTitle: 'Sims 4 Victorian CC — Browse 40+ Gowns, Gothic Furniture & Manors | MustHaveMods',
    metaDescription:
      'Browse 40+ Sims 4 Victorian CC finds in one grid: gowns and suit jackets, gothic bedroom and parlor furniture, paintings, lace gloves, and Victorian houses and manors, sorted by downloads.',
    tagline: 'Gowns, gothic furniture, manors and lace gloves',
    intro:
      'Victorian is the era Sims 4 keeps almost getting right. The base game and its packs give you a few ornate pieces here and there, a gothic manor in Forgotten Hollow, a dress that is close but not quite, and nothing that adds up to a whole household from the 1800s. That is why a Victorian save, whether it is a period legacy, a haunted manor or a modern gothic townhouse, ends up built almost entirely out of custom content.\n\nThis page is every find in our catalog whose title says Victorian, in one grid sorted by downloads. It spans the whole game rather than one CAS slot. On the build side there are furniture sets and single pieces (an obsidian bedroom, a loveseat, a fireplace, a working washstand, a range for the kitchen), paintings and portraits for the walls, and a long shelf of houses, manors and lots to drop straight into a world. On the CAS side there are gowns and dresses, suit jackets for adults and boys, lace gloves, a necklace, a hair-and-hat set, nails, shoes and makeup, and even a dress for your cat.\n\nA few of the biggest sets come in matching pieces. The Modern Victorian Gothic releases run across bedroom furniture, a fireplace, clothing, nails, shoes and a crown, so you can dress the sim and furnish the room from one creator. Houses and lots usually need the packs listed on their download page, so check those before you place one.\n\nIf you want Regency rather than Victorian (Bridgerton gowns, empire waists, 1810s ballrooms), that is a different era with its own CC and it is not mixed in here. Everything in this grid is Sims 4 only, filtered to SFW, and linked to the creator\'s own download page.',
    filter: { themesAny: ['victorian'] },
    expectedCount: 44,
    related: ['goth-cc', 'furniture-cc', 'witch-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // Victorian CC" intent (232 impr / 4 clk, pos 10.9, GSC 10-12 → 11-08);
    // this page owns browse intent. /sims-4-victorian-cc/ is live (HTTP 200,
    // verified 2026-11-11) and is not in vercel.json.
    blogUrl: '/sims-4-victorian-cc/',
  },
  {
    // Rowan, 2026-11-13 (E404, Tier 0 — registry entry in the existing
    // pattern). A browse page for nursery CC behind the legacy article
    // /sims-4-nursery-cc/, which had 1,125 landing sessions in 14 days (GA4
    // 10-30 → 11-12: 976 Pinterest, 127 organic search) and no browse page.
    // GSC 10-14 → 11-10: 45 impr / 1 clk at position 33.8.
    // The `nursery` theme was the last room theme still read from the shared
    // blog-post description (ROOM_THEME_RULES): 100 rows, 45.0% title-
    // supported, a pregnancy overhaul mod at card #5. Moved to TITLE-ONLY
    // (lib/nurseryThemeRules.ts, accepted and rejected words with counts) and
    // applied 2026-11-13: add 4 / strip 53, every ADD row read; 51 rows, 51/51
    // SFW Sims 4, top 24 by downloads hand-read 24/24 nursery.
    // Inbound: kids-cc (repointed from furniture-cc) and pregnancy-mods
    // (repointed from poses).
    // Appended after the contentType pages because a themesAny entry scores
    // specificity 1, so every nursery mod keeps its own breadcrumb.
    slug: 'nursery-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Nursery CC',
    heading: 'Sims 4 Nursery CC',
    metaTitle: 'Sims 4 Nursery CC — Browse 50+ Nursery Sets, Cribs & Changing Tables | MustHaveMods',
    metaDescription:
      'Browse 50+ Sims 4 nursery CC finds in one grid: full nursery furniture sets, cribs, changing tables, nursery wallpaper, rugs and decor, sorted by downloads.',
    tagline: 'Nursery sets, cribs, changing tables and baby room decor',
    intro:
      'The nursery is the room Sims 4 gives you the least to build with. Infants arrived years after launch with a crib and a short list of matching objects, so the moment a pregnancy save reaches the third trimester, the baby room ends up half-finished or borrowed from a bedroom set that was never meant for it. That is why nursery CC is one of the first things players go looking for once a baby is on the way.\n\nThis page is every find in our catalog whose title says nursery, crib or changing table, in one grid sorted by downloads. That rule is deliberate. A pregnancy mod, an infant gameplay tweak or a toddler outfit that came from the same blog post is not a nursery, so none of them show up here, and toddler rooms are left to the kids collection. Invisible crib and bassinet overrides are left out too, since they are gameplay tools rather than furniture.\n\nMost of the grid is complete nursery sets: crib, dresser, changing table and clutter from one creator, so a single download furnishes the room. The styles cover a lot of ground, from soft pastel and cottage nurseries to woodland and animal themes (a sleepy lion, a deer wallpaper, a Hundred Acre Wood set), boho and vintage rooms, and a goth and a vampire nursery for darker households. Standalone cribs, changing tables, nursery wallpaper and rugs fill in the rest.\n\nTwo practical notes. Some cribs and changing tables are functional and some are decor only, so check the creator\'s page for which one you are getting and for any required packs. And several sets come in parts, so look for a part 2 before you build.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and linked to the creator\'s own download page.',
    filter: { themesAny: ['nursery'] },
    expectedCount: 51,
    related: ['kids-cc', 'pregnancy-mods', 'bedroom-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // nursery CC" intent (1,125 landings 14d, mostly Pinterest); this page
    // owns browse intent. /sims-4-nursery-cc/ is live (HTTP 200, verified
    // 2026-11-13) and is not in vercel.json.
    blogUrl: '/sims-4-nursery-cc/',
    // E458 (Sage, 2026-12-03): host-split casualty, see the kids-cc comment.
    guides: [{ href: '/sims-4-pregnancy-mods/', label: 'Sims 4 pregnancy mods' }],
  },
  {
    // Rowan, 2026-11-17 (E425, Tier 0 — registry entry in the existing
    // pattern). A browse page for living room CC behind the legacy articles
    // /sims-4-living-room-cc/ (384 landing sessions, 335 of them Pinterest)
    // and /sims-4-cozy-living-room-cc/ (53), GA4 10-20 → 11-16, no browse
    // page behind either. GSC 10-17 → 11-14: 31 impr / 0 clk at position 24.6.
    // The `living-room` theme was a SUBSTRING rule over title + the shared
    // blog-post description ('den' matched "garden" and "Denim"): 1,459 rows,
    // 112 (7.7%) title-supported, "Tus & Lus Slippers" at card #1. Moved to
    // TITLE-ONLY (lib/livingRoomThemeRules.ts, accepted and rejected words with
    // counts) and applied 2026-11-17: add 27 / strip 1,338, every ADD row read;
    // 148 rows, 1 pinned NSFW from its own mod text (E425, erotic wall-art
    // prints), 147 SFW Sims 4. Top 24 by downloads hand-read 24/24 living room.
    // Inbound: furniture-cc (repointed from kitchen-cc) and kitchen-cc
    // (repointed from decor-cc).
    // Appended after the contentType pages because a themesAny entry scores
    // specificity 1, so every living-room mod keeps its own breadcrumb.
    slug: 'living-room-cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Living Room CC',
    heading: 'Sims 4 Living Room CC',
    metaTitle: 'Sims 4 Living Room CC — Browse 140+ Living Room Sets & Sofas | MustHaveMods',
    metaDescription:
      'Browse 140+ Sims 4 living room CC finds in one grid: full living room sets, sofas, sectionals, loveseats, TV units and living room decor, sorted by downloads.',
    tagline: 'Living room sets, sofas, loveseats and living room decor',
    intro:
      "The living room is the room every Sims 4 build is judged by. It is the first thing you see when the lot loads and where your sims spend every evening, and the base game gives you only a handful of sofas that all share the same frame. Living room CC is how builders get past that: matching sofa and armchair sets, coffee tables, TV units and the clutter that makes the room look lived in.\n\nThis page is every find in our catalog whose title says living room, sitting room, sofa, couch or loveseat, in one grid sorted by downloads. That rule is deliberate. Until this page existed, our living room tag was read from the blog post a mod came from, and it had spread to slippers, jeans, lashes, body presets and gameplay mods. Fewer than one in ten of those rows was a living room. None of them are here. Pose packs staged on a sofa are left out too, because they are animations, not furniture.\n\nMost of the grid is complete living room sets: sofa, armchair, coffee table, side tables, shelving and decor from one creator, so a single download furnishes the room. The styles range from modern and minimalist to Japandi, retro and mid-century, boho, coastal, Victorian, gothic and seasonal rooms dressed for Christmas or Valentine's Day. Standalone sofas, sectionals, sofa beds and loveseats fill in the rest, along with TV units, a fireplace, curtains and sofa pillows.\n\nTwo practical notes. Big sets often ship in parts, so look for a part 2 before you build. And some functional pieces depend on a specific pack, so check the creator's page for requirements.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and linked to the creator's own download page.",
    filter: { themesAny: ['living-room'] },
    expectedCount: 147,
    related: ['decor-cc', 'build-cc', 'bedroom-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // living room CC" intent (384 landings 28d, mostly Pinterest); this page
    // owns browse intent. /sims-4-living-room-cc/ is live (HTTP 200, verified
    // 2026-11-17) and is not in vercel.json.
    blogUrl: '/sims-4-living-room-cc/',
  },
  {
    // Sage, 2026-11-13 (E400, Tier 0 — registry entry in the existing
    // pattern). A browse page for whole houses and lots. build-cc excludes
    // lots on purpose ("it holds the objects, not the builds") and no other
    // page covered them. Demand: six legacy articles with no browse page drew
    // 387 Organic Search + Referral + AI Assistant landings in 28 days (GA4
    // 10-14 → 11-10): /sims-4-houses/ 163, /sims-4-castles/ 81,
    // /sims-4-hotel-lots/ 42, /sims-4-family-house/ 39, /sims-4-modern-houses/
    // 29, /sims-4-cottage-houses/ 27.
    // Facet cleaned first: all 983 SFW Sims 4 lot/residential/commercial/
    // community rows were read and 277 (28.2%; residential alone 45.9%) were
    // not lots — walls, windows, EA packs, furniture, gameplay mods. Pinned in
    // scripts/lib/hand-audited-content-types.ts and applied (rollback file
    // reports/funnel/catalog-e400-lots-apply-2026-11-13.json). After: 706
    // rows, 690 free; collection-hub-eligibility --family=lots top 48 ELIGIBLE
    // (0 adult, 0 off-type).
    // Rejected the same day: a gameplay-mods hub (the first E400 candidate).
    // Its pre-committed grade was NOT ELIGIBLE: Wonderful Whims and Cuddle and
    // Bath Together are still SFW-flagged in the top 30 (isNSFW is Rowan's
    // lane). Do not ship it until that grade passes.
    // Inbound: build-cc (repointed from decor-cc, which keeps 4) and witch-cc
    // (repointed from goth-cc, which keeps 3).
    slug: 'houses-lots',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Houses & Lots',
    heading: 'Sims 4 Houses & Lots',
    metaTitle: 'Sims 4 Houses & Lots — Browse 700+ Family Homes, Castles & Community Lots | MustHaveMods',
    metaDescription:
      'Browse 700+ Sims 4 houses and lots in one grid: family homes, starter builds, castles, farmhouses, cafés, gyms, hotels and hospitals, sorted by downloads.',
    tagline: 'Family homes, starter builds, castles and community lots',
    intro:
      'Building a whole house is the slowest thing you can do in Sims 4, and the gallery is the fastest way to get one. But the gallery is hard to search, and the best builds are often posted on a creator\'s own site with a download link instead. This page gathers the houses and lots in our catalog into one grid, sorted by downloads.\n\nThere are 706 here, and 690 of them are free. Most are homes, from starter and tiny houses to family homes, modern villas, farmhouses, 24 ranches and 26 witch cottages. 27 are castles and palaces. The rest are community and venue lots: restaurants, cafés and shops, hotels, gyms, 12 police stations, hospitals, schools and a campus. Creators with long shelves include plumbobkingdom, xogerardine, simZmora, Moniamay72, Merin Martini and RayDesign9.\n\nWe read every row before building this page, and about a quarter of what the catalog had filed as a lot was something else. Walls, windows, doors and wallpaper are not here. Furnished single rooms, furniture sets, EA packs and gameplay mods are not here either. If you want objects to fill a house you already built, the build CC page holds those.\n\nTwo practical notes. Most lots list the packs they were built with, and a lot placed without them will be missing objects, so check the download page before you place it. Also check the lot size, because a 40×30 build will not fit a 20×20 plot.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and linked to the creator\'s own download page.',
    filter: { contentTypeIn: ['lot', 'residential', 'commercial', 'community'] },
    expectedCount: 706,
    // 2026-11-15 (E418): 'witch-cc' → 'gameplay-mods' (lot traits and lot
    // gameplay live there; witch-cc keeps its other sources).
    related: ['build-cc', 'furniture-cc', 'gameplay-mods'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // houses" intent (163 landings 28d); this page owns browse intent.
    // All six legacy URLs are live (HTTP 200, verified 2026-11-13) and none
    // is in vercel.json.
    blogUrl: '/sims-4-houses/',
    guides: [
      { href: '/sims-4-castles/', label: 'Sims 4 castles and palaces' },
      { href: '/sims-4-family-house/', label: 'Sims 4 family houses' },
      { href: '/sims-4-modern-houses/', label: 'Sims 4 modern houses' },
      { href: '/sims-4-cottage-houses/', label: 'Sims 4 cottage houses' },
      { href: '/sims-4-hotel-lots/', label: 'Sims 4 hotel lots' },
      // E458 (Sage, 2026-12-03): the host-split casualty. The blog.* twin of
      // /sims-4-hospital-lots/ took 157 Google clicks / 4,517 impr at pos 7.8
      // in Sep 2026; after the Q13 301 (2026-10-06) the apex URL took 6 clicks
      // / 317 impr at pos 14.7 in Nov, and URL Inspection lists only the
      // redirect and pregnancy-mods as referrers. A lot-shaped hub is its
      // most on-topic source.
      { href: '/sims-4-hospital-lots/', label: 'Sims 4 hospital lots and builds' },
    ],
  },
  {
    // Rowan, 2026-11-19 (E438, Tier 0 — registry entry in the existing
    // pattern). Sits BEFORE gameplay-mods on purpose: both score specificity
    // 0 for a career row, registry order breaks the tie, so every SFW career
    // /mods/[id] page takes this breadcrumb and gameplay-mods is its second
    // link. Demand: the legacy listicle /sims-4-career-mods/ landed 1,421
    // organic + AI + referral sessions in 28d (GA4 10-22→11-18; 1,020 organic
    // search 10-30→11-18, almost all Bing — Google GSC 28d gives it 4 clicks /
    // 85 impressions at pos 43) and had no browse hub; the gameplay-mods hub
    // links it as a guide but files careers among 500 other mods. Ceiling,
    // from first-28d hub capture of its legacy article (christmas-cc 26%,
    // piercings 12%, wedding 8%, plumbob 4.5%): 1,421 × 10–25% ≈ 140–355
    // sessions in the first 28d; mature hubs hold 30–60% (skin-details 61%,
    // loading-screens 55%). Facet fixed first: `career` held 8 rows while 45
    // career-titled rows sat in gameplay-mod (32), decor (6), workout (3),
    // furniture, clutter, script-mod and NULL — description inference from
    // bakery / gym posts. Title-only rule in lib/careerContentTypeRules.ts
    // (56 title hits, 53 accepted, 3 CC rows vetoed: a police uniform, DNA
    // earrings, a police-department lot); applied 2026-11-19 (45 rows,
    // rollback reports/funnel/career-retag-2026-11-19.csv). Two adult careers
    // from /sims-4-custom-active-careers/ flagged NSFW
    // (reports/funnel/triage/e438-rollback.json). Grade after:
    // collection-hub-eligibility --content-type=career --family=gameplay
    // --watchlist=gameplay --top=48 → ELIGIBLE (51 SFW rows, 0 adult, 0
    // off-type in the top 48; all 48 read by hand).
    // Inbound: gameplay-mods + kids-cc `related`, the career breadcrumb.
    slug: 'career-mods',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Career Mods',
    heading: 'Sims 4 Career Mods',
    metaTitle: 'Sims 4 Career Mod Finder — Browse 50+ Custom & Active Careers | MustHaveMods',
    metaDescription:
      'Browse 50+ Sims 4 career mods in one grid: active careers, teen job packs, career megapacks and career overhauls, sorted by downloads and linked to the creator.',
    tagline: 'Active careers, teen jobs, megapacks and career overhauls',
    intro:
      'The base game ships with a short list of careers and most of them are rabbit holes. Career mods fix both problems: they add new jobs, and the active ones let you follow your sim to work and play the shift. This page is every career mod in our catalog in one grid, sorted by how often people download it.\n\nThere are 51 here and all 51 are free. The most downloaded are the big ones: the OBGYN active career, the Model career, the Turbo Careers pack that turns base-game rabbit holes into active workplaces, and the Midnitetech career megapack. Below those you get single careers such as Stylist, Military, Plastic Surgeon, Dentist, Real Estate, Psychologist and a Naruto ninja career, active careers like the Freelance Chef, Doggy Daycare, Lifeguard and Dog Groomer, several police careers, and a shelf of teen job packs that give teenagers camp counselor, lifeguard and newspaper jobs instead of adult careers. A few mods change the career system itself: Career Overhaul, Career Day Overhaul and the Career Aptitude Test, plus a work-from-home tweak for the base-game careers. Creators here include adeepindigo, ItsKatato, MarlynSims, asiashamecca, MesmericSimmer and ilkavelle.\n\nWhat is not here: career-themed clothing, uniforms and lots have their own pages, and adult careers are filtered out. Trait mods, aspirations and the rest of the gameplay shelf are on the gameplay mods page.\n\nOne practical note. Custom careers depend on the game version and on each other less than script mods do, but a career pack and a career overhaul that both edit the same base-game career will fight. Check the creator\'s page for the current version before you install.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and linked to the creator\'s own download page.',
    filter: { contentType: 'career' },
    // Counted on prod 2026-11-19 with the page's own where (gameVersion +
    // !isNSFW) after the retag and the two NSFW flags: 51, 51 free.
    expectedCount: 51,
    related: ['gameplay-mods', 'pregnancy-mods', 'kids-cc'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // career mods" intent; this page owns browse intent. All URLs below are
    // live (HTTP 200, verified 2026-11-19) and none is in vercel.json.
    blogUrl: '/sims-4-career-mods/',
    guides: [
      { href: '/sims-4-custom-active-careers/', label: 'Sims 4 custom active careers' },
      { href: '/sims-4-teen-jobs/', label: 'Sims 4 teen jobs and careers' },
      { href: '/sims-4-school-mods/', label: 'Sims 4 school mods' },
    ],
  },
  {
    // Rowan, 2026-11-15 (E418/E419, Tier 0 — registry entry in the existing
    // pattern). The gameplay hub Sage rejected on 11-13 (houses-lots comment
    // above), shipped now that its pre-committed grade passes.
    // Demand: the gameplay-family legacy articles have no browse page and drew
    // ≈4,051 organic-search landings in 28 days (GA4 10-17→11-13):
    // /sims-4-career-mods/ 1,366, /sims-4-gameplay-mods/ 936 (+609 social),
    // /sims-4-teen-mods/ 663, /sims-4-mods-for-realistic-relationships/ 447,
    // /sims-4-trait-mods/ 234, /sims-4-pregnancy-mods/ 148,
    // /sims-4-quality-of-life-mods/ 118, /best-sims-4-mods/ 109. GSC (Google,
    // 10-16→11-12): "sims 4 mods" 351 impressions at pos 39.5, "the sims 4
    // mods" 115 at 38, "best sims 4 mods" 51 at 30 — no page owns the head term.
    // Gate fixed first (E418): Wonderful Whims, Cuddle and Bath Together and
    // "Wicked Whims – Menstrual Cycle Feature" pinned isNSFW=true from their
    // mod text (HAND_AUDITED_NSFW, applied to prod with rollback file
    // reports/funnel/triage/e418-rollback.json), and 15 gameplay rows that
    // OFF_TYPE_RE.gameplay mis-flags on a word ("Bed", "Hair", "Kitchen",
    // "Lot") pinned on-type by id in HAND_AUDITED_ON_TYPE. After:
    // collection-hub-eligibility --content-type=gameplay-mod,script-mod,career
    // --family=gameplay --watchlist=gameplay --top=48 → ELIGIBLE (511 SFW rows after E419,
    // 0 adult, 0 off-type in the first-paint 48; all 48 read by hand).
    // E419, same day: the first homepage cover was "Teen Romance Mod" (#1),
    // a teen + young-adult "mess around" mod; it, its second catalog row and
    // a Wicked Whims animation pack were pinned NSFW (rollback file
    // reports/funnel/triage/e419-rollback.json). Ruling, not a pin: "Teen
    // Pregnancy and Drama" (now #1) stays SFW — family-reaction storylines,
    // no explicit content or Wicked Whims dependency in its text — and so do
    // the ~20 mods that only tweak base-game WooHoo (queued for the operator).
    // Inbound: pregnancy-mods, houses-lots and career-mods `related`, plus the
    // primary breadcrumb of every SFW gameplay/script /mods/[id] page (career
    // rows take the career-mods breadcrumb since E438; this page is their
    // second link).
    slug: 'gameplay-mods',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'Gameplay Mods',
    heading: 'Sims 4 Gameplay Mods',
    metaTitle: 'Sims 4 Gameplay Mod Finder — Browse 500+ Gameplay, Trait & Career Mods | MustHaveMods',
    metaDescription:
      'Browse 500+ Sims 4 gameplay mods in one grid: life and pregnancy overhauls, teen and school mods, traits, careers, lot traits and script mods, sorted by downloads.',
    tagline: 'Life overhauls, traits, careers, teen mods and script mods',
    intro:
      'Custom content changes what your sims look like. Gameplay mods change what they do, and that is usually the reason a save gets interesting again after a few hundred hours. This page is every gameplay mod in our catalog in one grid, sorted by how often people download it.\n\nThere are 521 here, and 520 of them are free. 435 are gameplay mods, 35 are script mods and 51 are careers, which also have their own page. The most downloaded are the life-sim overhauls: teen life and teen pregnancy mods, realistic pregnancy and childbirth, mental health and healthcare, and relationship mods built around exes, cheating and love triangles. Below those you get dozens of trait mods, school and preschool mods, lot traits, cooking and grocery mods, and the utility mods most players install first, such as MC Command Center and UI Cheats Extension. Creators with long shelves here include KiaraSims4Mods, LittleMsSam, Lumpinou, PolarBearSims, Ravasheen and TwistedMexi.\n\nWhat is not here: CC, lots and builds have their own pages, and adult mods are filtered out. That includes any mod that needs an adult mod to work and any mod that pairs teens with adults romantically, even when the title sounds innocent. We read those mods\' own descriptions rather than trusting the name.\n\nTwo practical notes. Script mods break after most game patches, so check the creator\'s page for a version that matches your game before you install. And never run two mods that change the same system, such as two pregnancy overhauls, in one save.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and linked to the creator\'s own download page.',
    filter: { contentTypeIn: ['gameplay-mod', 'script-mod', 'career'] },
    // Counted on prod 2026-11-19 with the page's own where (gameVersion +
    // !isNSFW), after the E438 career retag (45 rows → career, 12 of them
    // from outside this family) and two NSFW flags: 435 + 35 + 51 = 521,
    // 520 free. (2026-11-15, pre-E438: 467 + 36 + 8 = 511.)
    expectedCount: 521,
    related: ['pregnancy-mods', 'houses-lots', 'career-mods'],
    // Differentiated pair: the legacy listicle keeps the editorial "best
    // gameplay mods" intent (936 organic + 609 social landings 28d); this page
    // owns browse intent. All URLs below are live (HTTP 200, verified
    // 2026-11-15) and none is in vercel.json.
    blogUrl: '/sims-4-gameplay-mods/',
    guides: [
      { href: '/sims-4-career-mods/', label: 'Sims 4 career mods' },
      { href: '/sims-4-teen-mods/', label: 'Sims 4 teen mods' },
      { href: '/sims-4-mods-for-realistic-relationships/', label: 'Sims 4 mods for realistic relationships' },
      { href: '/sims-4-trait-mods/', label: 'Sims 4 trait mods' },
      { href: '/sims-4-quality-of-life-mods/', label: 'Sims 4 quality of life mods' },
      // E458 (Sage, 2026-12-03): host-split casualty, see the houses-lots
      // comment. Hospital lots are where the health/doctor gameplay mods
      // this hub's readers ask for are played.
      { href: '/sims-4-hospital-lots/', label: 'Sims 4 hospital lots and builds' },
    ],
  },
  {
    // Sage, 2026-10-11 (E182, Tier 1 — new structural page). The top-level
    // hub from the 7-query category gap (competitors-2026-10.md): nothing on
    // the site answers the bare head term. GSC 09-11→10-08: "sims 4 cc",
    // "cc sims 4", "the sims 4 cc", "cc the sims 4" = 439 impressions /
    // 19 clicks, 395 of them landing on the homepage at position 31.9–40.5;
    // "custom content sims 4" family ≈70 impressions at 40–56; "cc finds"
    // 20 at 22–50. The legacy listicle /sims-4-cc/ draws 27 impressions at
    // position 35.0.
    //
    // `hub: true` keeps it out of mod-level memberships (see the type), and
    // the page renders a link to every other collection above the grid.
    // Appended last so registry order never puts it ahead of a sibling.
    slug: 'cc',
    game: 'Sims 4',
    gameSlug: 'sims-4',
    title: 'CC Finds',
    heading: 'Sims 4 CC',
    metaTitle: 'Sims 4 CC Finder — Browse 13,600+ Custom Content Finds | MustHaveMods',
    metaDescription:
      'Every Sims 4 CC find in one filterable grid — 13,600+ hair, clothes, skin, makeup, furniture and decor downloads sorted by downloads, links checked. 11,700+ are free.',
    tagline: 'Hair, clothes, skin, makeup, furniture, and decor in one grid',
    hub: true,
    intro:
      "Most Sims 4 custom content searches start broad and get specific fast. You want CC, then you want hair, then you want braids that work on a teen sim and don't clip through a hoodie. This page is the broad end of that: every CC find in our catalog in one grid, sorted by how often people actually download it. The category links above the grid take you to the narrow end.\n\nThere are 13,656 finds here as of today. Create-a-Sim is most of it — about 11,400 between hair (just over 2,000 on its own), full outfits, tops, bottoms, dresses, shoes, accessories and jewelry, makeup, skin overlays and details, tattoos, eyes, brows and lashes, body presets and poses. Build and buy is the other 2,200: furniture, decor, clutter, plants, rugs, wall art and lighting. 11,781 of them are free.\n\nWhat is not here is gameplay. Script mods, careers, gameplay overhauls and whole-house lots live in the main finder; this grid is the stuff your sims wear and the stuff you put in their houses. Holiday finds are left out too, because that category mixes decorations with event mods, and the holiday and Halloween collections already sort them.\n\nThe names that come up most often are Madlen, Severinka, SIMcredible!, Syboulette, Mermalade, Dissia and Pralinesims — creators who release in sets, so one download tends to cover a whole outfit or a whole room. The top of the download counts is streetwear, braids and skin packs; scroll down and you reach the single releases the big roundup posts never get to.\n\nTwo practical notes. Check a creator's page for required packs and for multi-part sets before you download. And keep an eye on art style: alpha (realistic) and Maxis Match CC look out of place next to each other, so pick one per save.\n\nEverything in this grid is Sims 4 only, filtered to SFW, and checked for a working download link.",
    filter: {
      // CAS 11,423 (incl. poses / CAS backgrounds / loading screens 1,213)
      // + build/buy 2,233 = 13,656 SFW Sims 4 mods, 11,781 free — counted on
      // prod 2026-10-11 with the page's own where (gameVersion + !isNSFW).
      // Spot-checked: top 24 by downloads are 24/24 CC (tops, makeup,
      // furniture, hair, skin, body presets, poses); a 10-row sample at
      // offset 6,000 is 10/10 hair.
      // Excluded on purpose: `holidays` (502 — its top 10 includes "Holiday
      // Drama Mod" and "More Holiday Traditions", gameplay mods), every
      // gameplay/script/career type, `lot` / `residential` / `commercial` /
      // `community` / `builds` (lots, not objects), the ambiguous small
      // themes (`workout`, `gym`, `royals`, `princess`, `easter`, `infant`,
      // `food`, `vehicles`, `entertainment`, `outdoor`, `pregnancy`) and
      // the 827 NULL rows — a missing tag is not evidence of CC.
      contentTypeIn: [
        'hair',
        'full-body',
        'tops',
        'bottoms',
        'dresses',
        'shoes',
        'accessories',
        'jewelry',
        'hats',
        'glasses',
        'watches',
        'makeup',
        'eyebrows',
        'eyes',
        'lashes',
        'eyeliner',
        'lipstick',
        'blush',
        'nails',
        'skin',
        'tattoos',
        'beard',
        'facial-hair',
        'preset',
        // 2026-10-25 (E272): the 90 GShade/ReShade rows this hub already
        // counted under `preset` moved to `ui-preset`; listing it keeps the
        // hub's population (and its 13,600+ copy) unchanged.
        'ui-preset',
        'body-preset',
        'poses',
        'cas-background',
        'loading-screen',
        'pet-accessories',
        'pet-clothing',
        'furniture',
        'decor',
        'clutter',
        'plants',
        'rugs',
        'wall-art',
        'lighting',
        'pet-furniture',
      ],
    },
    expectedCount: 13656,
    related: ['hair-cc', 'clothes-cc', 'build-cc'],
    // Differentiated pair: "The Best Sims 4 CC" (/sims-4-cc/) keeps the
    // editorial picks intent; this page owns browse/filter intent. Live 200,
    // self-canonical, not redirected (checked 2026-10-11).
    blogUrl: '/sims-4-cc/',
    // E366 (Pip, 2026-11-07): Bing-losing guide with no inbound link from any
    // Next.js page. Bing-index sessions (bing/yahoo/ddg/ecosia/brave organic,
    // GA4) 10-09→10-22 → 10-23→11-05: /new-sims-4-mods-2026/ 1,621 → 1,256
    // (the largest single Bing loss on the site), /black-sims-4-cc/ 412 → 374.
    guides: [
      { href: '/new-sims-4-mods-2026/', label: 'Best new Sims 4 mods of 2026' },
      { href: '/black-sims-4-cc/', label: 'Best Black Sims 4 CC' },
    ],
  },
];

/**
 * Lookup a collection by slug for a given game.
 * Returns null if not found (server should 404).
 */
export function getCollection(gameSlug: string, topicSlug: string): CollectionDefinition | null {
  const allCollections: CollectionDefinition[] = [...SIMS4_COLLECTIONS];
  return (
    allCollections.find((c) => c.gameSlug === gameSlug && c.slug === topicSlug) || null
  );
}

/**
 * Get all collections for a game. Used by sitemap generation and
 * the games page to build collection navigation.
 */
export function getCollectionsForGame(gameSlug: string): CollectionDefinition[] {
  if (gameSlug === 'sims-4') return SIMS4_COLLECTIONS;
  return [];
}

/**
 * Get all collection slugs across all games for static param
 * generation and sitemap building.
 */
export function getAllCollectionRoutes(): Array<{ gameSlug: string; topicSlug: string }> {
  return SIMS4_COLLECTIONS.map((c) => ({
    gameSlug: c.gameSlug,
    topicSlug: c.slug,
  }));
}

/**
 * Convert a CollectionFacetQuery into a Prisma `where` fragment.
 * Returns a where clause to be merged with `gameVersion` + safety
 * filters (isVerified, isNSFW) by the caller.
 *
 * The magic value `__pregnancy_keyword__` is intercepted here
 * during Phase 1 before the pregnancy facet is backfilled. Phase
 * 1a will replace it with `contentType: 'pregnancy'` after the
 * facet is added and mods are retagged.
 */
export function buildWhereClause(filter: CollectionFacetQuery): Prisma.ModWhereInput {
  const where: Prisma.ModWhereInput = {};

  // Phase 1 temporary: pregnancy keyword fallback. The real facet
  // (`contentType: 'pregnancy'`) is included in the OR so the page
  // automatically picks up mods as the Phase 1a backfill lands —
  // no code change needed when the facet goes live.
  if (filter.contentType === '__pregnancy_keyword__') {
    where.OR = [
      { contentType: 'pregnancy' },
      { title: { contains: 'pregnan', mode: 'insensitive' } },
      { title: { contains: 'maternity', mode: 'insensitive' } },
      { description: { contains: 'pregnan', mode: 'insensitive' } },
    ];
    return where;
  }

  // Phase 1 temporary: witch keyword fallback (same pattern as pregnancy).
  // The real facets (witch theme / spellcaster occult) are in the OR so the
  // page picks up backfilled mods automatically with no code change.
  if (filter.contentType === '__witch_keyword__') {
    where.OR = [
      { themes: { hasSome: ['witch'] } },
      { occultTypes: { hasSome: ['witch', 'spellcaster'] } },
      { title: { contains: 'witch', mode: 'insensitive' } },
      { title: { contains: 'spellcaster', mode: 'insensitive' } },
      { title: { contains: 'cauldron', mode: 'insensitive' } },
      { title: { contains: 'broomstick', mode: 'insensitive' } },
      { description: { contains: 'witch', mode: 'insensitive' } },
    ];
    return where;
  }

  if (filter.contentType) {
    where.contentType = filter.contentType;
  }
  if (filter.contentTypeIn?.length) {
    where.contentType = { in: filter.contentTypeIn };
  }
  if (filter.visualStyle) {
    where.visualStyle = filter.visualStyle;
  }
  if (filter.themesAll?.length) {
    where.themes = { hasEvery: filter.themesAll };
  }
  if (filter.themesAny?.length) {
    where.themes = { hasSome: filter.themesAny };
  }
  if (filter.genderOptionsAny?.length) {
    where.genderOptions = { hasSome: filter.genderOptionsAny };
  }
  if (filter.ageGroupsAny?.length) {
    where.ageGroups = { hasSome: filter.ageGroupsAny };
  }
  if (filter.occultTypesAny?.length) {
    where.occultTypes = { hasSome: filter.occultTypesAny };
  }

  return where;
}

// ============================================================
// Reverse lookup: which collection(s) does a single mod belong to?
//
// Used by /mods/[id] to link each mod-detail page to its collection
// page(s) — visible breadcrumb + BreadcrumbList JSON-LD (E32,
// 2026-09-10). Pure, no DB: it mirrors buildWhereClause() in memory
// so the two never disagree about membership. If you change a filter
// or a keyword fallback above, change the matching branch here.
// ============================================================

/** The subset of Mod fields the reverse lookup reads. */
export type ModFacetInput = {
  gameVersion?: string | null;
  isNSFW?: boolean | null;
  contentType?: string | null;
  visualStyle?: string | null;
  themes?: string[] | null;
  genderOptions?: string[] | null;
  ageGroups?: string[] | null;
  occultTypes?: string[] | null;
  title?: string | null;
  description?: string | null;
};

/** A minimal, client-safe link to a collection page. */
export type CollectionLink = {
  /** Trailing-slash path, e.g. `/games/sims-4/hair-cc/` */
  href: string;
  /** Short title for breadcrumbs / chips, e.g. `Hair CC` */
  title: string;
  slug: string;
  gameSlug: string;
};

/** Canonical relative path for a collection (trailing slash, see next.config.js). */
export function collectionHref(c: Pick<CollectionDefinition, 'gameSlug' | 'slug'>): string {
  return `/games/${c.gameSlug}/${c.slug}/`;
}

function hasSome(values: string[] | null | undefined, wanted: string[]): boolean {
  if (!values?.length) return false;
  return wanted.some((w) => values.includes(w));
}

function hasEvery(values: string[] | null | undefined, wanted: string[]): boolean {
  if (!values?.length) return false;
  return wanted.every((w) => values.includes(w));
}

function containsCI(haystack: string | null | undefined, needle: string): boolean {
  return !!haystack && haystack.toLowerCase().includes(needle.toLowerCase());
}

/**
 * In-memory equivalent of `buildWhereClause(filter)` applied to one mod.
 * Exported for tests; most callers want `getCollectionsForMod`.
 */
export function modMatchesFilter(mod: ModFacetInput, filter: CollectionFacetQuery): boolean {
  if (filter.contentType === '__pregnancy_keyword__') {
    return (
      mod.contentType === 'pregnancy' ||
      containsCI(mod.title, 'pregnan') ||
      containsCI(mod.title, 'maternity') ||
      containsCI(mod.description, 'pregnan')
    );
  }

  if (filter.contentType === '__witch_keyword__') {
    return (
      hasSome(mod.themes, ['witch']) ||
      hasSome(mod.occultTypes, ['witch', 'spellcaster']) ||
      containsCI(mod.title, 'witch') ||
      containsCI(mod.title, 'spellcaster') ||
      containsCI(mod.title, 'cauldron') ||
      containsCI(mod.title, 'broomstick') ||
      containsCI(mod.description, 'witch')
    );
  }

  // Same precedence as buildWhereClause: contentTypeIn overwrites contentType.
  if (filter.contentTypeIn?.length) {
    if (!mod.contentType || !filter.contentTypeIn.includes(mod.contentType)) return false;
  } else if (filter.contentType) {
    if (mod.contentType !== filter.contentType) return false;
  }
  if (filter.visualStyle && mod.visualStyle !== filter.visualStyle) return false;
  // themesAny overwrites themesAll in buildWhereClause; mirror that.
  if (filter.themesAny?.length) {
    if (!hasSome(mod.themes, filter.themesAny)) return false;
  } else if (filter.themesAll?.length) {
    if (!hasEvery(mod.themes, filter.themesAll)) return false;
  }
  if (filter.genderOptionsAny?.length && !hasSome(mod.genderOptions, filter.genderOptionsAny)) {
    return false;
  }
  if (filter.ageGroupsAny?.length && !hasSome(mod.ageGroups, filter.ageGroupsAny)) return false;
  if (filter.occultTypesAny?.length && !hasSome(mod.occultTypes, filter.occultTypesAny)) {
    return false;
  }
  return true;
}

/**
 * Specificity used to pick the *primary* collection for a breadcrumb:
 * a contentType-based collection ("Hair CC") describes what the mod
 * *is*; a theme/occult collection ("Goth CC") describes a style it
 * carries. Lower sorts first.
 */
function filterSpecificity(filter: CollectionFacetQuery): number {
  if (filter.contentType === '__pregnancy_keyword__' || filter.contentType === '__witch_keyword__') {
    return 2; // keyword fallbacks are the loosest match
  }
  if (filter.contentType || filter.contentTypeIn?.length) return 0;
  return 1;
}

/**
 * Every collection this mod would appear in, primary first.
 *
 * Applies the same safety gates as the collection page
 * (`gameVersion` must equal the collection's game, `isNSFW` false), so a
 * mod is only linked to a page that actually lists it. Registry order is
 * preserved within the same specificity tier.
 */
export function getCollectionsForMod(mod: ModFacetInput): CollectionDefinition[] {
  if (mod.isNSFW) return [];
  // Hubs (E182) are parents of the category pages, not a membership: they
  // never appear in a mod's breadcrumb, "Also in" row or BreadcrumbList.
  const matches = SIMS4_COLLECTIONS.filter(
    (c) => !c.hub && c.game === mod.gameVersion && modMatchesFilter(mod, c.filter),
  );
  return matches
    .map((c, i) => ({ c, i, s: filterSpecificity(c.filter) }))
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.c);
}

/** Client-safe projection of `getCollectionsForMod` (no intro text in the bundle). */
export function getCollectionLinksForMod(mod: ModFacetInput): CollectionLink[] {
  return getCollectionsForMod(mod).map((c) => ({
    href: collectionHref(c),
    title: c.title,
    slug: c.slug,
    gameSlug: c.gameSlug,
  }));
}
