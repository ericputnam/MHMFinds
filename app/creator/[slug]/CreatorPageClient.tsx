'use client';

/**
 * CreatorPageClient — interactive shell for /creator/[slug]/.
 *
 * Layout mirrors the collection page (and therefore /mods/[id]) so the
 * Mediavine sidebar shape is identical: container, 3+1 grid, an empty
 * <aside id="secondary"> that Mediavine fills itself. Registered in
 * __tests__/unit/sidebar-sticky-health.test.ts PAGES_WITH_SIDEBAR.
 */

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Home, ExternalLink, BadgeCheck } from 'lucide-react';
import { Navbar } from '../../../components/Navbar';
import { Footer } from '../../../components/Footer';
import { ModGrid } from '../../../components/ModGrid';
import { NewsletterSignup } from '../../../components/NewsletterSignup';
import type { Mod } from '../../../lib/api';
import type { CreatorPageData } from '../../../lib/creators';
import type { RelatedCreator } from '../../../lib/creatorHubRelated';
import type { CreatorHubLink } from '../../../lib/creatorHubLinks';
import type { CreatorOfficialLink } from '../../../lib/creatorOfficialLinks';
import { trackCreatorLinkClick } from '../../../lib/analytics/gtag';
import { creatorHref } from '../../../lib/creatorSlug';
import { badgeHref } from '../../../lib/creatorBadge';
import { reportHref } from '../../../lib/creatorPageReport';
import { CreatorClaimCard } from '../../../components/creator/CreatorClaimCard';
import { GRID_FAVORITE_SOURCES } from '../../../lib/capture/gridFavorite';
import { useGridFavoriteCapture } from '../../../lib/capture/useGridFavoriteCapture';
import { useGridFavoriteIds, isAlreadyFavorited } from '../../../lib/capture/useGridFavoriteIds';

interface CreatorPageClientProps {
  data: CreatorPageData;
  /** Server-resolved peer creators (E113); every slug has a page. */
  related?: RelatedCreator[];
  /** Server-resolved collection hubs the creator's mods are listed in (E292). */
  hubs?: CreatorHubLink[];
  /** Server-derived official off-site links: Patreon / Tumblr / TSR / own site (E435). */
  officialLinks?: CreatorOfficialLink[];
  /** Server-built answer-shaped paragraph (E477, lib/creatorSummary.ts); empty = not printed. */
  summary?: string;
}

