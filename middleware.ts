import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { applyGuideTitleOverride } from '@/lib/seo/guideTitleOverrides';
import { applyGuideCollectionCrosslink } from '@/lib/seo/guideCollectionCrosslinks';
import { applyGuideSeasonalStrip } from '@/lib/seo/guideSeasonalStrip';
import { applyGuideEndCapture } from '@/lib/capture/guideEndCapture';
import {
  renamedPostRedirectTarget,
  staticRenamedPostTarget,
} from '@/lib/seo/renamedPostRedirect';

// Known Next.js app route prefixes — these are NOT WordPress routes.
// Any request whose first path segment matches one of these goes to Next.js.
// IMPORTANT: every new top-level app route MUST be added here. The
// catch-all at the bottom of getWordPressUrl() proxies any unlisted first
// segment to WordPress, so a missing entry makes the route unreachable —
// the visitor gets a WordPress 404, not the Next.js page, and nothing in
// the build or the type-check catches it. ('play' was missing on first
// copy-in of /play and the page 404'd against a local production build.)
const NEXTJS_PREFIXES = new Set([
  'api', 'admin', 'creators', 'mods', 'account', 'sign-in',
  'submit-mod', 'about', 'privacy-policy', 'terms',
  'games', 'go', 'play', 'top-creators', 'simple-main', 'verify-md',
  '_next', 'sitemap', 'manifest', 'robots.txt', 'downloads',
  // /feeds/* are the Next.js mod feeds (E42). WordPress's own RSS stays at
  // /feed/ (singular) and is still proxied — the two must not collide.
  'feeds',
  // Password reset (E39). Shipped 09-12 without these two entries, so both
  // pages — and the /set-password/?token= link in every reset email — were
  // proxied to WordPress and served a WP 404 (verified in production
  // 2026-09-14). __tests__/unit/middleware-route-prefixes.test.ts now asserts
  // that every routable top-level directory under app/ is listed here.
  'forgot-password', 'set-password',
  // Public creator pages /creator/[slug]/ (Nova, E85, 2026-09-23). Distinct
  // from 'creators' (the signed-in creator dashboard).
  'creator',
  // Static switcher icons in public/game-icons/ (home "Launcher" layout). A
  // public file whose first segment has no dot is otherwise proxied to WP.
  'game-icons',
]);

const WP_ORIGIN = 'https://blog.musthavemods.com';
const CANONICAL_ORIGIN = 'https://musthavemods.com';
const BLOG_ORIGIN_REGEX = /https:\/\/blog\.musthavemods\.com/g;
const BLOG_ORIGIN_ENCODED_REGEX = /https%3A%2F%2Fblog\.musthavemods\.com/g;

// Q13 (2026-09-21, reports/funnel/drafts/host-split-301-2026-09-21.md): 31.7%
// of Pinterest sessions land on blog.musthavemods.com instead of the apex
// (−19.5% pageviews/session on matched paths). The BigScoots-side fix is a
// 301 from blog.* to the apex for direct/bot visitors — but this proxy's own
// server-to-server fetch to blog.* must be exempt, or every proxied page
// starts 301-ing to musthavemods.com, which Vercel routes right back into
// this same middleware (WP catch-all), which fetches blog.* again, which
// 301s again — an infinite loop bounded only by fetch's max-redirect count,
// surfacing as 502s on every article. `X-MHM-Proxy` is sent on every
// server-side fetch this middleware makes to blog.*; the BigScoots rule (not
// yet applied — queued as Q13) must redirect only when this header is
// absent. Do not remove this header without removing the 301 rule first.
const MHM_PROXY_HEADER = 'X-MHM-Proxy';
const MHM_PROXY_HEADER_VALUE = 'nextjs-edge';

/**
 * Determine if a pathname should be proxied to WordPress.
 * Returns the full WordPress URL, or null for Next.js routes.
 */
/**
 * Keep only the cookies WordPress itself sets (login, settings, comment author,
 * password-protected posts). Everything else — notably the NextAuth session
 * token and CSRF cookies — belongs to the Next.js app and must not leave it.
 */
export function wordpressCookies(header: string | null): string {
  if (!header) return '';
  return header
    .split(';')
    .map((part) => part.trim())
    .filter((part) => /^(wordpress_|wp-|wp_|comment_)/i.test(part))
    .join('; ');
}

