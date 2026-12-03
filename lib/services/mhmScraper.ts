import { prisma } from '@/lib/prisma';
import axios from 'axios';
import * as cheerio from 'cheerio';
import * as fs from 'fs';
import * as path from 'path';
import { modBlockParser } from './modBlockParser';
import {
  detectRoomThemes,
  guardRoomTitledContentType,
  resolveIngestContentType,
} from './contentTypeDetector';
import {
  CLAUDE_CATEGORIZER_MODEL,
  categorizeWithClaude,
  claudeCategorizerDisabledReason,
  isClaudeCategorizerAvailable,
} from './claudeCategorizer';
import {
  detectGame,
  detectContentTypeFromUrl,
  parseSitemapLastmod,
  selectPostsToScrape,
  buildKnownSourceLastIngest,
  normalizePostUrl,
  isAdOrChromeImage,
  stripTrackingParams,
  type SitemapPostEntry,
} from './mhmScraperUtils';
import {
  lookupCurseForgeAuthor,
  resolveCurseForgeIngestAuthor,
  type SpellingRow,
} from './curseforgeIngestAuthor';
import { createPatreonIngestResolver, lookupPatreonPost } from './patreonIngestAuthor';
import { SIMSFINDS_HOSTS, simsfindsAuthorFromHtml } from './simsfindsAuthor';

// CSV file path for tracking scraped URLs
const SCRAPED_URLS_CSV_PATH = path.join(process.cwd(), 'data', 'mhm-scraped-urls.csv');
const SCRAPE_FRESHNESS_MONTHS = 3; // Skip URLs scraped within this many months

export interface ScrapedMod {
  title: string;
  description?: string;
  shortDescription?: string;
  category?: string; // Legacy field, prefer contentType facet
  tags: string[];
  thumbnail?: string;
  images: string[];
  downloadUrl?: string;
  sourceUrl: string;
  source: string;
  author?: string;
  isFree: boolean;
  isNSFW: boolean;
  publishedAt?: Date;
  game?: string; // Detected game: 'Sims 4', 'Stardew Valley', 'Minecraft'
}

export class MustHaveModsScraper {
  private baseUrl = 'https://musthavemods.com';
  private delay = 2000; // 2 seconds between requests to be respectful

  // Track scraped URLs with timestamps (loaded from CSV)
  private scrapedUrlsCache: Map<string, { lastScraped: Date; modsFound: number }> = new Map();

  // Stats tracking
  private stats = {
    pagesScraped: 0,
    modsDiscovered: 0,
    modsImported: 0,
    modsSkipped: 0,
    modsUpdated: 0,
    errors: 0,
    curseforgeAuthors: 0,
    curseforgeAuthorSkips: 0,
    patreonAuthors: 0,
    patreonAuthorSkips: 0,
  };

  /**
   * E460 (2026-12-03): one Patreon author resolver per scraper instance, so the
   * first 401/403/429 switches the lookup off for the rest of the run.
   */
  private patreonAuthorResolver = createPatreonIngestResolver({
    lookup: (postId) => lookupPatreonPost(postId),
    spellings: (keys) => prisma.$queryRaw<SpellingRow[]>`
      SELECT regexp_replace(lower(author), '[^a-z0-9]+', '', 'g') AS ckey, author, COUNT(*)::int AS n
      FROM mods
      WHERE author IS NOT NULL AND "isNSFW" = false
        AND regexp_replace(lower(author), '[^a-z0-9]+', '', 'g') = ANY(${keys})
      GROUP BY 1, 2`,
  });