export default function CreatorPageClient({
  data,
  related = [],
  hubs = [],
  officialLinks = [],
  summary = '',
}: CreatorPageClientProps) {
  const [mods] = useState<Mod[]>(data.mods);
  const [favorites, setFavorites] = useState<string[]>([]);
  useGridFavoriteIds(setFavorites); // signed-in: fill the hearts of mods already saved
  // E279: a signed-out heart tap goes to the save-intent sign-up and the
  // save completes on return (lib/capture/gridFavorite.ts).
  const { onUnauthorized } = useGridFavoriteCapture(GRID_FAVORITE_SOURCES.creator, (savedId) =>
    setFavorites((prev) => (prev.includes(savedId) ? prev : [...prev, savedId])),
  );

  const handleFavorite = async (modId: string) => {
    const isFavorited = favorites.includes(modId);
    setFavorites((prev) =>
      isFavorited ? prev.filter((id) => id !== modId) : [...prev, modId],
    );
    try {
      const response = await fetch(`/api/mods/${modId}/favorite/`, {
        method: isFavorited ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      // 400 on POST = already saved server-side: keep the optimistic fill.
      if (!response.ok && !isAlreadyFavorited(isFavorited ? 'DELETE' : 'POST', response.status)) {
        setFavorites((prev) =>
          isFavorited ? [...prev, modId] : prev.filter((id) => id !== modId),
        );
        if (response.status === 401) onUnauthorized(modId); // E279: save-intent sign-up, not a dead-end alert
      }
    } catch {
      setFavorites((prev) =>
        isFavorited ? [...prev, modId] : prev.filter((id) => id !== modId),
      );
    }
  };

  const website = data.profile?.website ?? null;
  let websiteHost: string | null = null;
  if (website) {
    try {
      websiteHost = new URL(website).hostname.replace(/^www\./, '');
    } catch {
      websiteHost = null;
    }
  }

  return (
    <div className="min-h-screen bg-mhm-dark text-slate-200 flex flex-col font-sans selection:bg-sims-pink/30 selection:text-white">
      <Navbar />

      <main className="flex-grow">
        {/* Breadcrumbs */}
        <div className="container mx-auto px-4 pt-6">
          <nav className="flex items-center gap-2 text-sm text-slate-400" aria-label="Breadcrumb">
            <Link href="/" className="flex items-center gap-1 hover:text-sims-pink transition-colors">
              <Home size={14} />
              <span>Home</span>
            </Link>
            <ChevronRight size={14} className="text-slate-600" />
            <Link href="/creator/" className="hover:text-sims-pink transition-colors">
              Creators
            </Link>
            <ChevronRight size={14} className="text-slate-600" />
            <span className="text-white font-medium truncate">{data.displayName}</span>
          </nav>
        </div>

        {/* Hero */}
        <header className="container mx-auto px-4 pt-6 pb-8">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-sims-pink mb-2">
              Creator
            </p>
            <h1 className="text-4xl md:text-5xl font-bold text-white mb-3 tracking-tight flex items-center gap-3 flex-wrap">
              {data.displayName}
              {/* Validated-creator marker (E269). Since 2026-11-22 it needs both:
                  the page is owned (CreatorProfile.isVerified through
                  pageProfileFrom()) AND the owner proved an official account
                  or an admin vouched (identityVerified, from creator_proofs).
                  Icon + visible label so the mark reads without a tooltip. */}
              {data.profile?.isVerified && data.identityVerified && (
                <span
                  className="inline-flex items-center gap-1 text-sims-blue text-sm font-semibold tracking-wide"
                  data-testid="creator-verified-mark"
                >
                  <BadgeCheck size={28} aria-hidden="true" />
                  <span>Verified creator</span>
                </span>
              )}
            </h1>
            <p className="text-lg text-slate-400 mb-4">
              {data.totalMods.toLocaleString()} Sims 4 {data.totalMods === 1 ? 'mod' : 'mods'} ·{' '}
              {data.totalDownloads.toLocaleString()} downloads on MustHaveMods
            </p>
            {/* Answer-shaped summary (E477, Nova): the one paragraph a reader
                or an answer engine can quote — who the creator is, what they
                make, their top mods, where they publish. Server-built from
                the page's own data (lib/creatorSummary.ts), so it is in the
                first-paint HTML. A child of the hero <header>, never inside
                the ad anchor; not a capture surface. The claimed profile's
                own bio (below) is the creator's words and stays separate. */}
            {summary && (
              <p className="text-slate-300 leading-relaxed mb-4" data-testid="creator-summary">
                {summary}
              </p>
            )}
            {data.profile?.bio && (
              <p className="text-slate-300 leading-relaxed mb-4">{data.profile.bio}</p>
            )}
            {website && websiteHost && (
              <p className="text-sm text-slate-400">
                Find {data.displayName} at{' '}
                <a
                  href={website}
                  className="text-sims-pink hover:underline inline-flex items-center gap-1"
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                >
                  {websiteHost}
                  <ExternalLink size={12} />
                </a>
              </p>
            )}
            {/* Official links (E435, Nova): the creator's own Patreon / Tumblr /
                TSR / site, derived server-side from the mods' download and
                source URLs (lib/creatorOfficialLinks.ts). A child of the hero
                <header>, never inside the ad anchor; not a capture surface. */}
            {officialLinks.length > 0 && (
              <p className="mt-2 text-sm text-slate-400" data-testid="creator-official-links">
                Find {data.displayName} on{' '}
                {officialLinks.map((l, i) => (
                  <React.Fragment key={l.href}>
                    {i > 0 && <span className="text-slate-600"> · </span>}
                    <a
                      href={l.href}
                      className="text-sims-pink hover:underline inline-flex items-center gap-1"
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      data-platform={l.platform}
                      onClick={() =>
                        trackCreatorLinkClick({
                          creatorSlug: data.slug,
                          platform: l.platform,
                          linkHost: new URL(l.href).hostname,
                        })
                      }
                    >
                      {l.label}
                      <ExternalLink size={12} />
                    </a>
                  </React.Fragment>
                ))}
              </p>
            )}
            {/* Claim card (E122 → E144): the creator's "Claim this page" link
                (claimHref carries the slug, E122) plus a fan-forward "Send them
                this page" copy button. Lives in the hero, a child of <header>,
                never inside the ad anchor. Hidden once a verified profile owns
                the page. */}
            <CreatorClaimCard
              slug={data.slug}
              displayName={data.displayName}
              claimed={Boolean(data.profile?.isVerified)}
            />
            {/* "Featured on MustHaveMods" badge (E269): the embed creators put
                on their own pages, linking back here. Shown on every creator
                page — for an unclaimed one the badge on the creator's own site
                is the ownership proof the claim reviewer looks for. A child of
                the hero <header>, never inside the ad anchor. */}
            <p className="mt-3 text-sm text-slate-400">
              Are you {data.displayName}?{' '}
              <a
                href={badgeHref(data.slug)}
                className="text-sims-pink hover:underline"
                data-testid="creator-badge-link"
              >
                Get your &ldquo;Featured on MustHaveMods&rdquo; badge →
              </a>
            </p>
            {/* Report this page (2026-11-29): the way to say a page is wrong or
                was claimed by someone else. On every creator page, claimed or
                not. A child of the hero <header>, never inside the ad anchor. */}
            <p className="mt-2 text-xs text-slate-500">
              Something wrong here?{' '}
              <a
                href={reportHref(data.slug)}
                className="underline hover:text-sims-pink"
                rel="nofollow"
                data-testid="creator-report-link"
              >
                Report this page
              </a>
            </p>
          </div>
        </header>

        {/* Main + Sidebar layout — mirrors /games/[game]/[topic] and /mods/[id] */}
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
            <div className="lg:col-span-3 min-w-0">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
                <div className="text-slate-400 text-sm">
                  Showing{' '}
                  <span className="text-white font-medium">{mods.length}</span> of{' '}
                  <span className="text-white font-medium">{data.totalMods.toLocaleString()}</span>{' '}
                  mods by {data.displayName}, most downloaded first
                </div>
              </div>

              <ModGrid
                mods={mods}
                loading={false}
                error={null}
                onFavorite={handleFavorite}
                favorites={favorites}
                gridColumns={3}
              />

              {/* Collection hubs (E292, Sage): the /games/sims-4/* pages that
                  list this creator's mods, most-populated first. Plain links
                  from server data, a sibling of the grid, never inside the ad
                  anchor. Every href comes from the collection registry. */}
              {hubs.length > 0 && (
                <nav
                  className="mt-8 pt-6 border-t border-white/10"
                  aria-labelledby="creator-collections-heading"
                  data-testid="creator-collections"
                >
                  <h2 id="creator-collections-heading" className="text-lg font-bold text-white mb-3">
                    Where {data.displayName}&rsquo;s CC lives
                  </h2>
                  <ul className="flex flex-wrap gap-2">
                    {hubs.map((h) => (
                      <li key={h.href}>
                        <a
                          href={h.href}
                          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 hover:border-sims-pink hover:text-sims-pink transition-colors"
                        >
                          <span>{h.title}</span>
                          <span className="text-slate-500">
                            {h.count} by {data.displayName}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}

              {/* Email capture — sibling of the grid, never inside or adjacent
                  to the <aside id="secondary"> ad anchor. source="creator-page"
                  so the scoreboard can attribute adds to this surface. */}
              <div className="mt-12 pt-8 border-t border-white/10">
                <div className="bg-white/5 border border-white/10 rounded-2xl p-6 md:p-8">
                  <p className="text-xs font-semibold uppercase tracking-widest text-sims-pink mb-2">
                    New finds by email
                  </p>
                  <h2 className="text-xl md:text-2xl font-bold text-white mb-1">
                    New mods from creators like {data.displayName}, every two weeks
                  </h2>
                  <p className="text-sm text-slate-400 mb-5">
                    The best new Sims 4 CC drops delivered to your inbox — no spam, unsubscribe anytime.
                  </p>
                  <NewsletterSignup source="creator-page" />
                </div>
              </div>

              {/* Peer creators (E113) — plain links from server data, a
                  sibling of the grid, never inside the ad anchor. Every slug
                  comes from the hub population, so none of these 404. */}
              {related.length > 0 && (
                <nav
                  className="mt-10 pt-8 border-t border-white/10"
                  aria-labelledby="related-creators-heading"
                  data-testid="related-creators"
                >
                  <h2 id="related-creators-heading" className="text-lg font-bold text-white mb-4">
                    More Sims 4 CC creators
                  </h2>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {related.map((c) => (
                      <li key={c.slug}>
                        <a
                          href={creatorHref(c.slug)}
                          className="text-slate-200 hover:text-sims-pink hover:underline"
                        >
                          {c.displayName}
                        </a>
                        <span className="text-slate-500 text-sm">
                          {' '}· {c.mods.toLocaleString()} {c.mods === 1 ? 'mod' : 'mods'}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-sm">
                    <a href="/creator/" className="text-sims-pink hover:underline">
                      Browse all creators A–Z →
                    </a>
                  </p>
                </nav>
              )}
            </div>

            {/* Sidebar column: Mediavine ad anchor.
                MUST NOT add position:sticky/fixed — Mediavine Script
                Wrapper handles stickiness itself. Keep overflow:visible
                and use <aside id="secondary"> so Mediavine auto-detects. */}
            <aside
              id="secondary"
              className="widget-area primary-sidebar hidden lg:block overflow-visible"
              role="complementary"
              aria-label="Sidebar ads"
            >
              {/* Empty — Mediavine auto-fills with its own stacked ad containers. */}
            </aside>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
