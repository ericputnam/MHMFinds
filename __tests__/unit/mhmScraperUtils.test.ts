import { describe, it, expect } from 'vitest';
import {
  detectGameFromUrl,
  detectGameFromHtml,
  detectGame,
  detectContentTypeFromUrl,
  ensureAuthor,
  isAdOrChromeImage,
  stripTrackingParams,
  type AuthorExtractionContext,
} from '@/lib/services/mhmScraperUtils';

// ============================================
// detectGameFromUrl
// ============================================

describe('detectGameFromUrl', () => {
  describe('Sims 4 detection', () => {
    it('detects "sims-4" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-sims-4-hair-cc/')).toBe('Sims 4');
    });

    it('detects "sims4" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/sims4-mods-list/')).toBe('Sims 4');
    });

    it('detects "ts4" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-ts4-cc-packs/')).toBe('Sims 4');
    });

    it('detects "maxis-match" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/maxis-match-hair-cc/')).toBe('Sims 4');
    });

    it('detects "cas-background" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/cas-background-mods/')).toBe('Sims 4');
    });

    it('detects "woohoo" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-woohoo-mods-sims-4-ultimate-guide/')).toBe('Sims 4');
    });

    it('detects "trait-mod" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/sims-4-trait-mods/')).toBe('Sims 4');
    });

    it('detects "hair-cc" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-hair-cc-2025/')).toBe('Sims 4');
    });

    it('detects "cc-clothes" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/cc-clothes-packs/')).toBe('Sims 4');
    });

    it('detects "makeup-cc" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/sims-4-makeup-cc/')).toBe('Sims 4');
    });

    it('detects "body-preset" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/sims-4-body-presets/')).toBe('Sims 4');
    });

    it('detects "eyelashes-cc" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/sims-4-eyelashes-cc/')).toBe('Sims 4');
    });

    it('detects "alpha-cc" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-alpha-cc-finds/')).toBe('Sims 4');
    });

    it('detects "mm-cc" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-mm-cc-packs/')).toBe('Sims 4');
    });
  });

  describe('Stardew Valley detection', () => {
    it('detects "stardew-valley" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-stardew-valley-mods/')).toBe('Stardew Valley');
    });

    it('detects "stardew" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/stardew-portrait-mods/')).toBe('Stardew Valley');
    });

    it('detects "sdv" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/sdv-mods-guide/')).toBe('Stardew Valley');
    });
  });

  describe('Minecraft detection', () => {
    it('detects "minecraft" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-minecraft-mods/')).toBe('Minecraft');
    });

    it('detects "shader" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-shader-packs-2025/')).toBe('Minecraft');
    });

    it('detects "shaders" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-shaders-for-java/')).toBe('Minecraft');
    });

    it('detects "resource-pack" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-resource-pack-list/')).toBe('Minecraft');
    });

    it('detects "texture-pack" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-texture-pack-guide/')).toBe('Minecraft');
    });

    it('detects "data-pack" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-data-pack-mods/')).toBe('Minecraft');
    });

    it('detects "optifine" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/optifine-guide/')).toBe('Minecraft');
    });

    it('detects "fabric-mod" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-fabric-mod-list/')).toBe('Minecraft');
    });

    it('detects "forge-mod" in URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-forge-mod-list/')).toBe('Minecraft');
    });
  });

  describe('defaults and edge cases', () => {
    it('defaults to Sims 4 for empty string', () => {
      expect(detectGameFromUrl('')).toBe('Sims 4');
    });

    it('defaults to Sims 4 for generic mod URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/best-mods-2025/')).toBe('Sims 4');
    });

    it('defaults to Sims 4 for ambiguous URL', () => {
      expect(detectGameFromUrl('https://musthavemods.com/top-picks/')).toBe('Sims 4');
    });

    it('handles URL without protocol', () => {
      expect(detectGameFromUrl('musthavemods.com/best-sims-4-cc/')).toBe('Sims 4');
    });

    it('is case-insensitive (URL is lowercased)', () => {
      expect(detectGameFromUrl('https://musthavemods.com/Best-Minecraft-Mods/')).toBe('Minecraft');
    });
  });
});

// ============================================
// detectGameFromHtml
// ============================================