  constructor() {
    this.loadScrapedUrlsFromCsv();
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Load scraped URLs from CSV file
   * CSV format: url,lastScraped,modsFound
   */
  private loadScrapedUrlsFromCsv(): void {
    try {
      // Ensure data directory exists
      const dataDir = path.dirname(SCRAPED_URLS_CSV_PATH);
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }

      if (!fs.existsSync(SCRAPED_URLS_CSV_PATH)) {
        // Create file with header if it doesn't exist
        fs.writeFileSync(SCRAPED_URLS_CSV_PATH, 'url,lastScraped,modsFound\n');
        console.log(`📄 Created new scraped URLs tracking file: ${SCRAPED_URLS_CSV_PATH}`);
        return;
      }

      const content = fs.readFileSync(SCRAPED_URLS_CSV_PATH, 'utf-8');
      const lines = content.trim().split('\n');

      // Skip header
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const [url, lastScraped, modsFound] = line.split(',');
        if (url && lastScraped) {
          this.scrapedUrlsCache.set(url, {
            lastScraped: new Date(lastScraped),
            modsFound: parseInt(modsFound) || 0,
          });
        }
      }

      console.log(`📄 Loaded ${this.scrapedUrlsCache.size} previously scraped URLs from CSV`);
    } catch (error) {
      console.error('⚠️ Error loading scraped URLs CSV:', error);
    }
  }

  /**
   * Save a scraped URL to the CSV file
   */
  private saveScrapedUrlToCsv(url: string, modsFound: number): void {
    try {
      const now = new Date();

      // Update cache
      this.scrapedUrlsCache.set(url, { lastScraped: now, modsFound });

      // Rewrite entire CSV (simple approach for reliability)
      let csvContent = 'url,lastScraped,modsFound\n';
      this.scrapedUrlsCache.forEach((data, cachedUrl) => {
        csvContent += `${cachedUrl},${data.lastScraped.toISOString()},${data.modsFound}\n`;
      });

      fs.writeFileSync(SCRAPED_URLS_CSV_PATH, csvContent);
    } catch (error) {
      console.error('⚠️ Error saving to scraped URLs CSV:', error);
    }
  }

  /**
   * Check if a URL was scraped recently (within SCRAPE_FRESHNESS_MONTHS)
   */
  private wasRecentlyScraped(url: string): boolean {
    const cached = this.scrapedUrlsCache.get(url);
    if (!cached) return false;

    const monthsAgo = new Date();
    monthsAgo.setMonth(monthsAgo.getMonth() - SCRAPE_FRESHNESS_MONTHS);

    return cached.lastScraped > monthsAgo;
  }

  /**
   * Get the last scraped date for a URL (for logging)
   */
  private getLastScrapedDate(url: string): Date | null {
    return this.scrapedUrlsCache.get(url)?.lastScraped || null;
  }

  /**
   * Get current scraping stats
   */
  getStats(): typeof this.stats {
    return { ...this.stats };
  }

  /**
   * Reset stats
   */
  resetStats(): void {
    this.stats = {
      pagesScraped: 0,
      modsDiscovered: 0,
      modsImported: 0,
      modsSkipped: 0,
      modsUpdated: 0,
      errors: 0,
      curseforgeAuthors: 0,
      curseforgeAuthorSkips: 0,
      patreonAuthors: 0,
      patreonAuthorSkips: 0,
    };
  }

  /**
   * Get all blog post URLs from sitemap index
   * Supports both WordPress (wp-sitemap-posts-post-*.xml) and Next.js (sitemap-blog-posts.xml) formats
   */
  async getAllBlogPostUrls(): Promise<string[]> {
    const entries = await this.getAllBlogPostEntries();
    return entries.map(e => e.url);
  }

  /**
   * Same as getAllBlogPostUrls, but keeps each post's sitemap <lastmod> so
   * callers can do incremental runs (`--since`). Entries without a lastmod
   * get `lastmod: undefined` and are never filtered out by date.
   */
  async getAllBlogPostEntries(): Promise<SitemapPostEntry[]> {
    console.log('🔍 Fetching blog post URLs from sitemap index...');
    const allEntries: SitemapPostEntry[] = [];

    try {
      // Step 1: Fetch the main sitemap index
      const mainSitemapUrl = `${this.baseUrl}/sitemap.xml`;
      console.log('   Fetching main sitemap:', mainSitemapUrl);

      const mainResponse = await axios.get(mainSitemapUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        },
      });

      const $main = cheerio.load(mainResponse.data, { xmlMode: true });

      // Step 2: Find all post sitemap URLs
      // Support both WordPress (wp-sitemap-posts-post-*) and Next.js (sitemap-blog-posts) formats
      const postSitemaps: string[] = [];
      $main('sitemap loc').each((_, el) => {
        const url = $main(el).text().trim();
        // WordPress format: wp-sitemap-posts-post-*.xml
        // Next.js format: sitemap-blog-posts.xml
        if (url.includes('wp-sitemap-posts-post-') || url.includes('sitemap-blog-posts')) {
          postSitemaps.push(url);
        }
      });

      console.log(`   Found ${postSitemaps.length} post sitemaps to process`);

      // Step 3: Fetch each post sitemap and extract URLs
      for (let i = 0; i < postSitemaps.length; i++) {
        const sitemapUrl = postSitemaps[i];
        console.log(`   Fetching sitemap ${i + 1}/${postSitemaps.length}: ${sitemapUrl}`);

        try {
          const response = await axios.get(sitemapUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
            },
          });

          const $ = cheerio.load(response.data, { xmlMode: true });

          // Extract all post URLs (+ lastmod) from this sitemap
          $('url').each((_, el) => {
            const url = $(el).find('loc').first().text().trim();
            if (url && url.includes(this.baseUrl)) {
              const lastmod = parseSitemapLastmod($(el).find('lastmod').first().text());
              allEntries.push({ url, lastmod });
            }
          });

          console.log(`      ✅ Extracted ${$('url loc').length} URLs`);

          // Be respectful - small delay between sitemap requests
          if (i < postSitemaps.length - 1) {
            await this.sleep(500);
          }
        } catch (error) {
          console.error(`      ❌ Error fetching ${sitemapUrl}:`, error);
        }
      }

      // De-duplicate on URL, keeping the first (newest) occurrence
      const seen = new Set<string>();
      const unique = allEntries.filter(e => (seen.has(e.url) ? false : (seen.add(e.url), true)));
      console.log(`\n✅ Total unique blog post URLs: ${unique.length}\n`);
      return unique;
    } catch (error) {
      console.error('Error fetching sitemap index:', error);
      console.log('⚠️  Falling back to empty list');
      return [];
    }
  }

  /**
   * Extract featured/fallback image from post
   * IMPORTANT: Be strict - avoid generic blog header images
   */
  private extractFeaturedImage($: cheerio.CheerioAPI): string | undefined {
    // Try multiple sources for featured image
    const sources = [
      $('meta[property="og:image"]').attr('content'),
      $('meta[name="twitter:image"]').attr('content'),
      $('article img').first().attr('data-src'),
      $('article img').first().attr('src'),
      $('.entry-content img').first().attr('data-src'),
      $('.entry-content img').first().attr('src'),
      $('.wp-post-image').attr('data-src'),
      $('.wp-post-image').attr('src'),
    ];

    for (const src of sources) {
      if (!src || src.startsWith('data:image/svg') || src.length < 10) {
        continue;
      }

      // FILTER OUT: Generic blog header images
      const srcLower = src.toLowerCase();
      if (
        srcLower.includes('blog-post-image') ||
        srcLower.includes('featured-image') ||
        srcLower.includes('header-image') ||
        srcLower.includes('hero-image') ||
        srcLower.includes('placeholder') ||
        srcLower.includes('felister-blog')
      ) {
        continue;
      }

      return src.startsWith('http') ? src : `${this.baseUrl}${src}`;
    }

    return undefined;
  }

  /**
   * Check if a post is a mod listicle vs a guide/news article
   */
  private isModListiclePost($: cheerio.CheerioAPI, postUrl: string, postTitle: string): boolean {
    const lowerTitle = postTitle.toLowerCase();
    const lowerUrl = postUrl.toLowerCase();

    // FIRST: Check for exclude keywords - these override everything
    const excludeKeywords = [
      'how to',
      'how-to',
      'guide to',
      'guide for',
      'tutorial',
      'cheat codes',
      'cheats for',
      'all cheats',
      'walkthrough',
      'tips and tricks',
      'beginner',
      'getting started',
      'what is',
      'what are',
      'why you should',
      'should you',
      'review of',
      'game review',
      'mod review',
      'patch notes',
      'announcement',
      'news:',
    ];

    for (const keyword of excludeKeywords) {
      if (lowerTitle.includes(keyword) || lowerUrl.includes(keyword)) {
        return false;
      }
    }

    // SECOND: Check for obvious listicle title patterns
    // Patterns like "30+ Best", "25 Sims 4", "Top 20", "Must-Have", etc.
    const listiclePatterns = [
      /\d+\+\s+(best|top|sims\s*4|must-have)/i,  // "30+ Best", "25+ Sims 4"
      /^\d+\+\s+/i,                               // Starts with "30+ "
      /^(top|best)\s+\d+/i,                       // "Top 20", "Best 15"
      /\d+\s+(best|top|must-have|sims\s*4)/i,     // "20 Best", "15 Top"
      /must-have\s+sims\s*4/i,                    // "Must-Have Sims 4"
      /^\d+\s+sims\s*4/i,                         // "25 Sims 4"
    ];

    for (const pattern of listiclePatterns) {
      if (pattern.test(postTitle)) {
        console.log(`   ✅ Listicle detected by title pattern: "${postTitle}"`);
        return true;
      }
    }

    // THIRD: Check if the post has properly structured mod blocks
    // Count H2/H3/H4 headers followed immediately by images
    let modBlockCount = 0;
    $('.entry-content h2, .entry-content h3, .entry-content h4').each((_, el) => {
      const $header = $(el);
      const $next = $header.next();

      // Check if immediately followed by an image (figure.wp-block-image)
      if ($next.is('figure.wp-block-image') || $next.hasClass('wp-block-image')) {
        modBlockCount++;
      }
    });

    // If it has 3+ properly structured mod blocks (header + image), it's a listicle
    if (modBlockCount >= 3) {
      return true;
    }

    // Otherwise, not a mod listicle
    return false;
  }

  /**
   * Scrape mods from a single blog post
   */
  async scrapeModsFromPost(postUrl: string): Promise<ScrapedMod[]> {
    try {
      const response = await axios.get(postUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        },
        timeout: 30000, // 30 second timeout to prevent ETIMEDOUT errors
      });

      const $ = cheerio.load(response.data);
      const mods: ScrapedMod[] = [];

      // Get post metadata
      const postTitle = $('h1.entry-title').first().text().trim();
      const postDate = $('time.entry-date').attr('datetime');
      const postCategories = $('span.category-links a').map((_, el) => $(el).text().trim()).get();
      const postTags = $('span.tag-links a').map((_, el) => $(el).text().trim()).get();

      // Detect game from post URL + categories + title
      const detectedGame = detectGame(postUrl, postCategories, postTitle);
      console.log(`   🎮 Detected game: ${detectedGame}`);

      // FILTER: Skip non-listicle posts (guides, news, tutorials, etc.)
      if (!this.isModListiclePost($, postUrl, postTitle)) {
        console.log(`   ⏭️  Skipping non-listicle post: ${postTitle}`);
        return [];
      }

      // Get featured image as fallback
      const featuredImage = this.extractFeaturedImage($);

      // 🚀 FAST CHEERIO PARSING (default) or AI PARSING (if enabled)
      const useAI = process.env.USE_AI_SCRAPER === 'true';

      if (useAI) {
        console.log('   🤖 Parsing entire article with AI...');
        const articleHtml = $('.entry-content').html() || '';
        const aiParsedMods = await modBlockParser.parseArticleWithAI(articleHtml, this.baseUrl);

        if (aiParsedMods.length > 0) {
          console.log(`   ✅ AI extracted ${aiParsedMods.length} mods from article`);

          // Convert AI-parsed mods to ScrapedMod format
          for (const aiMod of aiParsedMods) {
            const tags = [
              ...postTags,
              ...postCategories,
              ...this.extractTagsFromTitle(aiMod.title),
            ].filter(t => t && t.length > 0);

            mods.push({
              title: aiMod.title,
              description: aiMod.description,
              shortDescription: aiMod.description ? aiMod.description.substring(0, 200) : undefined,
              category: 'Other', // Legacy field - contentType is set during database save
              tags: Array.from(new Set(tags)),
              thumbnail: aiMod.image || featuredImage,
              images: aiMod.image ? [aiMod.image] : featuredImage ? [featuredImage] : [],
              downloadUrl: aiMod.downloadUrl,
              sourceUrl: postUrl,
              source: 'MustHaveMods.com',
              author: aiMod.author,
              isFree: !aiMod.description?.toLowerCase().includes('early access') &&
                !aiMod.description?.toLowerCase().includes('patreon exclusive'),
              isNSFW: false,
              publishedAt: postDate ? new Date(postDate) : new Date(),
              game: detectedGame,
            });
          }

          return mods;
        }
      }

      // Fast cheerio parsing (default)
      console.log('   ⚡ Fast cheerio parsing...');

      // Extract main category from h2 tags (used for old flat system)
      let currentCategory = 'Other';

      // Iterate through all elements in the content
      const contentElements = $('.entry-content > *').toArray();
      for (const element of contentElements) {
        const $el = $(element);

        // Update category when we hit H2 or H3 headers (category dividers)
        if ($el.is('h2') || $el.is('h3')) {
          const headerText = $el.text().trim();
          const headerLower = headerText.toLowerCase();

          // FILTER: Skip common article section headers (not categories)
          const isArticleSection =
            headerLower.includes('faq') ||
            headerLower.includes('conclusion') ||
            headerLower.includes('final thoughts') ||
            headerLower.includes('introduction') ||
            headerLower.includes('best sims 4') ||
            headerLower.includes('sims 4') && (headerLower.includes('cc for') || headerLower.includes('mods for')) ||
            headerLower.includes('guide') ||
            headerLower.includes('tips and tricks') ||
            headerLower.includes('how to') ||
            headerLower.includes('summary') ||
            headerLower.includes('table of contents') ||
            headerLower.includes('related posts') ||
            headerLower.includes('you may also like') ||
            headerLower.startsWith('top ') ||
            headerLower.startsWith('best ');

          // Only update category if it's NOT followed by an image AND it's not an article section
          // (real mods have images, true category dividers don't and aren't article sections)
          const $nextEl = $el.next();
          if (!isArticleSection && !$nextEl.is('figure.wp-block-image') && !$nextEl.hasClass('wp-block-image')) {
            currentCategory = headerText;
          }
        }

        // DISABLED: Format 2 (paragraph link lists) - causes false positives
        // This was creating mods from description links like "Lighting Overlay 1.0" and "by Josh"
        // MustHaveMods.com uses H2/H3/H4-based structure, so this Format 2 code is not needed
        //
        // If we ever need to support simple link-list posts, we should:
        // 1. Detect if the post has H2/H3/H4 headers first
        // 2. Only use this Format 2 if there are NO headers
        // 3. Add stricter validation to avoid description/author links

        // Look for mod entries with H2, H3, or H4 headings
        // (H2/H3/H4 can all be used for mod titles depending on the post)
        if ($el.is('h2') || $el.is('h3') || $el.is('h4')) {
          let modTitle = $el.text().trim();

          // Skip if it's not a real mod title
          if (!modTitle || modTitle.length < 3) continue;

          // FILTER: Skip common non-mod sections
          const lowerTitle = modTitle.toLowerCase();
          if (
            lowerTitle.includes('faq') ||
            lowerTitle.includes('conclusion') ||
            lowerTitle.includes('final thoughts') ||
            lowerTitle.includes('final word') ||
            lowerTitle.includes('summary') ||
            lowerTitle.includes('introduction') ||
            lowerTitle.includes('table of contents') ||
            lowerTitle.includes('related posts') ||
            lowerTitle.includes('you may also like') ||
            lowerTitle.includes('share this') ||
            lowerTitle.includes('about the author') ||
            lowerTitle === 'conclusion' ||
            lowerTitle === 'summary' ||
            lowerTitle === 'faq'
          ) {
            continue;
          }

          // Manual parsing (fallback when bulk AI parsing fails)
          console.log(`   🔧 Manual parsing: "${modTitle}"`);
          let author: string | undefined;
          let image: string | undefined;
          let description = '';
          let downloadUrl: string | undefined;
          let additionalImages: string[] = [];

          // Remove listicle numbers from title (e.g., "3. ", "36. ", "3.) ", "36.) ", etc.)
          modTitle = modTitle.replace(/^\d+\.\)?\s*/, '').trim();

          // Extract author from title if present (e.g., "Mod Name by AuthorName")
          const titleParsed = this.extractAuthorFromTitle(modTitle);
          modTitle = titleParsed.cleanTitle;
          let authorFromTitle = titleParsed.author;

          // STEP 1: Extract the PRIMARY IMAGE from the IMMEDIATE next element(s)
          // The mod-specific image is ALWAYS within the first 1-2 elements after the header
          let $next = $el.next();

          // Check ONLY the immediate next element for the primary image
          if ($next.length > 0) {
            let $img: cheerio.Cheerio<any> | null = null;

            // Pattern 1: figure.wp-block-image > img (most common)
            if ($next.is('figure.wp-block-image') || $next.hasClass('wp-block-image')) {
              $img = $next.find('img').first();
            }
            // Pattern 1b: div.wp-block-image > figure > img (newer WordPress structure)
            else if ($next.is('div.wp-block-image') || ($next.is('div') && $next.hasClass('wp-block-image'))) {
              $img = $next.find('figure img').first();
            }
            // Pattern 2: Direct img tag
            else if ($next.is('img')) {
              $img = $next;
            }
            // Pattern 3: Paragraph containing an image (rare)
            else if ($next.is('p') && $next.find('img').length > 0) {
              $img = $next.find('img').first();
            }

            // Extract and validate the image
            if ($img && $img.length > 0) {
              const imgSrc = $img.attr('data-src') ||
                $img.attr('data-lazy-src') ||
                $img.attr('data-orig-file') ||
                $img.attr('src');

              // Strict validation: no ads, no site chrome, no SVG placeholders
              if (imgSrc && !isAdOrChromeImage(imgSrc)) {
                image = imgSrc.startsWith('http') ? imgSrc : `${this.baseUrl}${imgSrc}`;
              }
            }
          }

          // STEP 2: Look for ADDITIONAL IMAGES (gallery) in next 2-3 elements
          $next = $el.next();
          for (let i = 0; i < 4 && $next.length > 0; i++) {
            const isImageBlock = $next.is('figure.wp-block-image') ||
                                 $next.hasClass('wp-block-image') ||
                                 ($next.is('div.wp-block-image') || ($next.is('div') && $next.hasClass('wp-block-image')));

            if (image && isImageBlock) {
              const $img = $next.find('img');
              const imgSrc = $img.attr('data-src') ||
                $img.attr('data-lazy-src') ||
                $img.attr('data-orig-file') ||
                $img.attr('src');

              const isValidAdditionalImage = imgSrc && !isAdOrChromeImage(imgSrc) && imgSrc !== image;

              if (isValidAdditionalImage) {
                const fullImgSrc = imgSrc.startsWith('http') ? imgSrc : `${this.baseUrl}${imgSrc}`;
                additionalImages.push(fullImgSrc);
              }
            }

            $next = $next.next();
          }

          // STEP 3: Look for DOWNLOAD LINK - MUST be within next 5 elements
          // Structure: image → (optional description p tags) → download p/button
          $next = $el.next();
          let elementsChecked = 0;

          // Skip to first element after the image
          const isImageBlock = $next.is('figure.wp-block-image') ||
                               $next.hasClass('wp-block-image') ||
                               ($next.is('div.wp-block-image') || ($next.is('div') && $next.hasClass('wp-block-image')));

          if (isImageBlock) {
            $next = $next.next();
          }

          // Look ONLY in next 5 elements for download link
          while (elementsChecked < 5 && $next.length > 0) {

            // Skip ONLY Mediavine ad blocks (not all DIVs!)
            if ($next.hasClass('mv-ad-box') ||
              $next.attr('id')?.includes('mediavine') ||
              $next.attr('id')?.includes('ad-') ||
              $next.attr('class')?.includes('ad-') ||
              $next.find('.mv-ad-box').length > 0) {
              $next = $next.next();
              elementsChecked++;
              continue;
            }

            // Stop if we hit another h2 or h3 (next mod entry)
            if ($next.is('h2') || $next.is('h3')) {
              break;
            }

            // Check for download link in: paragraph, DIV with paragraphs, or DIV with direct links
            let $searchIn: cheerio.Cheerio<any> | null = null;
            let directLinks: cheerio.Cheerio<any> | null = null;

            if ($next.is('p')) {
              $searchIn = $next;
            } else if ($next.is('div')) {
              // Check if DIV contains paragraphs
              const $paragraphs = $next.find('p');
              if ($paragraphs.length > 0) {
                $searchIn = $paragraphs.first();
              } else {
                // DIV has direct links (no paragraphs)
                directLinks = $next.find('a[href]');
              }
            }

            // Process direct links in DIV (no paragraphs)
            if (directLinks && directLinks.length > 0) {
              directLinks.each((_, linkEl) => {
                if (downloadUrl) return; // Already found

                const $linkEl = $(linkEl);
                const href = $linkEl.attr('href');

                // Skip internal/ad links
                if (!href ||
                  href.includes(this.baseUrl) ||
                  href.startsWith('#') ||
                  href.includes('mediavine.com') ||
                  href.includes('doubleclick.net') ||
                  href.includes('googleadservices')) {
                  return;
                }

                // STRICT: ONLY accept kb-button or wp-block-button__link classes
                if ($linkEl.hasClass('kb-button') || $linkEl.hasClass('wp-block-button__link')) {
                  downloadUrl = href;
                }
              });
            }

            // Process links inside paragraphs
            if ($searchIn && $searchIn.length > 0) {
              const text = $searchIn.text().trim();
              const textLower = text.toLowerCase();

              // STRICT: ONLY accept links in paragraphs that start with "Download:"
              if (textLower.startsWith('download:') || textLower.startsWith('download link:')) {
                const links = $searchIn.find('a[href]');
                links.each((_, linkEl) => {
                  const $linkEl = $(linkEl);
                  const href = $linkEl.attr('href');

                  // Skip internal blog links and ads
                  if (!href ||
                    href.includes(this.baseUrl) ||
                    href.startsWith('#') ||
                    href.includes('mediavine.com') ||
                    href.includes('doubleclick.net') ||
                    href.includes('googleadservices')) {
                    return;
                  }

                  // This is a download link (paragraph starts with "Download:")
                  if (!downloadUrl) {
                    downloadUrl = href;
                  }
                });
              } else {
                // Collect description (not a download paragraph)
                if (text.length > 10) {
                  description += (description ? ' ' : '') + text;
                }
              }
            }

            // Check for standalone download link/button with kb-button class
            if (!downloadUrl && $next.is('a') && $next.hasClass('kb-button')) {
              const href = $next.attr('href');

              if (href &&
                !href.includes(this.baseUrl) &&
                !href.includes('mediavine.com')) {
                downloadUrl = href;
              }
            }

            $next = $next.next();
            elementsChecked++;
          }

          // Extract author - prioritize title, then download URL, then scrape mod page
          if (!author && authorFromTitle) {
            author = authorFromTitle;
          }
          if (!author && downloadUrl) {
            try {
              const url = new URL(downloadUrl);
              author = this.extractAuthorFromUrl(url);
            } catch (error) {
              // Invalid URL
            }
          }
          // If still no author, try to scrape the actual mod page as a last resort
          // Skip for protected sites (Patreon, CurseForge) since they block scraping
          if (!author && downloadUrl) {
            const hostname = new URL(downloadUrl).hostname.toLowerCase();
            const isProtectedSite = hostname.includes('patreon.com') || hostname.includes('curseforge.com');

            if (!isProtectedSite) {
              console.log(`      🔍 Scraping author from mod page...`);
              author = await this.scrapeAuthorFromModPage(downloadUrl);
              if (author) {
                console.log(`      ✅ Found author from mod page: ${author}`);
              }
            }
          }

          // CRITICAL FILTER: Skip if no download link found
          // Rule: No download link = Not a mod
          if (!downloadUrl) {
            continue;
          }

          // Determine if it's free or early access
          const isFree = !description.toLowerCase().includes('early access') &&
            !description.toLowerCase().includes('patreon exclusive');

          // Build tags from post tags, categories, and mod title
          const tags = [
            ...postTags,
            ...postCategories,
            currentCategory,
            ...this.extractTagsFromTitle(modTitle),
          ].filter(t => t && t.length > 0);

          // STRICT: Only add if we have a title AND a specific mod image
          // DO NOT use featuredImage as fallback - it's often a generic blog header
          if (modTitle && image) {
            const finalImages = [image, ...additionalImages];

            mods.push({
              title: modTitle,
              description: description || undefined,
              shortDescription: description ? description.substring(0, 200) : undefined,
              category: this.normalizeCategory(currentCategory), // Legacy field - contentType set during save
              tags: Array.from(new Set(tags)), // Remove duplicates
              thumbnail: image, // Use ONLY the specific mod image
              images: finalImages,
              downloadUrl: stripTrackingParams(downloadUrl),
              sourceUrl: postUrl,
              source: 'MustHaveMods.com',
              author,
              isFree,
              isNSFW: false, // Assume SFW for now
              publishedAt: postDate ? new Date(postDate) : new Date(),
              game: detectedGame,
            });
          }
        }
      }

      return mods;
    } catch (error) {
      console.error(`Error scraping post ${postUrl}:`, error);
      return [];
    }
  }

  /**
   * Extract author from mod title if present
   * Common patterns: "Mod by Author", "Mod - Author", "Mod (Author)", "Mod | Author"
   */
  private extractAuthorFromTitle(title: string): { cleanTitle: string; author?: string } {
    // Pattern 1: "Mod Name by AuthorName"
    const byMatch = title.match(/^(.+?)\s+by\s+(.+)$/i);
    if (byMatch) {
      return { cleanTitle: byMatch[1].trim(), author: byMatch[2].trim() };
    }

    // Pattern 2: "Mod Name - AuthorName" (only if dash is not part of mod name)
    const dashMatch = title.match(/^(.+?)\s+-\s+([A-Z][a-zA-Z0-9\s]+)$/);
    if (dashMatch && dashMatch[2].length > 2 && dashMatch[2].length < 30) {
      return { cleanTitle: dashMatch[1].trim(), author: dashMatch[2].trim() };
    }

    // Pattern 3: "Mod Name (AuthorName)"
    const parenMatch = title.match(/^(.+?)\s+\(([^)]+)\)$/);
    if (parenMatch && parenMatch[2].length > 2 && parenMatch[2].length < 30) {
      return { cleanTitle: parenMatch[1].trim(), author: parenMatch[2].trim() };
    }

    // Pattern 4: "Mod Name | AuthorName"
    const pipeMatch = title.match(/^(.+?)\s+\|\s+(.+)$/);
    if (pipeMatch && pipeMatch[2].length > 2 && pipeMatch[2].length < 30) {
      return { cleanTitle: pipeMatch[1].trim(), author: pipeMatch[2].trim() };
    }

    // No author found in title
    return { cleanTitle: title };
  }

  /**
   * List of bad author patterns that indicate extraction failed
   * These are URL path segments, not real author names
   */
  private badAuthorPatterns = [
    'title', 'id', 'shref', 'www', 'posts', 'downloads', 'details',
    'category', 'themes', 'members', 'search', 'home', 'about', 'contact',
  ];

  /**
   * Check if an extracted author is valid (not a URL segment or garbage)
   */
  private isValidAuthor(author: string | undefined): boolean {
    if (!author) return false;
    const lower = author.toLowerCase().trim();

    // Too short
    if (lower.length < 2) return false;

    // Pure numeric (Patreon post IDs)
    if (/^\d+$/.test(lower)) return false;

    // Known bad patterns
    if (this.badAuthorPatterns.includes(lower)) return false;

    // Name followed by numeric ID (e.g., "Maia Hair 143566306")
    if (/^[a-z\s]+ \d{6,}$/i.test(author)) return false;

    return true;
  }

  /**
   * Extract author/creator name from download URL
   * Returns undefined if we can't reliably extract - will fall back to page scraping
   */
  private extractAuthorFromUrl(url: URL): string | undefined {
    const hostname = url.hostname.toLowerCase();
    const pathname = url.pathname;
    let author: string | undefined;

    // PATREON: Only extract from creator profile URLs, not post URLs
    // Post URLs like /posts/143548751 have no author info
    // Creator URLs like /c/creatorname or /creatorname/posts have the creator slug
    if (hostname.includes('patreon.com')) {
      // Pattern: /c/creatorname
      const creatorMatch = pathname.match(/^\/c\/([^\/\?]+)/i);
      if (creatorMatch) {
        author = creatorMatch[1].replace(/-/g, ' ').replace(/_/g, ' ');
        author = this.titleCase(author);
      }
      // Pattern: /creatorname/posts (not /posts/numeric)
      else if (!pathname.startsWith('/posts/')) {
        const slugMatch = pathname.match(/^\/([^\/\?]+)/);
        if (slugMatch && !/^\d+$/.test(slugMatch[1])) {
          author = slugMatch[1].replace(/-/g, ' ').replace(/_/g, ' ');
          author = this.titleCase(author);
        }
      }
      // Don't return placeholder - let page scraping handle it
      return this.isValidAuthor(author) ? author : undefined;
    }

    // THE SIMS RESOURCE: Only extract from /members/ URLs
    // URLs like /downloads/details/id/1234/shRef/0 have no member info
    if (hostname.includes('thesimsresource.com')) {
      const memberMatch = pathname.match(/\/members\/([^\/\?]+)/i);
      if (memberMatch) {
        author = memberMatch[1].replace(/-/g, ' ').replace(/_/g, ' ');
        author = this.titleCase(author);
      }
      // Don't return placeholder - let page scraping handle it
      return this.isValidAuthor(author) ? author : undefined;
    }

    // TUMBLR: Extract from subdomain (this works well)
    if (hostname.includes('tumblr.com')) {
      // Pattern: username.tumblr.com
      const subdomainMatch = hostname.match(/^([^\.]+)\.tumblr\.com/);
      if (subdomainMatch && subdomainMatch[1] !== 'www') {
        author = subdomainMatch[1].replace(/-/g, ' ').replace(/_/g, ' ');
        author = this.titleCase(author);
        return this.isValidAuthor(author) ? author : undefined;
      }
      // Pattern: www.tumblr.com/username
      const pathMatch = pathname.match(/^\/([^\/\?]+)/);
      if (pathMatch) {
        author = pathMatch[1].replace(/-/g, ' ').replace(/_/g, ' ');
        author = this.titleCase(author);
        return this.isValidAuthor(author) ? author : undefined;
      }
      return undefined;
    }

    // CURSEFORGE: Can't reliably extract from URL - need to scrape page
    if (hostname.includes('curseforge.com')) {
      return undefined; // Let page scraping handle it
    }

    // MODTHESIMS: Can't reliably extract from URL - need to scrape page
    if (hostname.includes('modthesims.info')) {
      return undefined; // Let page scraping handle it
    }

    // SIMSFINDS (E401): an aggregator — a bare-host link would otherwise slug to
    // "Simsfinds" below. The page's JSON-LD names the creator; scrape it.
    if (SIMSFINDS_HOSTS.has(hostname)) {
      return undefined;
    }

    // SIMSDOM: Can't reliably extract from URL - need to scrape page
    if (hostname.includes('simsdom.com')) {
      return undefined; // Let page scraping handle it
    }

    // AMAZON: Set author to "Amazon" directly - these are product links, not mod creator pages
    if (hostname.includes('amazon.com') || hostname.includes('amzn.to') || hostname.includes('amzn.com')) {
      return 'Amazon';
    }

    // OTHER SITES: Try subdomain or path patterns but don't use domain fallback
    // Better to return undefined and fall back to page scraping than return garbage

    // Check for username subdomain pattern (common on some sites)
    const subdomain = hostname.split('.')[0];
    if (subdomain !== 'www' && subdomain !== 'api' && subdomain.length > 2) {
      author = subdomain.replace(/-/g, ' ').replace(/_/g, ' ');
      author = this.titleCase(author);
      if (this.isValidAuthor(author)) {
        return author;
      }
    }

    // Return undefined - let page scraping handle it
    return undefined;
  }

  /**
   * Convert string to title case
   */
  private titleCase(str: string): string {
    return str.split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  }

  /**
   * Sites known to have Cloudflare/bot protection - don't log warnings for 403s
   */
  private readonly protectedSites = ['patreon.com', 'curseforge.com'];

  /**
   * Scrape author from the actual mod page by following the download link
   * This is a fallback when we can't determine the author from title or URL pattern
   */
  private async scrapeAuthorFromModPage(downloadUrl: string): Promise<string | undefined> {
    try {
      const url = new URL(downloadUrl);
      const hostname = url.hostname.toLowerCase();

      // Check if this is a known protected site
      const isProtectedSite = this.protectedSites.some(site => hostname.includes(site));

      // Use more browser-like headers
      const response = await axios.get(downloadUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache',
        },
        timeout: 15000,
        maxRedirects: 5,
        // Accept 403s so we can handle them gracefully
        validateStatus: (status) => status < 500,
      });

      // Handle 403 (Cloudflare/bot protection)
      if (response.status === 403) {
        // Only log for non-protected sites (unexpected 403s)
        if (!isProtectedSite) {
          console.log(`      ⚠️  403 blocked: ${hostname}`);
        }
        // For protected sites, silently return undefined
        return undefined;
      }

      // Check for Cloudflare challenge page
      if (response.data?.includes?.('Just a moment') ||
          response.data?.includes?.('cf-chl-opt') ||
          response.data?.includes?.('Checking your browser')) {
        // Cloudflare challenge - can't proceed
        return undefined;
      }

      const $ = cheerio.load(response.data);

      // Helper to validate and clean author name
      const validateAuthor = (author: string | undefined): string | undefined => {
        if (!author) return undefined;
        const cleaned = author.trim();
        if (!this.isValidAuthor(cleaned)) return undefined;
        return cleaned;
      };

      // Patreon - look for creator name
      if (hostname.includes('patreon.com')) {
        // Method 1: og:site_name (most reliable for creator name)
        const ogSiteName = $('meta[property="og:site_name"]').attr('content');
        if (ogSiteName && ogSiteName !== 'Patreon') {
          const author = validateAuthor(ogSiteName);
          if (author) return author;
        }

        // Method 2: og:title patterns
        const ogTitle = $('meta[property="og:title"]').attr('content');
        if (ogTitle) {
          // "CreatorName is creating..."
          let match = ogTitle.match(/^(.+?)\s+is creating/i);
          if (match) {
            const author = validateAuthor(match[1]);
            if (author) return author;
          }

          // "Post Title | CreatorName on Patreon"
          match = ogTitle.match(/\|\s*(.+?)\s+on Patreon/i);
          if (match) {
            const author = validateAuthor(match[1]);
            if (author) return author;
          }

          // "Post Title by CreatorName"
          match = ogTitle.match(/\sby\s+(.+?)(?:\s*\||$)/i);
          if (match) {
            const author = validateAuthor(match[1]);
            if (author) return author;
          }
        }

        // Method 3: Creator link
        const creatorLink = $('a[href*="/c/"]').first();
        if (creatorLink.length) {
          const href = creatorLink.attr('href');
          const match = href?.match(/\/c\/([^\/\?]+)/);
          if (match) {
            const author = validateAuthor(this.titleCase(match[1].replace(/-/g, ' ')));
            if (author) return author;
          }
        }

        // Method 4: Data attributes
        const creatorName = $('[data-tag="creator-name"]').text().trim();
        const author = validateAuthor(creatorName);
        if (author) return author;
      }

      // The Sims Resource - look for creator/member name
      else if (hostname.includes('thesimsresource.com')) {
        // Method 1: TSR-specific meta tag (MOST RELIABLE)
        // <meta property="thesimsresource:by" content="SIMcredible!" />
        const tsrByMeta = $('meta[property="thesimsresource:by"]').attr('content');
        let author = validateAuthor(tsrByMeta);
        if (author) return author;

        // Method 2: og:title possessive pattern "Author's Title"
        // <meta property="og:title" content="SIMcredible!'s Magical Place"/>
        const ogTitle = $('meta[property="og:title"]').attr('content');
        if (ogTitle) {
          const possessiveMatch = ogTitle.match(/^(.+?)'s\s+/);
          if (possessiveMatch) {
            author = validateAuthor(possessiveMatch[1]);
            if (author) return author;
          }
          // Also try "by Author" pattern
          const byMatch = ogTitle.match(/\sby\s+(.+?)(?:\s*-|\s*\||$)/i);
          if (byMatch) {
            author = validateAuthor(byMatch[1]);
            if (author) return author;
          }
        }

        // Method 3: meta description "The Sims Resource - Sims 4 - Category - Author - Title"
        const metaDesc = $('meta[name="description"]').attr('content');
        if (metaDesc) {
          const parts = metaDesc.split(' - ');
          if (parts.length >= 4) {
            const potentialAuthor = parts[3]?.trim();
            author = validateAuthor(potentialAuthor);
            if (author && potentialAuthor && potentialAuthor.length < 30) return author;
          }
        }

        // Method 4: Artist profile name class
        const artistName = $('.artist-profile-name').text().trim();
        author = validateAuthor(artistName);
        if (author) return author;

        // Method 5: Member link with class
        const memberLink = $('a.member-name, a[href*="/members/"]').first();
        if (memberLink.length) {
          // First try the text content
          const text = memberLink.text().trim();
          author = validateAuthor(text);
          if (author) return author;

          // Then try extracting from href
          const href = memberLink.attr('href');
          const match = href?.match(/\/members\/([^\/\?]+)/i);
          if (match) {
            author = validateAuthor(this.titleCase(match[1].replace(/-/g, ' ')));
            if (author) return author;
          }
        }

        // Method 6: Page title "ModName by CreatorName"
        const pageTitle = $('title').text().trim();
        if (pageTitle) {
          const match = pageTitle.match(/\sby\s+(.+?)(?:\s*-|\s*\||$)/i);
          if (match) {
            author = validateAuthor(match[1]);
            if (author) return author;
          }
        }
      }

      // Tumblr - extract from subdomain or path
      else if (hostname.includes('tumblr.com')) {
        // Subdomain pattern: username.tumblr.com
        const subdomainMatch = hostname.match(/^([^\.]+)\.tumblr\.com/);
        if (subdomainMatch && subdomainMatch[1] !== 'www') {
          const author = validateAuthor(this.titleCase(subdomainMatch[1].replace(/-/g, ' ')));
          if (author) return author;
        }

        // Path pattern: www.tumblr.com/username
        const pathMatch = url.pathname.match(/^\/([^\/\?]+)/);
        if (pathMatch) {
          const author = validateAuthor(this.titleCase(pathMatch[1].replace(/-/g, ' ')));
          if (author) return author;
        }
      }

      // CurseForge - look for author (note: often blocked by Cloudflare)
      else if (hostname.includes('curseforge.com')) {
        // Method 1: Author name class
        const authorName = $('.author-name').first().text().trim();
        if (authorName) {
          // Clean up "By AuthorName" prefix and "Pro member" suffix
          const cleaned = authorName
            .replace(/^By\s+/i, '')
            .replace(/\s*This mod author is a.*$/i, '')
            .replace(/\s*CurseForge Pro member.*$/i, '')
            .replace(/\s*Pro member.*$/i, '')
            .trim();
          const author = validateAuthor(cleaned);
          if (author) return author;
        }

        // Method 2: meta author tag
        const metaAuthor = $('meta[name="author"]').attr('content');
        const author = validateAuthor(metaAuthor);
        if (author) return author;
      }

      // ModTheSims
      else if (hostname.includes('modthesims.info')) {
        // Method 1: Member link
        const memberLink = $('a[href*="/member/"]').first();
        if (memberLink.length) {
          const text = memberLink.text().trim();
          const author = validateAuthor(text);
          if (author) return author;
        }

        // Method 2: Byline
        const byline = $('.byline, .author, .creator').text().trim();
        if (byline) {
          const cleaned = byline.replace(/^by\s+/i, '').trim();
          const author = validateAuthor(cleaned);
          if (author) return author;
        }
      }

      // Simsfinds (E401, 2026-11-13): the download page names its creator in
      // JSON-LD only when the creator uploaded it (data-bycreator="1"). A
      // re-upload names no one — return undefined rather than the generic
      // fallback, so the row stays NULL instead of taking the uploader's name.
      else if (SIMSFINDS_HOSTS.has(hostname)) {
        const sf = typeof response.data === 'string' ? simsfindsAuthorFromHtml(response.data) : null;
        return sf?.kind === 'found' ? validateAuthor(sf.author) : undefined;
      }

      // Generic fallback - look for common author metadata
      const genericSelectors = [
        'meta[name="author"]',
        'meta[property="article:author"]',
        '.author-name',
        '.creator-name',
        '[rel="author"]',
        '.byline',
      ];

      for (const selector of genericSelectors) {
        const authorEl = $(selector).first();
        let author: string | undefined;

        if (selector.startsWith('meta')) {
          author = authorEl.attr('content')?.trim();
        } else {
          author = authorEl.text().trim();
        }

        // Clean up common prefixes
        if (author) {
          author = author.replace(/^by\s+/i, '').trim();
        }

        author = validateAuthor(author);
        if (author) return author;
      }

      return undefined;
    } catch (error: any) {
      // Only log unexpected errors, not expected 403s from protected sites
      const is403 = error?.response?.status === 403;
      const hostname = new URL(downloadUrl).hostname.toLowerCase();
      const isProtectedSite = this.protectedSites.some(site => hostname.includes(site));

      if (is403 && isProtectedSite) {
        // Expected - protected site blocked us, silently continue
        return undefined;
      }

      // Log unexpected errors
      const message = error instanceof Error ? error.message : 'Unknown error';
      if (!message.includes('403') && !message.includes('timeout')) {
        console.log(`      ⚠️  Could not scrape author: ${message}`);
      }
      return undefined;
    }
  }

  /**
   * Normalize category names
   */
  private normalizeCategory(category: string): string {
    const normalized = category.toLowerCase();

    if (normalized.includes('hair')) return 'Hair';
    if (normalized.includes('clothes') || normalized.includes('clothing')) return 'CAS - Clothing';
    if (normalized.includes('makeup')) return 'CAS - Makeup';
    if (normalized.includes('accessories') || normalized.includes('nail') ||
        normalized.includes('piercing') || normalized.includes('ring') ||
        normalized.includes('jewelry') || normalized.includes('watch')) return 'CAS - Accessories';
    if (normalized.includes('furniture') || normalized.includes('build')) return 'Build/Buy';
    if (normalized.includes('gameplay')) return 'Gameplay';
    if (normalized.includes('food')) return 'Build/Buy - Clutter';
    if (normalized.includes('poses')) return 'Poses';

    return 'Other';
  }

  /**
   * Extract tags from mod title
   */
  private extractTagsFromTitle(title: string): string[] {
    const tags: string[] = [];
    const lower = title.toLowerCase();

    // Life stages
    if (lower.includes('toddler')) tags.push('toddler');
    if (lower.includes('child')) tags.push('child');
    if (lower.includes('teen')) tags.push('teen');
    if (lower.includes('adult')) tags.push('adult');
    if (lower.includes('elder')) tags.push('elder');

    // Gender
    if (lower.includes('female') || lower.includes('feminine')) tags.push('female');
    if (lower.includes('male') || lower.includes('masculine')) tags.push('male');

    // Style
    if (lower.includes('maxis match') || lower.includes('mm')) tags.push('maxis-match');
    if (lower.includes('alpha')) tags.push('alpha');
    if (lower.includes('victorian')) tags.push('victorian');
    if (lower.includes('modern')) tags.push('modern');
    if (lower.includes('vintage')) tags.push('vintage');

    return tags;
  }

  /**
   * Save mods to database with intelligent content type detection
   */
  async saveModsToDatabase(
    mods: ScrapedMod[],
    opts: { dryRun?: boolean; useClaude?: boolean } = {},
  ): Promise<number> {
    let savedCount = 0;
    const dryRun = opts.dryRun === true;
    const useClaude = opts.useClaude !== false;
    const verb = dryRun ? 'Would ' : '';
    // E239: ids of existing rows this scrape matched; stamped with lastScraped below.
    const matchedExistingIds: string[] = [];
    const errorsBefore = this.stats.errors;

    for (const mod of mods) {
      try {
        // Detect content type (E168, 2026-10-03): a confident TITLE answer beats
        // the blog post's URL category; the URL category is the fallback when the
        // title says nothing; the shared description is the last resort; and
        // the room/holidays guards (E132/E147/E154) apply to whatever came out.
        // The order lives in one place — resolveIngestContentType — so the
        // guard tests exercise the real composition, not a restated copy.
        const urlContentType = detectContentTypeFromUrl(mod.sourceUrl);
        const detectedContentType = resolveIngestContentType(mod.title, mod.description, urlContentType);
        const detectedThemes = detectRoomThemes(mod.title, mod.description);

        // Check if mod already exists by download URL (most reliable)
        // or by title + source URL combination
        const whereConditions = [];

        if (mod.downloadUrl) {
          whereConditions.push({ downloadUrl: mod.downloadUrl });
        }

        whereConditions.push({
          AND: [
            { title: mod.title },
            { sourceUrl: mod.sourceUrl },
          ],
        });

        const existing = await prisma.mod.findFirst({
          where: {
            OR: whereConditions,
          },
        });

        if (existing) {
          // Only rows that belong to THIS post: a downloadUrl match can hit a row ingested from
          // another post, and stamping it would advance that post's last-ingest and hide its edit.
          const samePost =
            !!existing.sourceUrl &&
            !!mod.sourceUrl &&
            normalizePostUrl(existing.sourceUrl) === normalizePostUrl(mod.sourceUrl);
          if (samePost && matchedExistingIds.indexOf(existing.id) < 0) matchedExistingIds.push(existing.id);
          // Update existing record if we have new data
          // Fix gameVersion for mods incorrectly saved as 'Sims 4'
          const detectedGame = mod.game || 'Sims 4';
          const gameNeedsUpdate = detectedGame !== 'Sims 4' && existing.gameVersion === 'Sims 4';
          // E161 (2026-10-02): a re-scrape of a refreshed post walks every existing row of that
          // post, so this path is now live daily. It never re-types an existing row: a NULL
          // contentType may be a deliberate "no facet is right" from a retag pass (E33, E120,
          // E147, E154 — only 29 of E154's 176 NULLs are pinned by id), and the retag scripts
          // own that decision with their own dry run and spot-check. New rows still get the
          // detector; existing rows keep what they have.
          const needsUpdate =
            (!existing.thumbnail && mod.thumbnail) ||
            (!existing.description && mod.description) ||
            (existing.images.length === 0 && mod.images.length > 0) ||
            (!existing.author && mod.author) ||
            (existing.author === 'posts' && mod.author) || // Fix "posts" placeholder
            (existing.title.match(/^\d+\./) && !mod.title.match(/^\d+\./)) || // Fix numbered titles
            (existing.downloadUrl && existing.downloadUrl.includes('musthavemods.com') && mod.downloadUrl && !mod.downloadUrl.includes('musthavemods.com')) || // Fix internal download links
            (existing.themes.length === 0 && detectedThemes.length > 0) || // Add missing themes
            gameNeedsUpdate; // Fix incorrectly tagged game

          if (needsUpdate) {
            if (!dryRun) await prisma.mod.update({
              where: { id: existing.id },
              data: {
                // Update fields that are missing or improved
                title: mod.title, // Always update title to fix numbering
                thumbnail: mod.thumbnail || existing.thumbnail,
                images: mod.images.length > 0 ? mod.images : existing.images,
                description: mod.description || existing.description,
                shortDescription: mod.shortDescription || existing.shortDescription,
                author: mod.author || existing.author,
                tags: mod.tags.length > existing.tags.length ? mod.tags : existing.tags,
                // Never re-type an existing row (E161, see above); themes only when the row has none
                contentType: existing.contentType,
                themes: existing.themes.length > 0 ? existing.themes : detectedThemes,
                // Fix game version if incorrectly tagged
                gameVersion: gameNeedsUpdate ? detectedGame : existing.gameVersion,
              },
            });
            savedCount++;
            this.stats.modsUpdated++;
            const contentTypeInfo = detectedContentType ? ` [${detectedContentType}]` : '';
            console.log(`   🔄 ${verb}Update${dryRun ? '' : 'd'}: ${mod.title}${contentTypeInfo} (added missing data)`);
          } else {
            console.log(`   ⏭️  Skipping: ${mod.title} (already complete)`);
            this.stats.modsSkipped++;
          }
          continue;
        }

        // E390 (2026-11-11): a new SFW CurseForge row with no usable author asks the
        // CurseForge API, under E340's backfill rules (exact slug, one author, usable
        // name, suffix spelling folded onto an existing page). 38/96 CurseForge rows
        // created 10-28 -> 11-11 were NULL-author and reached no creator page.
        // A dry run makes the lookup too, so the preview shows the author it would write.
        let author = mod.author;
        if (!mod.isNSFW) {
          const cf = await resolveCurseForgeIngestAuthor(mod, {
            apiKey: process.env.CURSEFORGE_API_KEY,
            lookup: (slug, key) => lookupCurseForgeAuthor(slug, key),
            spellings: (keys) => prisma.$queryRaw<SpellingRow[]>`
              SELECT regexp_replace(lower(author), '[^a-z0-9]+', '', 'g') AS ckey, author, COUNT(*)::int AS n
              FROM mods
              WHERE author IS NOT NULL AND "isNSFW" = false
                AND regexp_replace(lower(author), '[^a-z0-9]+', '', 'g') = ANY(${keys})
              GROUP BY 1, 2`,
          });
          if (cf.kind === 'set') {
            author = cf.author;
            this.stats.curseforgeAuthors++;
            console.log(`      ✅ CurseForge author (${cf.slug}): ${cf.author}${cf.folded ? ' (existing page spelling)' : ''}`);
          } else if (cf.reason !== 'has-author' && cf.reason !== 'no-curseforge-slug') {
            this.stats.curseforgeAuthorSkips++;
            console.log(`      ⏭️  CurseForge author skipped (${cf.reason})`);
          }
        }

        // E460 (2026-12-03): the same at-ingest lookup for Patreon, under E370's rules
        // (public post endpoint → campaign name/vanity; NSFW campaigns, unusable names
        // and an unrelated vanity page skip). One run on 12-03 created 102 SFW
        // Patreon-linked rows with author NULL — none reached a creator page.
        if (!mod.isNSFW) {
          const pt = await this.patreonAuthorResolver.resolve({ ...mod, author });
          if (pt.kind === 'set') {
            author = pt.author;
            this.stats.patreonAuthors++;
            console.log(`      ✅ Patreon author (post ${pt.postId}): ${pt.author}${pt.folded ? ' (existing page spelling)' : ''}`);
          } else if (pt.reason !== 'has-author' && pt.reason !== 'no-patreon-post') {
            this.stats.patreonAuthorSkips++;
            console.log(`      ⏭️  Patreon author skipped (${pt.reason})`);
          }
        }

        // New rows only (2026-10-28): Claude Haiku picks the content type from a per-game
        // allowlist; the rule-based answer above is the fallback when Haiku is unavailable,
        // errors, or says nothing fits. Sims answers still pass the room/holidays guards
        // (E147/E154). Runs in dry-run too, so the preview shows what would be written.
        let newContentType = detectedContentType;
        let typeSource = 'rules';
        if (useClaude) {
          const ai = await categorizeWithClaude({
            title: mod.title,
            description: mod.description,
            game: mod.game,
            sourceUrl: mod.sourceUrl,
          });
          if (ai) {
            const guarded = (mod.game || 'Sims 4') === 'Sims 4'
              ? guardRoomTitledContentType(mod.title, ai.contentType)
              : ai.contentType;
            if (guarded) {
              newContentType = guarded;
              typeSource = 'haiku';
            }
          }
        }

        // Create new mod with detected content type
        if (!dryRun) await prisma.mod.create({
          data: {
            title: mod.title,
            description: mod.description,
            shortDescription: mod.shortDescription,
            category: mod.category || 'Other',
            contentType: newContentType,
            themes: detectedThemes, // Use intelligent theme detection
            tags: mod.tags,
            thumbnail: mod.thumbnail,
            images: mod.images,
            downloadUrl: mod.downloadUrl,
            sourceUrl: mod.sourceUrl,
            source: mod.source,
            author,
            isFree: mod.isFree,
            isNSFW: mod.isNSFW,
            gameVersion: mod.game || 'Sims 4',
            publishedAt: mod.publishedAt,
            isVerified: true, // Trust our own site
          },
        });

        savedCount++;
        this.stats.modsImported++;
        const contentTypeInfo = newContentType ? ` [${newContentType} via ${typeSource}]` : ' [unknown type]';
        console.log(`   ✅ ${verb}Create${dryRun ? '' : 'd'}: ${mod.title}${contentTypeInfo}`);
      } catch (error) {
        console.error(`   ❌ Error saving mod "${mod.title}":`, error);
        this.stats.errors++;
      }
    }

    // E239 (2026-10-19): record that this post's existing rows were re-verified against the
    // post today, so `--refreshed` (max(createdAt, lastScraped), see postLastIngest) stops
    // re-selecting a refreshed post whose edit added nothing. Only when every row of this
    // post saved cleanly — a post with a save error stays eligible for tomorrow's run.
    // Side effect (intended, disclosed): modLastmod() reads lastScraped, so these rows'
    // sitemap <lastmod> moves to today once per real post edit, never on a no-edit day.
    if (matchedExistingIds.length > 0) {
      if (this.stats.errors !== errorsBefore) {
        console.log(`   ⚠️  Not stamping lastScraped: ${this.stats.errors - errorsBefore} save error(s) in this post`);
      } else if (dryRun) {
        console.log(`   🕒 Would stamp lastScraped on ${matchedExistingIds.length} existing row(s) of this post (E239)`);
      } else {
        try {
          const stamped = await prisma.mod.updateMany({
            where: { id: { in: matchedExistingIds } },
            data: { lastScraped: new Date() },
          });
          console.log(`   🕒 Stamped lastScraped on ${stamped.count} existing row(s) of this post (E239)`);
        } catch (error) {
          // The post simply stays eligible for the next run (the pre-E239 behaviour).
          console.error(`   ❌ Error stamping lastScraped:`, error);
          this.stats.errors++;
        }
      }
    }

    return savedCount;
  }

  /**
   * Run the full scraping process
   * @param options.startUrl - Resume from a specific URL
   * @param options.startIndex - Resume from a specific index (1-based)
   * @param options.forceRescrape - Ignore freshness tracking and rescrape all URLs
   * @param options.limit - Maximum number of posts to scrape
   * @param options.newOnly - Skip posts that already have a Mod row (DB-based freshness; safe from any checkout)
   * @param options.since - Only consider posts whose sitemap lastmod is on/after this date
   * @param options.refreshed - With newOnly: also re-scrape known posts whose sitemap lastmod is newer than
   *   the newest Mod row they produced (E161 — the writer refreshes old posts with new entries)
   * @param options.dryRun - Fetch and parse, report would-create/would-update, write nothing (DB or CSV)
   */
  async runFullScrape(options?: {
    startUrl?: string;
    startIndex?: number;
    forceRescrape?: boolean;
    limit?: number;
    newOnly?: boolean;
    since?: Date;
    refreshed?: boolean;
    dryRun?: boolean;
    useClaude?: boolean;
  }): Promise<void> {
    console.log('🚀 Starting MustHaveMods.com scraper...\n');
    this.resetStats();
    const dryRun = options?.dryRun === true;
    const useClaude = options?.useClaude !== false;
    if (dryRun) {
      console.log('🧪 DRY RUN — nothing will be written to the database or the freshness CSV\n');
    }
    if (!useClaude) {
      console.log('🏷️  New-mod content types: rule-based detector (--no-claude)\n');
    } else if (isClaudeCategorizerAvailable()) {
      console.log(`🏷️  New-mod content types: ${CLAUDE_CATEGORIZER_MODEL}, rule-based fallback\n`);
    } else {
      console.log(`🏷️  New-mod content types: rule-based detector (${claudeCategorizerDisabledReason()})\n`);
    }

    // Step 1: Get all blog post URLs (+ lastmod)
    const entries = await this.getAllBlogPostEntries();

    if (entries.length === 0) {
      console.log('❌ No blog posts found. Exiting.');
      return;
    }

    // Step 1b: Incremental selection (--new-only / --since / --refreshed)
    let knownSourceUrls: string[] = [];
    let knownSourceLastIngest: Record<string, Date> = {};
    if (options?.newOnly) {
      const grouped = await prisma.mod.groupBy({
        by: ['sourceUrl'],
        where: { sourceUrl: { startsWith: this.baseUrl } },
        _max: { createdAt: true, lastScraped: true },
      });
      knownSourceUrls = grouped.map(g => g.sourceUrl).filter((u): u is string => !!u);
      // E161 + E239: "last ingest" of a post is max(newest createdAt, newest lastScraped) —
      // lastScraped is stamped by a re-scrape that created nothing, so the post is not
      // re-fetched every morning. Never updatedAt — @updatedAt is bumped by every counter write.
      knownSourceLastIngest = buildKnownSourceLastIngest(grouped);
      console.log(`🗄️  --new-only: ${knownSourceUrls.length} blog posts already have mods in the database`);
      if (options?.refreshed) {
        console.log(`♻️  --refreshed: known posts whose sitemap lastmod is newer than their last ingest are re-scraped`);
      }
    }
    if (options?.since) {
      console.log(`📆 --since: only posts with sitemap lastmod >= ${options.since.toISOString().slice(0, 10)}`);
    }
    const selection = selectPostsToScrape(entries, {
      since: options?.since,
      newOnly: options?.newOnly,
      knownSourceUrls,
      refreshed: options?.refreshed,
      knownSourceLastIngest,
    });
    const postUrls = selection.selected;
    if (options?.since || options?.newOnly) {
      console.log(
        `🎯 Selected ${postUrls.length} of ${entries.length} posts` +
          ` (skipped ${selection.skippedSince} older than --since, ${selection.skippedKnown} already in DB,` +
          ` ${selection.selectedRefreshed} refreshed since last ingest)\n`
      );
    }
    if (postUrls.length === 0) {
      console.log('✅ Nothing to do: every matching post already has mods in the database.');
      return;
    }

    // Step 2: Determine starting position
    let startPosition = 0;

    if (options?.startIndex) {
      // Start from specific index (1-based, convert to 0-based)
      startPosition = Math.max(0, options.startIndex - 1);
      if (startPosition >= postUrls.length) {
        console.log(`❌ Start index ${options.startIndex} is beyond the total ${postUrls.length} posts`);
        return;
      }
      console.log(`📍 Resuming from index ${options.startIndex} (skipping first ${startPosition} posts)`);
    } else if (options?.startUrl) {
      // Find the URL in the list
      const urlIndex = postUrls.findIndex(url => url === options.startUrl);
      if (urlIndex === -1) {
        console.log(`❌ Start URL not found in sitemap: ${options.startUrl}`);
        console.log(`💡 Make sure the URL exactly matches a post URL from the sitemap`);
        return;
      }
      startPosition = urlIndex;
      console.log(`📍 Resuming from URL (position ${startPosition + 1}/${postUrls.length})`);
    }

    // Step 3: Calculate posts to scrape
    let endPosition = postUrls.length;
    if (options?.limit) {
      endPosition = Math.min(startPosition + options.limit, postUrls.length);
      console.log(`📏 Limiting to ${options.limit} posts`);
    }

    const remainingPosts = endPosition - startPosition;
    console.log(`📊 Total posts to process: ${remainingPosts} (${startPosition} skipped)\n`);

    if (!options?.forceRescrape) {
      console.log(`📅 Freshness tracking enabled: Skipping URLs scraped within ${SCRAPE_FRESHNESS_MONTHS} months`);
      console.log(`   Use --force to rescrape all URLs\n`);
    } else {
      console.log(`⚠️  Force rescrape enabled: Ignoring freshness tracking\n`);
    }

    // Step 4: Scrape mods from each post
    let totalMods = 0;
    let totalSaved = 0;
    let skippedFreshness = 0;

    for (let i = startPosition; i < endPosition; i++) {
      const postUrl = postUrls[i];

      // Check freshness tracking (unless force rescrape)
      if (!options?.forceRescrape && this.wasRecentlyScraped(postUrl)) {
        const lastScraped = this.getLastScrapedDate(postUrl);
        const lastScrapedStr = lastScraped ? lastScraped.toLocaleDateString() : 'unknown';
        console.log(`\n[${i + 1}/${postUrls.length}] ⏭️  Skipping (scraped ${lastScrapedStr}): ${postUrl}`);
        skippedFreshness++;
        continue;
      }

      console.log(`\n[${i + 1}/${postUrls.length}] Scraping: ${postUrl}`);

      const mods = await this.scrapeModsFromPost(postUrl);
      this.stats.pagesScraped++;
      this.stats.modsDiscovered += mods.length;
      console.log(`   Found ${mods.length} mods in this post`);

      if (mods.length > 0) {
        const saved = await this.saveModsToDatabase(mods, { dryRun, useClaude });
        totalMods += mods.length;
        totalSaved += saved;
      }

      // Save this URL to freshness tracking (never in a dry run)
      if (!dryRun) this.saveScrapedUrlToCsv(postUrl, mods.length);

      // Wait between requests (even though it's our site, be gentle)
      if (i < endPosition - 1) {
        await this.sleep(this.delay);
      }
    }

    // Print summary
    console.log('\n' + '='.repeat(60));
    console.log(dryRun ? '🧪 Dry run complete — nothing written.' : '✅ Scraping complete!');
    console.log('='.repeat(60));
    console.log(`📄 Pages scraped: ${this.stats.pagesScraped}`);
    console.log(`⏭️  Skipped (recently scraped): ${skippedFreshness}`);
    console.log(`🔍 Mods discovered: ${this.stats.modsDiscovered}`);
    console.log(`✅ Mods ${dryRun ? 'that would be imported' : 'imported'} (new): ${this.stats.modsImported}`);
    console.log(`🔄 Mods ${dryRun ? 'that would be updated' : 'updated'}: ${this.stats.modsUpdated}`);
    console.log(`⏭️  Mods skipped (complete): ${this.stats.modsSkipped}`);
    // E390: one line every run, so "the lookup never fired" is visible in the ingest log.
    console.log(
      `👤 CurseForge authors at ingest: set ${this.stats.curseforgeAuthors}, skipped ${this.stats.curseforgeAuthorSkips}` +
        (process.env.CURSEFORGE_API_KEY ? '' : ' (CURSEFORGE_API_KEY unset — lookup off)'),
    );
    // E460: same visibility for the Patreon lookup, including a run-wide refusal.
    const patreonOff = this.patreonAuthorResolver.disabledReason();
    console.log(
      `👤 Patreon authors at ingest: set ${this.stats.patreonAuthors}, skipped ${this.stats.patreonAuthorSkips}` +
        (patreonOff ? ` (Patreon refused: ${patreonOff} — lookup off for the rest of the run)` : ''),
    );
    if (this.stats.errors > 0) {
      console.log(`❌ Errors: ${this.stats.errors}`);
    }
    console.log('='.repeat(60));
  }
}

export const mhmScraper = new MustHaveModsScraper();
