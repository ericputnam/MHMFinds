'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Download, ArrowLeft, Loader2, Clock, Info, Package, Crown, ShieldCheck, AlertTriangle } from 'lucide-react';
import { formatBytes } from '@/lib/modFiles/constants';
import { downloadedHintFor, installStepsFor, stepSegments } from '@/lib/installSteps';
import { useSession, signIn } from 'next-auth/react';
import { useDownloadTracking } from '@/lib/hooks/useAnalytics';
import { AffiliateRecommendations } from '@/components/AffiliateRecommendations';
import { isAffiliatePlacementEnabled } from '@/lib/affiliatePlacements';
import { GoPatreonFollowOffer } from '@/components/GoPatreonFollowOffer';
import { ConnectEmailOptIn } from '@/components/ConnectEmailOptIn';
import {
  CONNECT_OPTIN_ARM_SOURCE,
  CONNECT_OPTIN_COPY,
  assignConnectOptInArm,
  shouldShowConnectOptIn,
} from '@/lib/capture/patreonConnectOptIn';
import { GO_FOLLOW_SLOT_EVENT, GO_FOLLOW_SLOT_SOURCE } from '@/lib/capture/goPatreonFollow';
import {
  isMembershipEnabled,
  PATREON_PAGE_URL,
  PATREON_FREE_TIER_CHECKOUT_URL,
  withPostConnectMarker,
  hasPostConnectMarker,
} from '@/lib/membership';

type Gtag = (...args: unknown[]) => void;
const gtag = (...args: unknown[]) =>
  (window as unknown as { gtag?: Gtag }).gtag?.(...args);

interface Mod {
  id: string;
  title: string;
  thumbnail: string | null;
  downloadUrl: string | null;
  sourceUrl: string | null;
  source: string;
  category: string;
  gameVersion: string | null;
  themes?: string[];
  creator?: {
    handle: string;
  };
  /** A creator-uploaded file served from MustHaveMods (null when there is none). */
  hostedFile?: {
    name: string;
    sizeBytes: number;
    kind: string;
    containsScript: boolean;
  } | null;
}

/** A signed, time-locked download ticket from POST /api/mods/[id]/download-ticket/. */
interface HostedTicket {
  ticket: string;
  readyAt: number;
  expiresAt: number;
}

interface RelatedMod {
  id: string;
  title: string;
  thumbnail: string | null;
  category: string;
  author: string | null;
  isFree: boolean;
  price: string | null;
}

/** Install note for a hosted file that runs code on the player's computer. */
function runsCodeHint(kind: string): string {
  if (kind === 'jar') {
    return 'This is a Minecraft Java mod: it runs code on your computer. Put it in your .minecraft/mods folder, use the mod loader it was made for (Fabric, Quilt, Forge or NeoForge), and only install mods from creators you trust.';
  }
  if (kind === 'mcpack' || kind === 'mcaddon' || kind === 'mcworld' || kind === 'mctemplate') {
    return 'This Minecraft Bedrock download includes scripts that run in your game. Only install add-ons from creators you trust.';
  }
  return "This download includes a script mod (.ts4script). Turn on Script Mods in the game's Game Options, and only install script mods from creators you trust.";
}