describe('detectGameFromHtml', () => {
  describe('category-based detection', () => {
    it('detects Sims 4 from categories', () => {
      expect(detectGameFromHtml(['Sims 4', 'Hair CC'], 'Best Hair CC')).toBe('Sims 4');
    });

    it('detects Stardew from categories', () => {
      expect(detectGameFromHtml(['Stardew Valley'], 'Best Mods')).toBe('Stardew Valley');
    });

    it('detects Minecraft from categories', () => {
      expect(detectGameFromHtml(['Minecraft'], 'Top Mods')).toBe('Minecraft');
    });

    it('detects from category with "Shaders"', () => {
      expect(detectGameFromHtml(['Shaders'], 'Best Graphics')).toBe('Minecraft');
    });
  });

  describe('title-based detection', () => {
    it('detects Sims 4 from title', () => {
      expect(detectGameFromHtml([], '30+ Best Sims 4 Hair CC')).toBe('Sims 4');
    });

    it('detects Stardew from title', () => {
      expect(detectGameFromHtml([], 'Best Stardew Valley Portrait Mods')).toBe('Stardew Valley');
    });

    it('detects Minecraft from title', () => {
      expect(detectGameFromHtml([], '20 Best Minecraft Shader Packs')).toBe('Minecraft');
    });

    it('detects TS4 abbreviation', () => {
      expect(detectGameFromHtml([], 'Best TS4 CC Packs')).toBe('Sims 4');
    });

    it('detects SDV abbreviation', () => {
      expect(detectGameFromHtml([], 'Top SDV Mods')).toBe('Stardew Valley');
    });

    it('detects Maxis Match in title', () => {
      expect(detectGameFromHtml([], 'Best Maxis Match Hair')).toBe('Sims 4');
    });

    it('detects Alpha CC in title', () => {
      expect(detectGameFromHtml([], '25 Alpha CC Finds')).toBe('Sims 4');
    });
  });

  describe('defaults and edge cases', () => {
    it('defaults to Sims 4 for empty inputs', () => {
      expect(detectGameFromHtml([], '')).toBe('Sims 4');
    });

    it('defaults to Sims 4 for generic content', () => {
      expect(detectGameFromHtml(['Mods'], 'Best Mods')).toBe('Sims 4');
    });
  });
});

// ============================================
// detectGame (orchestrator)
// ============================================

describe('detectGame', () => {
  it('URL takes priority over HTML when URL is specific', () => {
    // URL says Minecraft, HTML says Sims 4 — URL wins
    expect(detectGame(
      'https://musthavemods.com/best-minecraft-mods/',
      ['Sims 4'],
      'Best Sims 4 Mods'
    )).toBe('Minecraft');
  });

  it('falls back to HTML when URL is ambiguous', () => {
    // URL is generic (defaults to Sims 4), but HTML says Stardew
    expect(detectGame(
      'https://musthavemods.com/best-mods-guide/',
      ['Stardew Valley'],
      'Best Mods'
    )).toBe('Stardew Valley');
  });

  it('URL Stardew overrides HTML Sims 4', () => {
    expect(detectGame(
      'https://musthavemods.com/stardew-portrait-mods/',
      ['Sims 4'],
      'Portrait Mods'
    )).toBe('Stardew Valley');
  });

  it('URL Minecraft overrides HTML default', () => {
    expect(detectGame(
      'https://musthavemods.com/best-shader-packs/',
      [],
      'Best Graphics Mods'
    )).toBe('Minecraft');
  });

  it('defaults to Sims 4 when both URL and HTML are ambiguous', () => {
    expect(detectGame(
      'https://musthavemods.com/top-picks/',
      [],
      'Our Top Picks'
    )).toBe('Sims 4');
  });

  it('HTML detects Minecraft when URL is generic', () => {
    expect(detectGame(
      'https://musthavemods.com/best-graphics-mods/',
      ['Minecraft'],
      'Best Graphics Mods'
    )).toBe('Minecraft');
  });
});

// ============================================
// detectContentTypeFromUrl
// ============================================

