/**
 * Collection Topic Page — /games/[game]/[topic]
 *
 * Curated Pinterest-friendly landing page for a single mod topic
 * (e.g. /games/sims-4/hair-cc). These are the Initiative 1 pages
 * of the Revenue Pivot PRD.
 *
 * Why server component:
 *   - First paint must contain the mod grid HTML for Pinterest
 *     click-through SEO + AI-surface ItemList schema indexing.
 *   - Composite filters (male/female clothes use contentType IN + gender)
 *     aren't supported by the /api/mods endpoint, so we query Prisma
 *     directly here and pass initial data to a client wrapper.
 *   - Mediavine anchors must be in the initial DOM (learned the hard
 *     way — see CLAUDE.md "Render ad anchors on first paint").
 *
 * See tasks/prd-revenue-pivot/PRD-revenue-pivot.md for full strategy.
 */

import { serializeJsonLd } from '@/lib/jsonLd';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import {
  getCollection,
  getAllCollectionRoutes,
  buildWhereClause,
  getCollectionsForGame,
  collectionHref,
  type CollectionDefinition,
} from '../../../../lib/collections';
import { prisma } from '../../../../lib/prisma';
import { getGameFromSlug } from '../../../../lib/gameRoutes';
import { collectionBreadcrumbJsonLd, collectionMetadata } from '../../../../lib/seo/collectionMetadata';
import { getCollectionCreators } from '../../../../lib/collectionCreators';
import { collectionLastmod } from '../../../../lib/sitemapLastmod';
import { seasonalGuideLinks } from '../../../../lib/seasonalGuideLinks';
import CollectionPageClient from './CollectionPageClient';
import type { Mod } from '../../../../lib/api';
// INITIAL_PAGE_SIZE (48) fills the viewport and exceeds the Pinterest
// "is this page legit?" content threshold; MORE_LINKS_COUNT is the slice
// below it that gets plain crawl links (E84). Both live in one module so
// the test guards the real constants.
import {
  INITIAL_PAGE_SIZE,
  MORE_LINKS_COUNT,
  type ModLink,
} from '../../../../lib/seo/collectionMoreLinks';

interface CollectionPageProps {
  params: Promise<{ game: string; topic: string }>;
}

export async function generateStaticParams() {
  return getAllCollectionRoutes().map((r) => ({
    game: r.gameSlug,
    topic: r.topicSlug,
  }));
}

export async function generateMetadata({
  params,
}: CollectionPageProps): Promise<Metadata> {
  const { game, topic } = await params;
  const collection = getCollection(game, topic);

  if (!collection) {
    return { title: 'Collection not found | MustHaveMods' };
  }

  // Canonical (trailing slash), RSS alternate, and og:image / twitter:image
  // from the cover registry (E298) — built in lib/seo/collectionMetadata.ts so
  // __tests__/unit/collection-og-image.test.ts can check every registry entry.
  return collectionMetadata(collection);
}

/**
 * Fetch the first page of mods for a collection.
 *
 * Uses buildWhereClause to translate the CollectionFacetQuery into
 * a Prisma where clause, then merges in safety filters (gameVersion,
 * isVerified, isNSFW) that every collection shares.
 */
async function fetchCollectionMods(collection: CollectionDefinition) {
  const whereFromFilter = buildWhereClause(collection.filter);

  const where = {
    ...whereFromFilter,
    gameVersion: collection.game,
    isNSFW: false,
  };

  const orderBy = [{ downloadCount: 'desc' as const }, { createdAt: 'desc' as const }];

  const [mods, totalCount, moreLinks] = await Promise.all([
    prisma.mod.findMany({
      where,
      orderBy,
      take: INITIAL_PAGE_SIZE,
      include: {
        _count: {
          select: { reviews: true, favorites: true, downloads: true },
        },
        creator: true,
      },
    }),
    prisma.mod.count({ where }),
    // The next slice of the same ordering, as id + title only, for the
    // crawlable "More <collection>" link list (E84). A crawler surface
    // degrades to an empty list, never to a failed page.
    prisma.mod
      .findMany({
        where,
        orderBy,
        skip: INITIAL_PAGE_SIZE,
        take: MORE_LINKS_COUNT,
        select: { id: true, title: true },
      })
      .catch((): ModLink[] => []),
  ]);

  return { mods, totalCount, moreLinks: moreLinks as ModLink[] };
}

/**
 * Serialize Prisma mods for the client component. Prisma returns
 * Decimal and Date objects that don't survive the server→client
 * boundary without conversion.
 */
