/**
 * Per-collection <lastmod> for /sitemap-nextjs.xml (E37, 2026-09-12).
 *
 * A sitemap <lastmod> is only useful to Google when it is honest per URL —
 * a single constant across every entry is ignored, and that is exactly what
 * the sitemap did until 2026-09-12 (every URL said 2026-07-03, including
 * collections created in September). Google's last crawl of
 * /games/sims-4/hair-cc/ was 2026-04-29 and it sat in "Crawled - currently
 * not indexed" with no recrawl signal.
 *
 * Lives outside the route file because Next.js only allows HTTP-method and
 * config exports from a route.ts.
 */

import { buildWhereClause, getCollection } from './collections';
import { prisma } from './prisma';

// Homepage shell: SSR shell 2026-09-08 (PR #48); app/page.tsx + HomeCapture
// 2026-10-26, app/layout.tsx + HomeJsonLd 2026-10-27 (#389), HomeCapture
// cadence copy "every two weeks" 2026-11-01 (E314); per-route share card
// 2026-11-05 (E337, #467 — merged with this guard red); HomeJsonLd FAQ reads
// CATALOG_FINDS 2026-11-06 (E364); JSON-LD via serializeJsonLd in app/page.tsx +
// HomeJsonLd 2026-11-11 (operator audit 97ee5083, pushed with this guard red;
// bumped by E405); GA4 surface param on the capture surfaces 2026-11-17 (E426,
// #560 2b647e7f — merged with this guard red; bumped by E430); homepage
// capture strip copy split 2026-12-03 (E461, #609 096b9e58 — merged with this
// guard red; bumped by E457); root-layout robots directives gain
// max-image-preview:large 2026-12-07 (E476). Bump when app-level pages actually
// change — the git guard below fails if you forget.
// HOME_SHELL_LASTMOD in lib/seo/siteLastmod.ts restates this; bump both.
export const APP_LASTMOD = '2026-12-07';

// /games/[game]/[topic] template — trailing-slash canonical fix 2026-07-03;
// og:image on every collection page 2026-10-30 (E298, #410); email-box
// cadence copy "every two weeks" 2026-11-01 (E314); BreadcrumbList JSON-LD
// 2026-11-01 (E312, #437); email capture directly under the grid 2026-11-02
// (E323, #442 1bec59da — merged with this guard red, so 35 hub URLs
// advertised 11-01 for a page that changed 11-02; E329 bumped it 11-04);
// "Share this list" button in the intro header 2026-11-06 (E352);
// CollectionPage JSON-LD gains dateModified 2026-11-06 (E354);
// descriptive anchor on the blog-twin link 2026-11-07 (E367);
// "create a free account" link in the email block 2026-11-09 (E380);
// CollectionPageClient fixes 2026-11-10 (#502) and 2026-11-11 (#519, /api
// trailing slash), JSON-LD via serializeJsonLd 2026-11-11 (97ee5083) — all
// three merged with this guard red; bumped by E405. GA4 surface param on the
// collection capture surface 2026-11-17 (E426, #560 2b647e7f — merged with
// this guard red; bumped by E430).
// Hub template sources changed 2026-12-01 (#599) with this guard red; bumped
// by E457 (Sage, 12-03). Email-capture strip takes the E461-b copy
// 2026-12-07 (E478, Cass — bumped in the same PR, guard green). Bump when
// the template changes.
export const COLLECTION_TEMPLATE_LASTMOD = '2026-12-07';

// /creator/[slug]/ template (E299, Sage, 2026-10-30). Every creator page's
// title + meta changed on 2026-10-27 (E267) and every page gained its
// collection-hub links on 2026-10-30 (E292), while /sitemap-creators.xml
// still dated 526 of 554 entries by their newest mod alone (169 said
// January 2026), so Google had no recrawl signal — /creator/orchiona/ was
// last crawled 2026-09-24. Bump by hand when the creator template changes;
// never derive it from "today". Email-box cadence copy 2026-11-01 (E314).
// Per-route share card 2026-11-05 (E337, #467 — merged with this guard red);
// suffix-split creator spellings folded 2026-11-06 (E356, #471). Bumped by E364;
// ProfilePage JSON-LD gains dateModified 2026-11-06 (E355); that dateModified
// becomes a full ISO 8601 DateTime 2026-11-07 (Search Console "Invalid
// datetime value for dateModified" on Profile pages). Bumped 2026-11-11 for the
// creator-hosted mod file upload (components/creator/HostedFileUpload.tsx).
// Bumped 2026-11-15 for the E413 suffix-split fold of the creator sources
// (#549, 7fd0a815 — merged with this guard red; bumped by E430, Sage,
// 2026-11-17, with a one-off IndexNow push of every /creator/ page).
// Bumped 2026-11-29 for identity proof on claims (#589, 7b6af4dc — merged
// with this guard red) and the "Report this page" link in the hero.
// Bumped 2026-11-30 for the creator-portal restyle (#593, operator session,
// merged with this guard red; bumped by Sage 2026-12-01 with an IndexNow push).
// Bumped 2026-12-01 for creator image uploads in the hosted-file form.
// Bumped 2026-12-07 for the E477 answer-shaped summary paragraph in the hero
// and the Person's description (lib/creatorSummary.ts).
export const CREATOR_TEMPLATE_LASTMOD = '2026-12-07';

