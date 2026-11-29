import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '../../../lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { CacheService } from '../../../lib/cache';
import { CACHE_TIERS, getCacheOptions } from '@/lib/cache-tiers';

// Reads the session / request URL, so it can never be statically rendered.
export const dynamic = 'force-dynamic';

// Extend the session user type to include the id
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      username?: string;
      isCreator?: boolean;
      isPremium?: boolean;
      isAdmin?: boolean;
    };
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    // Clamp paging: an unbounded ?limit= would run a full-catalog findMany with includes.
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10) || 20));
    const search = searchParams.get('search');
    const category = searchParams.get('category'); // OLD: flat category string
    const categoryId = searchParams.get('categoryId'); // NEW: hierarchical category ID
    const categoryPath = searchParams.get('categoryPath'); // NEW: category path for hierarchical filtering
    const gameVersion = searchParams.get('gameVersion');
    const tags = searchParams.get('tags');
    const isFree = searchParams.get('isFree');
    const creatorHandle = searchParams.get('creator');
    const sortBy = searchParams.get('sortBy') || 'createdAt';
    const sortOrder = searchParams.get('sortOrder') || 'desc';

    // NEW: Faceted filters
    const contentType = searchParams.get('contentType'); // e.g., "hair", "tops", "furniture"
    const visualStyle = searchParams.get('visualStyle'); // e.g., "alpha", "maxis-match"
    const themes = searchParams.get('themes'); // comma-separated: "christmas,winter"
    const ageGroups = searchParams.get('ageGroups'); // comma-separated: "teen,adult"
    const genderOptions = searchParams.get('genderOptions'); // comma-separated: "feminine,unisex"

    const skip = (page - 1) * limit;
    const isProduction = process.env.NODE_ENV === 'production';

    // Debug logging (reduced in production)
    if (!isProduction) {
      console.log('[API] Mods query params:', {
        search,
        category,
        gameVersion,
        page,
        limit
      });
    }

    // Try to get from cache first
    const cacheParams = {
      page,
      limit,
      search,
      category,
      categoryId,
      categoryPath,
      gameVersion,
      tags,
      isFree,
      creatorHandle,
      sortBy,
      sortOrder,
      // Faceted filters - MUST be included in cache key
      contentType,
      visualStyle,
      themes,
      ageGroups,
      genderOptions,
    };

    const cached = await CacheService.getModsList(cacheParams);
    if (cached) {
      if (!isProduction) console.log('[Cache] HIT - Returning cached mods list');
      // Return cached response with edge caching headers
      return new NextResponse(JSON.stringify({
        ...cached,
        fromCache: true,
      }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          // CDN edge caching: cache for 60s, stale for 300s while revalidating
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
          'X-Cache': 'HIT',
        },
      });
    }
    if (!isProduction) console.log('[Cache] MISS - Fetching from database');

    // Build where clause
    const where: any = {
      isVerified: true,
      isNSFW: false,
    };

    // Filter by creator handle
    if (creatorHandle) {
      where.creator = {
        handle: creatorHandle,
      };
    }

    // Search will be filtered first, then re-ranked with relevance scoring
    const searchTerm = search?.toLowerCase().trim();
    if (searchTerm) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { tags: { hasSome: [search] } },
        // Also match if search term matches contentType
        { contentType: { equals: searchTerm, mode: 'insensitive' } },
      ];
    }

    // Category filtering: support both old flat categories and new hierarchical categories
    if (categoryId) {
      // NEW: Filter by hierarchical category ID
      where.categoryId = categoryId;
    } else if (categoryPath) {
      // NEW: Filter by category path (e.g., "cc/build-buy/house")
      // This will match all mods in this category and all subcategories
      where.categoryRel = {
        path: {
          startsWith: categoryPath,
        },
      };
    } else if (category) {
      // OLD: Filter by flat category string (legacy support)
      where.category = category;
    }

    if (gameVersion) {
      // Handle "Other" as special case - show games NOT in the main 4
      if (gameVersion === '__other__') {
        where.gameVersion = {
          notIn: ['Sims 4', 'Stardew Valley', 'Animal Crossing', 'Minecraft']
        };
      } else {
        where.gameVersion = gameVersion;
      }
    }

    if (tags) {
      where.tags = { hasSome: tags.split(',') };
    }

    if (isFree !== null) {
      where.isFree = isFree === 'true';
    }

    // NEW: Faceted filters
    if (contentType) {
      where.contentType = contentType;
    }
    if (visualStyle) {
      where.visualStyle = visualStyle;
    }
    if (themes) {
      // Match mods that have ANY of the specified themes
      where.themes = { hasSome: themes.split(',') };
    }
    if (ageGroups) {
      where.ageGroups = { hasSome: ageGroups.split(',') };
    }
    if (genderOptions) {
      const genders = genderOptions.split(',');

      // Exclusive gender filtering:
      // - "masculine" = masculine-only (not feminine)
      // - "feminine" = feminine-only (not masculine)
      // - "unisex" = has both or tagged as unisex
      if (genders.length === 1) {
        if (genders[0] === 'masculine') {
          where.AND = [
            { genderOptions: { has: 'masculine' } },
            { NOT: { genderOptions: { has: 'feminine' } } }
          ];
        } else if (genders[0] === 'feminine') {
          where.AND = [
            { genderOptions: { has: 'feminine' } },
            { NOT: { genderOptions: { has: 'masculine' } } }
          ];
        } else if (genders[0] === 'unisex') {
          // Unisex = has both masculine AND feminine, OR has 'unisex' tag
          // Goes under AND: assigning where.OR here would replace the search clause above.
          where.AND = [
            {
              OR: [
                { genderOptions: { hasEvery: ['masculine', 'feminine'] } },
                { genderOptions: { has: 'unisex' } }
              ]
            }
          ];
        }
      } else {
        // Multiple gender filters selected - use OR logic
        where.genderOptions = { hasSome: genders };
      }
    }

    // Build order by clause - prioritize mods with creators
    const orderBy: any = {};
    if (sortBy === 'downloadCount') {
      orderBy.downloadCount = sortOrder;
    } else if (sortBy === 'rating') {
      orderBy.rating = sortOrder;
    } else if (sortBy === 'title') {
      orderBy.title = sortOrder;
    } else {
      // Default: order by publishedAt (can be randomized for obfuscation)
      // Admin uses createdAt for actual import order
      orderBy.publishedAt = sortOrder;
    }

    // Get total count
    const total = await prisma.mod.count({ where });

    // For search queries, we need to fetch more results and apply relevance scoring
    // Otherwise, use standard pagination
    const useRelevanceScoring = searchTerm && sortBy !== 'downloadCount' && sortBy !== 'rating' && sortBy !== 'title';

    // Get mods - fetch more if we need to re-rank by relevance
    let mods = await prisma.mod.findMany({
      where,
      orderBy,
      // If re-ranking, fetch more results to ensure we have enough good matches
      // Otherwise, use normal pagination
      skip: useRelevanceScoring ? 0 : skip,
      take: useRelevanceScoring ? Math.min(total, 500) : limit, // Cap at 500 for performance
      include: {
        creator: {
          select: {
            id: true,
            handle: true,
            isVerified: true,
          },
        },
        categoryRel: {
          select: {
            id: true,
            name: true,
            slug: true,
            path: true,
            level: true,
          },
        },
        _count: {
          select: {
            reviews: true,
            favorites: true,
            downloads: true,
          },
        },
      },
    });

    // Apply relevance scoring for search queries
    if (useRelevanceScoring && searchTerm) {
      // Calculate relevance score for each mod
      const scoredMods = mods.map(mod => {
        let score = 0;
        const titleLower = (mod.title || '').toLowerCase();
        const descLower = (mod.description || '').toLowerCase();
        const contentTypeLower = (mod.contentType || '').toLowerCase();
        const tagsLower = (mod.tags || []).map(t => t.toLowerCase());

        // Create word boundary regex for exact word matching
        const wordBoundaryRegex = new RegExp(`\\b${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');

        // Highest priority: exact contentType match (e.g., searching "glasses" matches contentType="glasses")
        if (contentTypeLower === searchTerm) {
          score += 100;
        }

        // High priority: exact word match in title
        if (wordBoundaryRegex.test(titleLower)) {
          score += 80;
        } else if (titleLower.includes(searchTerm)) {
          // Lower score for partial match in title (e.g., "eyelashes" when searching "lash")
          score += 30;
        }

        // Medium priority: exact tag match
        if (tagsLower.includes(searchTerm)) {
          score += 50;
        }

        // Lower priority: title starts with search term
        if (titleLower.startsWith(searchTerm)) {
          score += 20;
        }

        // Lowest priority: description match (exact word vs partial)
        if (wordBoundaryRegex.test(descLower)) {
          score += 15;
        } else if (descLower.includes(searchTerm)) {
          score += 5;
        }

        // Small boost for popularity (downloads, favorites)
        const popularityBoost = Math.log10((mod.downloadCount || 0) + (mod._count.favorites || 0) + 10) * 2;
        score += popularityBoost;

        return { ...mod, _relevanceScore: score };
      });

      // Sort by relevance score (descending)
      scoredMods.sort((a, b) => b._relevanceScore - a._relevanceScore);

      // Apply pagination after sorting
      mods = scoredMods.slice(skip, skip + limit);
    }

    // Build base where clause for facets (exclude current filters to show all available options)
    const facetWhere: any = {
      isVerified: true,
      isNSFW: false,
    };

    if (search) {
      facetWhere.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { tags: { hasSome: [search] } },
      ];
    }

    // Get facet counts with Accelerate caching (5 min TTL for facet aggregations)
    // These are expensive aggregation queries that benefit from caching
    const warmCache = getCacheOptions(CACHE_TIERS.WARM);
    const coldCache = getCacheOptions(CACHE_TIERS.COLD);

    const [
      allMods,
      categoryGroups,
      hierarchicalCategoryGroups,
      allCategories,
      gameVersionGroups,
      sourceGroups,
    ] = await Promise.all([
      // Get all mods matching search to calculate facets
      prisma.mod.findMany({
        where: facetWhere,
        // Only the columns counted in JS below. category / categoryId / gameVersion /
        // source used to be fetched for every verified mod too, but those facets come
        // from the groupBy queries in this same Promise.all.
        select: {
          tags: true,
          isFree: true,
          price: true,
          rating: true,
        },
        ...warmCache,
      } as any),
      // OLD: Flat category aggregation (for legacy support)
      prisma.mod.groupBy({
        by: ['category'],
        where: facetWhere,
        _count: true,
        orderBy: {
          _count: {
            category: 'desc',
          },
        },
        ...warmCache,
      } as any),
      // NEW: Hierarchical category aggregation
      prisma.mod.groupBy({
        by: ['categoryId'],
        where: {
          ...facetWhere,
          categoryId: {
            not: null,
          },
        },
        _count: true,
        ...warmCache,
      } as any),
      // Get all categories for building the tree (longer cache - rarely changes)
      prisma.category.findMany({
        orderBy: [{ level: 'asc' }, { order: 'asc' }, { name: 'asc' }],
        ...coldCache,
      } as any),
      // Game version aggregation
      prisma.mod.groupBy({
        by: ['gameVersion'],
        where: facetWhere,
        _count: true,
        orderBy: {
          _count: {
            gameVersion: 'desc',
          },
        },
        ...warmCache,
      } as any),
      // Source aggregation
      prisma.mod.groupBy({
        by: ['source'],
        where: facetWhere,
        _count: true,
        orderBy: {
          _count: {
            source: 'desc',
          },
        },
        ...warmCache,
      } as any),
    ]);

    // Tag, price and rating facets in ONE pass over the rows (this used to be a tag
    // loop plus nine separate full-array filters).
    const tagCounts: Record<string, number> = {};
    const priceRanges = { free: 0, under5: 0, '5to10': 0, '10to20': 0, over20: 0 };
    const ratingRanges = { '4plus': 0, '3plus': 0, '2plus': 0, under2: 0 };
    for (const mod of allMods) {
      mod.tags?.forEach(tag => {
        tagCounts[tag] = (tagCounts[tag] || 0) + 1;
      });

      if (mod.isFree) {
        priceRanges.free++;
      } else if (mod.price) {
        const price = Number(mod.price);
        if (price < 5) priceRanges.under5++;
        else if (price < 10) priceRanges['5to10']++;
        else if (price < 20) priceRanges['10to20']++;
        else if (price >= 20) priceRanges.over20++;
      }

      if (mod.rating) {
        const rating = Number(mod.rating);
        if (rating >= 4.0) ratingRanges['4plus']++;
        else if (rating >= 3.0) ratingRanges['3plus']++;
        else if (rating >= 2.0) ratingRanges['2plus']++;
        else if (rating < 2.0) ratingRanges.under2++;
      }
    }

    // Get top 20 tags
    const topTags = Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([tag, count]) => ({ tag, count }));

    const totalPages = Math.ceil(total / limit);

    // Build hierarchical category tree with counts
    const categoryCounts = new Map<string, number>();
    hierarchicalCategoryGroups.forEach((group) => {
      if (group.categoryId) {
        // _count is the actual count number from groupBy
        const count = typeof group._count === 'number' ? group._count : 0;
        categoryCounts.set(group.categoryId, count);
      }
    });

    // Build category tree structure
    const categoryMap = new Map<string, any>();
    const categoryTreeRoots: any[] = [];

    // First pass: create all nodes with counts
    allCategories.forEach((cat) => {
      const count = categoryCounts.get(cat.id) || 0;
      categoryMap.set(cat.id, {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        path: cat.path,
        level: cat.level,
        count,
        children: [],
      });
    });

    // Second pass: build tree by connecting parents and children
    allCategories.forEach((cat) => {
      const node = categoryMap.get(cat.id);
      if (cat.parentId) {
        const parent = categoryMap.get(cat.parentId);
        if (parent) {
          parent.children.push(node);
          // Accumulate child counts to parent
          parent.count = (parent.count || 0) + (node.count || 0);
        }
      } else {
        categoryTreeRoots.push(node);
      }
    });

    // Filter out categories with 0 count (and their empty children)
    const filterEmptyCategories = (node: any): boolean => {
      // Filter children first
      if (node.children && node.children.length > 0) {
        node.children = node.children.filter(filterEmptyCategories);
      }
      // Keep node if it has count > 0 or has non-empty children
      return node.count > 0 || (node.children && node.children.length > 0);
    };

    const filteredCategoryTree = categoryTreeRoots.filter(filterEmptyCategories);

    // Transform mods to serialize Decimal fields properly
    const serializedMods = mods.map(mod => ({
      ...mod,
      rating: mod.rating ? Number(mod.rating) : null,
      price: mod.price ? Number(mod.price) : null,
    }));

    // Debug: log what mods are being returned (only in development)
    if (!isProduction) {
      console.log('[API] Returning mods:', serializedMods.map(m => ({
        title: m.title,
        category: m.category,
        gameVersion: m.gameVersion
      })));
    }

    const response = {
      mods: serializedMods,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      facets: {
        // OLD: Flat categories (for legacy support)
        categories: categoryGroups.map(g => ({
          value: g.category,
          count: g._count,
        })),
        // NEW: Hierarchical category tree
        categoryTree: filteredCategoryTree,
        gameVersions: gameVersionGroups
          .filter(g => g.gameVersion)
          .map(g => ({
            value: g.gameVersion,
            count: g._count,
          })),
        sources: sourceGroups.map(g => ({
          value: g.source,
          count: g._count,
        })),
        tags: topTags,
        priceRanges,
        ratingRanges,
      },
      fromCache: false,
    };

    // Cache the response for 5 minutes
    await CacheService.setModsList(cacheParams, response);

    // Return with edge caching headers for CDN optimization
    return new NextResponse(JSON.stringify(response), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        // CDN edge caching: cache for 60s, stale for 300s while revalidating
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        'X-Cache': 'MISS',
      },
    });
  } catch (error) {
    console.error('Error fetching mods:', error);
    return NextResponse.json(
      { error: 'Failed to fetch mods' },
      { status: 500 }
    );
  }
}

/**
 * Direct catalog write: admin only (2026-11-26).
 *
 * This used to accept any account with User.isCreator, and that flag is
 * self-declared at sign-up (the "I'm a creator" box). So anyone could put a
 * mod row, with any download URL, at /mods/<id> without review. Creators
 * publish through the reviewed queue (POST /api/creator/submissions).
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!session.user.isAdmin) {
      return NextResponse.json(
        { error: 'Mods are published through review. Submit yours from the creator dashboard.' },
        { status: 403 },
      );
    }

    const body = await request.json();
    const {
      title,
      description,
      shortDescription,
      version,
      gameVersion,
      category, // OLD: flat category string
      categoryId, // NEW: hierarchical category ID
      tags,
      thumbnail,
      images,
      downloadUrl,
      sourceUrl,
      source,
      sourceId,
      isFree,
      price,
      isNSFW,
    } = body;

    // Require either old category or new categoryId
    if (!title || (!category && !categoryId) || !gameVersion) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: { creatorProfile: true },
    });

    // Create the mod
    const mod = await prisma.mod.create({
      data: {
        title,
        description,
        shortDescription,
        version,
        gameVersion,
        category: category || 'Other', // Fallback to 'Other' if not provided
        categoryId, // NEW: hierarchical category reference
        tags,
        thumbnail,
        images,
        downloadUrl,
        sourceUrl,
        source,
        sourceId,
        isFree,
        price: price ? parseFloat(price) : null,
        isNSFW: isNSFW || false,
        isVerified: false, // New mods need verification
        creatorId: user?.creatorProfile?.id,
      },
      include: {
        creator: {
          select: {
            id: true,
            handle: true,
            isVerified: true,
          },
        },
        categoryRel: {
          select: {
            id: true,
            name: true,
            slug: true,
            path: true,
            level: true,
          },
        },
        _count: {
          select: {
            reviews: true,
            favorites: true,
            downloads: true,
          },
        },
      },
    });

    // Serialize Decimal fields
    const serializedMod = {
      ...mod,
      rating: mod.rating ? Number(mod.rating) : null,
      price: mod.price ? Number(mod.price) : null,
    };

    // Invalidate caches when new mod is created
    await CacheService.invalidateMod(mod.id);

    return NextResponse.json(serializedMod, { status: 201 });
  } catch (error) {
    console.error('Error creating mod:', error);
    return NextResponse.json(
      { error: 'Failed to create mod' },
      { status: 500 }
    );
  }
}
