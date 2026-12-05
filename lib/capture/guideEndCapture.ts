/**
 * E466 (Cass, 2026-12-05) — email capture at the end of every Sims 4
 * WordPress guide, applied at the proxy (middleware.ts) the way E433 applies
 * its crosslink box and E455 its seasonal strip. No WordPress credential and
 * no functions.php change (Tier 0: a capture surface in a non-ad region).
 *
 * Why: the guides are where the traffic is and the one page type with no
 * capture surface at all. GA4 2026-11-27→12-03: 90,487 sessions, of which
 * every Next.js capture surface together saw 23,080 `newsletter_form_view`
 * events (home-hero 5,016 users, collection-page 2,288, footer 918,
 * creator-page 373). The top 60 landing pages are all WordPress guides
 * (coquette-cc 1,028, eyebrows-cc 908, wedges-cc 866 …) and not one of them
 * offers an email, Patreon or account ask: the footer form lives only in the
 * Next.js footer, and a guide's footer is Kadence's. SD-3 says any page with
 * >1% of sessions must carry a capture surface; the guides are ≈70% of them.
 *
 * Sizing: the typed-email form converts 0.1–0.25% of viewers today
 * (home-hero 11 signup users / 5,016 viewers = 0.22%; footer 21 rows ever).
 * If a quarter of guide sessions reach the end of the post (≈15,000
 * viewers/wk) the block adds ≈15–35 subscribers/wk against the 68/wk email
 * adds of 11-27→12-03 and the B1 line of 330 adds/wk by 12-15.
 *
 * Copy: names the content and the cadence and the button says yes — the
 * shape that won E334 on the sign-up opt-in (38.8% → 50.0%). The cadence is
 * the real one (issues 07/08/09 went out two weeks apart).
 *
 * Design: a plain `<div>` with a `<form>` and one small inline script,
 * inserted at the end of the entry content — before
 * `</div><!-- .entry-content -->`, after an E433 box and an E455 strip when
 * those apply. The script fires GA4 `newsletter_form_view` once when the
 * form is at least half visible (the E341 denominator, same threshold as
 * `lib/capture/newsletterFormView.ts`) and `newsletter_signup` after a
 * successful POST to `/api/waitlist/` with `source = 'guide-end'`, so DB rows
 * by `waitlist.source` and GA4 users by `contentType` join on one key and the
 * scoreboard attributes the surface with no change. The form has no
 * `action`: without JavaScript a submit POSTs to the article itself (same
 * origin, no address in a URL) and nothing is recorded; with JavaScript the
 * handler takes over. The guide pages already run gtag (GT-P85PNBST) and an
 * inline script (the functions.php affiliate block), and the only CSP is
 * `block-all-mixed-content`.
 *
 * Never touches ad anchors: the block is inside `.entry-content`, the same
 * slot E433 and E455 use; the sidebar aside, the in-content ad wrappers and
 * the Mediavine loader are outside it and are neither read nor moved. No
 * modal, nothing on first paint, nothing sticky. Guard: Rio watches session
 * RPM on the treated guides for 7 days, ≥95% of baseline.
 *
 * Read on 2026-12-19 (14 d): keep if DB `waitlist.source = 'guide-end'`
 * rows ≥ 20 in 14 d AND subscribers per 1k `newsletter_form_view` viewers
 * (contentType guide-end) ≥ 1.0 — half the home-hero rate — with treated
 * guides' session RPM ≥ 95% of the prior 7 d; kill (remove the call in
 * middleware.ts) if < 10 rows in 14 d or RPM < 95%.
 *
 * Edge-safe: no imports; the path test is a regex, not the registry.
 */

/** `waitlist.source` and GA4 `content_type` for this surface. */
export const GUIDE_END_CAPTURE_SOURCE = 'guide-end';

/** Class on the block; also the idempotency marker. */
export const GUIDE_END_CAPTURE_CLASS = 'mhm-guide-capture';

/** Experiment attribute on the block (same convention as E433 / E455). */
export const GUIDE_END_CAPTURE_ATTR = 'data-mhm-e466';

/** The two GA4 events the block fires, shared with every other email surface. */
export const GUIDE_END_CAPTURE_EVENTS = {
  view: 'newsletter_form_view',
  signup: 'newsletter_signup',
} as const;

/** Fraction of the form that must be in the viewport to count as a view (E341). */
export const GUIDE_END_CAPTURE_VIEW_THRESHOLD = 0.5;

export const GUIDE_END_CAPTURE_COPY = {
  heading: 'New Sims 4 CC finds, every two weeks',
  body: 'The best new mods and CC we find, in one short email. Unsubscribe any time.',
  button: 'Yes, send them',
  success: "You're on the list.",
  error: 'Something went wrong. Please try again.',
} as const;

const ENTRY_CONTENT_END = '<!-- .entry-content -->';

/**
 * A single-segment WordPress post path whose slug names Sims 4. Every top
 * Sims 4 guide (`/sims-4-coquette-cc/`, `/black-sims-4-cc/`,
 * `/27-best-sims-4-mens-clothes-cc-for-a-stylish-wardrobe/`) matches; a
 * Next.js route (`/games/sims-4/hair-cc/`), an archive (`/category/sims-4/`),
 * a paginated post (`/sims-4-cc/page/2/`), the blog landing and a non-Sims
 * guide (`/minecraft-winter-mods/`) do not. Paths that 301 never reach the
 * entry-content marker, so they need no list here.
 */
const SIMS4_POST_PATH = /^\/[a-z0-9-]*(?:sims-?4|ts4)[a-z0-9-]*\/$/;

