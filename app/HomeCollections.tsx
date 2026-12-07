import Link from 'next/link';
import Image from 'next/image';
import { SIMS4_COLLECTIONS } from '../lib/collections';
import { Icon } from '../components/launcher/Icon';
import { collectionCovers } from '../lib/collectionCovers';
import { seasonalHubSlug } from '../lib/seasonalHub';
import { seasonalGuideLinks } from '../lib/seasonalGuideLinks';
import { HOME_STARTER_HEADING, homeStarterGuides } from '../lib/homeStarterGuides';

/**
 * Server component: the homepage's "browse by collection" block.
 *
 * Rendered by app/page.tsx and handed to HomePageClient as a node, so the
 * links are in the served HTML for crawlers and answer engines without the
 * registry's editorial intros ending up in the client bundle. Replaces the
 * five hard-coded "Popular:" chips (2026-09-07). Registry order is the
 * source of truth; here the biggest collections come first.
 */
export function homeCollectionLinks() {
  return [...SIMS4_COLLECTIONS]
    .sort((a, b) => b.expectedCount - a.expectedCount)
    .map((c) => ({
      slug: c.slug,
      heading: c.heading,
      href: `/games/${c.gameSlug}/${c.slug}/`,
      url: `https://musthavemods.com/games/${c.gameSlug}/${c.slug}/`,
    }));
}

const FEATURED = 12;

/**
 * Round cover thumbnail shared by the hero strip and the "Show all" pills;
 * each pill class sets its own --thumb size in launcher.css. Optimized (no
 * `unoptimized`) on purpose: covers are a fixed, generated set of ~100 URLs on
 * remotePatterns hosts, and unoptimized they shipped originals of up to 1.8 MB
 * into 22px circles (~4.1 MB for the pills alone, 2026-10-26).
 */
function CoverThumb({ src, sizes }: { src?: string; sizes: string }) {
  return (
    <span className="coll-thumb" aria-hidden="true">
      {src && <Image src={src} alt="" fill sizes={sizes} />}
    </span>
  );
}
/** Hero shortcuts: one per kind of CC people come for, not just the biggest (the top few all overlap clothes). */
const QUICK = ['hair-cc', 'clothes-cc', 'build-cc', 'makeup-cc', 'poses', 'kids-cc'];

/**
 * Server component: collection shortcuts shown in the hero, so a visitor who
 * never scrolls still sees that collections exist. "All" jumps to the full
 * block (#collections) further down the page.
 */
export function HomeCollectionStrip() {
  const links = homeCollectionLinks();
  const bySlug = new Map(links.map((l) => [l.slug, l]));
  // E378: the in-season hub (Christmas in Nov–Dec, Halloween in Oct) leads the
  // strip. lib/seasonalHub.ts has the windows and the demand numbers.
  const season = seasonalHubSlug();
  const slugs = season && !QUICK.includes(season) ? [season, ...QUICK] : QUICK;
  const quick = slugs.map((s) => bySlug.get(s)).filter((l): l is NonNullable<typeof l> => !!l);
  const short = (h: string) => h.replace(/^Sims 4 /, '').replace(/ CC$/, '');
  return (
    <nav className="hero-colls" aria-label="Popular collections">
      <span className="hcl-label">Browse collections</span>
      <div className="hcl-row">
        {quick.map((l) => {
          const cover = collectionCovers(l.slug)[0];
          return (
            <Link key={l.slug} href={l.href} className="hcl-pill">
              <CoverThumb src={cover} sizes="26px" />
              {short(l.heading)}
            </Link>
          );
        })}
        <a href="#collections" className="hcl-pill hcl-all">
          All {links.length}
          <Icon name="chevron" />
        </a>
      </div>
    </nav>
  );
}