describe('detectContentTypeFromUrl', () => {
  describe('Sims 4 content types', () => {
    it('detects hair from "hair-cc"', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/best-hair-cc-2025/')).toBe('hair');
    });

    it('detects hair from "cc-hair"', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/cc-hair-packs/')).toBe('hair');
    });

    it('detects makeup from "makeup-cc"', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-makeup-cc/')).toBe('makeup');
    });

    it('detects lashes from "eyelash"', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-eyelashes-cc/')).toBe('lashes');
    });

    it('detects skin', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/best-skin-overlay-mods/')).toBe('skin');
    });

    it('detects furniture', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-furniture-cc/')).toBe('furniture');
    });

    it('detects poses', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-pose-pack-list/')).toBe('poses');
    });

    it('detects body-preset from "body-preset" (E235 — was preset)', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-body-presets/')).toBe('body-preset');
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-male-body-presets-cc/')).toBe('body-preset');
      // other preset posts keep the generic rule
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-nose-presets/')).toBe('preset');
    });

    it('detects gameplay-mod from "woohoo"', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/best-woohoo-mods/')).toBe('gameplay-mod');
    });

    it('detects gameplay-mod from "trait-mod"', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-trait-mods/')).toBe('gameplay-mod');
    });

    it('detects gameplay-mod from "gameplay-mod"', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/best-gameplay-mod-list/')).toBe('gameplay-mod');
    });

    it('detects decor', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-decor-cc/')).toBe('decor');
    });

    it('detects clutter from "clutter" (E235 — was decor)', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-clutter/')).toBe('clutter');
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-food-clutter-cc/')).toBe('clutter');
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-makeup-clutter/')).toBe('clutter');
    });

    it('detects tattoos', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-tattoo-cc/')).toBe('tattoos');
    });

    it('detects nails', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-nail-cc/')).toBe('nails');
    });

    it('detects shoes', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/best-shoes-cc/')).toBe('shoes');
    });

    it('detects jewelry from "jewelry" (E228 — was accessories)', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-jewelry-cc/')).toBe('jewelry');
    });

    it('reads the farmhouse CC round-up as furniture, the farmhouse lots post as lot (E228)', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-farmhouse-cc/')).toBe('furniture');
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-farmhouses/')).toBe('lot');
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-cottage-houses/')).toBe('lot');
    });
  });

  describe('Minecraft content types', () => {
    it('detects shaders', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/best-minecraft-shader-packs/')).toBe('shaders');
    });

    it('detects resource-pack', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/minecraft-resource-pack-list/')).toBe('resource-pack');
    });

    it('detects texture-pack', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/best-minecraft-texture-pack/')).toBe('texture-pack');
    });

    it('detects modpack', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/best-minecraft-modpack-list/')).toBe('modpack');
    });

    it('detects data-pack', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/best-minecraft-data-pack-mods/')).toBe('data-pack');
    });
  });

  describe('Stardew content types', () => {
    it('detects portraits', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/stardew-portrait-mods/')).toBe('portraits');
    });

    it('detects retexture', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/stardew-retexture-mods/')).toBe('retexture');
    });

    it('detects farm-map', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/stardew-farm-map-mods/')).toBe('farm-map');
    });
  });

  describe('returns undefined for generic URLs', () => {
    it('returns undefined for generic mod URL', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/best-mods-2025/')).toBeUndefined();
    });

    it('returns undefined for empty URL', () => {
      expect(detectContentTypeFromUrl('')).toBeUndefined();
    });

    it('returns undefined for homepage', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/')).toBeUndefined();
    });

    it('returns undefined for ambiguous sims 4 URL', () => {
      expect(detectContentTypeFromUrl('https://musthavemods.com/sims-4-cc/')).toBeUndefined();
    });
  });
});

// ============================================
// ensureAuthor
// ============================================

