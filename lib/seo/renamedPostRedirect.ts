/**
 * Renamed WordPress posts → real 301s at the proxy.
 *
 * The middleware fetches the blog origin with `redirect: 'follow'`. When a
 * post is renamed, WordPress answers the old slug with a 301 to the new one,
 * the fetch follows it, and the visitor (and every crawler) used to get the
 * NEW post's HTML at the OLD address with status 200. The canonical tag points
 * at the new slug, so search engines treat the old address as a duplicate:
 * Bing dropped eight such addresses (≈1,500 visits / 28 days, Nov 2026) without
 * passing their ranking to the new ones.
 *
 * `renamedPostRedirectTarget` reads the fetch result and says where a real
 * 301 should go. It is pure and Edge-safe (no Node APIs, no I/O).
 *
 * Deliberately narrow — it answers only "single post slug redirected to a
 * different single post slug on our own hosts". Everything else keeps the old
 * proxy behaviour:
 *   - `/blog/` → `/homepage/` is our own mapping, not a rename.
 *   - A final URL on the homepage (`/?p=17222`) is WordPress failing to find
 *     the post, not a rename. Those need a hand-picked target below.
 *   - Multi-segment paths (categories, tags, feeds, dated permalinks).
 */

/** Exact hosts a followed redirect may end on. Never a substring/prefix test. */
const OWN_HOSTS: ReadonlySet<string> = new Set([
  'blog.musthavemods.com',
  'musthavemods.com',
  'www.musthavemods.com',
]);

/** First segments that are routing, not posts. */
const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'blog',
  'homepage',
  'home',
  'feed',
  'wp-admin',
  'wp-json',
]);

const POST_SLUG = /^\/([a-z0-9][a-z0-9-]*)\/?$/;

function postSlug(pathname: string): string | null {
  const match = POST_SLUG.exec(pathname.toLowerCase());
  if (!match) return null;
  return RESERVED_SLUGS.has(match[1]) ? null : match[1];
}

/**
 * Old addresses whose WordPress redirect is useless (it lands on the homepage
 * or a `?p=` URL), mapped by hand to the page that replaced them. Keys and
 * values carry the trailing slash (`trailingSlash: true` is global).
 *
 * Keep this short: more than a handful of entries is a mass redirect and
 * needs the operator's sign-off.
 */
export const RENAMED_POST_REDIRECTS: Readonly<Record<string, string>> = {
  // WordPress 301s this to /?p=17222 → the proxy served the homepage at this
  // address (a soft 404). The body-presets collection is the replacement, as
  // it already is for /sims-4-body-presets-2 in vercel.json.
  '/24-best-sims-4-body-presets-for-2024/': '/games/sims-4/body-presets/',
  // A link somewhere dropped the "4" from the slug; WordPress 404s it
  // (1,239 visits since July 2025).
  '/sims--custom-aspirations/': '/sims-4-custom-aspirations/',
  // The 2024 post was replaced by an undated one and WordPress kept no
  // redirect, so the old address 404s (281 visits since July 2025).
  '/best-sims-4-expansion-packs-2024/': '/best-sims-4-expansion-packs/',
};

/** Hand-picked target for a request path, or null. Checked before the proxy. */
export function staticRenamedPostTarget(pathname: string): string | null {
  const slug = postSlug(pathname);
  if (!slug) return null;
  return RENAMED_POST_REDIRECTS[`/${slug}/`] ?? null;
}

/**
 * Where to 301 a proxied request whose origin fetch was redirected, or null to
 * serve the fetched body as before.
 *
 * The decision compares addresses and does NOT read `Response.redirected`:
 * the Next.js Edge runtime follows the redirect and reports the final address
 * in `Response.url` while leaving `redirected` false (seen under `next dev`,
 * 2026-11-29), so a check on that flag passes in a unit test and never fires
 * in the real runtime.
 *
 * @param requestedPath the visitor's path on the apex host
 * @param fetchedUrl    the origin URL the proxy asked for
 * @param finalUrl      `Response.url` — where the fetch ended after redirects
 * @returns an apex path with a trailing slash, e.g. `/best-sims-4-hair-cc/`
 */
export function renamedPostRedirectTarget(
  requestedPath: string,
  fetchedUrl: string,
  finalUrl: string,
): string | null {
  if (!finalUrl) return null;

  const fromSlug = postSlug(requestedPath);
  if (!fromSlug) return null;

  let fetched: URL;
  let final: URL;
  try {
    fetched = new URL(fetchedUrl);
    final = new URL(finalUrl);
  } catch {
    return null;
  }
  // Our own path mapping (not WordPress) changed the slug: not a rename.
  if (postSlug(fetched.pathname) !== fromSlug) return null;
  if (!OWN_HOSTS.has(final.hostname.toLowerCase())) return null;

  // A final path of `/` (as in `/?p=17222`) is not a slug, so it stops here.
  const toSlug = postSlug(final.pathname);
  if (!toSlug || toSlug === fromSlug) return null;

  return `/${toSlug}/`;
}