export default function GoClient() {
  const params = useParams();
  const router = useRouter();
  const [mod, setMod] = useState<Mod | null>(null);
  const [loading, setLoading] = useState(true);
  const [countdown, setCountdown] = useState(10);
  const [canProceed, setCanProceed] = useState(false);
  const [relatedMods, setRelatedMods] = useState<RelatedMod[]>([]);
  const { trackDownload } = useDownloadTracking();

  // Creator-hosted files. The server hands out a ticket that only becomes
  // valid after the same wait as the countdown below (members: no wait), so
  // the countdown is enforced server-side too. Any ticket failure falls back
  // to the mod's external link, if it has one.
  const [hostedTicket, setHostedTicket] = useState<HostedTicket | null>(null);
  const [hostedTicketReady, setHostedTicketReady] = useState(false);
  const [hostedFailed, setHostedFailed] = useState(false);
  const [hostedStarted, setHostedStarted] = useState(false);

  // Membership via Patreon OAuth (B2, Rio 2026-09-07). `membershipOn` is a
  // build-time constant from NEXT_PUBLIC_MEMBERSHIP_ENABLED; with the flag
  // off, isMember is always false and this page behaves exactly as before.
  // The layout (mv-ads wrapper, empty aside#secondary) is untouched either
  // way — members just get the Continue button without the 10s wait.
  const { data: session, status: sessionStatus } = useSession();
  const membershipOn = isMembershipEnabled();
  const isMember = membershipOn && !!session?.user?.isPremium;

  // E74 (Rio, 2026-09-21) — the post-connect state. The Connect button sends
  // people through Patreon OAuth and back to this exact URL; before this
  // change a signed-in, Patreon-linked NON-member landed on the same
  // countdown and the same "Connect Patreon" line they had just clicked.
  // The E69 pre-read showed why that mattered: 48 of 52 linked accounts were
  // never in the campaign at all (not even free followers), 4 free, 0 paying
  // — Connect is a follow funnel. So the callbackUrl carries a query marker
  // (`?patreon=connected`, lib/membership.ts) and, when it is present and the
  // session is authenticated but not premium, the CTA becomes "follow free
  // first". No JWT/session change (auth is Tier 2); no ad anchor moves.
  const [postConnect, setPostConnect] = useState(false);
  useEffect(() => {
    setPostConnect(hasPostConnectMarker(window.location.search));
  }, []);
  const showPostConnect = membershipOn && postConnect && sessionStatus === 'authenticated' && !isMember;
  // E173 (Cass): members see it too — the opt-in is about email, not Patreon.
  const showConnectOptIn = shouldShowConnectOptIn({
    postConnect,
    sessionStatus,
    email: session?.user?.email,
  });
  // E305 (Cass): stable copy arm per address; 'a' is E173's copy.
  const connectOptInArm = session?.user?.email ? assignConnectOptInArm(session.user.email) : 'a';

  const handleConnectPatreon = useCallback(() => {
    gtag('event', 'patreon_click', { content_type: 'go-member-cta-connect', mod_id: String(params.modId) });
    signIn('patreon', { callbackUrl: withPostConnectMarker(window.location.href) });
  }, [params.modId]);

  // A second connect from the post-connect state (a $3+ patron whose status
  // did not take, or someone who just followed/joined). Its own event name so
  // the E65 `patreon_click` read (09-26) is not diluted by re-connects.
  const handleReconnectPatreon = useCallback(() => {
    gtag('event', 'patreon_reconnect_click', { content_type: 'go-post-connect', mod_id: String(params.modId) });
    signIn('patreon', { callbackUrl: withPostConnectMarker(window.location.href) });
  }, [params.modId]);

  // E99 (Rio, 2026-09-24): the Connect line under the "Continue to Download"
  // button. Until now the CTA lived only in the countdown branch, so it
  // unmounted the moment the button appeared — a headless render on 09-24
  // showed both links at t+4s and neither at t+13s. Its own event name so the
  // E65 `patreon_click` read (09-26) is not diluted; the scoreboard lists it.
  const handleConnectPatreonAfterWait = useCallback(() => {
    gtag('event', 'patreon_click_after_wait', { content_type: 'go-member-cta-connect-after-wait', mod_id: String(params.modId) });
    signIn('patreon', { callbackUrl: withPostConnectMarker(window.location.href) });
  }, [params.modId]);

  const postConnectViewFired = useRef(false);
  useEffect(() => {
    if (!showPostConnect || postConnectViewFired.current) return;
    postConnectViewFired.current = true;
    gtag('event', 'patreon_post_connect_view', { mod_id: String(params.modId) });
  }, [showPostConnect, params.modId]);

  // E152 KILLED (Cass, 2026-10-15): the "Save this mod" account offer that
  // sat below the mv-ads wrapper read 2 go_save_after_signin / 2,986 /go
  // sessions = 0.67/1K over 10-01→10-14 against its ≥2.62/1K bar (E4's email
  // box before it: 1.45/1K). Its state, the 401→sign-up→`?save=1` resume and
  // the `favorite` POST are gone; `app/go/[modId]/goSaveOffer.ts` keeps the
  // constants because /sign-in still recognises `ref=go-save`. The slot now
  // carries a free-tier Patreon follow ask (lib/capture/goPatreonFollow.ts).
  const handleFollowSlotClick = useCallback(() => {
    gtag('event', GO_FOLLOW_SLOT_EVENT, { content_type: GO_FOLLOW_SLOT_SOURCE, mod_id: String(params.modId) });
  }, [params.modId]);

  // Fetch mod details + related mods
  useEffect(() => {
    const fetchData = async () => {
      try {
        const modResponse = await fetch(`/api/mods/${params.modId}/`);
        if (modResponse.ok) {
          const modData = await modResponse.json();
          setMod(modData);

          // Fetch related mods in parallel once we have mod data
          fetch(`/api/mods/${params.modId}/related/`)
            .then((res) => (res.ok ? res.json() : []))
            .then((data) => setRelatedMods(data.slice(0, 4)))
            .catch(() => {});
        }
      } catch (error) {
        console.error('Error fetching mod:', error);
      } finally {
        setLoading(false);
      }
    };

    if (params.modId) {
      fetchData();
    }
  }, [params.modId]);

  // GA4 scroll-depth marks, this page only — measures whether users ever reach
  // the content-hub ad block below the video slot before continuing to
  // download (reports/viewability-investigation-2026-08-16.md §5.3). Read that
  // data before moving any .mv-ads block on this page.
  useEffect(() => {
    if (loading) return;
    const fired = new Set<number>();
    const onScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0) return;
      const pct = (window.scrollY / scrollable) * 100;
      for (const mark of [25, 50, 75, 90]) {
        if (pct >= mark && !fired.has(mark)) {
          fired.add(mark);
          gtag('event', 'go_scroll_depth', { percent: mark, mod_id: String(params.modId) });
        }
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [loading, params.modId]);

  // NOTE: Do NOT call window.mediavine.newPageView() here.
  // `usePageTracking` is already mounted globally in app/providers.tsx and
  // fires newPageView() on every route change (including this page's
  // initial mount). Calling it a second time from this component races
  // Mediavine's initial ad setup and tears down every ad slot on the page
  // — including the bottom sticky. The layout-shell fix above is enough:
  // by the time Mediavine runs its first DOM scan, the mv-ads wrapper,
  // the video slot, and the sticky <aside> are already in the DOM.

  const requestHostedTicket = useCallback(async (modId: string) => {
    setHostedTicketReady(false);
    try {
      const res = await fetch(`/api/mods/${encodeURIComponent(modId)}/download-ticket/`, {
        method: 'POST',
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`ticket ${res.status}`);
      const data = (await res.json()) as { ticket?: unknown; waitMs?: unknown; expiresInMs?: unknown };
      if (typeof data.ticket !== 'string' || typeof data.waitMs !== 'number' || typeof data.expiresInMs !== 'number') {
        throw new Error('ticket shape');
      }
      const now = Date.now();
      setHostedTicket({ ticket: data.ticket, readyAt: now + data.waitMs, expiresAt: now + data.expiresInMs });
    } catch {
      setHostedTicket(null);
      setHostedFailed(true);
    }
  }, []);

  const hostedModId = mod?.hostedFile ? mod.id : null;
  useEffect(() => {
    if (hostedModId) void requestHostedTicket(hostedModId);
  }, [hostedModId, requestHostedTicket]);

  useEffect(() => {
    if (!hostedTicket) return;
    // +250 ms of slack so a slightly fast client clock never hits "too early".
    const t = setTimeout(() => setHostedTicketReady(true), Math.max(0, hostedTicket.readyAt - Date.now()) + 250);
    return () => clearTimeout(t);
  }, [hostedTicket]);

  const useHostedFile = !!mod?.hostedFile && !hostedFailed;
  const externalUrl = mod ? mod.downloadUrl || mod.sourceUrl : null;
  const downloadReady = canProceed && !!mod && (!useHostedFile || (!!hostedTicket && hostedTicketReady));

  // Countdown timer — members skip it (the B2 "no countdown" perk)
  useEffect(() => {
    if (loading) return;

    if (isMember) {
      setCountdown(0);
      setCanProceed(true);
      gtag('event', 'member_skip_countdown', { mod_id: String(params.modId) });
      return;
    }

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          setCanProceed(true);
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [loading, isMember, params.modId]);

  /*
    Mediavine (Lauren Funari, Senior Support, Sep 2026) asked us to remove
    the custom Universal Player relocation script and the 8s "hide the ad box
    if empty" timer that used to live here:
    - the relocation hunted `.mv-outstream-container`, often matched nothing
      (so the player floated anyway) and moved Mediavine's DOM, which breaks
      their viewability measurement;
    - the timer hid an `.mv-ads` container mid-auction, so ads that were
      about to fill were counted as unviewable.
    Do NOT re-add: DOM relocation of Mediavine elements, timed hiding of
    `.mv-ads` containers, or `window.mediavine.newPageView()` calls here.
    See reports/viewability-fix-2026-09-01.md.
  */

  const handleProceed = useCallback(() => {
    if (!mod) return;

    if (useHostedFile && hostedTicket) {
      // Tickets last 15 minutes. An idle tab gets a fresh one (and the wait again).
      if (Date.now() > hostedTicket.expiresAt - 5_000) {
        setHostedTicket(null);
        void requestHostedTicket(mod.id);
        return;
      }
      trackDownload(mod.id);
      gtag('event', 'hosted_download_start', { mod_id: String(mod.id) });
      setHostedStarted(true);
      // The download route answers with a redirect to an attachment, so the
      // browser saves the file and this page (and its ads) stays put.
      window.location.assign(
        `/api/mods/${encodeURIComponent(mod.id)}/download/?ticket=${encodeURIComponent(hostedTicket.ticket)}`,
      );
      return;
    }

    const targetUrl = mod.downloadUrl || mod.sourceUrl;
    if (targetUrl) {
      // Track the download click before navigating away (fire-and-forget)
      trackDownload(mod.id);
      window.open(targetUrl, '_blank');
      // Redirect back to mod page or home
      router.push(`/mods/${mod.id}/`);
    }
  }, [mod, router, trackDownload, useHostedFile, hostedTicket, requestHostedTicket]);

  // Hard error: mod fetch finished but no mod returned. This is a real
  // not-found state, so it's fine to bail out of the layout entirely —
  // there's no download to monetize.
  if (!loading && !mod) {
    return (
      <div className="min-h-screen bg-mhm-dark flex items-center justify-center">
        <div className="text-center">
          <p className="text-xl text-white mb-4">Mod not found</p>
          <Link href="/" className="text-sims-pink hover:underline">
            Return to home
          </Link>
        </div>
      </div>
    );
  }

  /*
    CRITICAL: Render the full layout shell (including the video slot,
    `mv-ads` wrapper, and `<aside id="secondary">` sidebar) on the FIRST
    paint, regardless of `loading` state. Mediavine's Script Wrapper
    scans the DOM for ad anchors when the page first hydrates. If the
    layout is gated behind a loading skeleton, Mediavine sees no anchors,
    fills nothing, and the entire pageview shows zero ads even after
    the data resolves.

    Data-dependent parts (mod thumbnail, title, source) fall back to
    skeleton placeholders while `loading === true`. The Continue button
    is disabled until both `mod` and `canProceed` are ready.
  */
  return (
    <div className="min-h-screen bg-mhm-dark">
      {/* Header */}
      <div className="bg-slate-900 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <Link
            href={mod ? `/mods/${mod.id}` : '/'}
            className="inline-flex items-center gap-2 text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to mod
          </Link>
        </div>
      </div>

      {/*
        2-column desktop layout: main content | sticky sidebar.
        No left spacer — the filter/blog layouts dropped theirs Apr 2026
        (wastes 300px and the sidebar-health tests forbid it).
      */}
      <div className="max-w-[1400px] mx-auto px-6 py-12">
        <div className="flex flex-col lg:flex-row lg:justify-center gap-8">
          {/* Main content column */}
          <div className="w-full lg:max-w-[760px] lg:flex-shrink-0">
            {/* Mod Preview + Download Action — always visible above the fold */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6 mb-8">
              <div className="flex items-center gap-6">
                {loading || !mod ? (
                  <>
                    <div className="w-24 h-24 rounded-lg bg-slate-700/60 animate-pulse flex-shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-6 w-3/4 bg-slate-700/60 rounded animate-pulse" />
                      <div className="h-4 w-1/2 bg-slate-700/40 rounded animate-pulse" />
                    </div>
                    <Loader2 className="h-6 w-6 animate-spin text-sims-pink" />
                  </>
                ) : (
                  <>
                    {mod.thumbnail && (
                      <Image
                        src={mod.thumbnail}
                        alt={mod.title}
                        width={96}
                        height={96}
                        unoptimized
                        className="w-24 h-24 rounded-lg object-cover"
                      />
                    )}
                    <div className="flex-1">
                      <h1 className="text-2xl font-bold text-white mb-2">{mod.title}</h1>
                      {useHostedFile && mod.hostedFile ? (
                        <p className="text-slate-400">
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <ShieldCheck className="h-4 w-4" /> Hosted on MustHaveMods
                          </span>
                          {' · '}
                          <span className="break-all">{mod.hostedFile.name}</span>
                          {' · '}
                          {formatBytes(mod.hostedFile.sizeBytes)}
                        </p>
                      ) : (
                        <p className="text-slate-400">
                          Your download from {mod.source} will begin shortly
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Download button / countdown — inside the mod card so it's always above the fold */}
              <div className="mt-5 pt-5 border-t border-slate-700">
                {isMember && (
                  <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <Crown className="h-3.5 w-3.5" />
                    Member perk: no countdown
                  </p>
                )}
                {useHostedFile && mod?.hostedFile?.containsScript && (
                  <p className="mb-3 flex items-start gap-1.5 text-xs text-amber-300">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                    {runsCodeHint(mod.hostedFile.kind)}
                  </p>
                )}
                {hostedFailed && mod?.hostedFile && !externalUrl && (
                  <p className="mb-3 text-sm text-red-400">
                    This download is temporarily unavailable. Please try again in a few minutes.
                  </p>
                )}
                {downloadReady && mod ? (
                  <button
                    onClick={handleProceed}
                    className="w-full inline-flex items-center justify-center gap-2 px-8 py-4 bg-sims-pink hover:bg-sims-pink/80 text-white font-bold text-lg rounded-xl transition-all shadow-lg hover:shadow-xl"
                  >
                    <Download className="h-6 w-6" />
                    {useHostedFile ? (hostedStarted ? 'Download again' : 'Download now') : 'Continue to Download'}
                  </button>
                ) : (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-slate-400 text-sm">
                        {loading
                          ? 'Preparing your download...'
                          : 'Your download will be ready soon'}
                      </p>
                      {!loading && (
                        <div className="flex items-center gap-2 text-slate-400">
                          <Clock className="h-4 w-4" />
                          <span className="text-lg font-bold tabular-nums">{countdown}s</span>
                        </div>
                      )}
                    </div>
                    <div className="w-full h-2.5 bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sims-pink transition-all duration-1000 ease-linear rounded-full"
                        style={{ width: `${loading ? 0 : ((10 - countdown) / 10) * 100}%` }}
                      />
                    </div>
                    {/*
                      Member CTA — renders only when the membership flag is on.
                      Lives inside the mod card (a sibling of the mv-ads wrapper
                      below, never inside it or the aside), per SD-3.
                    */}
                    {membershipOn && !loading && !showPostConnect && (
                      <p className="mt-3 text-xs text-slate-500 text-center">
                        {/*
                          E40 REVERTED (Rio, 2026-09-19) per its own pre-committed
                          rule. The 09-13 variant led with a "$3/mo" checkout link
                          and put Connect second; over 09-13→09-18 it produced
                          0 paid-and-connected patrons (of 41 linked), 1 perk-tier
                          join, and patreon_click fell from 8.75 to 3.57 users/day
                          (GA4). This is the pre-#83 CTA: Connect first, the
                          campaign landing page second. GA4 source names are the
                          same two as before so every read stays comparable.
                          Keep this a sibling of the mv-ads wrapper, never inside it.
                        */}
                        Patrons skip the wait.{' '}
                        <button
                          type="button"
                          onClick={handleConnectPatreon}
                          className="text-sims-pink hover:underline font-semibold"
                        >
                          Connect Patreon
                        </button>
                        {' · '}
                        <a
                          href={PATREON_PAGE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            gtag('event', 'patreon_click', { content_type: 'go-member-cta-join', mod_id: String(params.modId) })
                          }
                          className="text-sims-pink hover:underline font-semibold"
                        >
                          Become a patron
                        </a>
                      </p>
                    )}
                  </div>
                )}
                {/*
                  E99 after-wait CTA (Rio, 2026-09-24) — the same two links as
                  the countdown line, kept visible once the button is ready so
                  the offer outlives the 10 s it used to get. Non-members only;
                  the E74 post-connect state below takes its place after OAuth.
                  Same placement rule: inside the mod card, a sibling of the
                  mv-ads wrapper below, never inside it or the aside (SD-3).
                */}
                {hostedStarted && (
                  <p className="mt-3 text-sm text-emerald-400 text-center">
                    Your download has started. Check your downloads folder.{' '}
                    {downloadedHintFor(mod?.gameVersion, mod?.hostedFile?.kind)}
                  </p>
                )}
                {canProceed && mod && membershipOn && !isMember && !showPostConnect && (
                  <p className="mt-3 text-xs text-slate-500 text-center">
                    Patrons skip this wait next time.{' '}
                    <button
                      type="button"
                      onClick={handleConnectPatreonAfterWait}
                      className="text-sims-pink hover:underline font-semibold"
                    >
                      Connect Patreon
                    </button>
                    {' · '}
                    <a
                      href={PATREON_PAGE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        gtag('event', 'patreon_click_after_wait', { content_type: 'go-member-cta-join-after-wait', mod_id: String(params.modId) })
                      }
                      className="text-sims-pink hover:underline font-semibold"
                    >
                      Become a patron
                    </a>
                  </p>
                )}
                {/*
                  E74 post-connect state — replaces the Connect line only when
                  the visitor has just come back from Patreon OAuth signed in
                  and is not a member. Outlives the countdown (it is the one
                  moment the person is looking for what to do next). Same
                  place as the CTA: inside the mod card, a sibling of the
                  mv-ads wrapper below, never inside it or the aside (SD-3).
                */}
                {showPostConnect && !loading && (
                  <p className="mt-3 text-xs text-slate-400 text-center">
                    Patreon connected, but this account isn&apos;t a MustHaveMods member yet.{' '}
                    <a
                      href={PATREON_FREE_TIER_CHECKOUT_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        gtag('event', 'patreon_follow_click', { content_type: 'go-post-connect-follow', mod_id: String(params.modId) })
                      }
                      className="text-sims-pink hover:underline font-semibold"
                    >
                      Follow free on Patreon
                    </a>
                    {' '}for early drops — $3/mo patrons skip this wait.{' '}
                    <button
                      type="button"
                      onClick={handleReconnectPatreon}
                      className="text-slate-300 hover:underline"
                    >
                      Already a patron? Reconnect
                    </button>
                  </p>
                )}
                {/*
                  E173 (Cass) — one-click weekly-email opt-in for a visitor
                  just back from Patreon connect. Patreon OAuth creates the
                  account without the sign-up form's opt-in (E86), so this is
                  the first ask. Inside the mod card, a sibling of the mv-ads
                  wrapper below — never inside it or the aside (SD-3).
                  E305: copy split-test, arm from a hash of the session
                  address; each arm carries its own waitlist source.
                */}
                {showConnectOptIn && !loading && session?.user?.email && (
                  <ConnectEmailOptIn
                    email={session.user.email}
                    modId={String(params.modId)}
                    source={CONNECT_OPTIN_ARM_SOURCE[connectOptInArm]}
                    copy={CONNECT_OPTIN_COPY[connectOptInArm]}
                  />
                )}
              </div>
            </div>

            {/*
              Content-hub wrapper with `mv-ads` class.

              Mediavine's Script Wrapper injects in-content display ads
              BETWEEN the children of an `.mv-ads` element (same mechanism as
              components/ModGrid.tsx). A single-child mv-ads does not fill.

              With two sibling content blocks (install guide + Pinterest CTA),
              Mediavine has exactly one legitimate injection anchor between
              them — which is under the install guide, exactly where the
              user wants a content ad. The Pinterest CTA is a content block
              that gives the ad context and also funnels traffic back to our
              #1 referral source.
            */}
            <div className="mv-ads space-y-8 mb-8">
              {/* Install guide */}
              <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
                <div className="flex items-start gap-3">
                  <Info className="h-5 w-5 text-sims-pink flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <h2 className="text-lg font-semibold text-white mb-2">
                      How to install this mod
                    </h2>
                    <ol className="text-sm text-slate-300 space-y-1 list-decimal list-inside">
                      {installStepsFor(mod?.gameVersion, useHostedFile ? mod?.hostedFile?.kind : null).map((step, i) => (
                        <li key={i}>
                          {stepSegments(step).map((s, j) =>
                            s.code ? (
                              <code key={j} className="text-sims-pink">
                                {s.text}
                              </code>
                            ) : (
                              <span key={j}>{s.text}</span>
                            ),
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>

              {/* Mediavine injects a display ad in this gap */}

              {/* Pinterest CTA — Pinterest is the #1 traffic source */}
              <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div>
                    <p className="text-white font-semibold mb-0.5">Never miss a mod drop</p>
                    <p className="text-sm text-slate-400">
                      Follow us on Pinterest for daily Sims 4 CC finds
                    </p>
                  </div>
                  <a
                    href="https://www.pinterest.com/musthavemods/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-2.5 bg-[#E60023] hover:bg-[#BD081C] text-white font-semibold rounded-lg transition-colors whitespace-nowrap"
                  >
                    Follow on Pinterest
                  </a>
                </div>
              </div>
            </div>

            {/*
              Affiliate recommendations — theme-matched physical products.
              The countdown makes this a captive, high-dwell placement; links
              open in a new tab so clicking never interrupts the countdown.
              Deliberately a SIBLING of the mv-ads wrapper above (adding a
              third child inside it would change Mediavine's injection gaps).
              Off by default since E55 (2026-09-15, $0 commissions ever) —
              see lib/affiliatePlacements.ts. Gating it leaves the mv-ads
              wrapper and aside#secondary untouched.
            */}
            {isAffiliatePlacementEnabled('interstitial') && mod?.themes && mod.themes.length > 0 && (
              <div className="mb-8">
                <AffiliateRecommendations
                  modId={mod.id}
                  themes={mod.themes}
                  sourceType="interstitial"
                />
              </div>
            )}

            {/*
              Free-follow Patreon ask (Cass, 2026-10-15) — the slot the E4
              email box (KILLED 09-30) and the E152 account offer (KILLED
              10-15) used. Free tier only: leading /go with the $3 checkout
              is the E40 kill. Hidden for members and in the E74 post-connect
              state, which already asks for the free follow. Sibling of the
              mv-ads wrapper above, never inside it or the aside (SD-3); the
              wrapper keeps exactly its two children.
            */}
            {!isMember && !showPostConnect && (
              <GoPatreonFollowOffer href={PATREON_FREE_TIER_CHECKOUT_URL} onClick={handleFollowSlotClick} />
            )}

            {/* While You Wait — related mods during countdown */}
            {relatedMods.length > 0 && (
              <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6 mb-8">
                <h2 className="text-lg font-semibold text-white mb-4">While you wait...</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {relatedMods.map((related) => (
                    <Link
                      key={related.id}
                      href={`/mods/${related.id}/`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group block rounded-lg overflow-hidden border border-slate-600 hover:border-sims-pink/40 bg-slate-700/30 hover:bg-slate-700/60 transition-all"
                    >
                      <div className="relative aspect-[4/3] bg-slate-800 overflow-hidden">
                        {related.thumbnail ? (
                          <Image
                            src={related.thumbnail}
                            alt={related.title}
                            fill
                            unoptimized
                            sizes="(max-width: 640px) 50vw, 25vw"
                            className="object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <Package size={24} className="text-slate-600" />
                          </div>
                        )}
                        <div className="absolute top-1.5 left-1.5">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold text-white ${
                            related.isFree ? 'bg-sims-green/90' : 'bg-amber-500/90'
                          }`}>
                            {related.isFree ? 'Free' : `$${parseFloat(related.price || '0').toFixed(2)}`}
                          </span>
                        </div>
                      </div>
                      <div className="p-2">
                        <h3 className="text-xs font-semibold text-white line-clamp-2 group-hover:text-sims-pink transition-colors leading-snug">
                          {related.title}
                        </h3>
                        <p className="text-[10px] text-slate-400 mt-1 truncate">
                          {related.author || 'Unknown Creator'}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

          </div>

          {/*
            Mediavine sticky sidebar (desktop only, lg+).

            Rules (per CLAUDE.md / MEMORY.md):
            - <aside id="secondary" class="widget-area primary-sidebar">
            - Keep the aside EMPTY — Mediavine auto-fills it with its own
              stacked ad containers; placeholder divs confuse the auto-fill
              and tank the sidebar-health score (12.9 → 50+ on the blog
              after removing them)
            - overflow must be visible (no overflow:hidden on ancestors)
            - Do NOT add position:sticky/fixed — Mediavine handles stickiness
          */}
          <aside
            id="secondary"
            className="widget-area primary-sidebar hidden lg:block lg:w-[300px] lg:flex-shrink-0 overflow-visible"
            role="complementary"
            aria-label="Sidebar ads"
          >
            {/* Empty — Mediavine auto-fills with its own stacked ad containers.
                Matches WordPress blog sidebar pattern for better Mediavine detection. */}
          </aside>
        </div>
      </div>
    </div>
  );
}