describe('ensureAuthor', () => {
  describe('never-null guarantee', () => {
    it('returns truthy string for empty context', () => {
      const result = ensureAuthor({});
      expect(result).toBeTruthy();
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThanOrEqual(2);
    });

    it('returns truthy string for all-undefined context', () => {
      const result = ensureAuthor({
        authorFromTitle: undefined,
        authorFromUrl: undefined,
        authorFromModPage: undefined,
        blogPostAuthor: undefined,
        downloadUrl: undefined,
      });
      expect(result).toBeTruthy();
      expect(result.length).toBeGreaterThanOrEqual(2);
    });

    it('returns truthy string for all-empty context', () => {
      const result = ensureAuthor({
        authorFromTitle: '',
        authorFromUrl: '',
        authorFromModPage: '',
        blogPostAuthor: '',
        downloadUrl: '',
      });
      expect(result).toBeTruthy();
      expect(result.length).toBeGreaterThanOrEqual(2);
    });

    it('returns truthy string for single-char values', () => {
      const result = ensureAuthor({
        authorFromTitle: 'a',
        authorFromUrl: 'b',
        authorFromModPage: 'c',
        blogPostAuthor: 'd',
      });
      expect(result).toBeTruthy();
      // Single chars are too short (< 2), should fall through to fallback
      expect(result).toBe('MustHaveMods Community');
    });

    it('never returns empty string', () => {
      for (let i = 0; i < 20; i++) {
        const ctx: AuthorExtractionContext = {};
        const result = ensureAuthor(ctx);
        expect(result).not.toBe('');
      }
    });
  });

  describe('priority chain', () => {
    it('prefers authorFromTitle over all others', () => {
      expect(ensureAuthor({
        authorFromTitle: 'Title Author',
        authorFromUrl: 'URL Author',
        authorFromModPage: 'Page Author',
        blogPostAuthor: 'Blog Author',
        downloadUrl: 'https://thesimsresource.com/some-mod',
      })).toBe('Title Author');
    });

    it('prefers authorFromUrl when title is missing', () => {
      expect(ensureAuthor({
        authorFromUrl: 'URL Author',
        authorFromModPage: 'Page Author',
        blogPostAuthor: 'Blog Author',
      })).toBe('URL Author');
    });

    it('prefers authorFromModPage when title and url are missing', () => {
      expect(ensureAuthor({
        authorFromModPage: 'Page Author',
        blogPostAuthor: 'Blog Author',
      })).toBe('Page Author');
    });

    it('prefers domain hint when earlier sources are missing', () => {
      expect(ensureAuthor({
        downloadUrl: 'https://www.curseforge.com/minecraft/mods/x',
      })).toBe('CurseForge Creator');
    });

    it('prefers blogPostAuthor when domain hint is unavailable', () => {
      expect(ensureAuthor({
        blogPostAuthor: 'Blog Author',
      })).toBe('Blog Author');
    });

    it('skips empty/short authorFromTitle and uses next', () => {
      expect(ensureAuthor({
        authorFromTitle: '',
        authorFromUrl: 'URL Author',
      })).toBe('URL Author');
    });

    it('skips single-char authorFromTitle', () => {
      expect(ensureAuthor({
        authorFromTitle: 'X',
        authorFromUrl: 'Valid Author',
      })).toBe('Valid Author');
    });

    it('skips whitespace-only authorFromTitle', () => {
      expect(ensureAuthor({
        authorFromTitle: '   ',
        authorFromUrl: 'Valid Author',
      })).toBe('Valid Author');
    });
  });

  describe('domain-based fallback', () => {
    it('falls back to TSR domain hint', () => {
      expect(ensureAuthor({
        downloadUrl: 'https://www.thesimsresource.com/downloads/details/id/12345',
      })).toBe('The Sims Resource Creator');
    });

    it('falls back to CurseForge domain hint', () => {
      expect(ensureAuthor({
        downloadUrl: 'https://www.curseforge.com/minecraft/mods/some-mod',
      })).toBe('CurseForge Creator');
    });

    it('falls back to Nexus Mods domain hint', () => {
      expect(ensureAuthor({
        downloadUrl: 'https://www.nexusmods.com/stardewvalley/mods/1234',
      })).toBe('Nexus Mods Creator');
    });

    it('falls back to ModTheSims domain hint', () => {
      expect(ensureAuthor({
        downloadUrl: 'https://modthesims.info/d/12345/some-mod.html',
      })).toBe('ModTheSims Creator');
    });

    it('falls back to Patreon domain hint', () => {
      expect(ensureAuthor({
        downloadUrl: 'https://www.patreon.com/posts/12345',
      })).toBe('Patreon Creator');
    });

    it('falls back to Tumblr domain hint', () => {
      expect(ensureAuthor({
        downloadUrl: 'https://someone.tumblr.com/post/12345',
      })).toBe('Tumblr Creator');
    });

    it('falls back to SimsDom domain hint', () => {
      expect(ensureAuthor({
        downloadUrl: 'https://www.simsdom.com/downloads/12345',
      })).toBe('SimsDom Creator');
    });
  });

  describe('ultimate fallback', () => {
    it('returns "MustHaveMods Community" when everything fails', () => {
      expect(ensureAuthor({})).toBe('MustHaveMods Community');
    });

    it('returns fallback for unknown domain', () => {
      expect(ensureAuthor({
        downloadUrl: 'https://unknown-site.com/some-mod',
      })).toBe('MustHaveMods Community');
    });

    it('returns fallback for invalid download URL', () => {
      expect(ensureAuthor({
        downloadUrl: 'not-a-valid-url',
      })).toBe('MustHaveMods Community');
    });
  });

  describe('edge cases', () => {
    it('trims whitespace from author', () => {
      expect(ensureAuthor({
        authorFromTitle: '  Some Author  ',
      })).toBe('Some Author');
    });

    it('prefers domain hint over ultimate fallback', () => {
      expect(ensureAuthor({
        authorFromTitle: '',
        authorFromUrl: '',
        authorFromModPage: '',
        blogPostAuthor: '',
        downloadUrl: 'https://www.curseforge.com/minecraft/mods/x',
      })).toBe('CurseForge Creator');
    });

    it('handles undefined downloadUrl gracefully', () => {
      expect(ensureAuthor({
        authorFromTitle: undefined,
        downloadUrl: undefined,
      })).toBe('MustHaveMods Community');
    });
  });
});

// ============================================
// Integration scenarios
// ============================================