function serializeMods(rawMods: any[]): Mod[] {
  return rawMods.map((m) => ({
    id: m.id,
    title: m.title,
    description: m.description,
    shortDescription: m.shortDescription,
    version: m.version,
    gameVersion: m.gameVersion,
    category: m.category ?? '',
    tags: m.tags ?? [],
    contentType: m.contentType,
    visualStyle: m.visualStyle,
    themes: m.themes ?? [],
    ageGroups: m.ageGroups ?? [],
    genderOptions: m.genderOptions ?? [],
    occultTypes: m.occultTypes ?? [],
    packRequirements: m.packRequirements ?? [],
    thumbnail: m.thumbnail,
    images: m.images ?? [],
    downloadUrl: m.downloadUrl,
    sourceUrl: m.sourceUrl,
    source: m.source ?? '',
    sourceId: m.sourceId,
    author: m.author,
    isFree: m.isFree,
    price: m.price ? String(m.price) : null,
    currency: m.currency,
    isNSFW: m.isNSFW,
    isVerified: m.isVerified,
    isFeatured: m.isFeatured,
    downloadCount: m.downloadCount ?? 0,
    viewCount: m.viewCount ?? 0,
    rating: m.rating ? Number(m.rating) : null,
    ratingCount: m.ratingCount ?? 0,
    createdAt: m.createdAt?.toISOString?.() ?? m.createdAt,
    updatedAt: m.updatedAt?.toISOString?.() ?? m.updatedAt,
    publishedAt: m.publishedAt?.toISOString?.() ?? m.publishedAt ?? null,
    lastScraped: m.lastScraped?.toISOString?.() ?? m.lastScraped ?? null,
    creatorId: m.creatorId,
    creator: m.creator
      ? {
          id: m.creator.id,
          handle: m.creator.handle,
          isVerified: m.creator.isVerified,
        }
      : null,
    _count: {
      reviews: m._count?.reviews ?? 0,
      favorites: m._count?.favorites ?? 0,
      downloads: m._count?.downloads ?? 0,
    },
  }));
}

/**
 * CollectionPage / ItemList JSON-LD. This is the payload that AI
 * search surfaces (Perplexity, Bing Copilot, ChatGPT search) ingest
 * to build their result cards. Google may or may not respect this
 * post-HCU — but it costs nothing to emit.
 *
 * `dateModified` (E354, Sage, 2026-11-06) is the same YYYY-MM-DD this hub's
 * <lastmod> carries in /sitemap-nextjs.xml — both come from
 * collectionLastmod(), so the page and the sitemap cannot disagree about
 * when the hub last changed. Before this the node had no date at all, so an
 * answer engine choosing between hubs had no freshness signal on the page.
 */
function buildJsonLd(
  collection: CollectionDefinition,
  mods: Mod[],
  totalCount: number,
  dateModified: string,
) {
  const canonical = `https://musthavemods.com/games/${collection.gameSlug}/${collection.slug}/`;

  const itemList = {
    '@type': 'ItemList',
    numberOfItems: Math.min(mods.length, totalCount),
    itemListElement: mods.slice(0, 20).map((mod, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: `https://musthavemods.com/mods/${mod.id}/`,
      name: mod.title,
      image: mod.thumbnail || mod.images?.[0] || undefined,
    })),
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': canonical,
        url: canonical,
        name: collection.heading,
        description: collection.metaDescription,
        dateModified,
        isPartOf: {
          '@type': 'WebSite',
          '@id': 'https://musthavemods.com/#website',
          name: 'MustHaveMods',
          url: 'https://musthavemods.com',
        },
        mainEntity: itemList,
      },
      itemList,
      // E312: mirrors the visible Home → game → collection crumbs, same as
      // /mods/[id] has done since E171.
      collectionBreadcrumbJsonLd(collection),
    ],
  };
}

export default async function CollectionPage({ params }: CollectionPageProps) {
  const { game, topic } = await params;

  const gameName = getGameFromSlug(game);
  const collection = getCollection(game, topic);

  if (!gameName || !collection) {
    notFound();
  }

  // The creators block (E302) shares the hub's where-clause and degrades to
  // [] on its own; it must never delay or fail the grid.
  // collectionLastmod never throws (a DB miss falls back to the template date).
  const [{ mods: rawMods, totalCount, moreLinks }, creators, dateModified] = await Promise.all([
    fetchCollectionMods(collection),
    getCollectionCreators(collection),
    collectionLastmod(collection.gameSlug, collection.slug),
  ]);
  const mods = serializeMods(rawMods);

  // Pull sibling collections for the "related" grid at the bottom.
  const allInGame = getCollectionsForGame(game);
  const relatedCollections = collection.related
    .map((slug) => allInGame.find((c) => c.slug === slug))
    .filter((c): c is CollectionDefinition => !!c);

  // A hub (E182) links down to every category page above its grid. Slim
  // projection so the sibling intros stay out of the client bundle.
  const categoryLinks = collection.hub
    ? allInGame
        .filter((c) => !c.hub && c.slug !== collection.slug)
        .map((c) => ({ href: collectionHref(c), heading: c.heading }))
    : [];

  const jsonLd = buildJsonLd(collection, mods, totalCount, dateModified);

  // E441: in-season hub + guides strip (null outside the window and on the
  // season's own hub). Computed here so it is in the served HTML.
  const seasonalLinks = seasonalGuideLinks(collection.slug);

  return (
    <>
      {/* JSON-LD for AI search surfaces (Perplexity, Bing Copilot, ChatGPT) */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <CollectionPageClient
        collection={collection}
        initialMods={mods}
        totalCount={totalCount}
        moreLinks={moreLinks}
        relatedCollections={relatedCollections}
        categoryLinks={categoryLinks}
        creators={creators}
        seasonalLinks={seasonalLinks}
      />
    </>
  );
}