export function isGuideEndCapturePath(pathname: string): boolean {
  const path = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return SIMS4_POST_PATH.test(path);
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** For a string literal inside the inline script: JSON, with `</` broken up. */
function jsString(text: string): string {
  return JSON.stringify(text).replace(/<\//g, '<\\/');
}

const BOX_STYLE =
  'margin:2em 0;padding:1.25em 1.5em;border:1px solid rgba(236,72,153,.4);border-radius:12px;background:rgba(236,72,153,.06);';
const INPUT_STYLE =
  'flex:1 1 220px;min-width:0;padding:.6em .8em;border:1px solid #d1d5db;border-radius:8px;font-size:1em;background:#fff;color:#111;';
const BUTTON_STYLE =
  'padding:.6em 1.1em;border:0;border-radius:8px;background:#ec4899;color:#fff;font-weight:600;font-size:1em;cursor:pointer;';

/** The inline handler: view event once, JSON POST on submit, signup event on success. */
export function guideEndCaptureScript(): string {
  const cls = GUIDE_END_CAPTURE_CLASS;
  return (
    '<script>(function(){' +
    `var b=document.querySelector(${jsString(`.${cls}[${GUIDE_END_CAPTURE_ATTR}]:not([data-mhm-bound])`)});` +
    'if(!b)return;b.setAttribute("data-mhm-bound","1");' +
    `var f=b.querySelector("form"),m=b.querySelector(${jsString(`.${cls}-msg`)}),s=b.getAttribute(${jsString(GUIDE_END_CAPTURE_ATTR)});` +
    'if(!f||!m)return;' +
    'function ev(n){try{if(typeof gtag==="function")gtag("event",n,{content_type:s});}catch(x){}}' +
    'var seen=false;' +
    'try{if("IntersectionObserver" in window){var io=new IntersectionObserver(function(es){' +
    `for(var i=0;i<es.length;i++){if(es[i].isIntersecting&&es[i].intersectionRatio>=${GUIDE_END_CAPTURE_VIEW_THRESHOLD}){` +
    `if(!seen){seen=true;ev(${jsString(GUIDE_END_CAPTURE_EVENTS.view)});}io.disconnect();break;}}},{threshold:${GUIDE_END_CAPTURE_VIEW_THRESHOLD}});` +
    'io.observe(f);}}catch(x){}' +
    `var L=${jsString(GUIDE_END_CAPTURE_COPY.button)},E=${jsString(GUIDE_END_CAPTURE_COPY.error)};` +
    'function fail(t){var k=f.querySelector("button");if(k){k.disabled=false;k.textContent=L;}m.textContent=t||E;}' +
    'f.addEventListener("submit",function(e){e.preventDefault();' +
    'var i=f.querySelector("input[type=email]"),k=f.querySelector("button"),v=i&&i.value?i.value.trim():"";' +
    'if(!v)return;if(k){k.disabled=true;k.textContent="Joining\\u2026";}m.textContent="";' +
    `fetch(${jsString('/api/waitlist/')},{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:v,source:s})})` +
    '.then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j};});})' +
    `.then(function(x){if(x.ok&&x.j&&x.j.success){ev(${jsString(GUIDE_END_CAPTURE_EVENTS.signup)});f.style.display="none";m.textContent=${jsString(GUIDE_END_CAPTURE_COPY.success)};}` +
    'else{fail(x.j&&x.j.message);}}).catch(function(){fail();});});' +
    '})();</script>'
  );
}

/** The block: heading, one line, email form, status line, handler script. */
export function guideEndCaptureHtml(): string {
  const cls = GUIDE_END_CAPTURE_CLASS;
  return (
    `<div class="${cls}" ${GUIDE_END_CAPTURE_ATTR}="${GUIDE_END_CAPTURE_SOURCE}" style="${BOX_STYLE}">` +
    `<p style="margin:0 0 .35em;font-size:1.05em;font-weight:600;">${escapeHtml(GUIDE_END_CAPTURE_COPY.heading)}</p>` +
    `<p style="margin:0 0 .75em;font-size:.95em;">${escapeHtml(GUIDE_END_CAPTURE_COPY.body)}</p>` +
    `<form class="${cls}-form" method="post" style="display:flex;flex-wrap:wrap;gap:.5em;margin:0;">` +
    `<input type="email" name="email" required="" autocomplete="email" placeholder="your@email.com" aria-label="Email address" style="${INPUT_STYLE}">` +
    `<input type="hidden" name="source" value="${GUIDE_END_CAPTURE_SOURCE}">` +
    `<button type="submit" style="${BUTTON_STYLE}">${escapeHtml(GUIDE_END_CAPTURE_COPY.button)}</button>` +
    '</form>' +
    `<p class="${cls}-msg" role="status" aria-live="polite" style="margin:.5em 0 0;font-size:.9em;"></p>` +
    '</div>' +
    guideEndCaptureScript()
  );
}

/**
 * Insert the capture block at the end of the entry content of a Sims 4
 * guide. A no-op for every other path, for HTML without the Kadence
 * entry-content marker, and for HTML that already carries the block.
 */
export function applyGuideEndCapture(pathname: string, html: string): string {
  if (!isGuideEndCapturePath(pathname)) return html;
  if (html.includes(GUIDE_END_CAPTURE_CLASS)) return html;
  const end = html.indexOf(ENTRY_CONTENT_END);
  if (end === -1) return html;
  const close = html.lastIndexOf('</div>', end);
  if (close === -1) return html;
  return `${html.substring(0, close)}${guideEndCaptureHtml()}${html.substring(close)}`;
}
