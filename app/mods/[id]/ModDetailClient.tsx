'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Mod } from '@/lib/api';
import Link from 'next/link';
import {
  Download,
  Eye,
  Star,
  Heart,
  Crown,
  ExternalLink,
  ArrowLeft,
  Calendar,
  Package,
  Tag,
  TrendingUp,
  ChevronRight,
  Home
} from 'lucide-react';
import { AffiliateRecommendations } from '@/components/AffiliateRecommendations';
import { isAffiliatePlacementEnabled } from '@/lib/affiliatePlacements';
import { RelatedMods } from '@/components/RelatedMods';
import type { RelatedModCard } from '@/lib/relatedMods';
import { ModContentSections } from '@/components/ModContentSections';
import { MoreFromCreator } from '@/components/MoreFromCreator';
import { SaveFindsOffer } from '@/components/SaveFindsOffer';
import { ShareButton } from '@/components/ShareButton';
import { ConnectEmailOptIn } from '@/components/ConnectEmailOptIn';
import {
  MEMBER_OPTIN_EVENTS,
  MEMBER_OPTIN_SOURCE,
  readMemberOptInMemory,
  readMemberOptInViews,
  recordMemberOptInView,
  rememberMemberOptIn,
  shouldShowMemberOptIn,
  type MemberOptInMemory,
} from '@/lib/capture/memberEmailOptIn';
import type { CollectionLink } from '@/lib/collections';
import type { MoreFromCreatorData } from '@/lib/creatorMods';
import { buildModBreadcrumb } from '@/lib/seo/modBreadcrumb';
import {
  MOD_DETAIL_FAVORITE_EVENTS,
  MOD_DETAIL_FAVORITE_SOURCE,
  MOD_DETAIL_SAVE_EVENTS,
  MOD_DETAIL_SAVE_SOURCE,
  favoriteSignInHref,
  hasResumeFavoriteMarker,
  hasResumeSaveMarker,
  modDetailPath,
  saveFindsSignInHref,
} from '@/lib/capture/modDetailFavorite';
import { useModFavoriteState } from '@/lib/capture/useModFavoriteState';
import { FAVORITES_PATH } from '@/lib/favoritesPath';
import Image from 'next/image';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface ModDetailClientProps {
  initialMod: Mod;
  /**
   * Collection page(s) that list this mod, primary first. Resolved on the
   * server in page.tsx. Empty when the mod matches no collection.
   */
  collections?: CollectionLink[];
  /**
   * Other mods by the same creator + the creator page href, resolved on
   * the server in page.tsx (E106). null = no block.
   */
  moreFromCreator?: MoreFromCreatorData | null;
  /**
   * Same-facet neighbour mods for "You Might Also Like", resolved on the
   * server in page.tsx (E475). Empty = no block.
   */
  relatedMods?: RelatedModCard[];
}