function getWordPressUrl(pathname: string): string | null {
  // Root is the Next.js homepage
  if (pathname === '/' || pathname === '') return null;

  // /blog and /blog/ → WordPress landing page (homepage)
  // NOTE: /blog/?s=term is intercepted in middleware before reaching here
  if (pathname === '/blog' || pathname === '/blog/') return `${WP_ORIGIN}/homepage/`;
  // /blog/all → WordPress posts archive (root)
  if (pathname === '/blog/all' || pathname === '/blog/all/') return `${WP_ORIGIN}/`;
  // /blog/:path → WordPress subpages
  if (pathname.startsWith('/blog/')) return `${WP_ORIGIN}${pathname.replace(/^\/blog/, '')}`;

  // Explicit WordPress route patterns
  if (pathname.startsWith('/category/')) return `${WP_ORIGIN}${pathname}`;
  if (pathname.startsWith('/tag/')) return `${WP_ORIGIN}${pathname}`;
  if (pathname.startsWith('/author/')) return `${WP_ORIGIN}${pathname}`;
  if (pathname === '/feed' || pathname === '/feed/' || pathname.startsWith('/feed/'))
    return `${WP_ORIGIN}${pathname}`;

  // Date-based blog permalinks (e.g. /2026/02/some-post/)
  if (/^\/\d{4}\/\d{2}(\/|$)/.test(pathname)) return `${WP_ORIGIN}${pathname}`;

  // Catch-all: first path segment that isn't a known Next.js prefix
  const firstSegment = pathname.split('/').filter(Boolean)[0];
  if (
    firstSegment &&
    !NEXTJS_PREFIXES.has(firstSegment) &&
    !firstSegment.includes('.') // skip files like robots.txt, favicon.ico
  ) {
    return `${WP_ORIGIN}${pathname}`;
  }

  return null;
}

/**
 * Regex to match blog origin in href attributes only (not src for images/assets).
 * This rewrites navigation links while preserving wp-content/wp-includes asset URLs.
 */
const BLOG_HREF_REGEX = /href=["']https:\/\/blog\.musthavemods\.com(\/(?!wp-content\/|wp-includes\/|wp-admin\/)[^"']*)["']/g;

/**
 * Regex to match blog origin in form action attributes.
 * Rewrites search form actions so they route through /blog/ on the proxy.
 */