/**
 * Which source files each template constant stands for (E303, Sage,
 * 2026-10-31). `__tests__/unit/template-lastmod-git-guard.test.ts` runs
 * `git log -1 --format=%cs -- <paths>` for each entry and fails when the
 * constant is older than the newest commit touching those paths — the
 * failure E299 found by hand (169 creator entries dated January after two
 * template rewrites) and that this guard found again the next day:
 * COLLECTION_TEMPLATE_LASTMOD still said 2026-07-03 after E298 added
 * og:image to every collection page on 2026-10-30, and APP_LASTMOD said
 * 2026-09-08 after the homepage shell changed on 10-26/10-27 (#389).
 *
 * A path listed here must exist; a renamed file is a test failure, not a
 * silent skip. Keep each set to the template itself (route dir, its
 * metadata builder, its own components) — not the data registries, which
 * change whenever a page is *added* and would force a bump that says every
 * existing page changed.
 */
export const TEMPLATE_LASTMOD_SOURCES: ReadonlyArray<{
  name: 'APP_LASTMOD' | 'COLLECTION_TEMPLATE_LASTMOD' | 'CREATOR_TEMPLATE_LASTMOD';
  lastmod: string;
  paths: readonly string[];
}> = [
  {
    // Homepage shell: the page, the root layout it renders inside, and the
    // homepage-only components. HOME_SHELL_LASTMOD in lib/seo/siteLastmod.ts
    // restates this value; bump both.
    name: 'APP_LASTMOD',
    lastmod: APP_LASTMOD,
    paths: [
      'app/page.tsx',
      'app/layout.tsx',
      'components/HomeCapture.tsx',
      'components/HomeJsonLd.tsx',
    ],
  },
  {
    name: 'COLLECTION_TEMPLATE_LASTMOD',
    lastmod: COLLECTION_TEMPLATE_LASTMOD,
    paths: [
      'app/games/[game]/[topic]',
      'lib/seo/collectionMetadata.ts',
      'lib/seo/collectionMoreLinks.ts',
      'lib/seo/blogTwinLabel.ts',
    ],
  },
  {
    name: 'CREATOR_TEMPLATE_LASTMOD',
    lastmod: CREATOR_TEMPLATE_LASTMOD,
    paths: [
      'app/creator/[slug]',
      'components/creator',
      'lib/creators.ts',
      'lib/creatorSlug.ts',
      'lib/creatorMods.ts',
      'lib/creatorBadge.ts',
      'lib/creatorHubLinks.ts',
      'lib/creatorHubRelated.ts',
      'lib/seo/creatorMeta.ts',
    ],
  },
];

/**
 * /creator/[slug]/ lastmod: later of the creator template change and the
 * creator's newest mod (listCreators().latest), as YYYY-MM-DD. Lives here,
 * not in the route file, because Next.js only allows HTTP-method and config
 * exports from a route.ts.
 */
export function creatorLastmod(latest: Date | string | null | undefined): string {
  const newest = latest ? toDateStamp(new Date(latest)) : null;
  return laterOf(CREATOR_TEMPLATE_LASTMOD, newest);
}

/**
 * ProfilePage JSON-LD `dateModified` for /creator/[slug]/: the same day
 * creatorLastmod() gives /sitemap-creators.xml, as a full ISO 8601 DateTime
 * (midnight UTC, explicit offset).
 *
 * Google types ProfilePage dateCreated/dateModified as DateTime, not Date.
 * E355 emitted the bare YYYY-MM-DD stamp, and on 2026-11-07 Search Console
 * reported "Invalid datetime value for \"dateModified\"" on Profile pages.
 * The sitemap keeps the date-only stamp (W3C Datetime allows it there); only
 * the JSON-LD needs the time part, and the day is unchanged so the two still agree.
 */
export function creatorDateModified(latest: Date | string | null | undefined): string {
  return toJsonLdDateTime(creatorLastmod(latest));
}

/** YYYY-MM-DD stamp → ISO 8601 DateTime at 00:00:00 UTC ("2026-11-07T00:00:00+00:00"). */
export function toJsonLdDateTime(stamp: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(stamp)) throw new Error(`not a YYYY-MM-DD stamp: ${stamp}`);
  return `${stamp}T00:00:00+00:00`;
}

/** YYYY-MM-DD in UTC. */
export function toDateStamp(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Later of two YYYY-MM-DD stamps (string compare is safe for this shape). */
export function laterOf(a: string, b: string | null | undefined): string {
  if (!b) return a;
  return b > a ? b : a;
}

/**
 * Newest mod *created* inside a collection, as a date stamp — or null if
 * the DB is unreachable or the collection is empty.
 *
 * Why createdAt and not updatedAt: a maintenance job touches ~500 rows a
 * day, so max(updatedAt) is "today" for 17 of 18 collections (probed
 * 2026-09-12). createdAt varies honestly (2026-01-25 for the oldest
 * collections, 2026-09-10 for hair-cc), which is the whole point.
 *
 * Never throws: a DB hiccup must not turn the sitemap into a 500 — a
 * crawler that gets an error may not come back for a while.
 */
export async function newestModCreatedAt(
  gameSlug: string,
  topicSlug: string,
): Promise<string | null> {
  const collection = getCollection(gameSlug, topicSlug);
  if (!collection) return null;
  try {
    const agg = await prisma.mod.aggregate({
      where: {
        ...buildWhereClause(collection.filter),
        gameVersion: collection.game,
        isNSFW: false,
      },
      _max: { createdAt: true },
    });
    const newest = agg._max.createdAt;
    return newest ? toDateStamp(newest) : null;
  } catch {
    return null;
  }
}

/** Collection page lastmod: later of the template date and the newest mod. */
export async function collectionLastmod(
  gameSlug: string,
  topicSlug: string,
): Promise<string> {
  return laterOf(
    COLLECTION_TEMPLATE_LASTMOD,
    await newestModCreatedAt(gameSlug, topicSlug),
  );
}