function fireGtag(name: string, params: Record<string, string>) {
  (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag?.('event', name, params);
}

function InContentAd() {
  // Mediavine injects an ad BETWEEN children of `.mv-ads` — needs ≥2 children.
  return (
    <div className="mv-ads my-6" aria-hidden="true">
      <div />
      <div />
    </div>
  );
}

export default function ModDetailClient({
  initialMod,
  collections = [],
  moreFromCreator = null,
  relatedMods = [],
}: ModDetailClientProps) {
  const router = useRouter();
  const [mod] = useState<Mod>(initialMod);

  // Home › Sims 4 › <Collection> › <Mod>. Same builder feeds the
  // BreadcrumbList JSON-LD in ModJsonLd, so markup and visible trail agree.
  const crumbs = buildModBreadcrumb(
    { id: mod.id, title: mod.title, gameVersion: mod.gameVersion },
    collections,
  );
  const trail = crumbs.slice(0, -1); // all but the current page
  const alsoIn = collections.slice(1, 4); // secondary collections, max 3
  // E138 (Cass, 2026-09-29): hydrated from GET /api/mods/[id]/favorite/ for
  // signed-in visitors only (anonymous visitors make no request), so someone
  // who already saved this mod sees "Favorited" and the saved offer state.
  const [isFavorited, setIsFavorited] = useModFavoriteState(mod.id);
  // E159 (Cass, 2026-10-02): the offer's copy is split by session status —
  // a signed-in visitor is never told to "create a free account". Same
  // context read the hook above already does; no extra request.
  const { data: session, status: sessionStatus } = useSession();
  // E198 (Cass, 2026-10-13): one-click weekly-email opt-in for a signed-in
  // visitor with no remembered answer. `undefined` until the effect reads
  // localStorage after mount, so the server render and first paint never
  // show it; `null` = read, no answer; a value = answered, hidden.
  const [memberOptInMemory, setMemberOptInMemory] = useState<MemberOptInMemory | null | undefined>(undefined);
  // E287: prior unanswered views, read once on mount (before this page's own
  // view is counted), so the page that reads 2 still shows and the next one stops.
  const [memberOptInViews, setMemberOptInViews] = useState(0);
  useEffect(() => {
    const store = typeof window === 'undefined' ? null : window.localStorage;
    setMemberOptInViews(readMemberOptInViews(store));
    setMemberOptInMemory(readMemberOptInMemory(store));
  }, []);
  const rememberMemberAnswer = useCallback((value: MemberOptInMemory) => {
    rememberMemberOptIn(typeof window === 'undefined' ? null : window.localStorage, value);
    if (value === 'dismissed') setMemberOptInMemory(value);
  }, []);
  const showMemberOptIn = shouldShowMemberOptIn({
    sessionStatus,
    email: session?.user?.email,
    remembered: memberOptInMemory,
    views: memberOptInViews,
  });
  // E287: count one view per mod shown, never for a hidden offer.
  useEffect(() => {
    if (showMemberOptIn) recordMemberOptInView(typeof window === 'undefined' ? null : window.localStorage);
  }, [showMemberOptIn, mod.id]);
  const [selectedImage, setSelectedImage] = useState<string | null>(
    initialMod.thumbnail || initialMod.images?.[0] || null
  );

  const handleDownload = () => {
    router.push(`/go/${mod.id}`);
  };

  // E107 (Cass, 2026-09-25) — the favorite button used to be a stub that
  // toggled local state and never called the API, on the page type with the
  // most Next.js sessions. Favorites are what create most registered accounts
  // (68 of this week's 78 owned adds), so a signed-out click is now an
  // account-capture path: 401 → /sign-in/?mode=signup&ref=mod-detail-favorite
  // with a redirect back here carrying `?fav=1`, and the effect below finishes
  // the save on return. Same handler shape as HomePageClient/CollectionPageClient;
  // no DOM added or removed inside the right-column `.mv-ads` wrapper.
  const [favoritePending, setFavoritePending] = useState(false);

  /** POST the favorite. 400 "Already favorited" counts as saved (idempotent). */
  const addFavorite = useCallback(
    async (source: string): Promise<'saved' | 'unauthorized' | 'error'> => {
      const response = await fetch(`/api/mods/${mod.id}/favorite/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (response.status === 401) return 'unauthorized';
      if (response.ok) {
        setIsFavorited(true);
        fireGtag('favorite', { content_type: source, mod_id: mod.id });
        return 'saved';
      }
      if (response.status === 400) {
        setIsFavorited(true);
        return 'saved';
      }
      return 'error';
    },
    [mod.id, setIsFavorited],
  );

  const handleFavorite = async () => {
    if (favoritePending) return;
    setFavoritePending(true);
    try {
      if (isFavorited) {
        const response = await fetch(`/api/mods/${mod.id}/favorite/`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
        });
        if (response.ok) setIsFavorited(false);
        return;
      }
      const outcome = await addFavorite('mod-detail');
      if (outcome === 'unauthorized') {
        fireGtag(MOD_DETAIL_FAVORITE_EVENTS.signinRedirect, {
          content_type: MOD_DETAIL_FAVORITE_SOURCE,
          mod_id: mod.id,
        });
        router.push(favoriteSignInHref(mod.id));
      }
    } catch (error) {
      console.error('Error toggling favorite:', error);
    } finally {
      setFavoritePending(false);
    }
  };

  // E130 (Cass, 2026-09-28) — the "Save this find" offer under the hero
  // image. Same flow as the heart, own ref / marker / event names so the two
  // surfaces read separately: a signed-in click saves and fires `favorite`
  // (source mod-detail-save); a signed-out click fires
  // save_finds_signin_redirect and goes to sign-up with a redirect back here
  // carrying `?fav=save`. Never toggles a favorite off.
  const handleSaveFinds = async () => {
    if (favoritePending || isFavorited) return;
    setFavoritePending(true);
    try {
      const outcome = await addFavorite(MOD_DETAIL_SAVE_SOURCE);
      if (outcome === 'unauthorized') {
        fireGtag(MOD_DETAIL_SAVE_EVENTS.signinRedirect, {
          content_type: MOD_DETAIL_SAVE_SOURCE,
          mod_id: mod.id,
        });
        router.push(saveFindsSignInHref(mod.id));
      }
    } catch (error) {
      console.error('Error saving find:', error);
    } finally {
      setFavoritePending(false);
    }
  };

  // Resume after sign-in: the sign-in page sends the visitor back with
  // `?fav=1` (the heart, E107) or `?fav=save` (the offer, E130). Complete the
  // save once, then strip the marker so a reload or a shared link does not
  // repeat it. A signed-out visitor carrying the marker gets a 401 and
  // nothing else — this path never navigates to sign-in.
  const resumeAttempted = useRef(false);
  useEffect(() => {
    if (resumeAttempted.current) return;
    const viaOffer = hasResumeSaveMarker(window.location.search);
    if (!viaOffer && !hasResumeFavoriteMarker(window.location.search)) return;
    resumeAttempted.current = true;
    (async () => {
      try {
        const outcome = await addFavorite(
          viaOffer ? 'mod-detail-save-after-signin' : 'mod-detail-after-signin',
        );
        if (outcome === 'saved') {
          fireGtag(
            viaOffer ? MOD_DETAIL_SAVE_EVENTS.afterSignin : MOD_DETAIL_FAVORITE_EVENTS.afterSignin,
            {
              content_type: viaOffer ? MOD_DETAIL_SAVE_SOURCE : MOD_DETAIL_FAVORITE_SOURCE,
              mod_id: mod.id,
            },
          );
        }
      } catch (error) {
        console.error('Error resuming favorite:', error);
      } finally {
        window.history.replaceState(null, '', modDetailPath(mod.id));
      }
    })();
  }, [addFavorite, mod.id]);

  return (
    <div className="min-h-screen bg-mhm-dark">
      {/* Header with Breadcrumbs */}
      <div className="bg-mhm-card/80 backdrop-blur-md border-b border-white/10 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4">
          {/* Breadcrumbs */}
          {/*
            Breadcrumb: real <Link>s (crawlable) to the game hub and the
            mod's primary collection page — the middle crumb used to be a
            <button> to the homepage category filter (a query-string URL),
            which no crawler follows and no page canonicalises to. Each
            /mods/[id] page is now one internal link
            into /games/sims-4/<collection>/ (E32, 2026-09-10).
          */}
          <nav className="flex items-center gap-2 text-sm mb-2 flex-wrap" aria-label="Breadcrumb">
            {trail.map((crumb, idx) => (
              <span key={crumb.href} className="flex items-center gap-2">
                <Link
                  href={crumb.href}
                  className="flex items-center gap-1 text-slate-400 hover:text-sims-pink transition-colors"
                >
                  {idx === 0 && <Home size={16} />}
                  <span>{crumb.name}</span>
                </Link>
                <ChevronRight size={16} className="text-slate-500" />
              </span>
            ))}
            <span className="text-white font-medium truncate max-w-xs" aria-current="page">
              {mod.title}
            </span>
          </nav>
          {alsoIn.length > 0 && (
            <p className="text-xs text-slate-500 mb-2 flex items-center gap-2 flex-wrap">
              <span>Also in:</span>
              {alsoIn.map((c) => (
                <Link
                  key={c.href}
                  href={c.href}
                  className="text-slate-400 hover:text-sims-pink transition-colors underline-offset-2 hover:underline"
                >
                  {c.title}
                </Link>
              ))}
            </p>
          )}

          {/* Back Button */}
          <button
            onClick={() => router.push('/')}
            className="flex items-center gap-2 text-slate-300 hover:text-sims-pink transition-colors"
          >
            <ArrowLeft size={18} />
            <span className="font-medium">Back to Browse</span>
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Images */}
          <div className="lg:col-span-2">
            {/* Main Image */}
            <div className="bg-mhm-card border border-white/5 rounded-2xl shadow-lg overflow-hidden mb-6">
              <div className="relative aspect-video overflow-hidden bg-gradient-to-br from-mhm-elevated to-mhm-card">
                {selectedImage ? (
                  <>
                    {/* Creator images come in any shape; object-cover cropped tall and
                        square ones (ErinAOK's gown lost the top of the dress, 2026-11-22).
                        The box keeps its 16:9 size so the page and ads don't move; the
                        whole image shows, over a blurred copy of itself. Same src and
                        sizes, so the browser fetches it once. */}
                    <Image
                      src={selectedImage}
                      alt=""
                      aria-hidden="true"
                      fill
                      sizes="(max-width: 1024px) 100vw, 66vw"
                      className="object-cover scale-110 blur-2xl opacity-60"
                    />
                    <Image
                      src={selectedImage}
                      alt={mod.title}
                      fill
                      priority
                      sizes="(max-width: 1024px) 100vw, 66vw"
                      className="object-contain"
                    />
                  </>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Package size={64} className="text-slate-500" />
                  </div>
                )}

                {/* Badges */}
                <div className="absolute top-4 left-4 flex gap-2">
                  {mod.isVerified && (
                    <div className="bg-gradient-to-r from-amber-400 to-yellow-500 text-white px-3 py-1 rounded-full text-sm font-bold flex items-center gap-1 shadow-lg">
                      <Crown size={14} />
                      Verified
                    </div>
                  )}
                  {mod.isFree && (
                    <div className="bg-gradient-to-r from-green-400 to-emerald-500 text-white px-3 py-1 rounded-full text-sm font-bold shadow-lg">
                      Free
                    </div>
                  )}
                  {!mod.isFree && mod.price && (
                    <div className="bg-sims-pink text-white px-3 py-1 rounded-full text-sm font-bold shadow-lg">
                      ${mod.price}
                    </div>
                  )}
                </div>
              </div>

              {/* Image Gallery */}
              {mod.images && mod.images.length > 0 && (
                <div className="p-4 bg-white/5 border-t border-white/5">
                  <div className="grid grid-cols-4 gap-3">
                    {mod.images.map((image, index) => (
                      <button
                        key={index}
                        onClick={() => setSelectedImage(image)}
                        className={`relative aspect-square rounded-lg overflow-hidden hover:ring-2 hover:ring-sims-pink transition-all ${selectedImage === image ? 'ring-2 ring-sims-pink' : ''
                          }`}
                      >
                        <Image
                          src={image}
                          alt={`${mod.title} - Image ${index + 1}`}
                          fill

                          sizes="(max-width: 1024px) 25vw, 12vw"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/*
              "Save this find" account offer (E130). Directly under the hero
              image — 98% of /mods/* sessions are desktop (7,828 of 7,988,
              09-21→09-27), where this sits level with the action card and
              ~500px down; the right column below the ad wrapper is ~1,100px.
              Sibling of every .mv-ads element, never a child: the right-column
              wrapper that holds the heart is Mediavine's geometry. Replaces
              the E10 email box that used to sit after RelatedMods (0 waitlist
              rows, source mod-detail, in its whole life — killed 09-21).
              E159: copy split by session status; the saved state links to
              the favorites page (FAVORITES_PATH, client-safe module).
            */}
            <SaveFindsOffer
              signedIn={sessionStatus === 'authenticated'}
              saved={isFavorited}
              pending={favoritePending}
              onSave={handleSaveFinds}
              favoritesHref={FAVORITES_PATH}
            />

            {/* E352 (Pip, 2026-11-06): reader-to-reader share link
                (`?via=share`). Same column and same rule as SaveFindsOffer:
                a sibling of every .mv-ads element, never a child. */}
            <div className="mb-6">
              <ShareButton
                path={`/mods/${mod.id}/`}
                title={mod.title}
                contentType="mod"
                itemId={mod.id}
                label="Share this mod"
              />
            </div>

            {/*
              E198 (Cass, 2026-10-13) — one-click weekly-email opt-in for a
              signed-in visitor who has not answered before. 84 of 116
              subscribers came from the sign-up form's opt-in, which Patreon
              OAuth accounts (about half of new accounts) never see and which
              pre-dates ~1,880 existing accounts; this is their on-site ask.
              Same component as E173 on /go, its own source. Sibling of
              SaveFindsOffer above and of the in-content `.mv-ads` element
              below — never inside any `.mv-ads` or the aside (SD-3). The
              component renders its own thank-you line in place; "Not now"
              hides it and is remembered, so nobody is asked twice.
            */}
            {showMemberOptIn && session?.user?.email && (
              <div className="-mt-2 mb-6">
                <ConnectEmailOptIn
                  email={session.user.email}
                  modId={mod.id}
                  source={MEMBER_OPTIN_SOURCE}
                  viewEvent={MEMBER_OPTIN_EVENTS.view}
                  onResult={rememberMemberAnswer}
                  onDismiss={() => rememberMemberAnswer('dismissed')}
                />
              </div>
            )}

            {/* Description Section */}
            <div className="bg-mhm-card border border-white/5 rounded-2xl shadow-lg p-6 mb-6">
              <h2 className="text-2xl font-bold text-white mb-4">About This Mod</h2>
              {/* suppressHydrationWarning: ReactMarkdown parses description HTML on the
                  client; server-rendered output may differ slightly for markdown with
                  embedded HTML entities or unusual whitespace. The mismatch is cosmetic. */}
              <div className="prose prose-invert max-w-none text-slate-300 leading-relaxed" suppressHydrationWarning>
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {mod.description || mod.shortDescription || 'No description available.'}
                </ReactMarkdown>
              </div>
            </div>

            <InContentAd />

            {/* Tags Section */}
            {mod.tags && mod.tags.length > 0 && (
              <div className="bg-mhm-card border border-white/5 rounded-2xl shadow-lg p-6">
                <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <Tag size={20} />
                  Tags
                </h2>
                <div className="flex flex-wrap gap-2">
                  {mod.tags.map((tag, index) => (
                    <Link
                      key={index}
                      href={`/?search=${encodeURIComponent(tag)}`}
                      className="bg-sims-pink/20 text-sims-pink px-3 py-1 rounded-full text-sm font-medium hover:bg-sims-pink/30 transition-colors border border-sims-pink/30"
                    >
                      {tag}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <InContentAd />

            {/* Installation, Compatibility & FAQ — adds scroll depth + H2 ad insertion points */}
            <ModContentSections
              gameVersion={mod.gameVersion}
              category={mod.category}
              title={mod.title}
              author={mod.author}
              isFree={mod.isFree}
              source={mod.source}
            />

            <InContentAd />

            {/* More from Creator — server-resolved (E106) so the sibling-mod
                and /creator/[slug]/ links are crawlable on first paint.
                Sibling of the InContentAd anchors above and below, never a child. */}
            <MoreFromCreator data={moreFromCreator} />

            <InContentAd />

            {/* Related Mods — last block of the left column, server-resolved
                (E475) so its six sibling-mod links are crawlable on first
                paint. Sibling of the InContentAd anchor above, never a child.
                The E10 email box that followed it (source mod-detail) was
                removed by E130: 0 waitlist rows ever. */}
            <RelatedMods mods={relatedMods} />
          </div>

          {/* Right Column - Mod Info & Actions */}
          <div className="lg:col-span-1">
            {/*
              Sidebar in-content ad wrapper. Mediavine injects an ad BETWEEN
              the children of a `.mv-ads` element, so wrapping the Download
              block and Additional Information as two real content siblings
              creates a single high-quality injection point directly adjacent
              to the page's primary CTA. An empty `.mv-ads` with placeholder
              divs did not fill reliably — Mediavine's injector prefers real
              content blocks as neighbors.
            */}
            <div className="mv-ads space-y-6 mb-6">
            {/* Title & Creator */}
            <div className="bg-mhm-card border border-white/5 rounded-2xl shadow-lg p-6">
              <h1 className="text-3xl font-bold text-white mb-4">{mod.title}</h1>

              {/* Creator Info */}
              <div className="flex items-center gap-3 mb-4 pb-4 border-b border-white/10">
                <div className="w-12 h-12 rounded-full bg-sims-pink flex items-center justify-center text-white font-bold text-lg">
                  {(mod.creator?.handle || mod.author || 'U')[0].toUpperCase()}
                </div>
                <div className="flex-1">
                  <p className="text-sm text-slate-400">Created by</p>
                  <p className="font-semibold text-white flex items-center gap-1">
                    {/* Author name links to the creator page (E85) only when
                        that page exists. The href comes from the server-resolved
                        moreFromCreator.creatorHref (lib/creatorMods.ts
                        creatorHrefFor: non-junk slug AND >= MIN_MODS_FOR_PAGE
                        across every spelling). Building it from the author
                        string sent 2-4-mod creators to a 404 (E113). */}
                    {moreFromCreator?.creatorHref ? (
                      <Link
                        href={moreFromCreator.creatorHref}
                        className="hover:text-sims-pink transition-colors"
                      >
                        {mod.creator?.handle || mod.author}
                      </Link>
                    ) : (
                      mod.creator?.handle || mod.author || 'Unknown Creator'
                    )}
                    {mod.creator?.isVerified && (
                      <Crown size={14} className="text-sims-blue" />
                    )}
                  </p>
                </div>
              </div>

              {/* Category & Game Version */}
              <div className="space-y-3 mb-6">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Category</span>
                  <span className="font-semibold text-white">{mod.category}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Game Version</span>
                  <span className="font-semibold text-white">{mod.gameVersion}</span>
                </div>
                {mod.version && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Mod Version</span>
                    <span className="font-semibold text-white">{mod.version}</span>
                  </div>
                )}
              </div>

              {/* Stats */}
              <div className="grid grid-cols-2 gap-4 mb-6 pb-6 border-b border-white/10">
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-yellow-400 mb-1">
                    <Star size={18} className="fill-current" />
                    <span className="font-bold text-lg text-white">
                      {typeof mod.rating === 'number' ? mod.rating.toFixed(1) : '—'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{mod.ratingCount || 0} ratings</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-sims-pink mb-1">
                    <Download size={18} />
                    <span className="font-bold text-lg text-white" suppressHydrationWarning>
                      {(mod._count?.downloads || mod.downloadCount || 0).toLocaleString('en-US')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">downloads</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-red-400 mb-1">
                    <Heart size={18} />
                    <span className="font-bold text-lg text-white" suppressHydrationWarning>
                      {(mod._count?.favorites || 0).toLocaleString('en-US')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">favorites</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-sims-blue mb-1">
                    <Eye size={18} />
                    <span className="font-bold text-lg text-white" suppressHydrationWarning>
                      {(mod.viewCount || 0).toLocaleString('en-US')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">views</p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3">
                <button
                  onClick={handleDownload}
                  className="w-full bg-sims-pink hover:bg-sims-pink/90 text-white py-4 rounded-xl font-bold text-lg flex items-center justify-center gap-2 shadow-lg hover:shadow-xl transition-all duration-300"
                  aria-label={mod.isFree ? 'Download this mod now' : `Download this mod for $${mod.price}`}
                >
                  <Download size={22} />
                  {mod.isFree ? 'Download Now' : `Download - $${mod.price}`}
                </button>

                <button
                  onClick={handleFavorite}
                  disabled={favoritePending}
                  aria-busy={favoritePending}
                  className={`w-full ${isFavorited
                      ? 'bg-sims-pink hover:bg-sims-pink/90 text-white'
                      : 'bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10'
                    } py-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all duration-300`}
                >
                  <Heart size={20} className={isFavorited ? 'fill-current' : ''} />
                  {isFavorited ? 'Favorited' : 'Add to Favorites'}
                </button>

                {mod.sourceUrl && (
                  <a
                    href={mod.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 py-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all duration-300"
                  >
                    <ExternalLink size={20} />
                    View on {mod.source}
                  </a>
                )}
              </div>
            </div>

            {/* Additional Info — second child of the `.mv-ads` wrapper above,
                so Mediavine has a clean injection point between the Download
                block and this card. */}
            <div className="bg-mhm-card border border-white/5 rounded-2xl shadow-lg p-6">
              <h3 className="font-bold text-white mb-4">Additional Information</h3>
              <div className="space-y-3 text-sm">
                {mod.publishedAt && (
                  <div className="flex items-start gap-2">
                    <Calendar size={16} className="text-slate-500 mt-0.5" />
                    <div>
                      <p className="text-slate-400">Published</p>
                      <p className="font-medium text-white" suppressHydrationWarning>
                        {new Date(mod.publishedAt).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric',
                          timeZone: 'UTC',
                        })}
                      </p>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-2">
                  <Package size={16} className="text-slate-500 mt-0.5" />
                  <div>
                    <p className="text-slate-400">Source</p>
                    <p className="font-medium text-white">{mod.source}</p>
                  </div>
                </div>
                {mod.updatedAt && (
                  <div className="flex items-start gap-2">
                    <TrendingUp size={16} className="text-slate-500 mt-0.5" />
                    <div>
                      <p className="text-slate-400">Last Updated</p>
                      <p className="font-medium text-white" suppressHydrationWarning>
                        {new Date(mod.updatedAt).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric',
                          timeZone: 'UTC',
                        })}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
            </div>
            {/* end .mv-ads sidebar wrapper */}

            {/* Affiliate Product Recommendations — off by default since E55
                (2026-09-15, $0 commissions ever); lib/affiliatePlacements.ts.
                Sibling of the .mv-ads wrapper above and of aside#secondary
                below — gating it changes neither. */}
            {isAffiliatePlacementEnabled('mod_page') && mod.themes && mod.themes.length > 0 && (
              <div className="mt-6">
                <AffiliateRecommendations
                  modId={mod.id}
                  themes={mod.themes}
                />
              </div>
            )}

            {/* Mediavine Sidebar Sticky Ad — MUST be last element in sidebar.
                Do NOT add position:sticky/fixed — Mediavine Script Wrapper handles
                stickiness itself. overflow must be visible. */}
            <aside
              id="secondary"
              className="widget-area primary-sidebar hidden lg:block mt-6 overflow-visible"
              role="complementary"
              aria-label="Sidebar ads"
            >
              {/* Empty — Mediavine auto-fills with its own stacked ad containers.
                  Matches WordPress blog sidebar pattern for better Mediavine detection. */}
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
