/**
 * Creator page — /creator/[slug]/  (Nova, E85, 2026-09-23)
 *
 * One public landing page per creator whose mods are already in the
 * catalog, keyed by a normalised author slug (see lib/creators.ts for why
 * the slug and not the raw author string). Server component so the first
 * paint carries the grid + JSON-LD + the Mediavine anchors.
 *
 * Not a collection page (those are lib/collections.ts registry pages,
 * Rowan's): this surface is the creator-hosting lever — a hosted profile
 * with the creator's mods, download totals and their real off-site link.
 */

import { serializeJsonLd } from '@/lib/jsonLd';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { getCreatorPageData, creatorHref, type CreatorPageData } from '../../../lib/creators';
import { movedCreatorSlug } from '../../../lib/creatorSlug';
import { getRelatedCreators } from '../../../lib/creatorHubRelated';
import { creatorHubLinks } from '../../../lib/creatorHubLinks';
import { creatorOfficialLinks, type CreatorOfficialLink } from '../../../lib/creatorOfficialLinks';
import { creatorSummary } from '../../../lib/creatorSummary';
import { creatorMetaDescription, creatorPageTitle } from '../../../lib/seo/creatorMeta';
import { shareCard } from '../../../lib/seo/shareCard';
import { creatorDateModified } from '../../../lib/sitemapLastmod';
import CreatorPageClient from './CreatorPageClient';

// Author strings change with every ingest and there are ~540 eligible
// creators; render per request rather than pre-building the set.
export const dynamic = 'force-dynamic';

interface CreatorPageProps {
  params: Promise<{ slug: string }>;
}

const SITE = 'https://musthavemods.com';

function canonicalFor(slug: string): string {
  return `${SITE}${creatorHref(slug)}`;
}

export async function generateMetadata({ params }: CreatorPageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCreatorPageData(slug);
  if (!data) return { title: 'Creator not found | MustHaveMods', robots: { index: false } };

  // E267 (Sage, 2026-10-25): title names the creator's real top content
  // types; description names them plus the most-downloaded mods. Replaced a
  // single boilerplate that ran 0.94% CTR at positions 6–10 vs 2.9% for
  // /mods/* in the same bucket (GSC 09-25→10-22). See lib/seo/creatorMeta.ts.
  const title = creatorPageTitle(data);
  const description = creatorMetaDescription(data);
  const canonical = canonicalFor(slug);
  return {
    title,
    description,
    alternates: { canonical },
    // A claimed creator below MIN_MODS_FOR_PAGE gets a page but stays out of the index.
    ...(data.indexable ? {} : { robots: { index: false, follow: true } }),
    // E337: the creator's top mod image is the card (site card if it has none).
    ...shareCard({
      title,
      description,
      url: canonical,
      type: 'profile',
      image: data.mods[0]?.thumbnail || data.mods[0]?.images?.[0] || null,
      imageAlt: data.mods[0]?.title,
    }),
  };
}

function buildJsonLd(data: CreatorPageData, officialLinks: CreatorOfficialLink[], summary: string) {
  const canonical = canonicalFor(data.slug);
  // E435: the creator's own Patreon / Tumblr / TSR / site, derived from the
  // page's mods (lib/creatorOfficialLinks.ts). `url` stays the claimed
  // profile's website; `sameAs` is the catalog-derived set.
  const sameAs = officialLinks.map((l) => l.href);
  const itemList = {
    '@type': 'ItemList',
    numberOfItems: Math.min(data.mods.length, data.totalMods),
    itemListElement: data.mods.slice(0, 20).map((mod, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: `${SITE}/mods/${mod.id}/`,
      name: mod.title,
      image: mod.thumbnail || mod.images?.[0] || undefined,
    })),
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ProfilePage',
        '@id': canonical,
        url: canonical,
        name: `${data.displayName} — Sims 4 CC & Mods`,
        // E355: the same day /sitemap-creators.xml declares for this URL, as a
        // full DateTime — Google types ProfilePage dateModified as DateTime.
        dateModified: creatorDateModified(data.latestModCreatedAt),
        isPartOf: { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'MustHaveMods', url: SITE },
        mainEntity: {
          '@type': 'Person',
          name: data.displayName,
          // E477: the same answer-shaped paragraph the hero prints.
          description: summary,
          ...(data.profile?.website ? { url: data.profile.website } : {}),
          ...(sameAs.length > 0 ? { sameAs } : {}),
        },
        hasPart: itemList,
      },
      itemList,
    ],
  };
}

export default async function CreatorPage({ params }: CreatorPageProps) {
  const { slug } = await params;
  const data = await getCreatorPageData(slug);
  if (!data) {
    // E356: a suffix-split spelling whose mods moved to the creator's one page
    // 308s there instead of 404ing (keeps its landings). Only when no page.
    const moved = movedCreatorSlug(slug);
    if (moved) permanentRedirect(creatorHref(moved));
    notFound();
  }
  // E293: a non-canonical spelling of a folded creator 308s to its one page.
  if (data.redirectTo) permanentRedirect(creatorHref(data.redirectTo));

  // Peer links (E113): resolved here so they are in the first-paint HTML.
  const related = await getRelatedCreators(data.slug);
  // Collection hubs this creator's mods are listed in (E292, Sage): resolved
  // here, in memory, so the links are in the first-paint HTML a crawler reads.
  const hubs = creatorHubLinks(data.mods);
  // Official off-site links (E435, Nova): the creator's own Patreon / Tumblr /
  // TSR / site from the mods' download and source URLs, in memory, so they
  // are in the first-paint HTML and in the Person's sameAs. The claimed
  // profile's website is rendered on its own line, so it is excluded here.
  const officialLinks = creatorOfficialLinks(data.mods, data.profile?.website);
  // Answer-shaped summary (E477, Nova): one factual paragraph — count, real
  // content types, top mods, free share, official platforms — built in
  // memory from the data above, printed in the hero and set as the Person's
  // description. See lib/creatorSummary.ts for the legs it is aimed at.
  const summary = creatorSummary({ ...data, officialLinks });
  const jsonLd = buildJsonLd(data, officialLinks, summary);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <CreatorPageClient data={data} related={related} hubs={hubs} officialLinks={officialLinks} summary={summary} />
    </>
  );
}
