/**
 * E466 (Cass, 2026-12-05): proxy-level email capture at the end of every
 * Sims 4 WordPress guide. Against pre-fix origin/main the module import fails
 * and the middleware source has no call site. The inline script is executed
 * here in jsdom with gtag / fetch / IntersectionObserver stubbed, so the view
 * and signup events and the POST body are asserted, not just the markup.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GUIDE_END_CAPTURE_ATTR,
  GUIDE_END_CAPTURE_CLASS,
  GUIDE_END_CAPTURE_COPY,
  GUIDE_END_CAPTURE_EVENTS,
  GUIDE_END_CAPTURE_SOURCE,
  GUIDE_END_CAPTURE_VIEW_THRESHOLD,
  applyGuideEndCapture,
  guideEndCaptureHtml,
  guideEndCaptureScript,
  isGuideEndCapturePath,
} from '@/lib/capture/guideEndCapture';
import {
  NEWSLETTER_FORM_VIEW_EVENT,
  NEWSLETTER_FORM_VIEW_THRESHOLD,
} from '@/lib/capture/newsletterFormView';
import { MEMBER_OPTIN_SOURCE } from '@/lib/capture/memberEmailOptIn';
import { PATREON_CONNECT_OPTIN_SOURCE } from '@/lib/capture/patreonConnectOptIn';
import { GO_FOLLOW_SLOT_SOURCE } from '@/lib/capture/goPatreonFollow';
import { COLLECTION_CAPTURE_SOURCE } from '@/lib/capture/collectionAccountOffer';
import { SEASONAL_STRIP_GUIDES, applyGuideSeasonalStrip, E455_STRIP_CLASS } from '@/lib/seo/guideSeasonalStrip';
import { GUIDE_COLLECTION_CROSSLINKS, applyGuideCollectionCrosslink, E433_BOX_CLASS } from '@/lib/seo/guideCollectionCrosslinks';
import { REDIRECTED_POST_PATHS } from '@/lib/seo/wpGuides';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
const stripComments = (src: string) => src.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');

const ENTRY_END = '</div><!-- .entry-content -->';
const ASIDE = '<aside id="secondary"></aside>';
const GUIDE = (body: string) =>
  `<html><head><title>x</title></head><body>${ASIDE}<article><div class="entry-content single-content">${body}${ENTRY_END} </div> </article></body></html>`;
const TREATED = '/sims-4-eyebrows-cc/';

describe('E466 constants', () => {
  it('source is its own, distinct from every existing waitlist source', () => {
    const existing = [
      'signup-optin', 'footer', 'go-interstitial', 'home-hero', 'sign-in', 're-permission',
      'mod-detail', 'creator-page', 'creator-hub', 'home-favorite', 'mod-detail-save',
      'mod-detail-favorite', 'collection-favorite', 'game-favorite',
      MEMBER_OPTIN_SOURCE, PATREON_CONNECT_OPTIN_SOURCE, GO_FOLLOW_SLOT_SOURCE, COLLECTION_CAPTURE_SOURCE,
    ];
    expect(existing).not.toContain(GUIDE_END_CAPTURE_SOURCE);
    expect(GUIDE_END_CAPTURE_SOURCE).toMatch(/^[a-z-]+$/);
    expect(GUIDE_END_CAPTURE_SOURCE.length).toBeLessThanOrEqual(64);
  });

  it('fires the shared E341 view event at the shared threshold and the shared conversion', () => {
    expect(GUIDE_END_CAPTURE_EVENTS.view).toBe(NEWSLETTER_FORM_VIEW_EVENT);
    expect(GUIDE_END_CAPTURE_VIEW_THRESHOLD).toBe(NEWSLETTER_FORM_VIEW_THRESHOLD);
    expect(GUIDE_END_CAPTURE_EVENTS.signup).toBe('newsletter_signup');
  });

  it('copy names the content and the cadence and the button says yes (E334 shape)', () => {
    expect(GUIDE_END_CAPTURE_COPY.heading).toMatch(/Sims 4/);
    expect(GUIDE_END_CAPTURE_COPY.heading).toMatch(/every two weeks/);
    expect(GUIDE_END_CAPTURE_COPY.button).toMatch(/^Yes/);
    expect(GUIDE_END_CAPTURE_COPY.body).toMatch(/Unsubscribe/);
  });
});

describe('isGuideEndCapturePath', () => {
  it('treats every E455 top guide and every E433 mapped guide (vacuity guard)', () => {
    expect(SEASONAL_STRIP_GUIDES.length).toBeGreaterThanOrEqual(60);
    for (const p of SEASONAL_STRIP_GUIDES) expect(isGuideEndCapturePath(p), p).toBe(true);
    const mapped = Object.keys(GUIDE_COLLECTION_CROSSLINKS);
    expect(mapped.length).toBeGreaterThanOrEqual(50);
    const treated = mapped.filter((p) => isGuideEndCapturePath(p));
    // Not every registry companion has "sims-4" in its slug; the bulk must.
    expect(treated.length / mapped.length).toBeGreaterThanOrEqual(0.9);
  });

  it('treats the adult guides E455 skipped and a slug without the trailing slash', () => {
    expect(isGuideEndCapturePath('/sims-4-adult-mods/')).toBe(true);
    expect(isGuideEndCapturePath('/best-woohoo-mods-sims-4-ultimate-guide/')).toBe(true);
    expect(isGuideEndCapturePath('/sims-4-eyebrows-cc')).toBe(true);
    expect(isGuideEndCapturePath('/black-sims-4-cc/')).toBe(true);
    expect(isGuideEndCapturePath('/27-best-sims-4-mens-clothes-cc-for-a-stylish-wardrobe/')).toBe(true);
  });

  it('never treats a Next.js route, an archive, pagination, the blog landing or a non-Sims guide', () => {
    for (const p of [
      '/', '/blog/', '/games/sims-4/hair-cc/', '/mods/abc/', '/go/abc/', '/category/sims-4/',
      '/tag/sims-4-cc/', '/author/felister-moraa/', '/sims-4-cc/page/2/', '/minecraft-winter-mods/',
      '/stardew-valley-mods/', '/feed/', '/sims-4-cc/?s=hair', '/Sims-4-CC/',
    ]) {
      expect(isGuideEndCapturePath(p), p).toBe(false);
    }
  });

  it('a 301ed listicle has no entry-content marker, so the apply is a no-op there', () => {
    expect(REDIRECTED_POST_PATHS.length).toBeGreaterThan(0);
    for (const p of REDIRECTED_POST_PATHS) {
      expect(applyGuideEndCapture(p, '<html><body><p>Moved</p></body></html>')).toBe('<html><body><p>Moved</p></body></html>');
    }
  });
});

describe('guideEndCaptureHtml', () => {
  const html = guideEndCaptureHtml();

  it('carries the class, the experiment attribute, the source and one email form', () => {
    expect(html).toContain(`class="${GUIDE_END_CAPTURE_CLASS}"`);
    expect(html).toContain(`${GUIDE_END_CAPTURE_ATTR}="${GUIDE_END_CAPTURE_SOURCE}"`);
    expect(html.match(/<form\b/g)?.length).toBe(1);
    expect(html.match(/type="email"/g)?.length).toBe(1);
    expect(html).toContain(`name="source" value="${GUIDE_END_CAPTURE_SOURCE}"`);
    expect(html).toContain('type="submit"');
    expect(html).toContain('role="status"');
  });

  it('posts to the trailing-slash API URL, has no action attribute, no utm, no mixed content', () => {
    expect(html).toContain("'/api/waitlist/'".replace(/'/g, '"'));
    expect(html).not.toMatch(/\baction=/);
    expect(html).not.toMatch(/utm_/);
    expect(html).not.toMatch(/http:\/\//);
  });

  it('the inline script parses as JavaScript and does not close itself early', () => {
    const script = guideEndCaptureScript();
    expect(script.startsWith('<script>')).toBe(true);
    expect(script.endsWith('</script>')).toBe(true);
    const body = script.slice('<script>'.length, -'</script>'.length);
    expect(body).not.toContain('</script');
    expect(() => new Function(body)).not.toThrow();
  });

  it('carries no Mediavine selector, no ad anchor, nothing sticky or fixed, no modal', () => {
    const src = stripComments(read('lib/capture/guideEndCapture.ts'));
    expect(src).not.toMatch(/mv-ads|secondary|mediavine|position:\s*(sticky|fixed)|dialog|modal/i);
    expect(html).not.toMatch(/position:\s*(sticky|fixed)/i);
  });
});

describe('applyGuideEndCapture', () => {
  it('inserts the block at the end of the entry content, after the aside, on a Sims 4 guide', () => {
    const out = applyGuideEndCapture(TREATED, GUIDE('<p>a</p><p>b</p>'));
    const block = out.indexOf(`class="${GUIDE_END_CAPTURE_CLASS}"`);
    expect(block).toBeGreaterThan(out.indexOf('<p>b</p>'));
    expect(block).toBeGreaterThan(out.indexOf(ASIDE));
    expect(out.indexOf(ENTRY_END)).toBeGreaterThan(block);
    expect(out.match(new RegExp(ASIDE))?.length).toBe(1);
    expect(out.endsWith(ENTRY_END + ' </div> </article></body></html>')).toBe(true);
    // Script immediately follows the block, before the entry-content close.
    expect(out.indexOf('<script>')).toBeGreaterThan(block);
    expect(out.indexOf('</script>')).toBeLessThan(out.indexOf(ENTRY_END));
  });

  it('goes after the E433 box and the E455 strip when all three apply', () => {
    const dec = new Date('2026-12-05T12:00:00Z');
    const treated = SEASONAL_STRIP_GUIDES.find((p) => p in GUIDE_COLLECTION_CROSSLINKS) ?? SEASONAL_STRIP_GUIDES[0];
    let out = applyGuideCollectionCrosslink(treated, GUIDE('<p>a</p>'));
    out = applyGuideSeasonalStrip(treated, out, dec);
    out = applyGuideEndCapture(treated, out);
    const strip = out.indexOf(E455_STRIP_CLASS);
    const capture = out.indexOf(GUIDE_END_CAPTURE_CLASS);
    expect(strip).toBeGreaterThan(-1);
    expect(capture).toBeGreaterThan(strip);
    const box = out.indexOf(E433_BOX_CLASS);
    if (box !== -1) expect(strip).toBeGreaterThan(box);
    expect(out.indexOf(ENTRY_END)).toBeGreaterThan(capture);
  });

  it('is a byte-for-byte no-op for untreated paths', () => {
    const html = GUIDE('<p>a</p>');
    for (const p of ['/', '/blog/', '/games/sims-4/hair-cc/', '/minecraft-winter-mods/', '/category/sims-4/']) {
      expect(applyGuideEndCapture(p, html)).toBe(html);
    }
  });

  it('is idempotent and a no-op without the Kadence marker', () => {
    const once = applyGuideEndCapture(TREATED, GUIDE('<p>a</p>'));
    expect(applyGuideEndCapture(TREATED, once)).toBe(once);
    const bare = '<html><body><article><div class="entry-content"><p>a</p></div></article></body></html>';
    expect(applyGuideEndCapture(TREATED, bare)).toBe(bare);
  });
});

describe('the inline script in a browser', () => {
  type IOCallback = (entries: Array<{ isIntersecting: boolean; intersectionRatio: number }>) => void;
  let ioCallbacks: IOCallback[];
  let observed: Element[];
  let gtag: ReturnType<typeof vi.fn>;
  let fetchMock: ReturnType<typeof vi.fn>;
  const g = globalThis as unknown as Record<string, unknown>;
  const saved: Record<string, unknown> = {};

  function mount(): { form: HTMLFormElement; msg: HTMLElement; button: HTMLButtonElement; input: HTMLInputElement } {
    const out = applyGuideEndCapture(TREATED, GUIDE('<p>a</p>'));
    const bodyStart = out.indexOf('<body>') + '<body>'.length;
    document.body.innerHTML = out.slice(bodyStart, out.indexOf('</body>'));
    // jsdom does not run scripts set via innerHTML; run the one the block ships.
    const script = guideEndCaptureScript();
    new Function(script.slice('<script>'.length, -'</script>'.length))();
    const form = document.querySelector<HTMLFormElement>(`.${GUIDE_END_CAPTURE_CLASS} form`)!;
    const msg = document.querySelector<HTMLElement>(`.${GUIDE_END_CAPTURE_CLASS}-msg`)!;
    return {
      form,
      msg,
      button: form.querySelector('button')!,
      input: form.querySelector<HTMLInputElement>('input[type=email]')!,
    };
  }

  beforeEach(() => {
    ioCallbacks = [];
    observed = [];
    gtag = vi.fn();
    fetchMock = vi.fn();
    for (const k of ['gtag', 'fetch', 'IntersectionObserver']) saved[k] = g[k];
    g.gtag = gtag;
    g.fetch = fetchMock;
    g.IntersectionObserver = class {
      constructor(cb: IOCallback) {
        ioCallbacks.push(cb);
      }
      observe(el: Element) {
        observed.push(el);
      }
      disconnect() {}
      unobserve() {}
    };
  });

  afterEach(() => {
    document.body.innerHTML = '';
    for (const k of ['gtag', 'fetch', 'IntersectionObserver']) {
      if (saved[k] === undefined) delete g[k];
      else g[k] = saved[k];
    }
  });

  it('fires newsletter_form_view once, with the source, when the form is half visible', () => {
    const { form } = mount();
    expect(observed).toEqual([form]);
    expect(gtag).not.toHaveBeenCalled();
    ioCallbacks[0]([{ isIntersecting: true, intersectionRatio: 0.2 }]);
    expect(gtag).not.toHaveBeenCalled();
    ioCallbacks[0]([{ isIntersecting: true, intersectionRatio: 0.6 }]);
    ioCallbacks[0]([{ isIntersecting: true, intersectionRatio: 1 }]);
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag).toHaveBeenCalledWith('event', NEWSLETTER_FORM_VIEW_EVENT, { content_type: GUIDE_END_CAPTURE_SOURCE });
  });

  it('submit POSTs JSON {email, source} to /api/waitlist/ and fires newsletter_signup on success', async () => {
    const { form, msg, input } = mount();
    fetchMock.mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true }) });
    input.value = '  Reader@Example.com ';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/waitlist/');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ email: 'Reader@Example.com', source: GUIDE_END_CAPTURE_SOURCE });
    await vi.waitFor(() => expect(msg.textContent).toBe(GUIDE_END_CAPTURE_COPY.success));
    expect(form.style.display).toBe('none');
    expect(gtag).toHaveBeenCalledWith('event', 'newsletter_signup', { content_type: GUIDE_END_CAPTURE_SOURCE });
    expect(gtag.mock.calls.filter((c) => c[1] === 'newsletter_signup')).toHaveLength(1);
  });

  it('shows the API message and re-enables the button on a rejected address; no signup event', async () => {
    const { form, msg, input, button } = mount();
    fetchMock.mockResolvedValue({ ok: false, json: () => Promise.resolve({ success: false, message: 'Invalid email address' }) });
    input.value = 'nope';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(msg.textContent).toBe('Invalid email address'));
    expect(button.disabled).toBe(false);
    expect(button.textContent).toBe(GUIDE_END_CAPTURE_COPY.button);
    expect(form.style.display).not.toBe('none');
    expect(gtag.mock.calls.filter((c) => c[1] === 'newsletter_signup')).toHaveLength(0);
  });

  it('a network failure shows the generic error and never fires a conversion', async () => {
    const { form, msg, input } = mount();
    fetchMock.mockRejectedValue(new Error('offline'));
    input.value = 'reader@example.com';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(msg.textContent).toBe(GUIDE_END_CAPTURE_COPY.error));
    expect(gtag.mock.calls.filter((c) => c[1] === 'newsletter_signup')).toHaveLength(0);
  });

  it('an empty address submits nothing', () => {
    const { form, input } = mount();
    input.value = '   ';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('survives a page without gtag', () => {
    delete g.gtag;
    const { form } = mount();
    expect(() => ioCallbacks[0]([{ isIntersecting: true, intersectionRatio: 1 }])).not.toThrow();
    expect(form).toBeTruthy();
  });
});

describe('middleware wiring', () => {
  it('imports the module and applies it after the E455 strip', () => {
    const src = stripComments(read('middleware.ts'));
    expect(src).toMatch(/import \{ applyGuideEndCapture \} from '@\/lib\/capture\/guideEndCapture';/);
    const strip = src.indexOf('rewritten = applyGuideSeasonalStrip(pathname, rewritten);');
    const capture = src.indexOf('rewritten = applyGuideEndCapture(pathname, rewritten);');
    expect(strip).toBeGreaterThan(-1);
    expect(capture).toBeGreaterThan(strip);
  });

  it('the module is Edge-safe: no imports at all', () => {
    const src = stripComments(read('lib/capture/guideEndCapture.ts'));
    expect(src.match(/^\s*import\s/gm)).toBeNull();
    expect(src).not.toMatch(/node:|require\(|collections'/);
  });
});