describe('integration: game + contentType detection', () => {
  it('Sims 4 hair CC URL → game=Sims 4, contentType=hair', () => {
    const url = 'https://musthavemods.com/best-sims-4-hair-cc-2025/';
    expect(detectGameFromUrl(url)).toBe('Sims 4');
    expect(detectContentTypeFromUrl(url)).toBe('hair');
  });

  it('Minecraft shaders URL → game=Minecraft, contentType=shaders', () => {
    const url = 'https://musthavemods.com/best-minecraft-shader-packs/';
    expect(detectGameFromUrl(url)).toBe('Minecraft');
    expect(detectContentTypeFromUrl(url)).toBe('shaders');
  });

  it('Stardew portrait URL → game=Stardew Valley, contentType=portraits', () => {
    const url = 'https://musthavemods.com/stardew-portrait-mods/';
    expect(detectGameFromUrl(url)).toBe('Stardew Valley');
    expect(detectContentTypeFromUrl(url)).toBe('portraits');
  });

  it('generic URL → game=Sims 4 (default), contentType=undefined', () => {
    const url = 'https://musthavemods.com/best-mods/';
    expect(detectGameFromUrl(url)).toBe('Sims 4');
    expect(detectContentTypeFromUrl(url)).toBeUndefined();
  });

  it('Sims 4 gameplay mod URL → game=Sims 4, contentType=gameplay-mod', () => {
    const url = 'https://musthavemods.com/best-woohoo-mods-sims-4-ultimate-guide/';
    expect(detectGameFromUrl(url)).toBe('Sims 4');
    expect(detectContentTypeFromUrl(url)).toBe('gameplay-mod');
  });

  it('Minecraft resource pack URL → game=Minecraft, contentType=resource-pack', () => {
    const url = 'https://musthavemods.com/best-minecraft-resource-pack-list/';
    expect(detectGameFromUrl(url)).toBe('Minecraft');
    expect(detectContentTypeFromUrl(url)).toBe('resource-pack');
  });

  it('Stardew farm map URL → game=Stardew Valley, contentType=farm-map', () => {
    const url = 'https://musthavemods.com/stardew-farm-map-mods/';
    expect(detectGameFromUrl(url)).toBe('Stardew Valley');
    expect(detectContentTypeFromUrl(url)).toBe('farm-map');
  });
});

// ============================================
// Incremental ingest: selectPostsToScrape / normalizePostUrl / parseSitemapLastmod
// (Nova, 2026-09-09 — catalog ingest had been silent for 31 days because
// freshness lived only in an untracked CSV in the operator's checkout)
// ============================================

import {
  normalizePostUrl,
  parseSitemapLastmod,
  selectPostsToScrape,
} from '@/lib/services/mhmScraperUtils';

describe('normalizePostUrl', () => {
  it('adds a trailing slash and strips query/hash', () => {
    expect(normalizePostUrl('https://musthavemods.com/sims-4-goth-nails-cc?utm=x#top')).toBe(
      'https://musthavemods.com/sims-4-goth-nails-cc/'
    );
  });

  it('treats http/https/www variants as the same post', () => {
    const a = normalizePostUrl('http://www.musthavemods.com/sims-4-gym-lots/');
    const b = normalizePostUrl('https://MustHaveMods.com/sims-4-gym-lots');
    expect(a).toBe(b);
  });
});

describe('parseSitemapLastmod', () => {
  it('parses a date-only lastmod as UTC midnight', () => {
    expect(parseSitemapLastmod('2026-09-09')?.toISOString()).toBe('2026-09-09T00:00:00.000Z');
  });

  it('parses a full ISO lastmod', () => {
    expect(parseSitemapLastmod('2026-08-09T22:18:13.929Z')?.getTime()).toBe(
      Date.UTC(2026, 7, 9, 22, 18, 13, 929)
    );
  });

  it('returns undefined for empty or garbage values', () => {
    expect(parseSitemapLastmod('')).toBeUndefined();
    expect(parseSitemapLastmod(undefined)).toBeUndefined();
    expect(parseSitemapLastmod('not a date')).toBeUndefined();
  });
});