export function HomeCollections() {
  const links = homeCollectionLinks();
  const counts = new Map(SIMS4_COLLECTIONS.map((c) => [c.slug, c.expectedCount]));
  const featured = links.slice(0, FEATURED);
  const rest = links.slice(FEATURED);
  // Big collections overlap (a top in "Sims 4 CC" is also in "Clothes"), so
  // skip covers an earlier card already shows. Only what is rendered is
  // marked used: a pill shows one cover, so it must not reserve three.
  const used = new Set<string>();
  const coversFor = (slug: string, n: number) => {
    const all = collectionCovers(slug);
    const fresh = all.filter((src) => !used.has(src));
    const pick = (fresh.length ? fresh : all).slice(0, n);
    pick.forEach((src) => used.add(src));
    return pick;
  };
  const fmt = (n?: number) => (n ? `${n.toLocaleString('en-US')}+` : null);
  // Styled by components/launcher/launcher.css (.below-sec / .coll-*), which
  // the homepage client imports; this block only renders inside .lx. Covers
  // come from the static lib/collectionCovers.ts so the page stays query-free.
  // The overflow sits in <details>, so all links stay in the served HTML.
  return (
    <>
    <section id="collections" aria-labelledby="home-collections-heading" className="below-sec">
      <div className="sec-head">
        <h2 id="home-collections-heading">Browse Sims 4 CC by collection</h2>
      </div>
      <p className="sec-sub">
        Every collection is a filterable grid of Sims 4 finds, sorted by downloads, with each
        download link checked so you are not sent to a dead page.
      </p>
      <div className="coll-grid">
        {featured.map((l) => {
          const covers = coversFor(l.slug, 3);
          return (
            <Link key={l.slug} href={l.href} className="coll-card">
              <span className={`coll-cover n${Math.min(covers.length, 3)}`} aria-hidden="true">
                {covers.length === 0 ? (
                  <span className="coll-ic">
                    <Icon name="folder" />
                  </span>
                ) : (
                  covers.map((src, i) => (
                    <span key={src} className={`cc-img i${i}`}>
                      <Image src={src} alt="" fill sizes="(max-width: 640px) 50vw, 200px" />
                    </span>
                  ))
                )}
              </span>
              <span className="coll-body">
                <h3>{l.heading}</h3>
                {fmt(counts.get(l.slug)) && <span className="coll-cnt tabular">{fmt(counts.get(l.slug))} finds</span>}
              </span>
            </Link>
          );
        })}
      </div>
      {rest.length > 0 && (
        <details className="coll-more">
          <summary>
            Show all {links.length} collections
            <Icon name="chevron" />
          </summary>
          <div className="coll-pills">
            {rest.map((l) => {
              const [cover] = coversFor(l.slug, 1);
              return (
                <Link key={l.slug} href={l.href} className="coll-pill">
                  <CoverThumb src={cover} sizes="22px" />
                  {l.heading}
                  {fmt(counts.get(l.slug)) && <span className="cnt tabular">{fmt(counts.get(l.slug))}</span>}
                </Link>
              );
            })}
          </div>
        </details>
      )}
    </section>
    <HomeSeasonalGuides />
    <HomeStarterGuides />
    {/* E412 (Sage, 2026-11-15 → read 2026-12-01): the "Popular Sims 4 guides"
        block that rendered here was removed on its read date — the treated
        arm's clicks ratio (1.07) did not beat control's (1.41) by the
        pre-committed ≥15%. lib/homeGuides.ts keeps the arms and the result. */}
    </>
  );
}

/**
 * E442 (Pip, 2026-12-01): the in-season hub and its guides on the homepage
 * and /games/sims-4/ (both render this block), while the window in
 * lib/seasonalHub.ts is on. The hero strip (E378) links the hub; nothing on
 * either page linked the season's guides, and Google — not Bing — is what
 * these two pages move: in 2026-11-15→28 the 16 December guides landed 426
 * Bing sessions and 73 Google. Plain <a> links in served HTML, below the
 * collections grid, outside every ad container. Unlike E412 this is not a
 * fixed evergreen list: it is the season's set (≤20 links) and it renders
 * nothing out of season, so the page returns to today's shape in January.
 * None of these paths is an E412 arm (home-seasonal-guides.test.tsx).
 */
export function HomeSeasonalGuides() {
  const season = seasonalGuideLinks(null);
  if (!season || season.guides.length === 0) return null;
  return (
    <section aria-labelledby="home-seasonal-guides-heading" className="below-sec" data-testid="home-seasonal-guides">
      <div className="sec-head">
        <h2 id="home-seasonal-guides-heading">In season: {season.title}</h2>
      </div>
      <p className="sec-sub">The {season.title.toLowerCase()} grid and this month&apos;s guides from the blog.</p>
      <ul className="coll-pills">
        <li key={season.hubHref}>
          <a href={season.hubHref} className="coll-pill guide-pill">
            Browse all {season.hubHeading}
          </a>
        </li>
        {season.guides.map((g) => (
          <li key={g.href}>
            <a href={g.href} className="coll-pill guide-pill">
              {g.label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * E473 (Pip, 2026-12-07): eight evergreen "first install" guides while the
 * holiday starter window is on (Dec 5 → Jan 15). lib/homeStarterGuides.ts has
 * the why, the set rules and the read. Same surface and shape as E442: plain
 * <a> pills in served HTML, after the collections grid, outside every ad
 * container; renders nothing out of the window.
 */
export function HomeStarterGuides() {
  const guides = homeStarterGuides();
  if (guides.length === 0) return null;
  return (
    <section aria-labelledby="home-starter-guides-heading" className="below-sec" data-testid="home-starter-guides">
      <div className="sec-head">
        <h2 id="home-starter-guides-heading">{HOME_STARTER_HEADING}</h2>
      </div>
      <p className="sec-sub">New to Sims 4, or starting a fresh save? The guides most players read first.</p>
      <ul className="coll-pills">
        {guides.map((g) => (
          <li key={g.href}>
            <a href={g.href} className="coll-pill guide-pill">
              {g.label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