const BLOG_ACTION_REGEX = /action=["']https:\/\/blog\.musthavemods\.com\/?["']/g;

/**
 * A post link typed without its scheme (href="gtracing.sjv.io/MmdRkM") is a
 * relative URL, so the browser and Googlebot resolve it against the post:
 * /gifts-for-gamer-boyfriend/gtracing.sjv.io/MmdRkM, a 404 (Search Console,
 * 2026-11-09). Matches an href whose value starts with a dotted host name and
 * a slash; anything already absolute, root-relative, a fragment or a query
 * never matches. Script-file names ("index.php/…") are excluded so a real
 * relative path is never turned into a host.
 */
const SCHEMELESS_HOST_HREF_REGEX =
  /href=(["'])((?:[a-z0-9-]+\.)+(?!(?:php|html?|aspx?|jsp|cgi)\/)[a-z]{2,24}\/[^"']*)\1/gi;

/**
 * Rewrite blog.musthavemods.com references in proxied WordPress HTML:
 * - <head>: Full rewrite of all blog.musthavemods.com references (canonical, og:url, etc.)
 * - <head>: Strip any noindex meta tags (safety net for caching layer issues)
 * - <body>: Rewrite href links to keep users on musthavemods.com (but NOT asset src URLs)
 */
function rewriteHtml(html: string, preserveNoindex: boolean): string {
  const headEndIndex = html.indexOf('</head>');
  if (headEndIndex === -1) return html;

  const head = html.substring(0, headEndIndex);
  const rest = html.substring(headEndIndex);

  // Head: rewrite all blog.musthavemods.com references + strip noindex.
  // The noindex strip is a safety net for caching-layer leaks on singular
  // posts/pages; category/tag/author archives are intentionally noindex
  // (see sitemap-blog-categories.xml), so their tags must survive.
  let rewrittenHead = head
    .replace(BLOG_ORIGIN_REGEX, CANONICAL_ORIGIN)
    .replace(BLOG_ORIGIN_ENCODED_REGEX, 'https%3A%2F%2Fmusthavemods.com');
  if (!preserveNoindex) {
    rewrittenHead = rewrittenHead.replace(
      /<meta\s+name=["']robots["']\s+content=["'][^"']*noindex[^"']*["']\s*\/?>/gi,
      ''
    );
  }

  // Body: rewrite href links (navigation) but NOT src links (images, scripts, styles)
  // Also rewrite form action URLs so search forms point to /blog/ (not root /)
  const rewrittenBody = rest
    .replace(BLOG_HREF_REGEX, (_match, path) => {
      // Root "/" links should go to /blog/ (not the Next.js mod finder)
      if (path === '/') return `href="${CANONICAL_ORIGIN}/blog/"`;
      return `href="${CANONICAL_ORIGIN}${path}"`;
    })
    .replace(BLOG_ACTION_REGEX, `action="${CANONICAL_ORIGIN}/blog/"`)
    .replace(SCHEMELESS_HOST_HREF_REGEX, (_match, quote, value) => `href=${quote}https://${value}${quote}`);

  return rewrittenHead + rewrittenBody;
}

/**
 * Fetch from WordPress, rewrite canonical URLs, return response.
 */
async function proxyAndRewriteWordPress(
  wpUrl: string,
  request: NextRequest
): Promise<Response> {
  const url = new URL(wpUrl);
  // Forward query params from the incoming request to WordPress
  // Try both request.nextUrl and request.url to handle all Vercel edge cases
  const searchParams = request.nextUrl?.searchParams || new URL(request.url).searchParams;
  searchParams.forEach((value, key) => {
    url.searchParams.set(key, value);
  });

  const forwardHeaders: Record<string, string> = {
    'User-Agent': request.headers.get('user-agent') || '',
    'Accept': request.headers.get('accept') || '',
    'Accept-Language': request.headers.get('accept-language') || '',
    'X-Forwarded-Host': 'musthavemods.com',
    // Identifies this request as coming from our own proxy fetch, not a
    // direct/bot visitor — see the Q13 comment above the constant definition.
    [MHM_PROXY_HEADER]: MHM_PROXY_HEADER_VALUE,
  };
  // Forward only WordPress's own cookies. The whole Cookie header used to go to the
  // blog origin, which included the visitor's NextAuth session token.
  const cookie = wordpressCookies(request.headers.get('cookie'));
  if (cookie) forwardHeaders['Cookie'] = cookie;
  const xForwardedFor = request.headers.get('x-forwarded-for') || request.ip;
  if (xForwardedFor) forwardHeaders['X-Forwarded-For'] = xForwardedFor;

  const fetchOptions: RequestInit = {
    method: request.method,
    headers: forwardHeaders,
    // 'follow' is safe today because blog.* never redirects proxied
    // requests. Once Q13's host-split rule ships, it MUST honour
    // X-MHM-Proxy — otherwise this follows the 301 back to the apex host,
    // which Vercel routes into this same middleware, which fetches blog.*
    // again: an infinite loop, not a single retry.
    redirect: 'follow',
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    fetchOptions.body = request.body;
    const ct = request.headers.get('content-type');
    if (ct) forwardHeaders['Content-Type'] = ct;
  }

  const wpResponse = await fetch(url.toString(), fetchOptions);

  // A renamed post: WordPress 301'd the old slug to the new one and the fetch
  // followed it. Pass that on as a real 301 instead of serving the new post's
  // HTML at the old address (a duplicate search engines drop without passing
  // ranking on). See lib/seo/renamedPostRedirect.ts for what does not qualify.
  if (request.method === 'GET' || request.method === 'HEAD') {
    const renamedTo = renamedPostRedirectTarget(
      request.nextUrl.pathname,
      url.toString(),
      wpResponse.url,
    );
    if (renamedTo) {
      const target = new URL(renamedTo, request.url);
      target.search = request.nextUrl.search;
      return NextResponse.redirect(target, 301);
    }
  }

  const contentType = wpResponse.headers.get('content-type') || '';

  // Category/tag/author archives keep their intentional noindex signals;
  // everything else gets the noindex safety-net strip (see rewriteHtml).
  const preserveNoindex = /^\/(category|tag|author)\//.test(request.nextUrl.pathname);

  // Copy response headers, dropping ones invalidated by body rewriting
  const responseHeaders = new Headers();
  wpResponse.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (['content-length', 'content-encoding', 'transfer-encoding'].includes(lower)) return;
    if (lower === 'x-robots-tag' && !preserveNoindex) return;
    responseHeaders.append(key, value);
  });

  // HTML responses — rewrite head (SEO) + body links (navigation)
  if (contentType.includes('text/html')) {
    const html = await wpResponse.text();
    let rewritten = rewriteHtml(html, preserveNoindex);
    const pathname = request.nextUrl.pathname;
    // E429 (Sage, 2026-11-17): `<title>` overrides for the treated arm of a
    // randomized guide-title test; a no-op for every other path and once the
    // writer changes the WordPress title. See lib/seo/guideTitleOverrides.ts.
    rewritten = applyGuideTitleOverride(pathname, rewritten);
    // E433 (Sage, 2026-11-19): "Browse the full Sims 4 <topic> collection" box
    // at the end of the entry content on the 95 guides the collection registry
    // names as companions and functions.php does not already cover. A no-op
    // for every other path and when the box is already present. Ad anchors are
    // outside .entry-content and untouched. See lib/seo/guideCollectionCrosslinks.ts.
    rewritten = applyGuideCollectionCrosslink(pathname, rewritten);
    // E455 (Pip, 2026-12-03): in-season Christmas/winter link strip at the end
    // of the entry content on the 66 top Sims 4 guides; byte-for-byte no-op
    // outside lib/seasonalHub.ts windows. See lib/seo/guideSeasonalStrip.ts.
    rewritten = applyGuideSeasonalStrip(pathname, rewritten);
    // E466 (Cass, 2026-12-05): email capture block at the end of the entry
    // content on every Sims 4 guide (source `guide-end`), after the E433 box
    // and the E455 strip. The guides are ≈70% of sessions and had no capture
    // surface. Ad anchors are outside .entry-content and untouched. See
    // lib/capture/guideEndCapture.ts.
    rewritten = applyGuideEndCapture(pathname, rewritten);
    // The /blog/ landing proxies WP's /homepage/ page, whose canonical and
    // og:url point at /homepage/ — a URL that 301s to /. Point them at
    // /blog/, the URL actually being served, so the page self-canonicalizes.
    if (pathname === '/blog' || pathname === '/blog/') {
      rewritten = rewritten.replace(
        /https:\/\/musthavemods\.com\/homepage\//g,
        'https://musthavemods.com/blog/'
      );
    }
    return new Response(rewritten, {
      status: wpResponse.status,
      headers: responseHeaders,
    });
  }

  // XML responses (sitemaps, RSS/Atom feeds) — rewrite throughout
  if (
    contentType.includes('text/xml') ||
    contentType.includes('application/xml') ||
    contentType.includes('application/rss+xml') ||
    contentType.includes('application/atom+xml')
  ) {
    const xml = await wpResponse.text();
    const rewritten = xml.replace(BLOG_ORIGIN_REGEX, CANONICAL_ORIGIN);
    return new Response(rewritten, {
      status: wpResponse.status,
      headers: responseHeaders,
    });
  }

  // Non-HTML/XML — pass through unchanged
  return new Response(wpResponse.body, {
    status: wpResponse.status,
    headers: responseHeaders,
  });
}

/**
 * Next.js Middleware
 *
 * 1. Protects /api/admin, /admin, and /creators routes (auth)
 * 2. Proxies WordPress routes with canonical URL rewriting
 *
 * SECURITY: This middleware provides the FIRST line of defense for admin routes.
 * Individual route handlers should ALSO check auth as defense-in-depth.
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // ── Vanity URLs for first-party mods (shareable slugs for Pinterest/social;
  // must run before the WordPress catch-all proxy) ──
  if (pathname === '/sims-4-main-character-energy-trait-pack' || pathname === '/sims-4-main-character-energy-trait-pack/') {
    return NextResponse.redirect(new URL('/mods/cmr5jdnta0ahn2cf8kaj5gfcu/', request.url), 308);
  }

  // ── Dead URLs Search Console reported as 404 (2026-11-09) ──
  // /home/: vercel.json's "/home" redirect never fires, because Next's
  // trailingSlash 308 (/home → /home/) runs first, and /home/ was then proxied
  // to WordPress, which 404s. /category/ is WordPress's bare category base,
  // which has no archive page; the blog landing is the nearest real page.
  if (pathname === '/home/' || pathname === '/home') {
    return NextResponse.redirect(new URL('/', request.url), 308);
  }
  if (pathname === '/category/' || pathname === '/category') {
    return NextResponse.redirect(new URL('/blog/', request.url), 308);
  }
  // /creator/gorillax3/ is the Patreon handle (campaign 1878026) of the
  // creator whose 36 mods E370 credited to "Gorilla Gorilla Gorilla"
  // (reports/funnel/triage/patreon-authors-2026-11-07.json); the handle never
  // had a page and 404'd. Here, not in lib/creatorSlug.ts MOVED_CREATOR_KEYS:
  // that constant also drives the author-rewrite data scripts, and a change
  // there would force a CREATOR_TEMPLATE_LASTMOD bump for every creator page.
  if (pathname === '/creator/gorillax3/') {
    return NextResponse.redirect(new URL('/creator/gorilla-gorilla-gorilla/', request.url), 308);
  }
  // Old post addresses whose WordPress redirect lands on the homepage: send
  // them to the page that replaced them (lib/seo/renamedPostRedirect.ts).
  if (request.method === 'GET' || request.method === 'HEAD') {
    const staticTarget = staticRenamedPostTarget(pathname);
    if (staticTarget) {
      const target = new URL(staticTarget, request.url);
      target.search = request.nextUrl.search;
      return NextResponse.redirect(target, 301);
    }
  }

  // ── Auth: protect /api/admin/* API routes (CRITICAL SECURITY) ──
  if (pathname.startsWith('/api/admin')) {
    const token = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
    });

    if (!token) {
      return NextResponse.json(
        { error: 'Unauthorized - Authentication required' },
        { status: 401 }
      );
    }

    if (!token.isAdmin) {
      return NextResponse.json(
        { error: 'Forbidden - Admin access required' },
        { status: 403 }
      );
    }
    // Admin authenticated — allow request to proceed
    // Individual route handlers should still verify auth for defense-in-depth
  }

  // ── Auth: protect /creators routes ──────────────────────────
  if (pathname.startsWith('/creators')) {
    const token = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
    });

    if (!token) {
      return NextResponse.redirect(new URL('/sign-in', request.url));
    }
    // Admins may enter too, to test the creator experience (app/creators/creatorView.ts).
    if (!token.isCreator && !token.isAdmin) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  // ── Auth: protect /admin routes ─────────────────────────────
  if (
    pathname.startsWith('/admin') &&
    !pathname.startsWith('/admin/login') &&
    !pathname.startsWith('/admin/unauthorized')
  ) {
    const token = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
    });

    if (!token) {
      return NextResponse.redirect(new URL('/admin/login', request.url));
    }
    if (token.isCreator && !token.isAdmin) {
      return NextResponse.redirect(new URL('/creators', request.url));
    }
    if (!token.isAdmin) {
      return NextResponse.redirect(new URL('/admin/unauthorized', request.url));
    }
    return NextResponse.next();
  }

  // ── Blog search: rewrite /blog/?s=term to API route ────────
  if (
    (pathname === '/blog' || pathname === '/blog/') &&
    request.nextUrl.searchParams.has('s')
  ) {
    const searchUrl = new URL('/api/blog/search/', request.url);
    searchUrl.searchParams.set('s', request.nextUrl.searchParams.get('s')!);
    return NextResponse.rewrite(searchUrl);
  }

  // ── WordPress proxy with canonical URL rewriting ────────────
  const wpUrl = getWordPressUrl(pathname);

  if (wpUrl) {
    try {
      return await proxyAndRewriteWordPress(wpUrl, request);
    } catch (error) {
      console.error('[WordPress proxy] fetch failed:', error);
      return new Response('Service temporarily unavailable', { status: 502 });
    }
  }

  // ── Everything else: Next.js app routes ─────────────────────
  return NextResponse.next();
}

// Run middleware on all routes except static assets and WordPress static files
// (wp-content/wp-includes are still handled by vercel.json rewrites directly)
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|wp-content/|wp-includes/).*)',
  ],
};