describe('selectPostsToScrape', () => {
  const entries = [
    { url: 'https://musthavemods.com/sims-4-goth-nails-cc/', lastmod: new Date('2026-09-09T00:00:00Z') },
    { url: 'https://musthavemods.com/sims-4-gym-lots/', lastmod: new Date('2026-09-06T00:00:00Z') },
    { url: 'https://musthavemods.com/sims-4-plus-size-poses/', lastmod: new Date('2026-08-05T00:00:00Z') },
    { url: 'https://musthavemods.com/how-to-download-sims-4-cc/' }, // no lastmod
  ];

  it('with no options returns every unique URL in sitemap order', () => {
    const r = selectPostsToScrape(entries);
    expect(r.selected).toEqual(entries.map(e => e.url));
    expect(r.skippedSince).toBe(0);
    expect(r.skippedKnown).toBe(0);
  });

  it('--since drops older posts but keeps entries without a lastmod', () => {
    const r = selectPostsToScrape(entries, { since: new Date('2026-08-10T00:00:00Z') });
    expect(r.selected).toEqual([
      'https://musthavemods.com/sims-4-goth-nails-cc/',
      'https://musthavemods.com/sims-4-gym-lots/',
      'https://musthavemods.com/how-to-download-sims-4-cc/',
    ]);
    expect(r.skippedSince).toBe(1);
  });

  it('--new-only skips posts already present as a Mod.sourceUrl, trailing slash or not', () => {
    const r = selectPostsToScrape(entries, {
      newOnly: true,
      knownSourceUrls: ['https://musthavemods.com/sims-4-plus-size-poses', 'https://musthavemods.com/sims-4-gym-lots/'],
    });
    expect(r.selected).toEqual([
      'https://musthavemods.com/sims-4-goth-nails-cc/',
      'https://musthavemods.com/how-to-download-sims-4-cc/',
    ]);
    expect(r.skippedKnown).toBe(2);
  });

  it('knownSourceUrls are ignored unless newOnly is set', () => {
    const r = selectPostsToScrape(entries, {
      knownSourceUrls: ['https://musthavemods.com/sims-4-gym-lots/'],
    });
    expect(r.selected).toHaveLength(4);
    expect(r.skippedKnown).toBe(0);
  });

  it('--since and --new-only compose, and duplicates are collapsed', () => {
    const r = selectPostsToScrape([...entries, entries[0]], {
      since: new Date('2026-08-10T00:00:00Z'),
      newOnly: true,
      knownSourceUrls: ['https://musthavemods.com/sims-4-gym-lots/'],
    });
    expect(r.selected).toEqual([
      'https://musthavemods.com/sims-4-goth-nails-cc/',
      'https://musthavemods.com/how-to-download-sims-4-cc/',
    ]);
    expect(r.skippedSince).toBe(1);
    expect(r.skippedKnown).toBe(1);
  });

  it('skips blank entries without throwing', () => {
    const r = selectPostsToScrape([{ url: '' }, entries[1]]);
    expect(r.selected).toEqual([entries[1].url]);
  });

  // E161 (2026-10-02): the writer refreshes old seasonal posts instead of publishing new ones.
  // `--new-only` alone skipped every refreshed post; `sims-4-fall-decor-cc` (first ingested
  // 2025-11-30, lastmod 2026-09-28) held 18 uningested mods while the daily job logged created=0.
  describe('--refreshed', () => {
    const known = ['https://musthavemods.com/sims-4-gym-lots/', 'https://musthavemods.com/sims-4-plus-size-poses/'];
    const lastIngest = {
      // edited 09-06, last ingested 2025-11-30 → refreshed
      'https://musthavemods.com/sims-4-gym-lots': new Date('2025-11-30T12:00:00Z'),
      // edited 08-05, last ingested 08-20 → not refreshed
      'https://musthavemods.com/sims-4-plus-size-poses/': new Date('2026-08-20T10:00:00Z'),
    };

    it('re-selects a known post whose lastmod is newer than its last ingest, and counts it', () => {
      const r = selectPostsToScrape(entries, { newOnly: true, knownSourceUrls: known, refreshed: true, knownSourceLastIngest: lastIngest });
      expect(r.selected).toEqual([
        'https://musthavemods.com/sims-4-goth-nails-cc/',
        'https://musthavemods.com/sims-4-gym-lots/',
        'https://musthavemods.com/how-to-download-sims-4-cc/',
      ]);
      expect(r.selectedRefreshed).toBe(1);
      expect(r.skippedKnown).toBe(1);
    });

    it('is strict: a date-only lastmod equal to the ingest day does not re-select (ingested today ≠ edited after)', () => {
      const r = selectPostsToScrape(entries, {
        newOnly: true,
        knownSourceUrls: known,
        refreshed: true,
        knownSourceLastIngest: { 'https://musthavemods.com/sims-4-gym-lots/': new Date('2026-09-06T10:42:55Z') },
      });
      expect(r.selected).not.toContain('https://musthavemods.com/sims-4-gym-lots/');
      expect(r.selectedRefreshed).toBe(0);
    });

    it('without the flag, without newOnly, or without a last-ingest entry, a known post stays skipped', () => {
      const noFlag = selectPostsToScrape(entries, { newOnly: true, knownSourceUrls: known, knownSourceLastIngest: lastIngest });
      expect(noFlag.selectedRefreshed).toBe(0);
      expect(noFlag.skippedKnown).toBe(2);
      const noEntry = selectPostsToScrape(entries, { newOnly: true, knownSourceUrls: known, refreshed: true, knownSourceLastIngest: {} });
      expect(noEntry.selectedRefreshed).toBe(0);
      expect(noEntry.skippedKnown).toBe(2);
      const noNewOnly = selectPostsToScrape(entries, { knownSourceUrls: known, refreshed: true, knownSourceLastIngest: lastIngest });
      expect(noNewOnly.selected).toHaveLength(4);
      expect(noNewOnly.selectedRefreshed).toBe(0);
    });

    it('a known post with no sitemap lastmod is never treated as refreshed', () => {
      const r = selectPostsToScrape([{ url: 'https://musthavemods.com/how-to-download-sims-4-cc/' }], {
        newOnly: true,
        knownSourceUrls: ['https://musthavemods.com/how-to-download-sims-4-cc/'],
        refreshed: true,
        knownSourceLastIngest: { 'https://musthavemods.com/how-to-download-sims-4-cc/': new Date('2025-01-01T00:00:00Z') },
      });
      expect(r.selected).toEqual([]);
      expect(r.skippedKnown).toBe(1);
    });
  });
});

// ============================================
// E239 (Nova, 2026-10-19): a refreshed post's "last ingest" is max(createdAt, lastScraped).
// Pre-fix the map was max(createdAt) only, so a re-scrape that created nothing never advanced it
// and `sims-4-nursery-cc` / `sims-4-y2k-cc-finds-for-2025` were re-fetched on 10 straight
// mornings (10-10 → 10-19, 0 created, 66 rows "already complete").
// ============================================

import { postLastIngest, buildKnownSourceLastIngest } from '@/lib/services/mhmScraperUtils';
import * as fsE239 from 'fs';
import * as pathE239 from 'path';

describe('postLastIngest / buildKnownSourceLastIngest (E239)', () => {
  const NURSERY = 'https://musthavemods.com/sims-4-nursery-cc/';
  const Y2K = 'https://musthavemods.com/sims-4-y2k-cc-finds-for-2025/';
  // Real production maxima read 2026-10-19 (before the fix): nursery 36 rows, y2k 30 rows.
  const nurseryCreated = new Date('2026-04-28T17:00:05.311Z');
  const y2kCreated = new Date('2026-01-21T05:44:54.284Z');
  // Illustrative sitemap lastmods: both posts were edited after 09-28 (inside --since 21 d).
  const entries = [
    { url: NURSERY, lastmod: new Date('2026-10-05T00:00:00Z') },
    { url: Y2K, lastmod: new Date('2026-10-06T00:00:00Z') },
  ];
  const sel = (groups: Parameters<typeof buildKnownSourceLastIngest>[0], es = entries) =>
    selectPostsToScrape(es, {
      newOnly: true,
      refreshed: true,
      knownSourceUrls: [NURSERY, Y2K],
      knownSourceLastIngest: buildKnownSourceLastIngest(groups),
    });

  it('takes the later of createdAt and lastScraped, ignoring null / invalid', () => {
    const a = new Date('2026-04-28T00:00:00Z');
    const b = new Date('2026-10-19T10:35:00Z');
    expect(postLastIngest(a, b)).toEqual(b);
    expect(postLastIngest(b, a)).toEqual(b);
    expect(postLastIngest(a, null)).toEqual(a);
    expect(postLastIngest(null, b)).toEqual(b);
    expect(postLastIngest(a, new Date('nope'))).toEqual(a);
    expect(postLastIngest(null, undefined)).toBeUndefined();
  });

  it('before any stamp (the 10-10 → 10-19 state) both edited posts are selected — the loop', () => {
    const r = sel([
      { sourceUrl: NURSERY, _max: { createdAt: nurseryCreated, lastScraped: new Date('2026-01-28T19:59:05.014Z') } },
      { sourceUrl: Y2K, _max: { createdAt: y2kCreated, lastScraped: null } },
    ]);
    expect(r.selected).toEqual([NURSERY, Y2K]);
    expect(r.selectedRefreshed).toBe(2);
  });

  it('after a 0-create re-scrape stamps lastScraped, neither post is re-fetched (RED pre-fix)', () => {
    // Pre-fix (map built from createdAt only) this returns both URLs: the createdAt maxima
    // (04-28, 01-21) are older than the 10-05 / 10-06 lastmods, and nothing ever moved them.
    const stamp = new Date('2026-10-19T10:35:18Z');
    const r = sel([
      { sourceUrl: NURSERY, _max: { createdAt: nurseryCreated, lastScraped: stamp } },
      { sourceUrl: Y2K, _max: { createdAt: y2kCreated, lastScraped: stamp } },
    ]);
    expect(r.selected).toEqual([]);
    expect(r.skippedKnown).toBe(2);
    expect(r.selectedRefreshed).toBe(0);
  });

  it('a post edited AFTER its stamp is still fetched — no new content is skipped', () => {
    const stamp = new Date('2026-10-19T10:35:18Z');
    const r = sel(
      [
        { sourceUrl: NURSERY, _max: { createdAt: nurseryCreated, lastScraped: stamp } },
        { sourceUrl: Y2K, _max: { createdAt: y2kCreated, lastScraped: stamp } },
      ],
      [
        { url: NURSERY, lastmod: new Date('2026-10-20T08:00:00Z') }, // writer edits again 10-20
        { url: Y2K, lastmod: new Date('2026-10-06T00:00:00Z') },
      ]
    );
    expect(r.selected).toEqual([NURSERY]);
    expect(r.selectedRefreshed).toBe(1);
  });

  it('skips groups with no sourceUrl or no date', () => {
    expect(
      buildKnownSourceLastIngest([
        { sourceUrl: null, _max: { createdAt: nurseryCreated, lastScraped: null } },
        { sourceUrl: Y2K, _max: { createdAt: null, lastScraped: null } },
      ])
    ).toEqual({});
  });

  it('the real ingest builds its map through buildKnownSourceLastIngest and selects lastScraped', () => {
    const src = fsE239
      .readFileSync(pathE239.join(process.cwd(), 'lib/services/mhmScraper.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    expect(src).toMatch(/_max:\s*\{\s*createdAt:\s*true,\s*lastScraped:\s*true\s*\}/);
    expect(src).toMatch(/knownSourceLastIngest\s*=\s*buildKnownSourceLastIngest\(grouped\)/);
    // Only rows of the same post are stamped (a downloadUrl match can be another post's row).
    expect(src).toMatch(/normalizePostUrl\(existing\.sourceUrl\)\s*===\s*normalizePostUrl\(mod\.sourceUrl\)/);
    // The skip path stamps lastScraped on the rows it matched.
    expect(src).toMatch(/updateMany\(\{\s*where:\s*\{\s*id:\s*\{\s*in:\s*matchedExistingIds\s*\}\s*\},\s*data:\s*\{\s*lastScraped:/);
  });
});

describe('isAdOrChromeImage (2026-10-28)', () => {
  it('keeps a mod screenshot whose filename merely contains "logo" (Monstrous World)', () => {
    expect(isAdOrChromeImage('https://blog.musthavemods.com/wp-content/uploads/2026/10/intro-modlogo-1024x575.jpg')).toBe(false);
    expect(isAdOrChromeImage('https://blog.musthavemods.com/wp-content/uploads/2026/10/gingerbread-house-1024x575.jpg')).toBe(false);
  });

  it('still rejects logos, banners, ads, ad hosts and SVG placeholders', () => {
    expect(isAdOrChromeImage('https://blog.musthavemods.com/wp-content/uploads/2026/10/site-logo.png')).toBe(true);
    expect(isAdOrChromeImage('https://blog.musthavemods.com/wp-content/uploads/2026/10/halloween-banner-1024x200.jpg')).toBe(true);
    expect(isAdOrChromeImage('https://blog.musthavemods.com/wp-content/uploads/2026/10/ad-300x250.jpg')).toBe(true);
    expect(isAdOrChromeImage('https://tpc.googlesyndication.com/simgad/123456789.jpg')).toBe(true);
    expect(isAdOrChromeImage("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%3E%3C/svg%3E")).toBe(true);
    expect(isAdOrChromeImage(undefined)).toBe(true);
  });
});

describe('stripTrackingParams (2026-10-28)', () => {
  it('drops utm_* params and keeps the rest', () => {
    expect(stripTrackingParams('https://modrinth.com/mod/x?utm_source=chatgpt.com')).toBe('https://modrinth.com/mod/x');
    expect(stripTrackingParams('https://example.com/d?id=7&utm_medium=a&UTM_Campaign=b')).toBe('https://example.com/d?id=7');
  });

  it('returns other URLs unchanged', () => {
    expect(stripTrackingParams('https://www.patreon.com/posts/123?ref=abc')).toBe('https://www.patreon.com/posts/123?ref=abc');
    expect(stripTrackingParams('not a url')).toBe('not a url');
    expect(stripTrackingParams(undefined)).toBeUndefined();
  });
});
