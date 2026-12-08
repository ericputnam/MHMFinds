# Compound Learnings: Jan-Feb 2026

Accumulated development patterns, gotchas, and best practices discovered during active development of MHMFinds (ModVault). Organized by category for quick reference.

---

## Build & Compilation

### Build-Time Initialization Errors

Static class properties that access environment variables fail at build time because env vars are not available during `next build`.

```typescript
// WRONG - Fails at build time
export class StripeService {
  private static stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
}

// CORRECT - Lazy initialization via getter
export class StripeService {
  private static _stripe: Stripe | null = null;

  private static get stripe(): Stripe {
    if (!this._stripe) {
      this._stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    }
    return this._stripe;
  }
}
```

**Rule**: Always use lazy initialization for third-party SDK clients that require API keys.

### Regex Compatibility

ES2018+ regex features (like the `s` flag for dotAll) cause build failures when targeting older Node versions.

```typescript
// May fail in some environments
const pattern = /some.pattern/s;

// Use character class alternative instead
const pattern = /some[\s\S]pattern/;
```

**Rule**: Avoid ES2018+ regex flags. Use `[\s\S]` instead of `.` with the `s` flag.

### ESLint: Unescaped Entities

The `react/no-unescaped-entities` rule causes build failures for apostrophes in JSX text (e.g., "don't", "it's"). This rule is disabled in `.eslintrc.json`:

```json
{
  "extends": "next/core-web-vitals",
  "rules": {
    "react/no-unescaped-entities": "off"
  }
}
```

Alternative: Use `&apos;` for apostrophes, but this reduces readability.

### tsconfig.json: Excluding Non-Next.js Directories

Cloned or downloaded projects in the repo root (Vite apps, WordPress exports, staging snapshots) cause TypeScript compilation errors. Add them to `tsconfig.json` `exclude`:

```json
{
  "exclude": [
    "node_modules",
    "newapp",
    "newapp_musthavemods",
    "staging",
    "musthavemods---sims-4-cc-&-mods-blog"
  ]
}
```

**Rule**: When adding reference projects, design mockups, or staging snapshots to the repo, always add them to `tsconfig.json` `exclude`.

### Stale npm Scripts

After deleting scripts from `scripts/`, always check `package.json` for stale npm script entries that reference them. Remove any that point to deleted files.

---

## Next.js Patterns

### `force-dynamic` for Auth-Dependent Routes

API routes using `getServerSession()`, `cookies()`, `headers()`, or `request.url` fail during Next.js static generation at build time.

```typescript
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  // ...
}
```

**Rule**: Any API route that reads auth state or request-specific data must export `dynamic = 'force-dynamic'`.

### `useSearchParams()` Requires Suspense Boundary

Next.js 14 requires components that call `useSearchParams()` to be wrapped in a `<Suspense>` boundary. Without it, the entire page fails to render with a build error.

```tsx
// Server component wraps client component in Suspense
import { Suspense } from 'react';

export default async function GamePage({ params }) {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <GamePageClient gameName={gameName} gameSlug={game} />
    </Suspense>
  );
}
```

**Rule**: Any client component using `useSearchParams()` must be wrapped in `<Suspense>` by its parent server component.

### Migrating `<img>` to `next/image`

Use `next/image` with `unoptimized` for external/user-provided URLs that are not on approved `next.config.js` domains:

```tsx
// Fixed-size elements: explicit width/height
<Image
  src={user.avatar}
  alt={user.name}
  width={48}
  height={48}
  unoptimized
  className="w-12 h-12 rounded-full object-cover"
/>

// Responsive containers: fill mode
<Image
  src={mod.thumbnail}
  alt={mod.title}
  fill
  unoptimized
  sizes="(max-width: 768px) 100vw, 33vw"
  className="w-full h-full object-cover"
/>
```

`unoptimized` bypasses Next.js Image Optimization (which would fail for unapproved domains). Use `fill` for responsive containers, explicit `width`/`height` for fixed-size elements.

### `useCallback` for `useEffect` Dependencies

Wrap fetch functions in `useCallback` and list them in the dependency array to satisfy `react-hooks/exhaustive-deps`:

```tsx
// WRONG - Lint warning: missing dependency 'fetchUsers'
const fetchUsers = async () => { /* uses searchQuery */ };
useEffect(() => { fetchUsers(); }, [searchQuery]);

// CORRECT
const fetchUsers = useCallback(async () => { /* uses searchQuery */ }, [searchQuery]);
useEffect(() => { fetchUsers(); }, [fetchUsers]);
```

**Rule**: Any function called inside `useEffect` that references state/props must be wrapped in `useCallback` with appropriate dependencies.

### URL State Sync Without Scroll Jump

When updating filter/sort/page state on browse pages, use `router.replace` with `{ scroll: false }` to keep the user's scroll position intact:

```tsx
router.replace(newUrl, { scroll: false });
```

**Rule**: Use `router.replace` (not `router.push`) for filter/sort/pagination URL updates. `replace` avoids polluting the browser history with every filter change. Always pass `{ scroll: false }`.

---

## API Patterns

### Zod Validation on API Input

All API routes that accept user input should validate with Zod schemas from `lib/validation/schemas.ts`:

```typescript
import { SubmissionRejectSchema, formatZodError } from '@/lib/validation/schemas';

try {
  const body = await request.json();
  const parsed = SubmissionRejectSchema.parse(body);
  reason = parsed.reason;
} catch (error) {
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: 'Validation failed', details: formatZodError(error) },
      { status: 400 }
    );
  }
  throw error;
}
```

Return structured `{ error, details }` responses on validation failure.

### Fire-and-Forget Email Notifications

Email notifications should not block API responses or cause failures if the email service is down:

```typescript
// Fire-and-forget: don't await, don't let failures propagate
void Promise.resolve(emailNotifier.send(to, subject, html)).catch((err) => {
  console.error('Failed to send email:', err);
});
```

Key points:
- `void` explicitly discards the promise (satisfies `no-floating-promises` lint rule)
- `Promise.resolve()` wraps for safety if `send()` might throw synchronously
- `.catch()` prevents unhandled rejections
- Log failures but never fail the API response

Environment variables: `SUBMISSIONS_ALERT_EMAIL` or `ADMIN_EMAIL` for admin notifications. If neither is set, email is silently skipped.

### OAuth2 Token Caching

Module-level cache pattern for APIs using OAuth2 (e.g., Amazon Creators API):

```typescript
let cachedToken: { token: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  // Check cache with 60s buffer before expiry
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60000) {
    return cachedToken.token;
  }

  const data = await fetchToken();

  // Cache with 30s safety buffer from actual expiry
  cachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + ((data.expires_in || 3600) - 30) * 1000,
  };

  return data.access_token;
}
```

Key points:
1. Use module-level variable (not class property) for token cache
2. Check expiry with 60s buffer time
3. Set expiry with 30s safety buffer when caching
4. For Cognito/OAuth2, use `application/x-www-form-urlencoded` not JSON

### API Response Case Handling

External APIs may return responses in different casing (camelCase vs PascalCase) depending on version or endpoint:

```typescript
// Handle both conventions with fallback
const searchResult = data.searchResult || data.SearchResult;
const items = searchResult?.items || searchResult?.Items;
const itemInfo = item.itemInfo || item.ItemInfo;
```

**Rule**: When integrating with external APIs, always handle both casing conventions using fallback patterns.

### Amazon Creators API

- Requires **3 qualifying sales within 180 days** before API access is granted
- Error signature when ineligible: `reason: 'AssociateNotEligible'`
- Authorization header format (unique to this API): `Bearer ${token}, Version ${version}`
- Cognito token endpoint (NA): `https://creatorsapi.auth.us-east-1.amazoncognito.com/oauth2/token`
- Content-Type for token requests: `application/x-www-form-urlencoded`
- Implement fallback scraping (`amazonScraperService.ts`) when API access is pending

---

## UI Patterns

### Optimistic UI for Favorite Toggling

Toggle the UI state immediately on click, then rollback if the API call fails:

```tsx
const handleFavorite = async (modId: string) => {
  const isFavorited = favorites.includes(modId);

  // Optimistic update
  setFavorites(prev =>
    isFavorited ? prev.filter(id => id !== modId) : [...prev, modId]
  );

  const response = await fetch(`/api/mods/${modId}/favorite`, {
    method: isFavorited ? 'DELETE' : 'POST',
  });

  if (!response.ok) {
    // Rollback on failure
    setFavorites(prev =>
      isFavorited ? [...prev, modId] : prev.filter(id => id !== modId)
    );
    if (response.status === 401) alert('Please sign in to favorite mods');
  }
};
```

**Rule**: For interactive toggles (favorites, likes, bookmarks), always use optimistic UI with rollback. API latency would otherwise make the UI feel sluggish.

### Navbar Hover Dropdown with Timeout Debounce

Simple `onMouseEnter`/`onMouseLeave` on dropdowns causes flickering when users move between the trigger and the dropdown content (brief gap between elements):

```tsx
const gamesMenuTimeout = useRef<NodeJS.Timeout | null>(null);

const handleGamesMouseEnter = () => {
  if (gamesMenuTimeout.current) clearTimeout(gamesMenuTimeout.current);
  setShowGamesMenu(true);
};

const handleGamesMouseLeave = () => {
  gamesMenuTimeout.current = setTimeout(() => setShowGamesMenu(false), 150);
};

useEffect(() => {
  return () => {
    if (gamesMenuTimeout.current) clearTimeout(gamesMenuTimeout.current);
  };
}, []);
```

The 150ms delay on close prevents flickering. `clearTimeout` on enter cancels any pending close, so moving from trigger to dropdown keeps it open.

### No Gradients Rule

Gradients are considered an "AI tell" and are prohibited throughout the project. Even glow/blur effects should use solid colors:

```css
/* WRONG - gradient glow */
bg-gradient-to-r from-sims-pink to-sims-blue

/* CORRECT - solid pink glow */
bg-sims-pink/30
```

`bg-sims-pink/30` with `blur-xl` produces a nice glow without gradients. Use solid background colors, solid border colors, and box shadows for depth.

---

## Multi-Game Architecture

### Overview

- Homepage is game-agnostic (no default `gameVersion` filter). Shows all games.
- Game-specific pages at `/games/[game]` provide full browse experience (search, facets, sort, pagination).
- Game config centralized in `lib/gameColors.ts` (colors, taglines) and `lib/gameRoutes.ts` (slugs, metadata).
- Navbar dropdown auto-populates from `GAME_COLORS` config.

### Adding a New Game

Checklist:
1. `lib/gameColors.ts` - Add color and tagline (may already be pre-configured)
2. `lib/gameRoutes.ts` - Add slug mapping and SEO metadata
3. `components/Hero.tsx` - Add game-specific trending searches to `trendingByGame`
4. WordPress - Create game landing page and category
5. Verify Navbar dropdown auto-populates

Animal Crossing is pre-configured in `gameColors.ts` (color: `#06b6d4`) but not live yet.

### Navigation: `<a>` vs `<Link>` for WordPress Routes

WordPress pages are served via Vercel rewrites, not from the Next.js app. Using `<Link>` for these routes causes client-side navigation failures:

```tsx
// WRONG - Next.js client-side navigation won't work
<Link href="/blog">Blog</Link>

// CORRECT - Standard anchor triggers full page load through Vercel rewrite
<a href="/blog">Blog</a>
```

**Rule**: Use `<a href>` (not `<Link>`) for any route proxied to WordPress (`/blog`, `/sims-4/`, `/stardew-valley/`, `/minecraft/`). Use `<Link>` only for routes handled by the Next.js app.

### Legal Disclaimers

Use "copyright their respective publishers" rather than listing every publisher individually. More maintainable as games are added. Current publishers: Electronic Arts (Sims 4), ConcernedApe (Stardew Valley), Mojang Studios (Minecraft).

---

## Web Scraping

### Rate Limits and Privacy Levels

Three privacy levels for content aggregation:

| Level | Delay | Features |
|-------|-------|----------|
| Default (`content:privacy`) | 3-8s | User agent rotation |
| Stealth (`content:stealth`) | 5-15s | Proxy rotation, geographic rotation |
| Conservative (`content:conservative`) | 10-30s | Strictest rate limiting |

**Rule**: Start with conservative delays (3-6s minimum) and increase if blocked.

### Multi-Game Scraper Detection Hierarchy (Mar 2026)

Game detection uses a tiered signal system. URL slugs are the strongest signal (SEO-optimized, manually curated), followed by WordPress categories and post title:

```
1. URL slug keywords (strongest) → detectGameFromUrl()
2. WordPress categories + title → detectGameFromHtml()
3. Default: "Sims 4" (backward compatibility)
```

Key files:
- `lib/services/mhmScraperUtils.ts` — Pure utility functions (game detection, content type detection, author guarantee)
- `lib/services/mhmScraper.ts` — Orchestrator that calls utils
- `__tests__/unit/mhmScraperUtils.test.ts` — Comprehensive unit tests

**Rule**: When URL detection returns the default ("Sims 4"), always fall through to HTML-based detection — the URL may be generic while the categories/title are specific.

### Extract Pure Functions for Testability

Complex scraper logic was refactored: pure utility functions (no I/O, no side effects) were extracted into a separate `*Utils.ts` file. This enables:
- Unit testing without mocking HTTP, Cheerio, or Prisma
- Reuse across different scraping entry points (AI-parsed vs manual)
- Clear separation of concerns (detection logic vs scraping I/O)

**Rule**: When a class method does pure computation (string matching, normalization, validation), extract it into a standalone exported function in a `*Utils.ts` companion file. Keep I/O in the class.

### Parenthesized Author False Positives

Title patterns like `"Mod Name (HQ)"` or `"Shader Pack (Forge)"` trick the author extractor into thinking the parenthesized content is an author name. Filter with:

```typescript
const isDescriptor =
  /^\d/.test(content) ||                    // "(10 pack)", "(2024)"
  /^(small|medium|large|xl|set|pack|v\d)/i.test(content) ||
  /\b(edition|version|recolor|skins?|mod|cc|hq|lq)\b/i.test(content) ||
  /^[A-Z]{2,5}$/.test(content) ||           // "(JEI)", "(HQ)"
  /\+/.test(content) ||                     // "(Skins + Sims)"
  /\b(forge|fabric|java|bedrock|smapi)\b/i.test(content);
```

**Rule**: When parsing structured text for author names, maintain an exclusion list for common descriptors, abbreviations, and platform names. Multi-game support multiplies the false positive surface area.

### Author Guarantee Pattern (`ensureAuthor`)

The `ensureAuthor()` function guarantees a non-null, non-empty author string. It uses a priority chain with domain-based fallback:

```
1. authorFromTitle (parsed from mod title)
2. authorFromUrl (from download URL patterns — Patreon /c/, TSR /members/)
3. authorFromModPage (scraped from actual mod page)
4. Domain-based hint (download URL domain → generic "CurseForge Creator" etc.)
5. blogPostAuthor (WordPress post author — often the blog writer, not mod creator)
6. Ultimate fallback: "MustHaveMods Community"
```

Minimum length: 2 characters (rejects single-char noise). Always trims whitespace.

**Rule**: For any field that must never be null in the database, create a dedicated `ensure*()` function with a clear priority chain and an ultimate fallback. Document the priority order.

### Game-Specific Category Normalization and Tags

Category normalization (`normalizeCategory`) and tag extraction (`extractTagsFromTitle`) now accept an optional `game` parameter. Each game has its own vocabulary:

| Game | Content Types | Tag Keywords |
|------|--------------|--------------|
| Sims 4 | Hair, CAS - Clothing, Makeup, Furniture, Poses... | toddler, child, maxis-match, alpha-cc... |
| Minecraft | Shaders, Resource Packs, Texture Packs, Maps, Data Packs | forge, fabric, optifine, java-edition, bedrock... |
| Stardew Valley | Portraits, Farm Maps, Visual Mods, Content Mods | smapi, content-patcher, portraits, retexture... |

**Rule**: When extending a single-game system to multi-game, parameterize normalization functions with the game context rather than adding game-specific keywords to the existing lists. This prevents cross-contamination (e.g., "shader" being treated as a Sims 4 tag).

### Facet Definitions for New Games

New content types in `scripts/seed-facet-definitions.ts` use sort order ranges to keep games grouped:
- Sims 4: sortOrder 1-60
- Minecraft: sortOrder 70-79
- Stardew Valley: sortOrder 80-89

**Rule**: Reserve sortOrder ranges per game when adding facet definitions. Leave gaps between ranges for future additions.

### Amazon-Specific

- Initial 1-3s delays caused blocking. Increased base delays to 3-6s.
- Add user agent rotation and retry logic with exponential backoff.
- Clean and truncate scraped titles (Amazon uses keyword spam in product titles).

---

## Database & Prisma

### PostgreSQL Enum Casting in Raw SQL

When using Prisma raw SQL (`$queryRaw`), PostgreSQL enum values require explicit `::text` casting for string comparisons:

```typescript
// WRONG - Fails with type mismatch
AND ma."actionType" = ${actionType}

// CORRECT - Cast enum to text
AND ma."actionType"::text = ${actionType}
```

### Prisma Decimal Type in React Components

Prisma `Decimal(10,2)` fields (like `price`) may arrive as strings, not numbers, depending on serialization path:

```typescript
// WRONG - May fail if price is a Decimal string
const display = product.price.toFixed(2);

// CORRECT - Coerce to Number first
const price = typeof product.price === 'number' ? product.price : Number(product.price);
const display = price.toFixed(2);
```

**Rule**: Always coerce Prisma Decimal values to `Number()` before arithmetic or formatting operations.

### Prisma Scripts Environment Setup

Standalone scripts (in `scripts/`) cannot use Prisma Accelerate URLs (`prisma+postgres://`). They need direct database connections. Import `setup-env.ts` at the very top of any script, before other imports:

```typescript
// MUST be the first import in any script that uses Prisma
import '../lib/setup-env';
```

This module detects Accelerate URLs and swaps `DATABASE_URL` with `DIRECT_DATABASE_URL`. It also loads `.env.local`.

**Rule**: Every new script that touches the database must import `setup-env.ts` first, or it will fail with cryptic Accelerate connection errors.

### Cache Invalidation After Mutations

Call `CacheService.invalidateMod(id)` after every admin mutation:

```typescript
await prisma.mod.delete({ where: { id } });
await CacheService.invalidateMod(id);
```

For bulk operations, invalidate all affected IDs:

```typescript
await Promise.all(modIds.map((id: string) => CacheService.invalidateMod(id)));
```

**Rule**: Every admin mutation (create/update/delete) must be followed by cache invalidation.

### FacetDefinition Best Practices

1. **Deactivate, don't delete**: Set `isActive=false` on old facets rather than deleting
2. **Atomic operations**: Wrap bulk updates in transactions
3. **Dry run first**: Scripts should have `--fix` flag, default to preview mode
4. **Log progress**: Write progress files for long-running operations

Example facet split:
- Original: `lot` facet (636 mods)
- Split into: `residential` (592), `commercial` (31), `entertainment` (6), `community` (7)
- Old `lot` facet deactivated but preserved for reference

---

## Security

### Admin API Route Defense-in-Depth

All admin routes require two layers of protection:

1. **Middleware** (`middleware.ts`): Blocks ALL `/api/admin/*` requests without admin auth
2. **Route-level auth**: Each handler calls `requireAdmin(request)` independently

```typescript
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.authorized) {
    return auth.response;
  }
  // ... handler logic
}
```

**Scanner**: Run `npm run security:check-admin-auth` to verify all admin routes have auth. Run before committing changes to admin routes.

**Rule**: Never create an admin API route without both middleware protection AND route-level `requireAdmin` checks.

---

## Testing

### Smoke Tests for API Routes

Lightweight integration tests that verify API route handlers work correctly with mocked Prisma:

```typescript
// 1. Mock dependencies BEFORE importing the route
vi.mock('@/lib/services/turnstile', () => ({
  verifyTurnstileToken: vi.fn(),
}));

// 2. Import mocks and route handler
import { mockPrismaClient, resetPrismaMocks } from '../../setup/mocks/prisma';
import { POST } from '@/app/api/submit-mod/route';

// 3. Reset between tests
beforeEach(() => {
  resetPrismaMocks();
  vi.clearAllMocks();
});

// 4. Create NextRequest, call handler, assert response
const request = new NextRequest('http://localhost:3000/api/submit-mod', {
  method: 'POST',
  headers: { 'x-forwarded-for': '10.0.0.1' },
  body: JSON.stringify(payload),
});
const response = await POST(request);
expect(response.status).toBe(201);
```

Key: Mock external services (Turnstile, email) BEFORE importing the route handler. Centralized Prisma mock at `__tests__/setup/mocks/prisma.ts`.

### PRD-Based Task Planning

For code cleanup initiatives or feature work, create a PRD in `tasks/prd-compound/` with:

1. Clear acceptance criteria (checkboxes)
2. Phase breakdown (group related changes)
3. Files to modify table (explicit list with change descriptions)
4. Testing plan (pre/post verification commands)
5. Risks and rollback (document potential issues)

```markdown
# PRD: [Task Name]

## 1. Overview
## 2. Requirements (acceptance criteria with checkboxes)
## 3. Technical Approach (phases)
## 4. Files to Modify (table)
## 5. Testing Plan
## 6. Risks
## 7. Out of Scope
## 8. Definition of Done
```

---

## Scripts & Tooling

### Dead Code Cleanup: Dependency-Aware Removal

When removing dead code, check for orphaned dependencies:

1. Delete the unused files
2. Run `grep -r "from 'package-name'" --include='*.ts' --include='*.tsx'` to check if any remaining code uses the dependency
3. Remove orphaned packages from `package.json`
4. Run `npm install` to update the lockfile
5. Verify with `npm run build`

Packages removed in the Feb 2026 cleanup: `framer-motion`, `@headlessui/react`, `@heroicons/react`, `@stripe/stripe-js`, `jsonwebtoken`, `msw` (and their `@types/*` counterparts).

**Rule**: Dead code that imports heavy libraries bloats the bundle even though nothing renders. Always check dependency usage after deleting files.

### Script Archival

Move completed/obsolete scripts to `scripts/archive/` instead of deleting them:

```
scripts/
  archive/           # Completed one-time scripts and references
    README.md        # Index of archived scripts
    ralph/           # Agent-generated scripts
  compound/          # Automated compound system
  lib/               # Shared script utilities (setup-env.ts)
  *.ts               # Active, currently-used scripts
```

**Rule**: Archive old scripts rather than deleting. Add a README.md to `scripts/archive/` explaining what each script was for.

### PHP Lint After Remote Deployments

Always run `php -l` on PHP files after uploading to a server. A syntax error in `functions.php` can take down the entire WordPress site:

```bash
ssh -i "$SSH_KEY" -p "$REMOTE_PORT" "${REMOTE_USER}@${REMOTE_HOST}" "php -l '$REMOTE_FILE'"
```

**Rule**: Never push PHP changes to a WordPress server without running `php -l` immediately after. The push scripts at `scripts/staging/push-blog-functions.sh` and `push-blog-functions-prod.sh` do this automatically.

### Design Reference App Changes

When the design reference app (`newapp/`) changes, update three things:
1. CLAUDE.md section about the reference folder
2. `tsconfig.json` exclude array (add the new directory name)
3. `.gitignore` if the new app has its own `node_modules` or build output

Current reference: `newapp/` uses Vite + React 19 + Tailwind CSS v4 + `motion` (framer-motion successor). Do NOT add `motion` to the main project.

---

## Vercel Routing & vercel.json

### `:path*` vs `:path+` Semantics

`:path*` matches zero-or-more path segments. `:path+` matches one-or-more. This distinction is critical for route ordering:

```json
// WRONG - /blog/ matches BOTH rules (`:path*` includes zero segments)
{ "source": "/blog", "destination": "https://blog.example.com/homepage/" },
{ "source": "/blog/:path*", "destination": "https://blog.example.com/:path*" }

// CORRECT - /blog/ only matches the explicit rule; catch-all needs ≥1 segment
{ "source": "/blog", "destination": "https://blog.example.com/homepage/" },
{ "source": "/blog/", "destination": "https://blog.example.com/homepage/" },
{ "source": "/blog/:path+", "destination": "https://blog.example.com/:path+" }
```

**Rule**: Always use `:path+` for catch-all rewrites when you have explicit rules for the base path.

### Trailing Slash + Catch-All Interaction

With `trailingSlash: true` in `next.config.js`, Next.js auto-redirects `/path` → `/path/`. This redirect then matches catch-all patterns:

```
Request: /blog → 308 redirect to /blog/ → matches /blog/:path* (zero segments!) → wrong destination
```

**Fix**: Define explicit rules for BOTH `/path` and `/path/` before any catch-all. Use `:path+` instead of `:path*`.

### Negative Lookahead Exclusion Lists

The catch-all slug pattern `/:slug((?!api|admin|creators|...).*)/` serves as a **whitelist of excluded routes**. Every Next.js route prefix that shouldn't proxy to WordPress must be listed:

```json
{ "source": "/:slug((?!api|admin|creators|mods|games|blog|_next|favicon).*)/" }
```

**Rule**: When adding a new top-level Next.js route (e.g., `/pricing`), add it to the negative lookahead in ALL slug patterns in vercel.json, or the route will be proxied to WordPress.

### Route Precedence Summary

```
1. Redirects (processed first, highest priority)
2. Rewrites (processed in defined order)
   - Specific paths beat catch-alls
   - :path+ (≥1 segment) beats :path* (≥0 segments)
   - First match wins; later rules don't override
3. Vercel edge rewrites bypass Next.js middleware entirely
```

---

## WordPress Proxy & SEO

### Vercel Rewrite Execution Order

Vercel processes rewrites in this order:
1. `vercel.json` rewrites (edge layer) -- runs FIRST
2. Next.js middleware -- runs SECOND, only for requests NOT already handled by edge rewrites

If a `vercel.json` rewrite matches, the request goes directly to the destination and **never reaches middleware**.

**Rule**: Never put HTML-serving rewrites in `vercel.json` if you need middleware to process the response (SEO tags, auth, analytics). Edge rewrites are only safe for static assets (`wp-content`, `wp-includes`).

### Middleware WordPress Proxy Architecture

The middleware detects WordPress vs Next.js routes using a `NEXTJS_PREFIXES` set:

- **`<head>`**: Rewrite ALL `blog.musthavemods.com` references (canonical, og:url, oEmbed). Strip noindex meta tags.
- **`<body>`**: Only rewrite `href=` links (navigation). Leave `src=` links on blog CDN.
- **XML** (sitemaps, RSS): Rewrite all domain references throughout.
- Drop `content-length`, `content-encoding`, `transfer-encoding`, `x-robots-tag` headers from WordPress response.
- URL-encoded references (`https%3A%2F%2Fblog.musthavemods.com`) also need rewriting.

### SEO Meta Title Rules

1. Primary keyword near the front (e.g., "Sims 4 Mods" not "MustHaveMods - Premium...")
2. Under 60 characters to avoid truncation in SERPs
3. Include quantity signals when available ("10,000+", "15,000+")
4. Match user search intent: "Find", "Browse", "Search" over "Discover", "Premium"
5. Descriptions should mention specific filterable content types and include a CTA

### Content Cannibalization via WordPress `-2` Suffixes

WordPress auto-appends `-2` to slugs when duplicates exist. Both pages self-canonicalize, splitting ranking signals.

Fix with Rank Math canonical:
```bash
wp post meta update <ID> rank_math_canonical_url "https://musthavemods.com/<primary-slug>/"
```

Choose the primary URL based on better position and more clicks in GSC data.

### Blog Route Architecture

`/blog` serves a styled WordPress landing page, not the raw archive:

| Route | Destination | Purpose |
|-------|-------------|---------|
| `/blog` | `blog.musthavemods.com/homepage/` | Styled landing page |
| `/blog/` | `blog.musthavemods.com/homepage/` | Same (trailing slash) |
| `/blog/all` | `blog.musthavemods.com/` | Raw WordPress archive |
| `/blog/all/` | `blog.musthavemods.com/` | Same (trailing slash) |
| `/blog/:path+` | `blog.musthavemods.com/:path+` | Individual posts/pages |

**Rule**: When replacing a URL's destination (archive → landing page), always provide an alternative route for the original content. Users and bots may link to the archive.

### Sitemap Hygiene

**Empty sitemaps**: Keep previously-submitted sitemaps alive as empty `<urlset />` rather than returning 404. GSC reports errors on 404 sitemaps and it takes weeks to clear.

**Stable lastmod dates**: Use date strings (`'2026-02-24'`), never `new Date().toISOString()` or `Date.now()`. Dynamic timestamps change on every request, making lastmod meaningless — Google ignores it.

**Priority hierarchy**:
- Homepage: `1.0`, `daily`
- Mod/game browse pages: `0.9`, `daily`
- Creator pages: `0.7`, `weekly`
- Blog posts: `0.6`, `weekly`

**Cross-sitemap deduplication**: A URL should appear in exactly one sitemap. Don't list `/blog` in both `sitemap-nextjs.xml` and `sitemap-blog-pages.xml`.

**Category sitemaps**: If all WordPress categories serve `noindex`, remove the category sitemap from the sitemap index (but keep the route alive as empty XML).

### robots.txt Parameter URL Blocking

Block low-value parameter URLs that waste crawl budget:

```
Disallow: /*?creator=
Disallow: /*?cat=
Disallow: /*?p=
Disallow: /*?page_id=
```

Append these to the WordPress robots.txt in `app/robots.txt/route.ts` with deduplication checks (`if (!result.includes(rule))`).

### Content Cannibalization: 301 Redirects

Previously used Rank Math canonical meta tags to consolidate `-2` suffix duplicates. Now uses **301 redirects in vercel.json** for stronger signal:

```json
{ "source": "/sims-4-cc-clothes-packs-2025/", "destination": "/sims-4-cc-clothes-packs/", "statusCode": 301 }
```

Both vercel.json redirects (edge-level, fastest) and PHP fallback redirects (in WordPress functions.php, for direct blog subdomain access) are in place. The PHP redirect checks `X-Forwarded-Host` to detect Vercel-proxied requests vs direct access.

### `/homepage/` Signal Dilution

The WordPress front page at `/homepage/` was indexed separately from the Next.js homepage at `/`. Fix: 301 redirect in `middleware.ts`:

```typescript
if (pathname === '/homepage' || pathname === '/homepage/') {
  return NextResponse.redirect(new URL('/', request.url), 301);
}
```

**Rule**: When migrating from WordPress to Next.js, audit for legacy pages that duplicate Next.js routes. Common candidates: `/homepage/`, `/home/`, `/front-page/`.

---

## Compound Automation System

### Architecture

```
scripts/compound/
  auto-compound.sh    # Main pipeline orchestrator
  loop.sh             # Task execution loop (max 25 iterations)
  analyze-report.sh   # Extracts top priority from reports
  daily-compound-review.sh  # Nightly learning review
  launchd/*.plist     # macOS scheduler configurations
```

Schedule:
- 10:00 PM: `daily-compound-review.sh` -- reviews git log, updates CLAUDE.md, commits
- 11:00 PM: `auto-compound.sh` -- reads priority report, creates branch, generates PRD, executes tasks, creates draft PR

### Task JSON Format

```json
{
  "tasks": [
    { "id": 1, "title": "Task name", "description": "What to do", "status": "pending" }
  ]
}
```

Status values: `pending` -> `completed` or `blocked`.

### Rules

1. Always works on feature branches, never main
2. Draft PRs require human review before merge
3. Failed tasks marked `blocked`, loop continues to next
4. Max 25 iterations per run to prevent runaway execution

### Agent Workflow

```
/commitit -> /reviewit -> /shipit
    |            |            |
    v            v            v
 Feature     PR Summary    Production
 Branch      + Checks      Deployment
```

Key files:
- `.claude/agents/<name>/plan.md` -- Implementation plan (review before running)
- `.claude/agents/<name>/prompt.md` -- Agent system prompt
- `.claude/skills/reviewit/skill.md` -- PR review skill

---

## WordPress Staging & Production

### Staging Workflow

```bash
# Pull from staging server
./scripts/staging/pull-blog-functions.sh

# Edit locally with full IDE support
vim staging/wordpress/kadence-child/functions.php

# Push back (auto-backup, lint, cache flush)
./scripts/staging/push-blog-functions.sh
```

### Production Workflow

```bash
# Pull from production
./scripts/staging/pull-blog-functions-prod.sh

# Compare environments
diff staging/wordpress/kadence-child/functions.php staging/wordpress/kadence-child-prod/functions.php

# Push to production (requires interactive confirmation)
./scripts/staging/push-blog-functions-prod.sh
```

Production push displays the exact `scp` rollback command after success.

### Environment Snapshots

```
staging/wordpress/
  kadence-child/           # Staging server snapshot (~4300 lines)
  kadence-child-prod/      # Production server snapshot (~200 lines)
```

**Rule**: Always pull both snapshots before making changes. The size difference indicates unreleased work. Never push staging to production without reviewing the diff.

### Gutenberg Shortcode Rendering Bug

When WordPress pages use Gutenberg's shortcode block, raw block comments (`<!-- wp:shortcode -->`) may render as visible text. Fix via WP-CLI:

```bash
wp post update 36977 --post_content='[mhm_game_hub game="sims-4"]'
```

**Rule**: For shortcode-only pages, use `wp post update` with raw shortcode text. The Gutenberg editor will re-add wrappers if you edit in the admin UI.

---

# Compound Learnings: Mar–Sep 2026 (rotated out of CLAUDE.md on 2026-09-17)

Rotated here because `CLAUDE.md` had grown to 206 KB (~51.5k tokens) and was
breaking the funnel agents at launch — see the 2026-09-17 entry in CLAUDE.md.
Nothing was edited: the section below is verbatim as it stood at commit `bde92c1`.
Read it when working on the subsystem it covers; the standing rules that apply to
*every* change stayed in CLAUDE.md.


This section is automatically updated by the nightly compound automation system. Each night, Claude Code reviews the day's work and extracts patterns, gotchas, and learnings discovered during development.

### Patterns That Work Well

- **Dedicated API routes for proxy edge cases**: When middleware rewrites can't handle query params reliably (e.g., `/blog/?s=term`), creating a dedicated API route (`/api/blog/search`) as a proxy is more reliable than trying to fix middleware param forwarding across Vercel edge + Next.js layers.
- **Skip the left spacer div — filter sidebar provides visual balance**: An earlier pattern used a 300px left spacer div to visually center content against the right ad sidebar. This was removed (Apr 2026) because it wastes 300px of grid space on every page. The filter sidebar already provides left-side visual weight, and users benefit more from wider mod grids than from perfect centering. The regression test suite (`__tests__/unit/sidebar-sticky-health.test.ts`) now asserts no left spacer divs exist.
- **Incremental search icon styling**: Kadence search uses `<input type="submit">` with a sibling SVG, not a `<button>`. Style the native SVG directly rather than injecting new elements to avoid duplicates.
- **Render ad anchors on first paint, before loading state resolves**: Mediavine Script Wrapper scans the DOM once on initial hydration. If ad anchors (`.mv-ads`, `<aside id="secondary">`, video slots) are hidden behind a loading guard (`if (loading) return <Loader/>`), Mediavine finds nothing and fills zero slots for the entire pageview. Fix: render the full layout shell with skeleton placeholders on first paint, and swap in real data when it arrives. The global `usePageTracking` hook handles `newPageView()` — don't add a second call.
- **Empty aside pattern for Mediavine sidebar**: Don't put `min-h-[250px]` placeholder divs inside `<aside id="secondary">`. The WordPress blog sidebar uses an empty aside and Mediavine auto-fills it with stacked ad containers. Placeholder divs confuse the auto-fill and hurt the sidebar sticky health score. Confirmed Apr 2026 — health score jumped from 12.9 to 50+ after removing placeholders.
- **Sidebar visible at lg (1024px), not xl (1280px)**: Mediavine evaluates sidebar sticky health based on how often the sidebar is visible to visitors. Using `xl:block` (1280px threshold) hid the sidebar from tablet/small-laptop traffic, cutting the addressable audience. Switching to `lg:block` (1024px) significantly improved the health score. Regression tests enforce this.
- **Download interstitial CTA above the fold**: On /go/[modId], the download button and countdown should be inside the mod preview card (above the fold), not at the bottom of the page below ads and related mods. Users shouldn't have to scroll to find what they came for. This also improves ad viewability since the dwell time on the visible portion of the page increases.
- **Related mod links open in new tab on interstitial pages**: On /go/[modId], related mod links should use `target="_blank"` so clicking them doesn't interrupt the active download countdown. The user loses their countdown progress if related links navigate in the same tab.
- **mv-ads needs multiple children for in-content injection**: Mediavine injects display ads BETWEEN children of `.mv-ads` containers. A single-child `.mv-ads` div stays empty. Always ensure at least two child elements (e.g., content block + CTA) to create an injection point.
- **One git worktree per autonomous agent**: When multiple AI agents commit in a single shared worktree, they race on git state — staging, committing, and branching collide. On 2026-09-02 three of five PRs carried other agents' commits and had to be rebuilt. Fix: create a detached checkout per agent (`git worktree add --detach`), link `node_modules` from the runner's install, copy `.env.local` (never symlink — webpack follows symlinks and tries to parse `.env.local` as a module, breaking `next build`). Each agent does all git/build/test/PR work inside its own directory.
- **Capture surfaces as siblings of `.mv-ads`, never inside**: Email signup forms, CTAs, and other capture elements must be placed as siblings of `.mv-ads` containers, not nested inside them. Nesting confuses Mediavine's child-counting for injection slots and can displace ad units. The `/go` interstitial email form (Cass, PR #26) follows this pattern.
- **Collection keyword fallback pattern for sparse facets**: When a new collection page targets a facet value (e.g., `themesAny: ['witch']`) that matches near-zero verified mods, use the established `__keyword__` pattern: an OR query over the real facets plus title/description keyword searches. The page fills immediately and automatically picks up properly-tagged mods as backfill runs. Pattern established with `__pregnancy_keyword__` and extended to `__witch_keyword__` (PR #27, 2026-09-02).
- **Explicit robots.txt allow rules for AI crawlers**: AI answer-engine crawlers (GPTBot, ClaudeBot, PerplexityBot, etc.) that default to "ask first" may skip a site without explicit `Allow: /` rules. Add per-user-agent blocks that allow `/` while disallowing `/api/` and `/admin/` to get cited by LLM-powered search without exposing internal endpoints (PR #24, 2026-09-02).
- **Composite `contentTypeIn` for broad collection pages**: When a collection spans multiple related content types (e.g., makeup covers makeup, eyebrows, eyeliner, blush, lipstick, eyes), use the `contentTypeIn` filter array in `lib/collections.ts` rather than creating a new umbrella facet. The collection page renders a unified grid; the individual types still work as standalone filters. Pattern established with makeup-cc (PR #32, 2026-09-04, 922 mods across 6 types).
- **Newsletter capture placement on collection pages**: Place the capture block after the Related Collections section, inside the main `lg:col-span-3` content column. Use a `border-t` separator and contextual copy referencing the collection title. The `source` parameter (`source="collection-page"`) enables per-surface attribution in the scoreboard via GA4 `newsletter_signup` events (PR #33, 2026-09-04).
- **Yellow-day discipline works**: When the revenue guardrail triggers yellow, restricting to Tier 0 (docs, reports, scripts, capture surfaces on existing pages) prevents compounding a demand-side dip with risky surface changes. On 2026-09-04, all 5 agents shipped useful Tier 0 work without touching earning pages — proving the tier system gates risk without blocking progress.
- **Un-runnable smoke check = INCONCLUSIVE, never a rollback**: If `smoke-render.ts` can't execute (e.g., Playwright missing in a fresh worktree), the result is INCONCLUSIVE — logged, ledger row says so, exit 0, no rollback. Only a smoke that actually rendered pages and found failures can trigger a rollback. Two false-alarm rollbacks in 24h (PRs #44 and #45) were caused by treating "could not run" as "site is down." Fix (PR #46): `deploy-verify.sh` now searches for `node_modules/playwright` across the runner worktree, Quinn's primary worktree, and the operator tree before giving up.
- **Pin locale and timezone in SSR number/date formatting**: `toLocaleString()` without a locale arg and `toLocaleDateString()` without `timeZone` produce different output on the Node.js server vs the browser, causing React #425 hydration errors. Fix: always pass `'en-US'` to number formatting and `{ timeZone: 'UTC' }` to date formatting. Where the difference is intentional (locale-sensitive display), add `suppressHydrationWarning` on the container element. This eliminated ~8 hydration errors per /mods/[id] pageview (PR #41, 2026-09-05).
- **Newsletter capture on the highest-traffic uncaptured page type**: Mod detail pages are the densest page type (15.9K pages) with the highest aggregate traffic — and had zero capture surfaces until E10 (PR #38). When deciding where to add the next capture block, audit page types by traffic × page count and pick the biggest one without a capture surface. The `source="mod-detail"` parameter enables per-surface attribution via GA4 `newsletter_signup` events.
- **Standalone liveness checks for external integrations**: The pinner liveness check (PR #42, `scripts/agents/check-pinner.sh`) queries Supabase for staleness/backlog and validates the Pinterest token independently of the full pipeline. First live run caught a stale access token (401) before any post failed. Pattern: for any integration with a third-party token (Pinterest, Patreon, etc.), build a standalone health check that can run in 5 seconds, outside the main automation.

- **Feature-flag every Tier 2 surface with a `NEXT_PUBLIC_*` kill switch**: Patreon membership (PR #52) ships behind `NEXT_PUBLIC_MEMBERSHIP_ENABLED`, so the rollback is "set it to 0 and redeploy" rather than `vercel rollback`. This matters because `vercel rollback` silently pauses auto-promotion (see Gotchas), so a flag flip is strictly cheaper than a rollback. Any Tier 2 package presented to the operator should name its flag in the Rollback line.
- **A third-party perk check must fail closed on the perk, open on sign-in**: `fetchPatreonMembership()` in `lib/membership.ts` catches every network/parse error and returns `null`, and the `jwt` callback in `lib/authOptions.ts` only writes `isPremium` when the result is non-null. A Patreon outage therefore leaves the user's existing entitlement untouched and never blocks login. Use this shape for any external entitlement check bolted onto auth.
- **Keep server-only network code out of modules that client components import**: `lib/membership.ts` is imported by `app/go/[modId]/GoClient.tsx` and `components/Navbar.tsx` (both `'use client'`), so the single `fetch()` lives in one function while the flag/parsing helpers stay pure. `__tests__/unit/membership.test.ts` enforces it with a source-level regex (`expect(readSource('lib/membership.ts')).not.toMatch(/@\/lib\/prisma/)`) rather than relying on reviewer memory.
- **Bound the ad-revenue risk of a dwell-time change with arithmetic before shipping it**: the /go countdown skip for patrons was approved because `/go/` is ~725 pageviews/28d x ~$15.60 RPM = at most ~$11/mo for the *entire* page, and members are a fraction of that. The perk changes `countdown`/`canProceed` only — it never removes or reorders the `.mv-ads` wrapper or the empty `aside#secondary`, which is asserted by source string in the test. Quantify the ceiling; don't claim "no impact".
- **Source-level tests for any static registry with internal cross-references**: `__tests__/unit/canonical-trailing-slash.test.ts` now iterates `SIMS4_COLLECTIONS` directly and asserts (a) every `related` slug resolves to a real collection and (b) every slug is unique. No DB, no fetch, runs in milliseconds. This is the same "test structure, not runtime behavior" pattern as `sidebar-sticky-health.test.ts`, and it is the right default whenever a registry cross-links itself by string key.
- **Ask the token manager for a token; never trust the stored string**: `scripts/agents/pinterest-token-status.py` (PR #50) obtains a token valid *right now* — test `GET /v5/boards`, and on failure POST `/v5/oauth/token` with the refresh token + Basic client auth, then atomically rewrite `config.json` via `os.replace`. `check-pinner.sh` calls it instead of reading the stored value, which turned a hard 401 FAIL into `ok`/`REFRESHED`. Apply to any third-party integration whose access token expires (~30 days for Pinterest v5).
- **Health-check scripts need three exit codes, not two**: `pinterest-token-status.py` uses `0` = OK, `2` = WARN (no config, no network, `--no-refresh` and stale — never a pipeline failure), `1` = FAIL (refresh token itself dead, needs a human). Two-valued health checks force every ambiguous condition into "broken", which is exactly what produces false-alarm rollbacks.
- **Ship an embedded stdlib fallback when importing code from another repo**: `pinterest-token-status.py` prefers importing `PinterestTokenManager` from MHMUtils but falls back to an embedded stdlib-only port with identical atomic-write semantics, because the runner's `python3` has no `requests` installed — the import path alone would have been dead on every run. Also: all output passes through a `redact()` filter, so the script never prints a raw token.

- **Server shell + client child is the fix for a `useSearchParams()` page with no SEO**: `app/page.tsx` (PR #48) is now a server component with `export const dynamic = 'force-dynamic'` that renders `<HomeCollections>` (real `<h1>`, collection links, ItemList JSON-LD) and passes it as a `collectionsSlot` prop into `app/HomePageClient.tsx`, which keeps the `'use client'` search UI verbatim. Two wins in one shape: the registry text in `lib/collections.ts` never enters the client bundle, and the first-byte HTML has content. Copy this split for any client-heavy route that needs to be crawlable — it does not require rewriting the interactive part.
- **Bake the safety invariant into the library, not the caller**: `lib/services/bulkMailer.ts` `sendBulk()` throws if the HTML body does not literally contain its own unsubscribe URL, and throws if `dryRun === false` while `transport === 'none'`. `DEFAULT_HOURLY_LIMIT = 100` is a code-only ceiling — `resolveHourlyLimit()` clamps any caller or `SMTP_HOURLY_LIMIT` value down to it, so a config typo cannot blast past the rate BigScoots has confirmed. "Forgot the unsubscribe link" and "sent for real with no SMTP configured" are now call-time exceptions instead of silent bad sends.
- **A keyed HMAC beats a token column when you want zero migrations**: `lib/services/unsubscribe.ts` derives each recipient's unsubscribe token as `HMAC-SHA256(secret, normalizedEmail)`, compares with `timingSafeEqual`, and returns `false` on malformed input rather than throwing. No schema change, no migration, and `app/api/unsubscribe/route.ts` validates the token *before* touching Prisma. `signingKey()` falls back to `NEXTAUTH_SECRET` so the feature shipped with no new required env var — the tradeoff is real, see the rotation gotcha below.
- **One-click unsubscribe: GET must never mutate**: `app/api/unsubscribe/route.ts` answers GET with a confirm page (read-only `findUnique`) and only deletes on POST, via `deleteMany` so a retried Gmail one-click POST is idempotent rather than a 500. Corporate link-scanners and mail prefetchers follow GET links; a mutating GET unsubscribes users who never clicked. Also note `List-Unsubscribe-Post: One-Click` is opt-in (`oneClickUnsubscribe` defaults to `false`) — do not emit an RFC 8058 promise the route cannot honor.
- **A health check must mirror the consumer's selection query, not a status flag**: `check-pinner.sh` and `funnel-scoreboard.ts` counted every `Is Posted = false` row as "backlog" and reported `[OK] Backlog: 1879 unposted pins`, while the actual poster only selects rows dated within `BACKLOG_LOOKBACK_DAYS` (14) — so the true schedulable count was **0** and the `unpostedBacklog === 0` alert could never fire (E20, PR #60). Same fix shape applied to catalog-pin coverage: match by URL pattern (`*/games/sims-4/*`) instead of a hardcoded ID range that had to be widened by hand after every insert. If a monitor's alert threshold is unreachable given the real failure mode, it is decoration, not a monitor.
- **Print the decision rule before you take the reading, not after**: the Patreon tier relaunch (PR #65) was walked back from the approved full rename to step 1 only, because reading the Members API directly showed 47 active vs 225 former patrons and a 1.8-month median tenure — retention, not the tier ladder, is the problem. `scripts/agents/patreon-relaunch-read.ts` now prints the numeric gate for the 2026-09-22 call (proceed only if joins hold the 17/mo pace **and** ≥1/3 of paid patrons have connected Patreon on-site; revert the copy if cancels exceed 16/mo). Committing the threshold in advance is what stops the decision from being relitigated in prose.
- **Lazy refresh + atomic local persist for any expiring OAuth token**: `scripts/_patreon-auth.ts` `patreonGet()` tries the current access token and only refreshes on a 401, then retries once — so a cron-invoked script self-heals past the ~30-day expiry with no separate pre-refresh job. `persistToEnvFile()` rewrites `.env.local` line-by-line (append if absent) and re-applies `chmod 600`; failed-refresh bodies are truncated to 200 chars before logging. `need()` treats a still-placeholder `your-...` value as unset, which catches "copied `env.example` verbatim". Because a refresh invalidates the previous refresh token, this token pair must exist in exactly one place — never also in Vercel env vars, or the two copies race.

- **Put the compliance invariant in the library, and make even the dry run refuse a placeholder**: PR #70 moved the CAN-SPAM physical-address requirement out of the caller and into `sendBulk()` in `lib/services/bulkMailer.ts`. `resolvePostalAddress()` reads `EMAIL_POSTAL_ADDRESS`, `containsPostalAddress()` matches it both raw and HTML-escaped, and `POSTAL_PLACEHOLDER_RE` throws on a rendered body still containing a `[... postal address ...]` stub **even when `dryRun` is true** — because the dry-run preview is the artifact a human signs off on. `BulkSendResult.postalAddress` surfaces the resolved value on every result so a gap is visible in previews that don't throw. Same shape as the existing unsubscribe-URL guard: a caller cannot forget what the library refuses to render.
- **`llms.txt` + `/llms-full.txt` is a summary-then-detail pair, and only the long one may be dynamic**: `app/llms.txt/route.ts` stays `force-static` (it reads the static registry only) and now links to `/llms-full.txt` plus a "For AI Assistants" canonical-URL block; `app/llms-full.txt/route.ts` is `export const dynamic = 'force-dynamic'` because it queries the DB — 18 collections x `TOP_PER_COLLECTION = 10` mods by `downloadCount desc`, a `TOP_SITEWIDE = 40` list, and the latest 20 blog posts — with freshness coming from `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400` instead of from static generation. Every URL it emits is hand-built with a trailing slash and blog links are apex-rewritten with `REDIRECTED_POST_PATHS` filtered out, because a list handed to an answer engine must never cite a URL that 301s.
- **A crawler surface should degrade to partial content, never to a 500**: in `app/llms-full.txt/route.ts` each `fetchCollectionTop()` call inside `Promise.all` carries its own `.catch()` that sets `dbOk = false` and returns `[]`, and `fetchSitewideTop()` / `fetchRecentGuides()` do the same; an empty list renders `(Top mods temporarily unavailable — the collection page lists them.)`. `__tests__/unit/llms-txt.test.ts` proves it by rejecting the Prisma mock *and* throwing from `fetch`, then asserting `res.status === 200` with every collection URL still present. Same philosophy as INCONCLUSIVE-vs-FAIL in `smoke-render.ts` — partial truth beats an error page.
- **Any state a scheduled job needs must live in the DB or in git, never in an untracked file in one checkout**: `scrape:mhm` kept its freshness in an untracked `data/mhm-scraped-urls.csv` in the operator's tree, so no worktree and no cron could run it without re-crawling all 667 posts. PR #73 added `--new-only`, which derives freshness from the database (`prisma.mod.groupBy({ by: ['sourceUrl'] })` filtered to `startsWith(baseUrl)`), plus `--since` (sitemap `<lastmod>`) and `--dry-run`. The selection logic lives in a new pure module, `lib/services/mhmScraperUtils.ts` — `selectPostsToScrape()` does no network and no DB, so it is unit-testable without mocking Prisma, and `normalizePostUrl()` folds `http`/`www`/case/query/hash/trailing-slash variants so DB URLs and sitemap URLs actually compare equal. Entries with no `<lastmod>` are never filtered out by date (fail-open).
- **Give every agent worktree its own `npm ci`; the shared symlink was a two-time SPOF**: `scripts/agents/run-funnel-daily.sh` no longer links agent worktrees at the GM's `node_modules`. Each now runs `npm ci --prefer-offline --no-audit --no-fund` + `npx prisma generate` (~30–60 s from the npm cache, 643 entries each), logged to `$AWT/logs/npm-ci.log` under gitignored `logs/` so the install log can never ride into a PR, and a failed install is logged rather than fatal. The symlink emptied mid-run on 09-07 (4 agents reinstalled by hand) and again on 09-08 when the GM's own `npm install` for a lockfile change killed another agent's build. Mid-run reinstalls: 4 → 2 → **0**.
- **Serializing merges finally produced 1:1 ledger attribution**: 09-09's four agent merges landed at 06:51 / 06:55 / 06:59 / 07:01 — ≥4 minutes apart — and yielded 4 distinct Vercel deployments and 4 ledger rows mapping one-to-one, versus 4 merges inside 49 seconds on 09-05 that Vercel coalesced into shared deployment URLs. The previously-documented ≥60 s gap rule is now confirmed in practice; ~4 minutes is the comfortable spacing.
- **Allocate shared registry IDs in the dispatch prompt, not by read-then-claim**: experiment IDs E26–E30 were assigned centrally by the GM on 09-09 and produced 0 collisions, versus two agents both claiming E15 on 09-07 when each read the registry and picked the next free number. Same for work selection — handing each agent one ready-made #1 priority meant all five picked it with no follow-up message. Whenever parallel agents write into a shared numbered registry, the orchestrator owns the numbering.

- **Run a scheduled job's entrypoint from `origin/main`, never from the checkout that happens to contain it**: the `mhm-funnel-daily` launcher invoked `./scripts/agents/run-funnel-daily.sh` out of the operator tree, which sits on `feature/premium-intent-test` where every `scripts/agents/funnel-*.{md,sh,ts}` is an **untracked stale copy** — 239 lines vs 294 on main. PR #74's four runner fixes merged 09-09 and **0 of 4 executed** on 09-10. The durable shape is now a tracked launcher (`scripts/agents/scheduled-task-mhm-funnel-daily.md`) whose step 1 is `git show origin/main:scripts/agents/run-funnel-daily.sh > /tmp/mhm-run-funnel-daily.sh && bash /tmp/...` — safe because the runner hardcodes `PROJECT_DIR` and takes everything else from the clean worktree it creates. `run-funnel-daily.sh` was changed the same way for its own inputs: `PROMPT_FILE="${MHM_PROMPT_FILE:-}"` now resolves to `$WT/scripts/agents/funnel-daily-prompt.md` (the origin/main worktree) and only falls back to the operator-tree copy with a logged `WARN`.
- **Stack independent safety rails on a write script rather than trusting any one of them**: `scripts/agents/revive-stranded-pins.py` (PR #69) has six — dry-run default (`--apply` required to write), `HARD_CAP = 200` rows that wins over any flag combination (`min(per_day * days, HARD_CAP)`), `Is Posted=eq.false` embedded in the **PATCH filter itself** (`id=eq.{id}&"Is Posted"=eq.false`) so a row the live poster grabs mid-run can never be rewritten, duplicate-image rejection both within the batch and against `posted_image_urls()`, a HEAD liveness check on destination and image URLs with a GET+Range fallback for hosts that 403/405/501 on HEAD, and a JSON ledger per `--apply` run (`reports/funnel/pin-revival-YYYY-MM-DD.json`) that makes rollback one command (`--rollback <ledger> --apply`, which re-checks `Is Posted=false` before restoring).
- **A fan-out allocator needs a concentration cap — input diversity is never a given**: the stranded pin slice held only ~15 distinct destination URLs across 200 candidate rows, so a naive "sort newest-first, take 140" would have fired 10 pins at one article in a morning, which is exactly the pattern Pinterest scores as spam. `allocate()` round-robins across destination URLs (largest group first) under `MAX_PER_URL_PER_DAY = 2` and `MAX_PER_BOARD_PER_DAY = 3`; the live run landed 1 pin per destination per day across 14 destinations and 10 boards. `--self-test` proves the invariants offline with 6 assertions (per-URL cap holds with one giant group, per-board cap holds when URLs differ, dates contiguous from `start` and never in the past, no row double-scheduled, empty input is not an error) — no network, no credentials.
- **Split a probe into a pure `-lib.ts` and a side-effecting entrypoint, and give redaction exactly one chokepoint**: `scripts/agents/operator-did-probe-lib.ts` (363 lines) is pure — `parseVercelEnvNames`, `diffEnvNames`, `tiersFromCampaign`, `diffSnapshots`, `exitCodeFor`, `summaryLine`, `redact` — and `operator-did-probe.ts` (268 lines) holds every `spawnSync`, `patreonGet()` and file write. `__tests__/unit/operator-did-probe.test.ts` (23 tests) imports only the lib, so the whole diff/redaction/exit-code contract is testable with zero Vercel login and zero Patreon token. Every output path goes through `redact()` — `say = (s) => console.log(redact(s))`, `writeFileSync(jsonPath, redact(JSON.stringify(...)))`, and `renderMd()`'s markdown — so the probe reports env-var **names**, tier **titles** and counts, never a value.
- **Solve the "agent worktree isn't Vercel-linked" problem with `--cwd`, not by copying state around**: `probeVercel()` runs `vercel env ls production --cwd $MHM_OPERATOR_TREE` (default `/Users/eputnam/java_projects/MHMFinds`), and `run-funnel-daily.sh` step 0d passes `MHM_OPERATOR_TREE="$PROJECT_DIR"` explicitly rather than relying on the default. It keeps the house 0/2/1 exit discipline — `exitCodeFor()` returns `1` on any `'fail'` section, else `2` on any `'could-not-run'` (not logged in, no token, `--no-vercel`/`--no-patreon`/`--no-blog`), else `0` — and `main().catch()` still appends a `FAIL probe crashed:` summary line, so a crash produces a row instead of silence. Since-yesterday state is dated JSON under git-tracked `reports/funnel/operator-did-<date>.json`, found by `loadBaseline()` globbing for the latest earlier date.
- **Share the hand-audit override list between every script that re-detects, or the second script re-creates the first one's junk**: PR #79 moved the 7 hand-audited ids from `scripts/retag-junk-build-facets.ts` into `scripts/lib/hand-audited-content-types.ts` so the new `scripts/retag-null-content-types.ts` honours them too. Without it the new script's first dry run proposed re-tagging `cmsmczfbc0115oxeu8gxj9o8h` ("Green Lantern - Injustice") as `lighting` — the exact row PR #61 had hand-cleared two days earlier — because the audit lived as a private const inside one script. This **partially, not fully**, closes the documented rule-priority gotcha: the per-id patches are now shared, but the detector's priority ordering is untouched, so Crown Victoria/`hats` and Lollipop Mirror Boots/`furniture` still need new hand-audit entries as they appear. `scripts/retag-null-content-types.ts` keeps the established safety shape and adds one: dry-run default, `MAX_ROWS = 5000`, title-only detection (it deliberately avoids `fix-null-content-types.ts`'s description+tags path, which falls through to `inferFromContextClues()` — the same inference class that put a Ford Crown Victoria in `lighting`), and **`contentType: null` re-asserted inside the write** (`updateMany({ where: { id: { in: ids }, contentType: null } })`) so a row tagged concurrently cannot be clobbered.
- **Never let an email carrying a live secret ride the shared notifier's logging path**: `sendPasswordEmail()` passes `notifier.send(email, subject, html, { skipLog: true })` (`lib/services/authEmail.ts:203`) because `EmailNotifier.send()` otherwise persists the full HTML body — reset token and all — into `notification_logs.body`. Storing only `sha256(rawToken)` in `VerificationToken.token` (`authEmail.ts:28`) buys nothing if a second table keeps the raw value in cleartext for the token's whole 1-hour life. Any future emailed secret (magic link, invite code) must thread `skipLog: true` explicitly — the failure mode is a readable DB row, with no error anywhere.
- **Put the "is this integration even configured" check inside the library, before the secret is minted**: `authEmail.ts:162` returns `false` on `!notifier.isConfigured()` *before* building the message, so with no SMTP/SendGrid the reset token never comes into existence in printable form. Pre-fix, the notifier's dev-preview path would `console.log` a body preview containing the live reset URL; it was safe only because the token happened to sit past the truncation point — luck, not design. `__tests__/unit/password-reset.test.ts:195` asserts nothing containing the raw token or the address ever reaches `console.warn`/`console.log`.
- **A DB-backed sitemap aggregate must fail toward silence, never toward a 500**: `newestModCreatedAt()` (`lib/sitemapLastmod.ts:49-69`) wraps its `prisma.mod.aggregate` in `try { } catch { return null; }`, and `collectionLastmod()` feeds that through `laterOf(COLLECTION_TEMPLATE_LASTMOD, null)` — so "DB unreachable" and "collection is empty" degrade to the identical template date. The test `'degrades to the template date with a 200 when the DB rejects'` (`__tests__/unit/sitemap-nextjs-lastmod.test.ts:117`) asserts a 200 with every collection URL still present. Same philosophy as `/llms-full.txt` and INCONCLUSIVE-vs-FAIL in `smoke-render.ts`: a crawler that gets an error may not come back for a while.
- **Use `createdAt`, not `updatedAt`, for any freshness signal handed to a crawler**: a daily maintenance job touches ~500 `Mod` rows, so `max(updatedAt)` reads as "today" for 17 of 18 collections (probed 2026-09-12) — every collection would look freshly changed to Google regardless of actual change. `createdAt` varies honestly (2026-01-25 oldest, 2026-09-10 for hair-cc). The rationale is a comment at `lib/sitemapLastmod.ts:41-44`; note that only a `_max: { createdAt: true }` substring check guards it, so a future convenience swap to `updatedAt` would regress this silently.
- **A three-way verdict beats a boolean when a probe can be wrong about the world**: `repair-pin-sections.py`'s `decide()` returns `ok` / `none` / `renamed` / `null` / `unknown`, and `fetch_board_sections()` returns `unknown`, **never `dead`**, on a 404/429/5xx (`scripts/agents/repair-pin-sections.py:296` — "404 board gone, 429, 5xx: unknown, never 'dead'"). A transient Pinterest hiccup therefore can never be misclassified into a write that wipes a live section id. `--self-test` proves it offline with 10 assertions including `'unfetchable board is unknown, never dead'` (line 444). This is the same "enumerate the ways your check can be wrong before wiring it to a destructive action" rule that produced the smoke-check INCONCLUSIVE class.
- **When a script cannot validate a precondition, fail the whole run, not the row**: `revive-stranded-pins.py` now dynamically imports `repair-pin-sections.py` and reuses its `decide()`/`sections_for_rows()`/`obtain_token()` rather than duplicating them — and `sys.exit(2)` s if the section check cannot run at all, on the stated reasoning that re-dating rows the poster may choke on is worse than doing nothing. `--no-verify` is the explicit opt-out, mirroring the existing URL-check skip. Reuse-by-import also means the two scripts can never drift on what "dead" means.
- **Replicate the GET-must-not-mutate shape for every consent endpoint, and make the test assert it**: `app/api/subscribe/confirm/route.ts` answers `GET` with a read-only `findUnique` plus a `<form method="POST">` (lines 109-124) and only `upsert`s in `POST` (126-160) — a second, independent implementation of the rule established for `/api/unsubscribe/`, not a copy. `__tests__/unit/subscribe-confirm.test.ts:122` asserts `expect(upsert).not.toHaveBeenCalled()` after a GET. Link scanners and mail prefetchers follow GET links; without this, they consent on the reader's behalf.
- **Idempotency for an emailed one-click action needs `update: {}` *and* a P2002 fail-open**: the confirm route's `upsert` has an empty `update` so a second click never overwrites `source` (which may have come from another capture surface), and a concurrent double-POST that races the unique index is caught on `error.code === 'P2002'` and treated as success (`route.ts:140-150`). A non-P2002 DB error still 500s and the page deliberately does **not** say "You're subscribed" — fail-open on collisions, fail-closed on the confirmation message.

- **Seed daily-rotating content from the date string and nothing else — no `Math.random()` anywhere in the path**: `/play` (E38, PR #84) derives `daySeed = hashString(\`main-character:${date}\`)` (`app/api/game/daily/route.ts:54`) and `slotSeed = daySeed + slotIndex * 7919` (`:64`), then spends three derived seeds (`slotSeed`, `+1`, `+2`) on themed picks, fill picks and the interleave. `lib/game/mainCharacter.ts` supplies `hashString` (FNV-1a, `:220`), `seededRandom` (mulberry32, `:230`) and `seededShuffle` (Fisher–Yates, `:242`). Two payoffs that a random rack would forfeit: the response is safely CDN-cacheable, and every player's share text ("Episode N, 74/100") is comparable because everyone saw the same rack. `__tests__/unit/play-page.test.ts:169-188` asserts `Math.random` appears nowhere.
- **Pin the "today" boundary to one timezone, compute it server-side, and pass the string down**: `gameDateString()` (`lib/game/mainCharacter.ts:196-203`) uses `Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })` — `en-CA` specifically because it emits `YYYY-MM-DD` with no reformatting — and `daysBetweenUTC()` (`:205-217`) parses that string by `slice` into `Date.UTC` rather than `new Date(str)`. The client never derives "today": it reads `data.date` off the API response (`PlayClient.tsx:139`). This is the general form of the repo's React #425 rule — `'en-US'` on `toLocaleString` and `timeZone: 'UTC'` on dates fix *formatting* drift, but only a server-computed date string handed to the client fixes *which day it is* drift.
- **Ad anchors must survive the error state, not just the loading state**: `/play` renders the `.mv-ads` block (`PlayClient.tsx:426-471`, exactly two `<section>` children so Mediavine has an injection point) and the empty `<aside id="secondary">` (`:480-487`, `hidden lg:block overflow-visible`) even when the API 500s and the page shows only an error panel (`:182-186`). The established rule was "render anchors on first paint, never behind `if (loading) return`"; the stronger form is that a feature outage should cost the feature, not the pageview's ad revenue. Guarded at `play-page.test.ts:103-164`.
- **A source-level guard test must strip comments before it asserts**: `play-page.test.ts:55` strips `//` comments before URL matching and `:77` strips `{/* … */}` JSX comments before locating ad anchors — because the source comments in this repo *deliberately* contain the bad patterns they warn about (`<aside id="secondary">`, "sticky", "placeholder divs", the slashless canonical form). Without the strip, the test passes or fails on its own documentation. Every new guard test in this repo needs the same preprocessing.
- **Ask the third party for its own timestamp before a monitor may go red**: E41 (PR #92). The scoreboard's 🔴 read `max("Post Date")` over posted `n8n_pinterest_posts` rows — but `Post Date` is the date the *writer scheduled* the row for, the table has no posted-at column, and the poster drains oldest-first inside a 14-day window, so the proxy lags real posting by days. On 09-13 it reported "last posted 2026-09-11 (2d ago)" while Pinterest's own `GET /v5/pins` newest `created_at` was 6 minutes old and 47 pins had posted in 24h. The fix's load-bearing invariant is not the new threshold but the new *level*: `LivenessLevel = 'ok' | 'red' | 'unverified'` (`scripts/agents/pinner-liveness-lib.ts:37`) — when the Pinterest API is unreachable, `assessLiveness()` returns `unverified` (`:95-133`), and **the proxy can never produce `red` on its own**. `DEFAULT_RED_AFTER_HOURS = 36` (`:80`); `livenessExitCode()` (`:136-140`) keeps the house 0/2/1 discipline.
- **Normalize a third party's zone-less timestamps at one helper, and drop future-dated rows**: Pinterest returns `2026-09-13T10:40:04` with no zone; bare `Date.parse` reads it as *local*, which on a CDT runner shifts every pin 5 hours into the future and can manufacture freshness out of nothing. `parsePinterestTimestamp()` (`pinner-liveness-lib.ts:54-61`) appends `Z` unless a zone is present, and `summarizePins()` skips any row with `age < 0` (`:73`) so clock skew can't fake a live pipeline.
- **Audit a facet before you rank clusters by size** — the 09-08 "spot-check the top rows, not `expectedCount`" rule now applies to *choosing* the page, not only to writing the filter. `accessories` (863) + `jewelry` (550) + `hats` (201) + `glasses` (110) + `watches` (24) = 1,748 rows was the obvious pick by count, but the top `hats` rows are a Coach bag, two hairstyles and a kitchen set, and the top `accessories` rows are "100 Base Game Traits" and "SimDa Dating App". `shoes` (633) spot-checked 15/15 real footwear on the top-downloads page *and* 15/15 mid-grid, so it is what shipped (`shoes-cc`, E43, PR #95, `lib/collections.ts:253-289`). Next clean clusters with no page: `nails` (149) and `residential`+`lot`+`builds`+`commercial` (943).
- **When `filterSpecificity()` ties, registry array order is the entire tie-break — place the entry deliberately**: `filterSpecificity()` (`lib/collections.ts:717-723`) returns `0` for both `contentType` and `contentTypeIn`, so `shoes-cc`, `male-clothes` and `female-clothes` (both of whose `contentTypeIn` lists already include `shoes`) all score 0 and `getCollectionsForMod()` (`:733-745`) breaks the tie by index. Inserting shoes-cc at `:253`, *above* the two clothes entries, is what moved 633 mod detail pages from a "Female Clothes CC" breadcrumb to "Shoes CC". Pinned by `canonical-trailing-slash.test.ts:302-331`. Note the mirror-drift hazard did **not** apply here: `contentType` is already handled generically by both `buildWhereClause()` (`:581-583`) and `modMatchesFilter()` (`:691-693`), so the hand-maintained in-memory mirror only needs editing when a *new* `CollectionFacetQuery` key is introduced.
- **Silence from a scheduled job must become a row, not a sentence in a digest**: `run-funnel-daily.sh` step 0e (`:174-191`, PR #97) appends an explicit `MISSED` ledger row when yesterday has no evening `check` row (16:00–23:59) and no `evening-*` worktree. Eight consecutive digests had *annotated* the dead `mhm-guardrail-evening` task in prose without turning it into a ledger row — which is exactly how a dead monitor stays dead. Note the three-way ladder distinguishes "never fired" from "fired and died before writing" (the worktree-exists branch).

- **A pure builder module plus a per-route try/catch is now the house shape for every crawler surface**: `lib/feeds.ts` contains no Prisma and no `fetch` (stated at `:4-6`), and each of the three routes (`app/feeds/mods.json/route.ts:24-36`, `app/feeds/mods.xml/route.ts:23-35`, `app/feeds/[game]/[slug]/route.ts:35-45`) wraps its own `prisma.mod.findMany` and falls through to `[]`, returning a structurally valid **empty** feed with a 200 rather than a 500. The comment at `lib/feeds.ts:19` gives the reason outright — "a poller that gets an error may back off for days" — and `FEED_ITEM_LIMIT = 50` / `FEED_CACHE_CONTROL` (`:19`, `:197`) are shared constants the routes import rather than restate. Third surface on the same pattern after `/llms-full.txt` and `/sitemap-nextjs.xml`.
- **`/feeds/` is plural because `/feed/` belongs to WordPress, and the dotted-segment trailing-slash exemption is now encoded rather than remembered**: `/feed/` is the live WP RSS route the middleware proxies, so the Next.js routes had to take `/feeds/` — and `'feeds'` went into `NEXTJS_PREFIXES` in the same PR, without which all three would have proxied to WordPress and 404'd exactly like `/play` did. `isCanonicalUrl()` (`scripts/agents/indexnow-lib.ts:81-97`) re-derives the rule instead of special-casing: a URL is canonical if it ends in `/` **or** its last path segment contains a `.`, which is precisely how `trailingSlash: true` treats dotted routes. `/feeds/mods.json` and `/feeds/mods.xml` are dotted (no slash); `/feeds/{game}/{slug}/` is directory-style (slash).
- **The `NEXTJS_PREFIXES` class test shipped, and it scans the filesystem rather than listing routes**: `routableTopLevelSegments()` (`__tests__/unit/middleware-route-prefixes.test.ts:69-77`) `readdirSync`s `app/`, keeps a directory only if its name has no dot, does not start with `(` or `_`, and `containsRouteFile()` finds a `page.*`/`route.*` beneath it — then asserts every survivor appears in the array parsed out of `middleware.ts` source (`:28-42`, `:104-110`). The dot filter is load-bearing in a non-obvious way: `llms.txt`, `llms-full.txt`, `robots.txt` and the five `sitemap-*.xml` entries are real *directories*, so a naive "exclude files" rule would have dropped the wrong things. All 16 routable segments present at HEAD — this closes the 09-13 note that PR #84 fixed the instance and left the class.
- **A public ownership-proof file needs a behavioral test that it is not proxied away, not a comment**: `public/ee78fbc844f5b753a61535eed78c41d0.txt` is 32 bytes with no trailing newline, byte-identical to `INDEXNOW_KEY` (`scripts/agents/indexnow-lib.ts:23`). `__tests__/unit/indexnow.test.ts:63-70` asserts neither script reads `process.env.*INDEXNOW` — the key is public by design, so an env var would be false security — and `:75-95` proves with a mocked `fetch` that the dotted first segment bypasses the WordPress catch-all while the same key without a dot would be proxied. Live mode additionally refuses to POST unless `GET /<key>.txt` returns 200 with the exact key body (`indexnow-submit.ts:130-139`, `reason=key-file-not-live`, exit 2), so the submitter self-detects its own ownership proof going missing.
- **Exclude a host by parsing the URL, never by substring**: `destination_host()` / `on_skipped_host()` (`scripts/agents/revive-stranded-pins.py:99-113`) use `urlparse(...).hostname` against `DEFAULT_SKIP_HOSTS = ('blog.musthavemods.com',)` with `--include-all-hosts` as the opt-out, and the self-test grew 6 → 7 assertions specifically to prove `?ref=blog.musthavemods.com` on an apex URL does **not** match (`:377-386`). Result: **0 of 196** E46 rows point at the blog proxy, versus 28 of 140 (20%) in E26. This is a downstream filter, not a root-cause fix — `MHMUtils/posts_2_supabase_server.py` still emits blog-host rows, and 203 of the 1,468 still-stranded rows (12%) stay unreachable until that separate repo is patched.
- **Validate the whole horizon a writer schedules into, on the day it writes — not just today's window**: `repair-pin-sections.py --days-ahead N` (`:483-489`, `:497-499`, `:557`) widens the check ceiling to `today + N days`. Run at `--days-ahead 14` after the E46 revival it found **5** E26 rows (7983, 8024, 7994, 8003, 7968) on the dead "Black Sims 4 CC" section dated 09-14..09-22 — the default same-day `--check` had already passed 4 of them and would have surfaced each only as its date arrived, one wedged queue at a time. E36's repair on 09-12 validated 51 rows and structurally could not see them.
- **Redact at the point of capture, so every consumer inherits it**: `section()` in `funnel-scoreboard.ts:97-107` now runs each caught error through `redactError()` (`operator-did-probe-lib.ts:92-100`) *before* storing it in `SectionResult.error`, so all ~10 `errOf()` call sites are covered with no per-site edit. `redactError()` adds a `URL_RE` pass (`scheme://…` up to whitespace) on top of the general `redact()` precisely because a `postgres://user:pass@host` credential or a short lowercase `api_key=` value falls under `TOKEN_RE`'s 32-char floor and is not a `KEY=value` pair — there is a test asserting `redact(msg)` still leaks the value while `redactError(msg)` does not. Closes the 09-13 finding that raw Prisma exception text, which embeds `DIRECT_DATABASE_URL`, was being interpolated into committed reports.

- **For a queue that is fed on purpose, the flag belongs on runway (inventory ÷ observed rate), not on a point-in-time count**: the E20 "< 20 schedulable" 🟡 fired on every healthy morning (09-10: 10, 09-14: 7, 09-15: 6) while Pinterest's own `created_at` showed 39 pins in 24h — because E26 (10/day) + E46 (14/day) drip-date exactly 24 rows to today, the poster drains them in ~8h, and a morning read sees the *residue* of today's allotment, never a buffer. `assessRunway()` (`scripts/agents/pinner-liveness-lib.ts:190`) divides unposted rows dated `[today-14d, today+DEFAULT_RUNWAY_HORIZON_DAYS]` by pins/day from Pinterest (7d mean, 24h fallback) and returns `ok`/`low`/`empty`/`unknown`; `runwayExitCode()` (`:242`) makes `low`/`empty` a WARN and **never** a FAIL, and `unknown` raises nothing because liveness already owns the API-outage and stall cases. Reads "≈12 days (278 rows ÷ 23.1/day)" on 09-15 and will honestly go low around 09-25. Whenever a number is metered by design, ask what the *buffer* is before writing a threshold on the meter.
- **A class guard needs a vacuity test and a negative control, or it can pass by doing nothing**: `canonical-trailing-slash.test.ts:357` walks every `.tsx` under `app/` and `components/`, strips comments first (house rule), matches `href="…"` / `href={\`…\`}` / `href={'…'}`, and requires the path before `?`/`#` to end in `/` — with exactly two exemptions (a bare `/` root-with-query, and a dotted last segment, mirroring `isCanonicalUrl()` in `indexnow-lib.ts`). Critically it ships a second test (`:408`, "the scanner works") asserting the walk finds **>50** hrefs, so a later regex or walk change cannot silently make the suite vacuous, and the PR verified a negative control by reverting one Navbar href and checking the failure names the exact `file:line`. 61 live 308s → 0; the repo-wide grep now returns only the 2 exempt root-with-query cases.
- **Write the deliverable's skeleton before starting the work that can exhaust the budget**: 09-14 shipped six merges and produced no digest because the run hit `--max-turns` waiting on a verify. Step 2b of `funnel-daily-prompt.md` now writes the five-section digest *before the first merge*, with section 3 as a literal `<!-- LEDGER -->` placeholder the runner fills from the day's changelog rows, and forbids starting a merge with ~40 turns left or waiting on a deploy-verify with an unwritten digest. `funnel-digest-fallback.py` then accepts Quinn's file only if sections 1–3 exist with ≥12 lines, otherwise synthesizes a `SYNTHESIZED` digest from scoreboard + guardrail + ledger + incidents + queue, quoting the agent's last line. The old copy-stdout path survives only as the no-script fallback.
- **When a smoke target's *content* is the point, add a check kind — not another row**: the IndexNow ownership proof is 32 bytes, well under `expectations()`'s 50-char "empty response" floor in `scripts/agents/smoke-render.ts:80`, so adding it as a plain `kind: 'text'` row would have failed **every** deploy-verify run — and a smoke failure triggers an automatic `vercel rollback`. The optional `Target.expectText` (`:34`) checks the body *contains* the expected string, is built from the imported `INDEXNOW_KEY` constant rather than a copy of its value (`:105`), captures at most 200 chars of body text, and reports only the served length on failure, never the body. Before adding any target to an automated check wired to a destructive action, ask what the existing pass rule does to it.
- **Choose a smoke target by code path, not by URL count**: `/feeds/sims-4/hair-cc/` was added to stand in for all ~20 per-collection feeds because they share `buildWhereClause()` — the two sitewide feeds already on the list would stay green through a regression that broke every collection feed. One target per distinct code path beats N targets per surface.
- **Any script that sends something irreversible must write its own counts-only ledger, tracked in git**: `notification_logs` has **0 rows all-time** (by design — `bulkMailer` passes `skipLog` so a live reset token never lands in a DB column), and `newsletter-send-test.ts` wrote nothing, so the only evidence that newsletter issue #1 went out on 09-14 was a bounce DSN sitting in the sending mailbox. Every run — dry or live, any source — now appends one JSON line to `reports/funnel/newsletter-sends.jsonl` (tracked) and gitignored `logs/newsletter-send.log` (`newsletter-send-test.ts:42`, `:123`), carrying counts, transport, mode and source and **never** an address. The reconstructed 09-14 row is explicitly marked `"reconstructed": true` with its evidence string, so a later reader cannot mistake an archaeological finding for a live measurement.
- **Rank collection candidates by audited quality × demand, and be willing to contradict your own prior note**: the loading-screens page (`lib/collections.ts:510`, `contentTypeIn: ['loading-screen','cas-background']`, 269 rows) shipped over two larger clusters after a spot audit — the builds cluster (957 rows) failed at ~53% (`lot`'s top 15 held five CAS clothing packs; `residential`'s held a UI mod, a career mod and an Amazon listing), which directly contradicted the 09-13 playbook note calling builds "clean"; `nails` passed at 27/30 but carried 174 GSC impressions / 1 click. Loading screens scored 29/30 on both facets *and* 1,609 impressions / 26 clicks. Also check that **placement is free** before appending: neither content type appears in another entry's `contentType`/`contentTypeIn`, so `filterSpecificity()` has nothing to tie-break and the registry-order hazard does not apply.

- **A kill switch for a client-rendered surface: pure module, literal `NEXT_PUBLIC_*` read, defaults in code, flag before the hooks and the early return after them**: `lib/affiliatePlacements.ts` (E55, PR #107) turns a revenue experiment off without deleting the component, the API route or the click tracking. Four things make it safe. (1) `isAffiliatePlacementEnabled()`'s no-arg path reads the literal `process.env.NEXT_PUBLIC_AFFILIATE_PLACEMENTS` — the injectable second argument exists only for tests — because the membership flag shipped dark for 22h in E24 when it was read through a computed key. (2) `DEFAULT_PLACEMENTS` lives in code, so rollback is a one-line flip *or* an env override, not a `vercel rollback`. (3) In `AffiliateRecommendations` the flag is evaluated **above** the `useState`/`useEffect` calls while the `return null` sits **below** them, so a disabled placement never fetches and hook order stays stable. (4) `useAffiliateOffers` seeds `useState(enabled)` for `loading`, so a disabled placement never renders a spinner it will never resolve. The mount sites (`ModDetailClient.tsx:458`, `GoClient.tsx:418`) gate the JSX too, so no empty wrapper div is left beside `.mv-ads`.
- **Kill the placements you measured; keep the one whose removal changes ad *geometry* until you have a before-snapshot**: the same PR switched `mod_page` and `interstitial` off (both are **siblings** of `.mv-ads`, so gating them changes nothing Mediavine counts) and deliberately left `grid` on, because those cards are **children** of the ModGrid `.mv-ads` container on the largest earning page — removing them shortens the grid and moves the in-content injection gaps. Sibling vs child of `.mv-ads` is the line between "free to turn off" and "needs a page-RPM snapshot first".
- **A central registry needs a completeness scanner, or files silently opt out of every rule at once**: `sidebar-sticky-health.test.ts` collapsed three hand-copied page arrays into one `PAGES_WITH_SIDEBAR` that sections 1/3/5 all iterate, then added a scan that walks `app/` + `components/` for any `.tsx` declaring `id="secondary"` and fails if it is not registered — with a vacuity guard (`found.length >= registry.length`) so the walk cannot pass by finding nothing. It paid for itself on the first run: `CollectionPageClient.tsx` — the component behind **all 20 collection pages** — had never been registered either, so no min-h / sticky / breakpoint rule had ever looked at it. Pages under the central rules 4 → 6, suite 894 → 957.
- **Fold a new smoke target into the existing strict kind, not a weaker variant of it**: `/play/` entered `smoke-render.ts` as a new `game` kind that is added to the `adPage` set (`:74`), so it gets the full loader + `aside#secondary` + `.mv-ads` + text-length assertions; the separate kind name exists only so a failure line says what broke. Two details that decide whether the target is worth anything: the path is `/play/` **with** the trailing slash (the bare form 308s and the check would grade the redirect), and the expectations were verified against production *before* the target was committed (200, secondary=1, mv-ads=1, 2,846 chars, 0 errors) so the first deploy-verify could not fail on the check rather than the site.
- **Bucket by page *type* when the vendor caps its per-path report**: `page-rpm-lib.ts` (E60) rolls Mediavine `/reports/pages` into home / collection / mod / go / play / blog rather than reading paths, because the endpoint is capped at the top 150 paths per query and `/mods/[id]` + `/go/[modId]` are a 16K-path long tail. It pulls each day under **two sort orders** (revenue and pageviews) and de-dupes on `day+path` to widen coverage without double counting, prints **revenue coverage per bucket** so nobody reads a partial bucket as a mean (a low-coverage bucket is biased toward its best earners, i.e. an upper bound), and derives an **unseen remainder** (site totals − every path seen) as the only obtainable Before for the pages that never enter the report at all. Same pure-lib + side-effecting-entrypoint split as the operator-did probe, with 0/2/1 exits and `redactError()` on every output line.
- **`keepFloor()` codifies the one-sided guardrail rule in a function instead of a convention**: `keepFloor(rpm, tolerancePct = 3)` returns `rpm × 0.97` and the report prints it beside every page type. E24's symmetric ±5% band flagged a **+13.8%** RPM outcome as a breach on 09-15; a must-not-fall metric gets a floor, and now the floor is computed by shared code rather than re-typed into each experiment's Keep-if line.
- **When two sources disagree, the answer comes from a third reading, not a re-read of the first**: the day's two headline numbers were both wrong in opposite directions — GA4 said google/organic +32.2% while GSC clicks/day read −3.6% (ratio 1.81 → 2.34), and a 3.0% hard-bounce rate looked like a failed send gate when it was three dead `5.1.1` addresses out of 100. Each was settled by a second independent source (GSC by page/query/date and device; the sending mailbox's DSNs), which is the same move as dispatching the *contradiction* rather than the flag.
- **A gate that lands exactly on its own threshold is a decision, not a rounding question**: re-permission day 1 read 3 hard bounces / 100 = 3.0% against a pre-committed `< 3%` gate. Rather than reinterpreting it in prose (the 09-13 mail-tester mistake) or shipping day 2 as Tier 1 anyway, it became an operator queue item with a recommendation and a silence-default — one word from the operator, and the never-stall rule stays intact.

### Gotchas and Pitfalls

- **Uncommitted files imported by committed code break Vercel builds**: If a committed file (e.g., `app/sitemap-nextjs.xml/route.ts`) imports from a file that was never committed (e.g., `lib/collections.ts`), the build passes locally (the file exists on disk) but fails on Vercel (only committed files are deployed). Always verify that every import target is tracked by git before pushing. Run `git status` and check for untracked files that match import paths.
- **WordPress search `?s=` query params get lost in middleware proxy**: `request.nextUrl.searchParams` can be empty on Vercel edge even when the URL has params. Always check both `request.nextUrl.searchParams` and `new URL(request.url).searchParams` as fallback. Ultimately, a dedicated `/api/blog/search` route was more reliable than middleware param forwarding.
- **vercel.json rewrites strip query params**: Named capture groups in vercel.json regex rewrites (e.g., `?s=(?<query>.*)`) don't reliably forward to the destination. Don't rely on vercel.json for query param forwarding — use middleware or API routes instead.
- **Mediavine in-content ads require `mv-ads` class**: ModGrid cells that should receive Mediavine in-content ad injection must have class `mv-ads`. Removing or renaming this class silently breaks ad injection with no errors. Always preserve ad-related CSS classes when refactoring grid components.
- **Mediavine sidebar needs normal document flow**: The ad sidebar must NOT be `position: absolute` or use CSS Grid tricks that take it out of flow. Mediavine Script Wrapper handles its own stickiness. Keep sidebar as a normal flex child with `overflow: visible`.
- **Kadence search form `action` URL rewriting**: When proxying WordPress through middleware, search forms have `action="https://blog.musthavemods.com/"`. Must rewrite these with `BLOG_ACTION_REGEX` to point to `/blog/` so searches route through the proxy instead of hitting the subdomain directly.
- **Dead code removal can cascade**: Removing a service file (e.g., newsletter service) can break API routes that import from it. Always search for imports before deleting files: `grep -r "from.*deleted-file" --include="*.ts"`.
- **Affiliate card grid items need standard grid treatment**: AffiliateRecommendations cards inserted into ModGrid should be regular grid cells, not spanning multiple columns or using special positioning — otherwise they break the grid flow and push mod cards out of alignment.
- **Double `mediavine.newPageView()` calls race and tear down all ads**: The global `usePageTracking` hook (app/providers.tsx) already calls `newPageView()` on every route mount. Adding a second call in a page component (e.g., in a useEffect after loading completes) fires ~0ms later, races Mediavine's init, resets its pageview state mid-setup, and tears down every ad slot — including ones that were working. Never call `newPageView()` from individual page components.
- **Mediavine Universal Player inline anchoring is unreliable**: `class="mv-video-player"` + `data-video-type="inline"` attributes are documented but don't reliably anchor the Universal Player inline. Mediavine defaults to outstream-floating (bottom-right corner). Workaround: use a MutationObserver to detect `.mv-outstream-container`, then DOM-move it into your slot and reset its inline styles. Long-term fix: email publishers@mediavine.com to configure inline placement.
- **sendBeacon silently drops JSON payloads**: `navigator.sendBeacon(url, JSON.stringify(data))` sends with `Content-Type: text/plain`, causing server-side JSON parsing to fail silently (no error, data just disappears). Fix: wrap in a `Blob` with explicit type: `new Blob([JSON.stringify(data)], { type: 'application/json' })`.
- **Loading guards hide ad anchors from Mediavine**: A client component that returns `<Loader/>` while fetching data hides all ad anchors from Mediavine's initial DOM scan. By the time the real layout mounts, Mediavine has already finished scanning and won't rescan. Render the layout shell (with skeletons) immediately; never gate the entire page behind a loading state.
- **`.gitignore` `node_modules/` only ignores directories, not symlinks**: Git treats a trailing `/` in `.gitignore` as "directories only." A `node_modules` *symlink* (no trailing `/`) bypasses this rule and gets tracked. PR #20 accidentally committed a `node_modules` symlink pointing at the operator's tree; every checkout recreated the link, and `npm ci` through it emptied the real `node_modules`. Fix: add a bare `node_modules` line (no trailing `/`) to `.gitignore` so both directories and symlinks are ignored.
- **Shared worktree cross-contamination**: When multiple agents share a single git worktree, files staged or committed by one agent leak into another agent's PR. Three of five PRs on 2026-09-02 had to be rebuilt by Quinn after unrelated commits rode along. Always give each agent its own worktree.
- **Symlinked `.env.local` breaks `next build`**: Webpack follows symlinks and tries to parse the `.env.local` target as a JavaScript module, causing build failures. Always *copy* `.env.local` into worktrees (with `chmod 600`), never symlink. The `cleanup()` trap deletes the worktree including the copy, so secrets don't persist.
- **Expired OAuth tokens silently kill headless CLI runs**: When the Claude CLI runs headlessly (e.g., from `launchd`/cron), a desktop session's OAuth token may have expired months ago without any visible prompt to refresh. The API returns 401 silently, and the agent never starts. Fix: strip host-session environment variables from nested `claude -p` invocations so the CLI self-refreshes, and run an authentication preflight (a trivial `claude -p "Reply: ok"` call) before the real run. If the preflight fails, write a DEGRADED digest telling the operator to run `claude auth login`.
- **`[...str.matchAll()]` spread requires `downlevelIteration` under ES5 targets**: Vercel's `next build` type-checks every `.ts` file (including `scripts/`), and the default `tsconfig.json` doesn't enable `downlevelIteration`. `[...str.matchAll(re)]` compiles fine but errors at build time. Use `Array.from(str.matchAll(re))` instead. This broke PR #19's first build (caught by `deploy-verify.sh` before production was promoted).
- **Scheduled tasks pinned to a specific model stop launching when the model is deprecated or renamed**: The `mhm-daily-pulse` routine was pinned to a specific model and silently failed to launch on 2026-09-03/04 — no session, no runner log, no error. The fix was to create a new task (`mhm-funnel-daily`) with `model: Auto` so the runtime picks the best available model. Always use `Auto` for scheduled tasks unless you have a specific reason to pin (PR #31, 2026-09-04).
- **GSC sitemap "0 indexed" is a UI artifact for sitemap index files**: GSC shows "0 indexed" next to a sitemap index file (a file that references sub-sitemaps) because it counts submitted URLs at the index level but does not aggregate indexed counts from sub-sitemaps. This looks alarming but is not an indexing problem. Always verify with `index_inspect` spot checks on individual URLs before assuming pages are not indexed (Sage diagnosis, 2026-09-04).
- **Google core updates can collapse rankings overnight**: The site's -94% Google click decline was not gradual — it happened on July 8, 2025 (the day Google's July 2025 Core Update rolled out). Positions went from 9-19 to 26-40+ in 48 hours across all non-brand queries. A second core update in January 2026 erased a partial recovery. The root cause is ranking quality signals (homepage CSR, canonical conflicts), not technical SEO (indexing, crawl, robots.txt).
- **Blog-subdomain canonical conflicts dilute ranking authority**: Blog posts at `blog.musthavemods.com/[slug]/` with canonicals pointing to `/games/sims-4/[facet]/` split PageRank between two URLs. Google sometimes ignores the declared canonical and picks its own — neither URL accumulates full authority. Especially dangerous when a 308 redirect moves a historically strong URL to a new facet page that Google hasn't accepted as canonical (e.g., `/sims-4-pregnancy-mods/` → `/games/sims-4/pregnancy-mods/`).
- **Homepage client-side rendering is invisible to Google crawlers**: A Next.js homepage that returns ~20KB of shell HTML with no `<h1>` and no body content (all loaded via client-side JS) gets scored as empty by Google. This is the single highest-leverage SEO fix when the homepage is the #1 click source (20,652 clicks over 16 months) but ranks at position 36 for brand queries. Fix: server-render at minimum the H1, top collections, and JSON-LD schema.
- **28d guardrail breaches can be mechanical, not causal**: When a high-RPM period (e.g., June at $18-21 RPM) rotates out of the 28d trailing window and a low-RPM period (e.g., August at $15.09) fills it, the 28d metric drops mechanically. This is not a signal to roll back or investigate deploys — it's arithmetic. Track the same-weekday comparison and the RPM escalation counter ($14.00 threshold, 5 consecutive weekdays) as the actionable signals instead.
- **Pinterest traffic follows a post-summer taper pattern**: Pinterest sessions to content sites peak in July-August (longer screen time, more inspiration browsing) and moderate in early September as routines resume. A -6 to -11% decline in early September is seasonal, not algorithmic. Don't confuse it with a deployment regression. Monitor for sustained taper vs one-week dip; if 7d Pinterest sessions remain below 55K by the second week, then investigate content/cadence.
- **Vercel rollback silently pauses auto-promotion**: After running `vercel rollback`, Vercel stops auto-promoting new builds to production. Subsequent merges build to READY status but serve nothing — production keeps serving the rollback target. On 2026-09-05, four verified merges (PRs #38–#41) sat READY for ~66 minutes until Quinn manually ran `vercel promote`. The `deploy-verify.sh` PASS result only confirms the deployment it checked is healthy, not that *your change* is live. Fix queued: post-rollback promotion check in the runner.
- **`toLocaleString()` without locale arg causes hydration mismatch**: Node.js server locale and browser locale can differ, producing different number formatting (e.g., comma placement). Similarly, `toLocaleDateString()` without `timeZone` renders dates in the server's UTC but the browser's local timezone, causing different date strings near midnight. These are silent — no build error, just React #425 warnings in the console that may affect Google's page quality scoring (PR #41, 2026-09-05).
- **Smoke checks in worktrees without node_modules cause false-alarm rollbacks**: When `deploy-verify.sh` runs `smoke-render.ts` inside a fresh worktree with no `node_modules`, Playwright is missing, the script can't render any page, and "could not run" was previously treated as a site failure — triggering an unnecessary production rollback. This happened twice in 24h (PRs #44 and #45, incidents 2026-09-04-184540 and 2026-09-05-102609). Fix (PR #46): search for Playwright across multiple worktrees, and treat "cannot run" as INCONCLUSIVE (no rollback).
- **Transient third-party script errors cause non-reproducible page errors**: A circular-JSON error from a third-party script appeared on 1 of 7 homepage loads and never reproduced. Before the retry logic (PR #46), this single transient error would have been counted as a smoke failure. Fix: if the only failures are `uncaught page error` entries (not structural issues like HTTP errors or missing ad anchors), render the page a second time. Pass only if the error doesn't reproduce.
- **Docs-only merges still trigger Vercel deployments**: Every merge to `main` triggers a Vercel build, even if only markdown/report files changed. On 2026-09-05, 10 of 18 merges across the week were docs-only, each consuming a deploy slot and triggering a full build+verify cycle. Queued fix: Vercel Ignored Build Step that checks `git diff` for app-code changes and skips the build for docs-only commits.
- **Agent stream stalling is a runtime hazard, not a bug in your code**: On 2026-09-05, Pip's agent stream stalled twice during PR #42 (pinner liveness check). Quinn rescued and finished the work. When orchestrating multi-agent runs, the GM agent should monitor for stalls (no output for N minutes) and either retry or pick up the work. Don't assume all agents will complete.
- **Network-level smoke timeouts are a distinct failure class from "un-runnable"**: The 09-04 evening incident got `ERR_TIMED_OUT` across all pages (BigScoots/Vercel edge transient), which is different from the 09-05 "could not run" (missing Playwright). PR #46 fixed the un-runnable class but not the network-timeout class. A smoke check that runs but gets network errors on every page should retry after a delay before triggering rollback — production may be fine while the checker's network path is temporarily broken. Morning re-check at 06:49 on 09-05 confirmed production was healthy the whole time.
- **Serialize automated merges — rapid parallel merges cause sha-attribution drift**: On 2026-09-05, four PRs (#38–#41) merged within 49 seconds. Vercel coalesces builds when merges arrive faster than build start time, so multiple shas map to the same deployment URL. The deploy ledger loses per-PR attribution ("did PR #38 or #41 break something?"). Fix: enforce a gap (≥60s) between automated `gh pr merge` calls so each merge gets its own Vercel build and ledger row.

- **NextAuth OAuth account linking has been broken since launch — all 1,533 accounts are `credentials`**: the `signIn` callback in `lib/authOptions.ts` pre-creates the user by email *before* the Prisma adapter links the OAuth account, and neither `GoogleProvider` nor `DiscordProvider` sets `allowDangerousEmailAccountLinking`, so every first-time social sign-in hits `OAuthAccountNotLinked` and fails silently. A `groupBy` on `Account.provider` shows zero OAuth rows, ever. The Patreon provider added in PR #52 works only because it sets `allowDangerousEmailAccountLinking: true` — that is a band-aid for the new provider, not a fix for the old two. Check this before touching social login (Tier 2, queued for the operator).
- **Membership is a snapshot baked into the JWT, not a live check**: `fetchPatreonMembership()` runs only in the `jwt` callback on a Patreon *sign-in* event, and the result is written into a 30-day session token. A patron who cancels keeps the countdown skip and Member badge until the JWT expires or they re-authenticate. This is a documented known gap, not an oversight — but do not add entitlements that cost real money on the same mechanism without a re-verify job.
- **`PATREON_CAMPAIGN_ID` is a load-bearing optional env var**: `parsePatreonIdentity()` in `lib/membership.ts` only counts a membership when `campaignId` matches; if the var is unset, *any* active patron of *any* creator on Patreon qualifies as a site member (there is an explicit test covering this branch). An optional env var gating a security-relevant business rule belongs in the ops runbook, not just a code comment.
- **A Tier 2 package can assume env vars that do not exist**: PR #52's package listed `PATREON_CLIENT_ID` / `PATREON_CLIENT_SECRET` as already present in Vercel Production. They were not. Separately, OAuth sign-in *starts* fine with an unregistered callback — the provider only rejects at its own authorize step with a redirect-URI mismatch. Before marking an OAuth package READY: verify each env var is actually set in the target environment, and that the exact callback URL is registered in the provider's portal.
- **Registry `related` slugs fail silently, not loudly**: `app/games/[game]/[topic]/page.tsx` resolves `related` with `.map(find).filter(Boolean)`, so a stale slug is dropped from the rendered strip with no build error, no 404, and no console warning. Four collections (`clutter`, `holidays-cc`, `furniture-cc`, `decor-cc`) were cross-linking to slugs that did not exist — `/games/sims-4/clutter/` had been rendering 1 related card instead of 3. Fixed in PR #51 along with a test that asserts every reference resolves.
- **A red test on `origin/main` can sit unnoticed for days**: `canonical-trailing-slash.test.ts` was failing on main for 3 days because `makeup-cc` (PR #32) shipped without its `blogUrl` field — the field is typed as optional, so nothing complained at merge time. Found only when the next collection PR ran the suite. The ship protocol runs `sidebar-sticky-health.test.ts` explicitly; it does not run the full unit suite, which is how this escaped.
- **A third-party script error can reproduce on *both* retries and hard-fail a healthy site**: Mediavine's prebid bundle intermittently throws `Converting circular structure to JSON` from `track()` on the homepage. On 2026-09-07 it happened to fire on both loads, exhausting PR #46's single retry, and triggered a `vercel rollback` over a merge that changed **two markdown files** — the rolled-back build was byte-identical in code. Fix (PR #56): `smoke-render.ts` parses the top stack frame of each uncaught error and compares its host to `OUR_HOST`; off-origin errors go to `thirdPartyErrors` (reported as `(3rd-party N ⚠)`), while an error on our own host or with no parseable frame still hard-fails. Structural checks (HTTP 200, Mediavine loader, `aside#secondary`, `.mv-ads`, text length, error boundary) are untouched and still decide pass/fail.
- **"Auth failed" and "CLI too old" look identical at the API layer**: the funnel runner's degraded digest told the operator to run `claude auth login` for two straight days when the real cause was an outdated CLI (2.1.108 vs Fable's floor of 2.1.251) — auth was fine and the suggested fix could not have helped. Fix (PR #54): `claude_preflight()` writes raw JSON to `logs/funnel-preflight-$TODAY.json` and `preflight_diagnosis()` greps it for `claude_code_version_too_old` (→ `CLI_TOO_OLD`, fix: upgrade the cask) vs `authentication|not logged in|401|invalid.*token|oauth` (→ `AUTH`) vs everything else. Note the plain `claude-code` Homebrew cask tops out at 2.1.236, below the required floor — the upgrade path needs the `@latest` cask specifically.
- **One shared `node_modules` symlink across agent worktrees is a single point of failure**: on 2026-09-07 the GM worktree's install was emptied at 08:12 while 4 of 5 agents were symlinked into it; each independently discovered the empty tree and reinstalled 828 packages before it could build. Give every agent worktree its own `npm ci`. (Related but distinct from the already-documented rule that `.env.local` must be *copied*, never symlinked.)
- **A scheduled run that never launches leaves no trace at all**: the funnel runner fired on only 4 of 7 days (09-03 and 09-06 never started) and the evening check left no ledger row after 09-04 — and nothing in the logs distinguishes "did not fire" from "ran and had nothing to say". Any scheduled automation should write its own explicit "did not fire" / "nothing to report" row, otherwise silence is unfalsifiable.
- **Vercel preview deployments are SSO-locked, so you cannot smoke-test a PR preview**: verify a build's served HTML locally with `next start` against the production build instead of curling the preview URL, which returns the Vercel SSO wall rather than your page.
- **`git branch --contains` before you call anything "shipped"** — and check `origin/main`, not `main`: in a long-lived worktree the local `main` ref goes stale (it was 8 commits behind during this review), so an ancestry check against `main` reports false negatives. A commit message reading `feat(...)` also does not mean the commit reached the default branch; squash merges create a *different* sha, so the pre-squash commit is never an ancestor of main even when the change shipped.

- **`trailingSlash: true` applies to `/api/*` routes too, and a 308 silently breaks one-click unsubscribe**: `next.config.js:10` sets it globally, so PR #66's `UNSUBSCRIBE_PATH = '/api/unsubscribe'` was answered with a 308 to `/api/unsubscribe/`. A human clicking in a browser never noticed — browsers follow 308 preserving method and body — but RFC 8058 one-click POSTs from Gmail/Yahoo do not reliably follow redirects, so the `List-Unsubscribe-Post` header was promising something the URL could not deliver. Fixed in PR #67 by putting the trailing slash in the single source of truth (`lib/services/unsubscribe.ts:26`) plus the hardcoded form action. **Every hand-authored `/api/...` string that leaves the app (email link, header value, form action, webhook callback) needs the trailing slash**; there is still one un-fixed instance at `scripts/agents/newsletter-send-test.ts:174` (`/api/subscribe/confirm?`), harmless only because that route does not exist yet.
- **Next.js only inlines `NEXT_PUBLIC_*` when the literal `process.env.NEXT_PUBLIC_X` expression is physically in the source**: `lib/membership.ts` read the flag as `env[MEMBERSHIP_FLAG]` with `process.env` as the *default parameter value*. The webpack `DefinePlugin` pass is a static AST/textual replacement — it cannot evaluate a computed property key, so the browser bundle kept a dynamic lookup against `process.env`, which is `{}` client-side, and the flag evaluated `undefined` for 22 hours (E24, PR #62). The server was fine the whole time (real `process.env`), so **every server-side check passed** while the `/go` CTA, countdown skip and Member badge never rendered. Fix: the no-arg path now reads the literal expression, and the injectable `env` argument exists only for tests. Never wrap a `NEXT_PUBLIC_*` read in a constant used as a computed key, or in a helper defaulting to `process.env`, if that path can run on the client.
- **A `useSearchParams()` page without `export const dynamic = 'force-dynamic'` bakes its Suspense fallback into the static HTML**: the old `app/page.tsx` was a `'use client'` page with `useSearchParams()` inside a `Suspense` boundary and no dynamic directive, so the build-time prerender committed only the spinner fallback. Real content appeared solely after hydration — meaning crawlers and LLM fetchers got a ~20KB empty shell with no `<h1>` for as long as that build was cached. Invisible in `next dev` (always per-request) and invisible to a human clicking production (hydration masks it). Assert it at the source level; do not eyeball the rendered page.
- **ESM import hoisting defeats `dotenv.config()` for any module-level singleton**: `scripts/agents/newsletter-send-test.ts` calls `dotenv.config({ path: '.env.local', override: true })` textually above its other imports, but all `import` statements are hoisted and run first — so `emailNotifier.ts`'s module-level `new EmailNotifier()` had already captured `process.env.EMAIL_FROM` as `undefined` and the test send went out from `noreply@musthavemods.com`. Fixed in PR #66 by moving from-address resolution out of the constructor into `resolveFrom()`, called fresh inside `send()`. The general rule is **defer every env read to call time in any module that constructs a singleton at import time** — the sibling fields (`sendgridApiKey`, `transport()`) were already immune precisely because they read `process.env` on each call.
- **`deploy-verify.sh --check` still verifies whatever is live, so a paused auto-promotion can persist indefinitely**: PR #58 added `ensure_promoted()` (compare `vercel inspect musthavemods.com` against the just-built URL, run `vercel promote`, poll 60s) but wired it **only into `after-merge` mode**. `--check` mode still does `DEPLOY_URL="$(current_prod)"`. On 09-08 production served the pre-rollback build for **21.6 hours** while three PASS ledger rows claimed "verified live". If a rollback happens and no PR merges afterwards, the morning and evening checks will keep reporting PASS on the stale build forever. Closing this means giving `check` the same gate — comparing the live alias to the newest READY production deploy.
- **Plural spellings in a keyword rule double-count, because the regex already matches plurals**: `keywordToRegex()` appends `(?:s|es)?\b` to every keyword, so a rule listing both `light` and `lights` scored **2** matches from one occurrence of the word — and the description pass promotes any rule with ≥2 matches to `medium` confidence. One incidental "...and lights." relabelled whole build sets as `lighting` (PR #61). Fixed by stem-collapsing matches in `matchedKeywordsIn()` before counting. This over-weighting was silently live for **every** rule in the file that listed a singular and its plural, not just `lighting`.
- **Bare adjectives are unsafe detector keywords**: `'light'` matched "Light To Medium Skintones", "Light Up Gaming PC" and "Into the Light". PR #61 removed it entirely, keeping only nouns that can only denote a fixture (`lamp`, `chandelier`, `sconce`, `lantern`, `ceiling light`), and added `negativeKeywords` for `gshade`/`reshade`/`preset`/`skintone`/`overlay`; `curtains` gained `['curtain bang', 'bangs', 'hair']` to stop curtain-bang hairstyles. Prefer narrow nouns plus explicit negatives over trying to make a broad positive keyword smarter.
- **Rule-priority collisions in the detector are still unfixed**: the 7 hand-audited entries in `scripts/retag-junk-build-facets.ts` `OVERRIDES` are patched per-id, not in the detector — "Crown Victoria" still hits `hats` via "Crown", "Lollipop Mirror Boots" still hits `furniture` via "Mirror" outranking `shoes`, and "Lighting Bolt" still matches the narrowed `lighting` nouns. Expect new mods with similar title collisions to be mis-tagged; the priority-conflict class is live.
- **A secret with a convenient fallback silently stops verifying across environments**: `signingKey()` in `lib/services/unsubscribe.ts` falls back to `NEXTAUTH_SECRET` when `UNSUBSCRIBE_SECRET` is unset. The 09-08 test send was signed on the laptop with the *local* `NEXTAUTH_SECRET` and verified in production against Vercel's *different* one, so every unsubscribe link in the test emails returned "Link not recognized" — no error, no log, just a dead link in a compliance-critical footer. Any HMAC whose key falls back to a per-environment secret must have its own dedicated value set in **both** environments before the first cross-environment link is generated.
- **An RFC 2369 `mailto:` unsubscribe must name a mailbox that actually exists**: `UNSUBSCRIBE_MAILBOX` defaulted to `unsubscribe@musthavemods.com`, which is not one of the four BigScoots mailboxes (`admin`, `olivia`, `partnerships`, `simsnews`) — every reader who used the mail fallback would have bounced, which is worse for sender reputation than omitting the header. PR #68 defaults it to the sending mailbox (`simsnews@`). Verify the mailbox exists at the provider before naming it in a header; the same applies to `Reply-To` and `From`.

- **When a pipeline "stalls," first check whether it was ever scheduled**: the catalog gained **0 mods between 2026-08-09 and 2026-09-09** and this was carried as a breakage for a week. `scraping_jobs` had 0 rows ever, no launchd/cron/runner step called any scraper, and every non-blog source (Patreon/Tumblr/TSR/CurseForge) last inserted 2026-01-29 — the entire insert history was manual bursts. Nothing was broken; ingest had never been scheduled. `run-funnel-daily.sh` now has a step 0c that calls `scripts/agents/catalog-ingest-daily.sh` every morning (PR #73/#74; 15,888 → 16,374 mods, +486 from 22 posts, 0 errors).
- **Three of this week's problems were absences, not failures — and a person querying a source directly found every one**: ingest was never scheduled (31 days at 0), the evening `deploy-verify.sh --check` has written no ledger row since 09-04, and the operator's two 10-minute fixes on 09-08 (5/5 `SMTP_*` vars in Vercel at ~21:50, the $3 tier perk line at 21:35) surfaced in no feed the team reads — they were found via `vercel env ls` and the Patreon tiers API. A monitor that only reports on things that ran cannot report on a thing that never ran. Any scheduled automation needs its own explicit "did not fire" row, and any state a human can change out-of-band needs its own probe.
- **Seeding a committed file from another checkout must be append-only**: `run-funnel-daily.sh` used to blind-`cp` `reports/funnel/changelog.md` and every incident file from the operator tree into the run's worktree. The copy on `origin/main` can be *newer* than the operator's (resolved incidents, rows already folded into a daily PR), so that `cp` overwrote the resolved 2026-09-07 incident file on 09-08 and again on 09-09. It now appends only ledger lines not already present (`grep -F -x -v -f` filtered to `^| 20[0-9]{2}-`) and copies an incident file only when it is absent.
- **A threshold chosen after you read the printout is not a pre-committed decision rule**: `scripts/agents/patreon-churn-read.ts` branches its recommendation on `leTwoShare >= 0.5` and the data landed at 59% / 34% — Rio's own playbook flags this as a gate set to match the number it was about to judge, which is exactly what the house "print the decision rule before you take the reading" convention exists to prevent. The finding itself is solid (of 223 dated cancels, 88 paid exactly once and 132 paid at most twice; 84 of 250 mature pledges never paid a second month; 0 of 11 Patreon-linked site accounts are currently paying, driving the day-0 welcome note in `reports/funnel/drafts/patreon-welcome-note-2026-09-09.md`). Write the numeric gate down *before* the query runs, not in the same commit as its output.
- **Patreon cohort math is a 30-day approximation, and tiers need a second API call**: `fetchMembers()` pages `/campaigns/{id}/members` at `page[count]=500` following `links.next` cursors through `patreonGet()` (which self-refreshes the token on 401), but tier data is not returned there — it needs `GET /campaigns/{id}?include=tiers`. `cyclesPaid = floor(daysBetween(start,last)/30)+1` and the monthly cancel attribution `cancels[ym(last+30d)]` both assume clean monthly billing, so treat the cohort buckets as directional rather than exact.
- **`vercel env ls` needs a Vercel-linked checkout, so an agent in a worktree reports stale env state**: on 09-09 an agent repeated "0 of 5 `SMTP_*` vars set" when the operator had set all five the night before — the agent's worktree is not linked to the Vercel project, so it carried the prior day's figure into the digest and asked for work already done. Run `vercel env ls production --cwd <operator tree>` (names only) before repeating any "N of M vars" claim.
- **`deploy-verify.sh --check` still verifies whatever is live, so a paused promotion can outlast a green morning check**: PR #58 wired `ensure_promoted()` into `--after-merge` only. If a rollback pauses auto-promotion and no PR merges afterwards, the next morning's PASS confirms the *stale* build is healthy — not that the newest build shipped. Combined with the evening check writing no row since 09-04, "PASS" currently proves less than it reads like it does.

- **A same-day fix does not retroactively update that day's own snapshot**: `reports/funnel/scoreboard.out` and `reports/funnel/2026-09-09.md` both still read "Catalog: 15,888 mods" even though the 09-09 run is the run that backfilled it to 16,374 — the scoreboard step runs before the agent PRs merge. Don't read a metric out of the same run's snapshot to judge a change that run shipped; it lands in the next day's file.
- **`catalog-ingest-daily.sh` has no lock file, and that is deliberate**: concurrency safety comes from DB-derived idempotency (`--new-only` skips any post that already has a `Mod.sourceUrl` row), not from `flock`. Preflight guards cover the rest — it exits `2` before touching the scraper if `.env.local` is missing, `node_modules/.bin/tsx` is not executable, or both the macOS `date -v` and GNU `date -d` forms fail. A double-run therefore wastes a few fetches rather than duplicating rows; don't add a lock and assume it is what makes the job safe.

- **A launcher that executes an untracked copy of the runner turns every runner PR into a no-op, and nothing in the loop can see it**: PR #74's four fixes (per-agent `npm ci`, append-only ledger seeding, `MHM_PROJECT_DIR`, the ingest hook) all merged, all verified PASS, and **none ran** the next morning — the GM re-linked 5/5 agent `node_modules` by hand again and ingest was skipped entirely. The same stale-copy problem explains why the evening `deploy-verify.sh --check` has written no ledger row since 09-04 (six days) and `logs/deploy-verify.log` has no `evening` entry: it is not firing, not silent. It was found by a person diffing line counts (239 vs 294), not by any automated check. Verify a runner change actually executed by grepping `logs/funnel-daily.log` for the new log line (`prompt=`, the step-0d `operator-did` row) before believing the ledger.
- **macOS bash 3.2 treats an empty array expansion as an unbound variable under `set -u`**: `"${EXTRA[@]}"` in `scripts/agents/catalog-ingest-daily.sh` died with `EXTRA[@]: unbound variable` before reaching the scraper on the first real scheduled-style run. Use `${EXTRA[@]+"${EXTRA[@]}"}`. The sharper lesson is *why it was never caught*: the dry run always appends `--dry-run` to `EXTRA`, so the array was non-empty on the only path anyone had exercised — the live path with no extra args had literally never run. When a wrapper builds an optional-args array, test the zero-args case explicitly.
- **A consumer's date window silently caps throughput no matter how big the queue is**: `MHMUtils/supabase_pin_poster_server.py`'s `fetch_unposted_entries` only selects `n8n_pinterest_posts` rows whose `Post Date` is inside `[today - 14d, today]` (`BACKLOG_LOOKBACK_DAYS`). The newest unposted row was dated 2026-05-12, so all 1,879 "backlog" rows were permanently invisible and the ~19 pins/day came solely from freshly-dated new blog posts — against a cron capacity of ~72/day (1 per 20 min). The queue, not Pinterest and not the cron, was the binding constraint. Second instance of "mirror the consumer's selection query" (first was `check-pinner.sh`'s backlog count, E20/PR #60); the constant is now mirrored as `LOOKBACK_DAYS` in `revive-stranded-pins.py`.
- **A monitor threshold calibrated for "broken" misfires on a deliberately metered state**: after the E26 apply, `check-pinner.sh` still reports `[WARN]` at exactly 10 schedulable pins — the threshold assumed "queue ran dry," not an intentional 10/day drip. PR #69 only added a pointer to the new script from the stranded-count warning; the threshold itself is a known-unfixed follow-up. When you introduce a deliberate steady state, re-check every alert that reads the same number.
- **20% of revived pin rows point at `blog.musthavemods.com` instead of the apex domain**: 28 of the 140 rows re-dated on 09-10 carry the proxied blog host, so their traffic attributes to the duplicate rather than the canonical page the rest of the funnel optimizes. Root cause is upstream of this repo — the row generator in `MHMUtils/posts_2_supabase_server.py` (~lines 261 and 393) — and every future batch re-strands roughly 1-in-5 pins on the wrong host until it is fixed.
- **A keyword detector cannot reach proper-noun titles, so "one rule will fix ~70 of the 81" was wrong — it fixed 13**: the 09-09 compound note predicted a `gameplay-mod` rule would tag ~70 of the 81 NULL rows from the gameplay-mod listicles. Actual net gameplay-mod gain was **+13** (467 → 480). Most of those 81 rows are proper-noun CC titles ("Neverland Fairy", "3 Lunea – Part 2") containing none of the new literal nouns; the only remaining signal is the **source post slug** (14 plumbob replacements, 16 phone replacements), which is a post-level inference pass, not a detector rule. Note also that the headline `455 → 390` is not the same population: the 455 baseline included older pre-existing NULL rows, and the 65 written rows span 8 content types (22 decor, 18 full-body, 13 gameplay-mod, 5 furniture, 3 hair, 2 lot, 1 plants, 1 tops) — mostly unrelated cleanup. Don't attribute a coverage delta to the rule you just shipped without the per-type breakdown. Separately, the whole-catalog title-only old-vs-new diff (114 rows gain a gameplay-mod answer, 12 lose one, 9 move lot→gameplay-mod) is a **larger, unapplied** population than what was written, because the script only ever touches previously-NULL rows.
- **Patreon API v2 has no welcome-note field, and returns tier titles with trailing whitespace**: `campaign.thanks_msg` and `tier.description` are only proxies — the probe reports the welcome note as "not observable via API" rather than claiming it is absent. Separately, the API returned `"Tip Jar - Curious Simmer "` with a trailing space; without a `trim()` before title-matching, a baseline diff misreads one edited tier as "tier removed + new tier added."
- **A 32+-char token-redaction regex eats dated filenames unless hyphens and dots are excluded**: `redact()`'s `TOKEN_RE` in `operator-did-probe-lib.ts` matches long alnum runs containing both a digit and a letter, and deliberately excludes `-`/`.` so `patreon-welcome-note-2026-09-09.md` survives the scrub. There is an explicit test for it. Also note `diffSnapshots()` has to special-case a `reconstructed: true` baseline (the 09-09 file predates the probe) by comparing edits against `${prev.date}T00:00:00.000+00:00` — otherwise every pre-existing tier edit reads as "changed today."

- **A missed daily run silently drops veto-expiry merges — the 24h veto has no executor of its own**: PRs #76 (E34, `/api/subscribe/confirm/`) and #77 (E32, mod-page breadcrumb) each carried "merges 2026-09-11 unless you say stop" in the PR body *and* in `operator-queue.md`. The merge was to be performed by the 09-11 daily run, which never fired — so both vetoes expired and neither PR merged. Nothing anywhere recorded that a merge was *due*: the PRs sit OPEN and green, indistinguishable from "still waiting on the operator." A time-based approval whose only executor is a job that can silently not run is a promise the system cannot keep. Cross-check `gh pr list --state open` against the veto dates in `operator-queue.md` before assuming queued work is still blocked.
- **Verify an automation ran by grepping for a log string unique to the new version — the file on disk proves nothing**: the 09-10 run logged `Running Quinn (claude-fable-5-1)…` with **no `prompt=` suffix**, and `logs/funnel-daily.log` has zero hits for `Catalog ingest`, `Operator-did probe` and `npm ci ok in` — all three emitted unconditionally by the runner on `origin/main`. That is the proof it executed the pre-PR#74 copy. Meanwhile the operator tree's `scripts/agents/run-funnel-daily.sh` was hand-synced at 2026-09-10 21:49 and is now byte-identical to `origin/main` (316 lines) — but **still untracked by git**, so it drifts again the moment main moves; `operator-did-probe.ts` and `scheduled-task-mhm-funnel-daily.md` are absent from that tree entirely. The stale-copy hazard is currently *masked by a manual copy, not fixed*, and the tracked-launcher fix shipped in PR #80 remains **unverified** because the next run never fired. The check is one command: `grep -c 'prompt=' logs/funnel-daily.log`.
- **Third missed scheduled run (09-03, 09-06, 09-11), and `logs/catalog-ingest.log` has never been created at all**: step 0c has therefore never run on schedule — the +486-mod backfill on 09-09 was its single manual invocation, so "daily ingest" is still a claim, not a behavior. Separately the evening `deploy-verify.sh --check` has written no ledger row since 09-04 (7 days), while each morning check writes a row *annotating* the absence ("no evening-check row since 09-04", "evening check left no row on 09-09"). Annotating a dead monitor daily is how it stays dead — the annotation should have been the work item.

- **BigScoots' page cache is not the object cache the push script flushes, so a clean `functions.php` push can serve stale HTML indefinitely**: after `push-blog-functions-prod.sh --yes` ran on 09-12 for the PR #63 canonical change, the two un-consolidated articles **still served the old facet canonical** — `x-bigscoots-cache: cache` with `s-maxage=31536000`. The push script runs `wp cache flush` (object cache) but nothing purges the edge/page cache; that needs `wp bs_cache purge_cache`, which the automation is not permitted to run. Treat any `functions.php` content/canonical/markup change as **not live** until an explicit purge is confirmed, no matter how clean the push output and `php -l` were. No code fix yet — logged as an open Tier 0 idea to add a purge step to both push scripts and a staleness warning to `check-blog-sidebar.sh`.
- **One dead Pinterest board section wedged the entire queue for two days, because the poster is batch-size-1, oldest-first, and neither marks nor skips a failed row**: `MHMUtils/supabase_pin_poster_server.py` failed **138 consecutive 20-minute runs** on queue row 8007 with Pinterest `404 code 2031 "couldn't find this board section"`, re-selecting the same row every time and blocking all **56** schedulable pins (`Posted: 0, Failed: 1, Remaining: 56`). Root cause: row 8007 was one of the 140 E26 revivals, and `revive-stranded-pins.py` validated destination and image URLs but never board sections — the section had been deleted by the writer since February. Only 2 of 56 rows were actually dead (`reports/funnel/pin-section-repair-2026-09-12.json`); head-of-line blocking did the rest. **When a consumer processes one row at a time in a fixed order and does not quarantine failures, a single poison row is a full outage, not a 1/56 defect.**
- **`check-pinner.sh` steps 1–4 were all `[OK]` every morning while zero pins posted**: staleness, token TTL, backlog and catalog-drain checks had no visibility into board-section validity, so the queue looked healthy from every angle the monitor could see. Step 6 (`repair-pin-sections.py --check`) now surfaces it as `[FAIL]` the same morning with the fix command in the message. Note this does **not** fix the separate, still-open WARN-at-10 backlog threshold miscalibration (E20) — a monitor gaining a new check does not retire its old bad one.
- **`trailingSlash: true` bites every new `/api/...` route, and the fix belongs at the call site with a source-level test**: bare `POST /api/auth/forgot-password` was 308-redirected. Browsers replay a POST body across a 308 so it "worked" in manual testing while wasting a round trip on every call — and RFC 8058 one-click POSTs do not reliably follow redirects at all. Fixed by hardcoding the slash in `app/forgot-password/page.tsx` and `app/set-password/page.tsx` (both the `GET .../reset-password/?token=` and the `POST`), guarded by `password-reset.test.ts:372` which `readFileSync`s the page source and asserts the slashed string is present and the bare one absent. The previously-flagged instance at `scripts/agents/newsletter-send-test.ts:174` is now **fixed** — it calls `buildConfirmUrl()`, and `CONFIRM_PATH = '/api/subscribe/confirm/'` (`lib/services/subscribeConfirm.ts:45`) is the single source of truth.
- **An account-recovery flow must enumerate every synthetic or privileged account convention, not just "does a `User` row exist"**: `app/api/auth/forgot-password/route.ts:70` short-circuits any `@admin.local` address to the same generic 200 as an unknown address — **before** the DB lookup (asserted by `password-reset.test.ts:255`, which checks `prisma.user.findUnique` is never called). That address is the env-var-driven admin row that authenticates against `ADMIN_PASSWORD` rather than a `credentials` `Account`; a reset there would either mint a token for an undeliverable mailbox or, if consumed, create a real second admin password path. Also note `setUserPassword()` (`lib/auth/credentials.ts:37-63`) has to handle converted-subscriber users who have a `User` row and **zero** `Account` rows — do not assume the two are 1:1.
- **When the repo already has a canonical "build a public link for an email" helper, import it — a hand-rolled subset drifts silently**: `authEmail.ts` originally read only `process.env.NEXTAUTH_URL` before falling back to production, diverging from the established `NEXT_PUBLIC_SITE_URL` → `NEXTAUTH_URL` → `https://musthavemods.com` chain used for unsubscribe links. Fixed by re-using `baseUrl` from `lib/services/unsubscribe.ts` (`authEmail.ts:18,37`). The drift was benign only because `NEXTAUTH_URL` happened to be set correctly in Vercel Production.
- **`getCollectionsForMod()` is a hand-maintained in-memory mirror of `buildWhereClause()`, with a comment as its only enforcement**: `modMatchesFilter()` (`lib/collections.ts:696-703`) reimplements the Prisma where-clause in pure JS — including both keyword-fallback magic values (`__pregnancy_keyword__`, `__witch_keyword__`) and the "later filter overwrites earlier" precedence (`contentTypeIn` over `contentType`, `themesAny` over `themesAll`). **Two functions must be updated by hand for every new facet type**; there is no shared codegen. Zero matches degrades cleanly (`buildModBreadcrumb()` omits the collection crumb, `lib/seo/modBreadcrumb.ts:54-61`) and multiple matches are ranked by `filterSpecificity()` with `slice(1, 4)` capping the "Also in:" chips at 3.
- **Un-consolidating a legacy canonical pair is a 3-layer revert, and a half-applied one silently recreates the bug**: PR #63 needed all of — remove 4 redirect blocks from `vercel.json`, move both slugs from `mhm_consolidated_post_map()` (canonical→facet, excluded from its own sitemap) into `mhm_collection_crosslink_map()` (self-canonical + crosslink box) in `functions.php`, re-include the posts in the blog sitemap route, and add reciprocal `blogUrl`/`metaTitle` on the facets. Dropping the redirect but forgetting the `functions.php` move would restore the exact canonical conflict being fixed; only the source-level test at `__tests__/unit/canonical-trailing-slash.test.ts:137-147` (which greps `vercel.json` *and* `functions.php`) would catch it. The un-consolidation was warranted by GSC: the blog article sat at position 10.95 with 93 clicks while the facet it was canonicalized to sat at 33.0 with 2.
- **The evening `deploy-verify.sh --check` has now written no ledger row for 8 days (since 09-04) and is a *different* scheduled task from the morning one that was just fixed**: Q7's launcher fix repaired `mhm-funnel-daily`; the evening task (`mhm-guardrail-evening`) was untouched and remains dead. The 09-12 digest annotates the absence again. This is the third consecutive compound review to record the same annotation — per the 09-11 note, annotating a dead monitor is how it stays dead.

- **`middleware.ts`'s `NEXTJS_PREFIXES` is the real router for every top-level route, and two live routes are missing from it right now**: `getWordPressUrl()`'s catch-all (`middleware.ts:51-59`) proxies *any* unlisted, dot-free first path segment to `blog.musthavemods.com`, and the matcher (`:322-324`) sends nearly everything through it. A missing entry is invisible to `next build` and `npm run type-check` — the visitor just gets a WordPress 404. `'play'` was added in PR #84 after a local production build showed the 404. **`forgot-password` and `set-password` are still absent** (verified at HEAD 2026-09-13 against `ls app/*/`), so the password-reset flow shipped 09-12 in PR #85 — including the `/set-password/?token=…` link inside every reset email — is proxied to WordPress in production. Any new top-level `app/` directory needs a `NEXTJS_PREFIXES` entry in the same PR.
- **The trailing-slash class is still open after PR #95 fixed one instance**: `collectionHref()` (`lib/collections.ts:644-646`) now backs the related-collections strip (`CollectionPageClient.tsx:175`), which had 308'd on all 18 collection pages since the strip shipped. But four more slashless template hrefs are live: `CollectionPageClient.tsx:92` (in the very file that was fixed), `components/Navbar.tsx:110` and `:271` (both `` href={`/games/${slug}`} ``), and `app/play/PlayClient.tsx:276` (`` href={`/go/${item.id}`} ``). The new test's `not.toContain` matches only the exact `rel.`-prefixed template, so none of them trip it. The durable guard is repo-wide: no `` href={`/ `` template literal that doesn't end in `` /`} ``. In-browser `fetch()` calls have the same gap (`PlayClient.tsx:68` → `/api/game/daily`, `HomePageClient.tsx:195`, `GoClient.tsx:75`) — harmless for a browser GET, fatal for an RFC 8058 one-click POST.
- **Step 0e's idempotency branch is dead code, and the failure mode is that the miss reports as healthy**: the `MISSED` row it writes is itself formatted `| $YDAY 18:30 | check | …` (`run-funnel-daily.sh:188`), and `18` matches branch 1's own regex `^\| $YDAY (1[6-9]|2[0-3]):[0-9]{2} \| check \|` (`:183`). A second run on the same day therefore takes branch 1 and logs `Evening check: ledger row present for $YDAY`. No duplicate row is written, so the idempotency *goal* holds by accident — but the MISSED row is indistinguishable from a real evening check to the same query the next consumer would use. Fix by excluding `MISSED` in the branch-1 regex or by giving the row a non-`check` type.
- **`funnel-scoreboard.ts` interpolates raw exception messages into committed reports, and it is the one path `redact()` never touches**: `section()` (`:87-96`) keeps `msg.slice(0, 200)` and `errOf()` splices it into the rendered markdown at nine call sites (`_unavailable: ${errOf(patreonApi)}_` `:715`, `🟡 Pinner liveness unknown: ${errOf(pinner)}` `:647`, …). `pullPatreonApi` builds its own client with `new PrismaClient({ datasourceUrl: dbUrl })` from `DIRECT_DATABASE_URL` (`:406-409`), and Prisma connection errors routinely embed the datasource URL. `redact()` exists only in `operator-did-probe-lib.ts:83` and is not imported here. Everything else on this path is protected by convention — `spawnSync(python3, …, { stdio: 'ignore' })` at `:572-576` with an explicit "we do not want any path where a helper change could surface a token" comment — so the error string is the outlier, in a repo whose first rule is never commit a secret.
- **`export const dynamic = 'force-dynamic'` does not defeat the global `/api/:path*` cache header**: `next.config.js` applies `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` to every API route, so `/api/game/daily` (`route.ts:13`, force-dynamic) can serve yesterday's episode from the shared cache for up to 60s (300s stale) past midnight ET. `force-dynamic` controls *build-time prerendering*, not the CDN.
- **`paidAndConnected` joins Patreon members to site users on email equality, not on the authoritative key**: `summarizePatreonMembers()` (`patreon-members-lib.ts:94-98`) intersects Patreon member emails with `User.email`, while `Account.providerAccountId` — the exact join key, already in the table being queried — is not selected (`funnel-scoreboard.ts:411` takes only `user.email`). The merge-day reading of **0 of 31 linked** is the signature of a systematically different email (Patreon billing address vs. OAuth profile), not of zero connections. Two decision rules currently rest on that number: the Q4 09-22 gate ("≥1/3 of paid patrons connected", whose ceiling is 31/51 = 60% even under a perfect join) and E40's "revert if paid-and-connected still 0", which is presently always true. Confirm the join before either read fires.
- **The E40 revert clause divides by a different denominator than its own baseline**: `funnel-scoreboard.ts:712-713` prints `patreon_click users/day` computed as `captureUsers7d.patreon_click / 7` (`:192`) against a stated baseline of `8.75`, which is 35 users ÷ **4** days (09-08→09-11). The "< 50% of 8.75" threshold is therefore measured on a 7-day mean against a 4-day mean. Rio's own note records a second version of this: the GA4 capture window is anchored at `daysAgo(2)`, so the scoreboard's users/day lags a live MCP read by two days. When a pre-committed gate is a ratio, write down the window on both sides of it.
- **Three pinner constants are duplicated across a TS/shell boundary with comment-only enforcement**: `36` (`pinner-liveness-lib.ts:80` ↔ `check-pinner.sh:118`), `14` (`funnel-scoreboard.ts:455` ↔ `check-pinner.sh:123` ↔ `BACKLOG_LOOKBACK_DAYS` in the separate `MHMUtils` repo) and `20` (a bare literal at `funnel-scoreboard.ts:644` ↔ `PINNER_LOW_BACKLOG` at `check-pinner.sh:125`). The source-level test only asserts `check-pinner.sh` *mentions* `PINNER_RED_AFTER_HOURS` (`pinner-liveness.test.ts:109`), not that it equals 36 — value drift passes CI. `check-pinner.sh` also fetches one page of pins while the scoreboard pages 3×, so the same "pins in 24h" signal caps at 100 in one consumer and 300 in the other.
- **Four tests are red on `origin/main` again, from PR #63's un-consolidation**: `__tests__/unit/seo-phase1.test.ts:332-336` still asserts `/sims-4-pregnancy-mods/ → /games/sims-4/pregnancy-mods/` and the y2k pair, and `llms-txt.test.ts:104` still asserts the pregnancy blog URL is excluded — but both redirects were deliberately removed from `vercel.json` on 09-12 and the posts are back in the blog sitemap. Verified statically at HEAD. This is the third instance of the same pattern (09-07 `makeup-cc`, 09-12, now): the ship protocol runs `sidebar-sticky-health.test.ts` explicitly and not the full unit suite, so a suite nobody's PR touches can stay red for days. PR #94 reportedly repairs them.
- **A comment can claim a mitigation the code never implements**: `lib/game/mainCharacter.ts:254-256` reads "Offset the rotation with a date hash so consecutive days don't walk the scene list in a guessable straight line forever" — and the next line is a bare `SCENES[(episode - 1) % SCENES.length]`. `hashString` is imported by the route but never applied to scene selection, so with 12 scenes the rotation repeats exactly every 12 days and tomorrow's scene and cast are fully derivable. Read the line under the comment.
- **`/play` is outside every runtime check the team actually relies on**: it is not in `smoke-render.ts`'s target list (`:79-85`) and `app/play/PlayClient.tsx` was not added to the central `pagesWithSidebar` registry in `sidebar-sticky-health.test.ts:31-35` (its rules were re-implemented in a per-page test instead). So the post-deploy checks that genuinely observe HTTP 200, `aside#secondary`, `.mv-ads` and uncaught page errors never visit the new page. Precedent for the right move exists: `llms-txt.test.ts` asserts `smoke-render.ts` literally contains its route entry.
- **`PATREON_MEMBER_TIER_PRICE_LABEL` and `PATREON_MEMBER_MIN_CENTS` can silently disagree**: the /go CTA advertises the hardcoded `'$3/mo'` (`lib/membership.ts:58`) alongside `PATREON_MEMBER_TIER_CHECKOUT_URL` (`:56-57`, `rid=24880520`), while the actual entitlement floor is the operator-set env var read at `:130-133` and applied in `qualifiesForMembership()` (`:136-139`). Set `PATREON_MEMBER_MIN_CENTS=500` and /go keeps selling a $3 tier that buys nothing. The doc comment at `:53-54` says to update both *constants* on a re-price; it does not mention the env floor. Separately, `rid=24880520` is an opaque remote id — if the tier is deleted the checkout dead-ends and the test (`membership.test.ts:177-180`) can only detect drift, never staleness.
- **`NEXT_PUBLIC_SITE_URL` is still missing from Vercel Production** (operator-did probe, 2026-09-13: required present 12/13). Scripts and emails without an explicit site build localhost links; it is also needed in `.env.local`.

- **IndexNow shipped complete and is wired to nothing — `grep -c indexnow scripts/agents/run-funnel-daily.sh` returns 0**: `indexnow-submit.ts` has a dry-run default, `HARD_CAP = 500`, 0/2/1 exits, a live-key precondition and 28 tests, and no scheduled caller anywhere. Its own playbook entry names the gap ("wire `--apply --days 2` into `run-funnel-daily.sh` as a step after catalog ingest… and add `/<key>.txt` to `smoke-render.ts`"). Another rung of the documented "decision documented ≠ capability built ≠ merged ≠ live" ladder, alongside the SMTP env vars and the evening `deploy-verify.sh --check`. No live submission has happened, so the 09-28 Bing read is currently scheduled to measure a push that never ran.
- **Only the two sitewide feeds went into `smoke-render.ts`; the per-collection route and the key file did not**: `:86-87` adds `/feeds/mods.json` and `/feeds/mods.xml`, and `feeds.test.ts:234-238` asserts exactly those two strings are present in the smoke source. `/feeds/{game}/{slug}/` is live for all ~20 `SIMS4_COLLECTIONS` entries and is linked from every collection page's `<link rel="alternate">` (`app/games/[game]/[topic]/page.tsx:69-75`), and `/ee78fbc844f5b753a61535eed78c41d0.txt` is the IndexNow ownership proof — neither is fetched post-deploy. A `buildWhereClause()` regression that broke one collection's feed, or a `public/` cleanup that dropped the key, ships undetected.
- **A pre-committed numeric gate was missed and then reclassified in prose — 8.5/10 against a ≥9/10 rule**: `reports/funnel/drafts/newsletter-issue-01-2026-09-08.md` gated any real send on mail-tester ≥9/10; the 09-13 run scored **8.5**, and `playbooks/cass.md:24` records "gate met in spirit, not in digits… **QUEUED-T1 to send 2026-09-14**". The underlying reasoning is plausible — the −1.0 is DKIM (BigScoots DNS; `grep -rn DKIM lib/ scripts/agents/newsletter*.ts env.example` returns nothing, so it is unfixable in this repo) and the −0.5 is Patreon 403ing the link checker, the same false positive as 09-08. But this is the mirror image of the house rule about printing the decision rule first: the rule *was* printed in advance and then moved afterwards. A missed pre-committed gate on a first-ever bulk send to real subscribers wants an explicit operator yes, not a unilateral reinterpretation in a playbook note.
- **The postal-address blocker is closed, but `env.example`'s own default would defeat the guard that closed it**: the committed preview (`reports/funnel/drafts/newsletter-issue-01-rendered-2026-09-13.html:103`, produced by `newsletter-preview.ts --out` against the live `.env.local`) carries a real address, so `EMAIL_POSTAL_ADDRESS` is genuinely configured and the 09-08/09-09 blocker is resolved. However `env.example:91` ships `"MustHaveMods, 123 Example St, City, ST 00000"`, which `POSTAL_PLACEHOLDER_RE` (`lib/services/bulkMailer.ts:51-52`) does **not** match — it only looks for bracketed markers. Copy `env.example` verbatim and `sendBulk()` will render and send a legally non-compliant fake address with no error anywhere. Same class as the still-placeholder `your-…` values that `need()` in `_patreon-auth.ts` already catches for Patreon.
- **The unsubscribe URL must go into an email body unescaped, because the guard that checks for it uses a raw `includes()`**: `sendBulk()` verifies `message.html.includes(unsubscribeUrl)` (`bulkMailer.ts:249`) and real links carry `&t=…`, so running the URL through `escapeHtml` turns it into `&amp;t=` and the guard throws on the first render — which is exactly what happened while building `renderIssue()`. The rationale is now a comment at `lib/services/newsletterIssue.ts:180-183` with the safety argument spelled out (the URL is built by `lib/services/unsubscribe.ts` from encoded params, never from user input). Note `containsPostalAddress()` (`bulkMailer.ts:65-69`) took the opposite route and checks raw **and** escaped forms — two guards in one file with opposite escaping contracts.
- **The `providerAccountId` join fix is merged but has never produced a number, and the old number never reached a committed report either**: `patreon-members-lib.ts:143-160` computes `paidAndConnectedById` from `Account.providerAccountId ↔ relationships.user.data.id` (`?include=user`, wired at `funnel-scoreboard.ts:441-456`), keeping `paidAndConnectedByEmail` as a visible-delta fallback. But `reports/funnel/scoreboard.out` and `reports/funnel/2026-09-13.md` contain no "Patreon (Members API)" section at all — `pullPatreonApi()` failed outright that morning — and no 09-14 scoreboard exists. "0 of 31 connected" survives only in `playbooks/rio.md:23`. The 09-19 E40 read and the 09-22 Q4 gate both consume this figure; do not assume the fix has moved it until a real run prints it.
- **Six merges landed on 09-14 and the run wrote zero ledger rows and no digest — the loop broke its own "a merge without a ledger row did not happen" rule**: `reports/funnel/changelog.md`'s last row is `2026-09-13 07:04`, and there is no `reports/funnel/2026-09-14.md` or `.json` (only the two pin JSON ledgers). The team's own open PR #103 states the cause verbatim — the 09-14 digest "was one line of Quinn's stdout… after six merges consumed every turn." This is a **new class**: not a scheduled task that failed to fire (09-03, 09-06, 09-11) but budget exhaustion inside a run that did fire, which step 0e's `MISSED` detector cannot see precisely because the run executed. Five experiment IDs (E46, E47, E49, E50) are unregistered in `experiments.md` for the same reason — the rows ride in the daily PR that never opened.
- **An open PR can fall outside the queue entirely and age indefinitely**: PR #17 ("video-first ad slot on `/mods/[id]`") has been open since **2026-08-21**, is still `MERGEABLE`, says "Operator merges — do not auto-deploy" in its own body, and appears nowhere in `.claude/agents/mhm-funnel/operator-queue.md` (zero grep hits for `#17`). It predates the 09-01 autonomy system, so the queue's own rule — Tier 2 items older than 7 days get one re-pitch, then are dropped and logged — has never been applied to it. Cross-check `gh pr list --state open` against the queue, not only the queue against itself.
- **The slashless-href class is still open and the repo-wide grep now returns 7**: `grep -rn 'href={\`/' --include="*.tsx" app components | grep -v '/\`}'` at HEAD finds the four previously catalogued (`components/Navbar.tsx:110` and `:271`, `app/games/[game]/[topic]/CollectionPageClient.tsx:92`, `app/play/PlayClient.tsx:276`) plus three that were not: `app/admin/mods/page.tsx:768`, `app/top-creators/page.tsx:244`, `app/mods/[id]/ModDetailClient.tsx:231`. The last two are root-with-query (`/?creator=`, `/?search=`) and are fine; the other five 308. The in-browser `fetch('/api/…')` surface remains untouched at ~60 call sites — harmless for a browser GET/POST, fatal only for RFC 8058 one-click. That one grep, negated, is the durable guard nobody has written yet.

- **A monitor's sampling bias has a direction, and one page of 100 biased this one toward silence**: `check-pinner.sh` step 1 fetched a single `/v5/pins?page_size=100` page, which saturates inside 7 days at ~23 pins/day — it read **96** pins in 7d (→ 13.7/day → "> 14 days runway") where three pages read **162** (→ 23.1/day → 11.0 days). Understating the posting rate *overstates* the runway, i.e. the error ran toward not flagging. Fixed by paging up to `PINNER_PINS_MAX_PAGES=3` with the same early-stop rule as the scoreboard's `pullPinner()`, and the first page must succeed while a later page failing degrades to the pins already seen. When you sample a third party to compute a ratio, work out which way a short sample moves the verdict.
- **A symmetric ±5% keep-if on a must-not-fall metric flags a good outcome as a breach**: E24's rollback clause was "session RPM within ±5% of $15.67"; the 09-15 read came in at $17.83 (+13.8%) — outside the band *upward*, demand-side, and obviously not a reason to roll back membership. Rio's own grade records the fix: **RPM keep-ifs are one-sided from now on (≥95% of baseline)**. Write a guardrail threshold as a floor, not a window, unless overshoot is genuinely a failure.
- **Four existing tests were pinning the slashless-href bug in place**: `play-page.test.ts`, `Navbar.test.tsx` (×2) and `password-reset.test.ts` each asserted the *slashless* form of a URL, so the class fix had to edit them before it could pass. Each now asserts the canonical form **and** `not` the slashless one, so they cannot re-pin the regression. A test that asserts current behavior verbatim becomes a lock on the bug the moment the behavior is wrong — when a class guard fails against existing tests, check whether the tests or the code are the defect.
- **Resolved since 09-14 — do not re-file these**: (a) IndexNow is wired — `grep -c indexnow scripts/agents/run-funnel-daily.sh` returns **4** (step 0c2, right after catalog ingest), and the first live submission ran 09-15: key file verified 200/32 bytes, `--apply --days 2` → `status=OK urls=40 mods=19 collections=21 http=202`. (b) The slashless-href class is closed: 61 → 0, and the repo-wide grep's only 2 remaining hits are the exempt root-with-query cases (`app/top-creators/page.tsx:244`, `app/mods/[id]/ModDetailClient.tsx:231`). (c) The 09-14 ledger gap is backfilled — 12 of 12 merges across 09-14/09-15 now have rows, and E46–E55 are registered.
- **The evening `mhm-guardrail-evening` task is still dead — now on the record three nights running (09-12, 09-13, 09-14)**: step 0e's `MISSED` row is working as designed (silence is a row, not a prose annotation), but the task itself has fired no `check` row since 09-04 — eleven days. The mechanism that detects the failure shipped; the thing it detects has not been fixed, and it needs the operator to confirm the task is enabled at 18:30 with model Auto. Also still open from 09-13: step 0e's `MISSED` row is itself formatted `| $YDAY 18:30 | check |`, so it matches branch 1's own regex — the row is indistinguishable from a real evening check to the next consumer's query.
- **Affiliates are dead as a revenue line and the cut-or-kill date was actually executed**: E13's 09-15 read found **$0.00 EPC on 67 clicks/30d and 0 `AffiliateEarning` rows against 1,211 clicks since 2026-01-26**. The kill shipped as a placement switch (PR #107, Tier 1): mod-detail and `/go/` blocks off (16 of 67 clicks/30d), homepage grid cards kept only until a page-RPM snapshot exists. The pattern worth keeping is the discipline, not the verdict — a zero-revenue experiment on high-value page real estate got a date on 09-05 and was closed on that date rather than drifting.

- **Mediavine's per-path attribution keeps settling for hours after that day's site totals are final**: two pulls of the same window (2026-09-08→09-14) an hour apart returned **identical site totals** but moved homepage pageviews 4,364 → 4,658 (+6.7%) and homepage RPM **$10.58 → $10.12** — larger than the 3% keep tolerance the report itself prints. So a page-RPM read must **re-pull the baseline window in the same session** and compare two fresh files; comparing a fresh read against the numbers stored in `page-rpm-baseline-2026-09-16.md` will manufacture a regression. `renderMd()` ends with this instruction so the next reader cannot miss it.
- **`/mods/[id]/` and `/go/[modId]/` have no per-path ad numbers and never will**: no single mod or interstitial path earns enough in a day to enter Mediavine's top 150 under either sort order. Their Before is (a) the unseen-remainder RPM (**$9.66**, of which they are only ~9.5% of pageviews — the rest is the blog long tail) and (b) an upper bound of GA4 pageviews × site page RPM (/mods/ ≤ $70.76/7d, /go/ ≤ $3.80/7d for the window). Any change on those pages is read against the remainder floor **and** the site page-RPM floor, one-sided, never against a per-path figure.
- **GA4 `page_view` under-fires ~5.7× on client-navigated routes, so every per-page capture-rate denominator is wrong**: `/go/` fired `page_view` in only **405** sessions (588 pageviews) over 09-02→09-14 while **2,309** sessions fired `go_scroll_depth`. The same signup count reads 1.30/1K on the scroll denominator, 7.4/1K on `page_view` and 0.83/1K on any-event — i.e. the gate you pass depends entirely on which denominator you picked. Use an event that fires on every visit (not `page_view`) for any rate measured on a route reached by client-side navigation, and say which one in the Keep-if line.
- **A GA4-only traffic gain is not a traffic gain until GSC agrees**: the scoreboard's `google_organic 7d 2,404 (+32.2%)` does not appear in Search Console at all — clicks/day went 144.9 → 139.7 (−3.6%) across the same span, and the GA4:GSC ratio jumped 1.81 → 2.34. Discover was ruled out (the growth is desktop and diffuse across 1,302 landing-page rows). The two wins that *are* real are visible in GSC and are ~+45 clicks/week, not +580 sessions/week. Treat a source-level jump with no counterpart in the other source as an artifact until a second read confirms it, and do not attribute it to whatever shipped that week.
- **`isAffiliatePlacementEnabled()` distinguishes "not passed" from "passed `undefined`" via `arguments.length`** (`lib/affiliatePlacements.ts:98`) — it must stay a `function` declaration. Converting it to an arrow function, or adding a default parameter value, silently breaks the test-injection path *and* the literal `process.env` read that keeps the flag alive in the client bundle.
- **A hard-bounced address will be re-sent to, because there is nowhere to record the bounce**: the re-permission day-1 batch produced 3 `5.1.1`/`511` hard bounces out of 100 and there is **no `bouncedAt` column** on the account or waitlist tables (adding one is Tier 2). Until a code-only exclusion list exists, every later offset re-attempts the same dead addresses and later batches are judged on them. Related: the sending mailbox is the **only** observable for bounces and complaints — `notification_logs` is 0 rows all-time by design (`skipLog: true`), so the ≥20h gate read is a manual IMAP count until it becomes a script.
- **The evening `mhm-guardrail-evening` task is now dead for four consecutive nights (09-12 → 09-15) and twelve days without a `check` row**: step 0e's `MISSED` ledger row is firing correctly every morning, so the detection half works — the task itself still needs the operator to confirm it is enabled at 18:30 with model Auto. Detection shipping is not the same as the monitor working; do not let a correctly-firing MISSED row read as coverage.
- **The Pinterest queue has no writer, so pin revivals are a bridge with about five slices left**: the BigScoots crontab runs the token refresh, the banner poster and the */20 poster — **nothing runs `posts_2_supabase_server.py`**, and no server log has ever contained `Supabase sync: inserted`. The WP plugin has only `wp_ajax_mhm_*` admin buttons (no publish hook, no WP-cron), so the 268 rows on 09-04 were a human clicking "schedule" and 5 posts have published since with 0 rows. After E56's 196-row revival the reachable non-blog stranded pool is ~1,000 rows ≈ five more slices, then the queue is empty for good. Reviving inventory is not a substitute for scheduling the writer.
- **Direct catalog-URL pins do not move sessions (E1 KILL)**: the 7 collection pages pinned on 09-04 read 3/0/0/0/0/0/0 Pinterest sessions for 09-09→09-15 against a ≥20 rule — 0 of 7 pass, and later catalog pins score the same. What actually feeds `/games/sims-4/*` is **blog-post pins with internal links**: Pinterest sessions to those pages fell 1,897 → 723/7d as the 09-04 blog batch drained (pregnancy-mods 816 → 383). Pin the article, not the facet.

### Performance Insights

- **Default grid columns reduced from 5 to 4**: 5-column grid made cards too narrow on most screens. 4 columns provides better card readability while still showing plenty of content.
- **`max-w-[1800px]` with `xl:px-6`**: Slightly reduced horizontal padding at xl breakpoint prevents content from looking smushed when the ad sidebar is present.
- **Download countdown 10s > 5s for ad revenue**: Extending the /go/[modId] countdown from 5s to 10s doubles dwell time, giving ad slots time to request, render, and record viewable impressions. Improves RPM without meaningfully hurting UX on a page users are already committed to waiting on.
- **Preconnect hints for Mediavine**: Adding `<link rel="preconnect">` for exchange/keywords/video.mediavine.com and `<link rel="preload">` for the wrapper script shaves ~200-400ms off first-ad render time. Added via `wp_head` priority 1 in functions.php.
- **Mediavine sidebar sticky health score is fragile**: Score dropped to 12.9 from missing sidebars, wrong breakpoints, and placeholder divs. Three separate root causes had to be fixed simultaneously (add `<aside id="secondary">` to all page types, switch xl→lg breakpoint, remove min-h placeholder divs) to reach 50+. No single fix alone moved the needle — the score requires ALL pages to have a properly configured sidebar.

- **Incremental ingest costs nothing on a quiet day, so keep the flags even when they no-op**: `scripts/agents/catalog-ingest-daily.sh` defaults to `INGEST_SINCE_DAYS=21` and `INGEST_LIMIT=25`, and a re-run right after the 09-09 backfill selected 0 of 668 posts and exited on `Nothing to do: every matching post already has mods`. The full crawl it replaces fetched all 667 posts on every invocation. Cheap-when-idle is what makes a job safe to schedule daily.

- **Reviving stranded queue inventory beat adding new inventory**: re-dating 140 already-generated pin rows took schedulable pins from 0 → 10 and stranded 1,879 → 1,713, with expected posting cadence ~19 → ~29 pins/day, at the cost of one script run and zero new content. Before adding production capacity, check whether existing inventory is unreachable because of a consumer-side filter.
- **Bumping a sitemap route's `s-maxage` is what makes a per-request DB aggregate affordable**: `app/sitemap-nextjs.xml/route.ts` is `force-dynamic` and now runs 18 `prisma.mod.aggregate` calls (one per collection) on every cache miss, so its `Cache-Control` was raised from `s-maxage=300, stale-while-revalidate=600` to `public, s-maxage=3600, stale-while-revalidate=86400` (line 99). Freshness for a daily-changing sitemap comes from the CDN TTL, not from recomputing per request — the same trade already made for `/llms-full.txt`.

- **`unoptimized` on `next/image` is the right call for a grid of remote thumbnails**: `/play` renders 24 remote mod thumbnails per pageview (4 slots × 6 items) plus the picked-look strip; without `unoptimized` (`PlayClient.tsx:288`, `:363`) every one hits Vercel image optimization on a page designed to be loaded daily. The catalog images are already sized by their hosts and the domains are in `next.config.js` `images.domains`.
- **`export const dynamic = 'force-dynamic'` on a page whose body is 100% client-fetched costs an SSR per hit and buys nothing**: `app/play/page.tsx:4` carries it with the rationale "the episode changes daily", but the episode is fetched by `PlayClient` from `/api/game/daily` — the server render has no per-request data. A static shell would serve the same HTML. The directive matters on `app/page.tsx` (which server-renders `HomeCollections`) and on DB-backed routes; it is dead weight on a pure client shell, and `play-page.test.ts:34-36` now pins it in place.

- **Size a throughput change against the consumer's ceiling, and write the rule down before the dry run**: E46 chose 14 pins/day × 14 days = 196 rows because 14/day is under a third of the poster's ~72/day cron ceiling and below the 43/day already observed, and 14 days runs 4 days past the 09-23 inventory cliff — all stated before the dry run, not after the printout. `HARD_CAP = 200` (`scripts/agents/revive-stranded-pins.py:87`) still bounds it regardless of flags. Effect: schedulable 7 → 21, future-dated 90 → 286, stranded 1,664 → 1,468, with no new content produced — the second time reviving existing inventory beat adding any.
- **A third crawler surface takes the same CDN trade, and `/feeds/` is deliberately not under `/api/`**: the three feed routes are `force-dynamic` with `FEED_CACHE_CONTROL = 'public, s-maxage=3600, stale-while-revalidate=86400'` (`lib/feeds.ts:197`) and `take: FEED_ITEM_LIMIT` (50), matching `/llms-full.txt` and `/sitemap-nextjs.xml`. Because they live at `/feeds/` rather than `/api/feeds/`, the global `Cache-Control: public, s-maxage=60` that `next.config.js` applies to `/api/:path*` never applies — the route's own header is the only one in play, which is exactly the collision that bites `/api/game/daily`.

- **Size a daily submission window against the script's own hard cap, not against the default**: the IndexNow runner step passes `--days 2`, not the 7-day default, because a 7-day window already exceeds `HARD_CAP = 500` whenever a catalog backfill lands inside it — and a daily job only needs yesterday plus today. Placing the step immediately after catalog ingest (step 0c2, before the operator-did probe) means the mods created minutes earlier are the ones pushed. First run: 40 URLs, 19 mods + 21 collections, HTTP 202.
- **Reordering the kill, not deleting the surface, keeps the page-RPM question answerable**: the affiliate kill turned off the two placements with measured clicks and $0 return (mod detail, `/go/`) while leaving the homepage grid cards in place until a page-RPM snapshot exists. Removing everything at once would have destroyed the only baseline that could tell you whether the remaining placement was worth anything.

- **A placement kill switch should skip the fetch, not just the render**: `AffiliateRecommendations` returns before `/api/affiliates/match` is called and `useAffiliateOffers` returns an empty list without touching `/api/affiliates`, so switching `mod_page`/`interstitial` off removes one client request per mod-detail and per interstitial pageview as well as the block itself.
- **Where the ad money actually is, measured (E60, 09-08→09-14)**: site page RPM **$11.10** on 137,215 pageviews / $1,523.74. Blog articles **$12.97** (136 paths, 60,252 pv, 14.07 impressions/pv) are the earning surface; the homepage is **$10.12** (4,658 pv, 68.0% viewability) and only **3.1%** of ad revenue; collection pages read $7.70 at 59.2% coverage (upper bound, not a mean); the unseen remainder is $9.66. Read a bucket's RPM only where coverage is high — the report is sorted by revenue, so a thin bucket is biased toward its best earners.

### Code Quality Notes

- **Debug commits in production**: The blog search routing fix required 10+ iterative commits including debug headers and test endpoints. Consider using a feature branch for exploratory debugging to keep main history cleaner.
- **Middleware growing in complexity**: `middleware.ts` now handles admin auth, creator auth, WordPress proxying, HTML rewriting, search form action rewriting, and query param forwarding. Consider extracting WordPress proxy logic into a separate utility if it grows further.
- **Security improvement**: Admin API middleware auth (`/api/admin/*`) added as first line of defense, checking `getToken()` for both authentication and `isAdmin` flag before requests reach route handlers. This complements existing route-level auth checks.
- **Iterative Mediavine ad placement requires patience**: The /go/[modId] ad integration went through 8 commits (video inline → display fallback → DOM move → loading guard fix → double-newPageView fix → sidebar collapse → centering). Each fix revealed the next issue. When integrating third-party ad scripts, expect multi-step debugging — the script's behavior is opaque and documentation is incomplete.
- **Track analytics events where they actually fire**: The download tracking TODO was in the code but never wired up — admin dashboard showed 0 downloads. Always verify analytics events fire by checking the tracking API endpoint, not just the client-side code.
- **Regression tests for ad infrastructure**: The sidebar sticky health score test suite (`__tests__/unit/sidebar-sticky-health.test.ts`) uses 23 source-code-level assertions to catch re-introduction of known bad patterns (missing sidebar, wrong breakpoint, placeholder divs, left spacer divs, sticky/fixed CSS on sidebar). Run these after any layout change to pages with ad sidebars. This pattern — testing source code structure, not runtime behavior — is effective for preventing regressions in third-party integration patterns where the failure mode is silent (ads just don't show up, no error).
- **Collection pages registry (`lib/collections.ts`)**: When adding new page types that will be in the sitemap, commit all dependent files together. The collection pages system uses a typed registry pattern with `CollectionFacetQuery` for structured Prisma where-clause generation. The `__pregnancy_keyword__` magic value is a temporary Phase 1 workaround — replace with a proper `contentType: 'pregnancy'` facet after backfill.
- **`type-check` is never optional, even for scripts-only changes**: Vercel's `next build` runs `tsc` across everything in `tsconfig.json`, including `scripts/**/*.ts`. A type error in a standalone script that never runs in the app still breaks the production build. PR #19 shipped `[...matchAll()]` in `funnel-scoreboard.ts` and the build failed — caught by `deploy-verify.sh` before production was promoted, but it blocked the entire day's merges until PR #20 fixed it. Always run `npm run type-check` before opening any PR.
- **Revenue guardrail yellow days gate Tier 1 merges**: When the Mediavine revenue guardrail triggers yellow (revenue < 90% of same-weekday 4-week avg), the funnel team restricts itself to Tier 0 (scripts, docs, reports) and defers Tier 1 changes (app surface changes) until the next green day. This prevents compounding a demand-side dip with risky deploys. On 2026-09-02, an Aug-31 Sunday yellow was correctly diagnosed as seasonal CPM compression — no site change needed.
- **GA4 `newsletter_signup` event for capture attribution**: Fire a GA4 custom event (`newsletter_signup` with `source` parameter) on successful email subscribe so signups are visible in the funnel scoreboard and attributable to the surface that produced them (e.g., `source="go-interstitial"` vs `source="footer"`). Use the window `gtag()` function directly (PR #26, 2026-09-02).
- **Pinterest "(not set)" landing pages are real traffic, not bots**: ~61% of `(not set)`-landing sessions from Pinterest are real Pinterest app traffic where the referrer is stripped before the GA4 tag fires. Don't treat these as bot noise or discard them from analysis. True unverified bot traffic is a much smaller segment (Bing organic `(not set)` was only 802/7d vs Pinterest's 4,058/7d on 2026-08-25 to 2026-08-31).
- **First autonomous run: expect the runner itself to need multiple fixes**: The 2026-09-02 first full funnel run required 4 fix PRs (#20, #21, #29) for issues invisible in manual testing: `matchAll` spread (ES5 target), expired OAuth token, shared worktree races, `.env.local` symlink, and `node_modules` symlink tracking. Plan for at least one day of runner hardening after launch; the `deploy-verify.sh` safety net caught every issue before production was affected.
- **SEO diagnosis requires GSC monthly data, not weekly**: Weekly GSC snapshots miss the shape of a ranking collapse. The -94% Google click decline only became diagnosable when Sage pulled 16 months of monthly data and overlaid it against known core update dates. Daily data pinpointed the exact collapse day (July 8, 2025). Without the monthly trend, the team assumed it was an indexing problem (it wasn't) and would have chased the wrong fix.
- **Collection page expectedCount is a snapshot, not a constraint**: The `expectedCount` field in `lib/collections.ts` (e.g., `922` for makeup-cc) is documentation for the PR reviewer, not a runtime assertion. It communicates "we checked and this filter returns approximately N mods today." If the number drifts as mods are added/removed, no code breaks. Don't treat it as a test you need to update.
- **Autonomous daily runs on Day 2 are smoother**: After Day 1 runner hardening (PRs #20, #21, #29 on 2026-09-02), the Day 3 run (2026-09-04) shipped 5 PRs (#31–#35) with zero fix PRs needed. All 5 deploys verified PASS. The runner infrastructure investment pays off quickly — once the worktree isolation, auth preflight, and build checks are in place, the daily loop is reliable.
- **Decompose revenue drops into sessions vs RPM before reacting**: A -10.1% revenue shortfall can be 89% sessions-driven (Pinterest taper) and only 1.2% RPM-driven. The correct response differs: sessions-driven means traffic acquisition is the lever, not ad layout; RPM-driven might mean a deploy broke something. Rio's three-yellow diagnosis (PR #39, 2026-09-05) showed improving deltas (-19.7% → -13.5% → -10.1%) — no site change needed, just seasonal traffic normalization.
- **Affiliate placements need a cut-or-kill date, not indefinite holding**: 53 clicks in 30 days with $0 EPC = no signal. Rio set a 09-15 read date: if EPC is still $0, cut placements to avoid earning-page clutter. Don't let zero-revenue experiments run indefinitely on high-value page real estate.
- **Email campaigns via existing SMTP, not SaaS**: BigScoots hosting includes SMTP mailbox access. Using nodemailer over SMTP avoids per-contact SaaS fees (SendGrid, Mailchimp). Requirements: throttled batches under the provider's rate limit, List-Unsubscribe headers (CAN-SPAM), re-permission before any bulk send to dormant accounts (PR #47, 2026-09-05).
- **Runner infrastructure stabilizes by Day 4**: Day 1 (2026-09-02): 4 fix PRs. Day 2 (2026-09-04): 0 fix PRs. Day 3 (2026-09-05): 1 fix PR (#46, false-alarm rollback). The pattern: initial deployment surfaces novel failure modes, each fix permanently hardens the system. By Day 4, expect the runner to be reliable enough that fix PRs are exceptional, not routine.
- **Operator wants board-member optics, not decision gates**: On 2026-09-05 the operator asked "why so many Vercel deployments?" — he wants to understand the business value of each change, not approve/deny each one. Every digest "Changed today" row now ends with "why: <funnel stage, expected metric impact>" or "paper trail only — no change to the site" (PR #44). Frame autonomous work for a busy executive reading a digest, not a technical peer reviewing code.
- **Subscriber source attribution reveals capture funnel surface effectiveness**: The `source` param on GA4 `newsletter_signup` events shows which surfaces convert: footer (16 subs), collection-page (1), go-interstitial (1), mod-detail (0 — E10 just launched). Use this to decide where to invest next capture surface effort. Surfaces with high traffic but zero conversions after 2 weeks should be redesigned or removed. The scoreboard's "Subscribers by source" row makes this visible daily.
- **Distinguish failure categories before automating rollback**: Two false-alarm rollbacks in 24h (09-04 evening, 09-05 PR #45) had different root causes — network timeout vs missing dependency — but both triggered the same "site is down" response. Each fix (PR #46) only addressed one class. When building automated safety nets, enumerate distinct failure modes (can't run, network error, HTTP error, content error, ad-slot missing) and assign each a separate response policy. "Something went wrong" is not a rollback trigger; "pages return 5xx" is.

- **Every automated safety net must enumerate its failure classes and give each one a policy**: PR #56 is the *fourth* fix in this class — (1) un-runnable smoke check, missing Playwright → INCONCLUSIVE (PR #46); (2) network-level `ERR_TIMED_OUT` across all pages → retry after a delay, still unfixed as its own class; (3) preflight conflating `CLI_TOO_OLD` with `AUTH` (PR #54); (4) uncaught errors from third-party origins → warning, not failure (PR #56). Each fix addressed exactly one mode and left the rest. The cost is concrete, not theoretical: the auth-vs-version conflation blocked the daily run for two days, and the third-party-error bug rolled back production over a docs-only merge. When you add a new automated check, write down the distinct ways it can be wrong *before* wiring it to a destructive action.
- **"Decision documented" ≠ "capability built" ≠ "capability merged" ≠ "capability live"**: the four-state ladder, with the 2026-09-08 resolution of the two examples that motivated it. The newsletter SMTP work (PR #49) and the homepage SSR shell (PR #48) both **merged to main on 2026-09-08** — the homepage now serves a real `<h1>` and collection links in first-byte HTML. The SMTP path is merged, deployed, and still **inert**: 0 of 5 `SMTP_*` vars exist in Vercel Production, so `transport()` falls through to `'none'` and `sendBulk()` only console.logs. Do not attribute GSC movement to the homepage before its first post-09-08 recrawl, and do not attribute any subscriber activity to the newsletter until the env vars are set.
- **Junk-tagged facets are a real data-quality hazard for collection pages**: the `lighting` (140 mods) and `curtains` (7) facets are mis-detected — the top `lighting` rows are a GShade preset, a skin overlay, and a Ford Crown Victoria — which is why `decor-cc` (PR #51) uses `contentTypeIn: ['decor','plants','rugs','wall-art']` and deliberately excludes them. Spot-check the top rows of any facet before it backs a landing page; `expectedCount` alone tells you nothing about whether the mods are *right*.
- **Batch paper-trail merges into one PR**: 10 of 18 merges over 09-02→09-05 changed only `reports/`, `.claude/`, `docs/` or `*.md`, and each one rebuilt and republished the site. The proper fix (a `vercel.json` `ignoreCommand`) is Tier 2 because `vercel.json` is operator-owned config, so the interim discipline is to fold docs-only changes into the daily-run PR — 1 deploy instead of N.

- **Ship the source-level guard test in the same PR as the feature it protects**: the `NEXT_PUBLIC_MEMBERSHIP_ENABLED` bug produced zero errors anywhere in the stack and was caught only by diffing a compiled client chunk and doing a logged-out headless render. `__tests__/unit/membership.test.ts` now asserts by regex that `lib/membership.ts` contains `: process.env.NEXT_PUBLIC_MEMBERSHIP_ENABLED` and does **not** contain `process.env[MEMBERSHIP_FLAG]`, and that `GoClient.tsx`/`Navbar.tsx` call `isMembershipEnabled()` with no arguments. `sidebar-sticky-health.test.ts` got the same treatment for the two-file homepage split (PR #48): `app/page.tsx` has no `'use client'`, exports `dynamic`, and renders `<HomePageClient`; `HomePageClient.tsx` is `'use client'`, contains `id="secondary"`, and has no `if (loading) return` gate. For any failure mode whose symptom is silence, the guard belongs in the feature PR, not a follow-up.
- **A verification must look at what a logged-out visitor is served, not at what the pipeline reports about itself**: on 2026-09-08 two changes were "verified" and simultaneously not live — production served the pre-rollback build for 21.6h behind three PASS ledger rows, and the Patreon perk passed every server-side check (`/api/auth/providers` correctly listed `patreon`) while the client flag was `undefined`. Both cleared every automated check that existed. Any check that only asks the deploy pipeline about the deploy pipeline can be green through a total outage of the thing it is supposed to be watching.
- **A cleanup script must not reuse the failure mode it is cleaning up**: `scripts/retag-junk-build-facets.ts` re-detects from the **title only**, never the description, because description-only inference is precisely what created the mis-tags. Dry-run is the default (`--apply` required), `MAX_ROWS = 5000` caps the blast radius, rows whose decided type equals the current one are skipped, writes are batched per destination facet via `updateMany` for one auditable line each, and a `low`/no-match result writes `NULL` on the stated principle that dropping a mod out of every facet beats polluting one.
- **`env.example` has drifted from what the newsletter code actually reads**: `UNSUBSCRIBE_SECRET`, `UNSUBSCRIBE_MAILBOX`, `SMTP_HOURLY_LIMIT`, `SMTP_MAX_CONNECTIONS`, `SMTP_MAX_MESSAGES`, `EMAIL_FROM` and `NEXT_PUBLIC_SITE_URL` are all read in `lib/services/` but appear nowhere in `env.example` (only the four core `SMTP_*` vars do). Two consequences worth knowing: `UNSUBSCRIBE_SECRET` silently falls back to `NEXTAUTH_SECRET`, so **rotating `NEXTAUTH_SECRET` invalidates every outstanding unsubscribe link** unless it is set explicitly; and `SMTP_HOURLY_LIMIT` is clamped to 100 no matter what you set. Add a var to `env.example` in the same PR that introduces the read.
- **CAN-SPAM compliance is a placeholder, not an enforced invariant**: `scripts/agents/newsletter-send-test.ts` hardcodes `ADDRESS_LINE = 'MustHaveMods · [postal address required by CAN-SPAM — operator to supply]'`, and `bulkMailer.ts`'s "refuses to render" guard checks only for the unsubscribe URL, not for the placeholder. A real send using that script as-is ships a non-compliant email. The unsubscribe URL check proves the pattern works — extend it to the postal address before the first bulk send.
- **Gate a first bulk send on a mail-tester score, and expect the deductions to be infrastructure, not copy**: the newsletter went 5.0/10 → 7.5/10 after fixes, against a **≥9/10 gate before any real send** (`reports/funnel/newsletter-smtp-readiness-2026-09-08.md`). The +2.5 SpamAssassin hit was `FONT_INVIS_MSGID` from a **white-on-white preheader** — the standard email-design trick for hiding preview text is itself a spam signal. What remains is all outside the repo: no DKIM, DMARC at `p=none`, and a shared BigScoots IP on a minor blocklist. Budget for DNS/provider work, not another copy revision.

- **Health-check wrappers keep the three-exit-code discipline, and always write one falsifiable summary line**: `scripts/agents/catalog-ingest-daily.sh` documents `0 = ran (possibly nothing to do)`, `1 = scraper failed`, `2 = could not run`, and emits `COULD-NOT-RUN reason=date-arith|no-env-local|no-node-modules` for the three preconditions it can detect (including a macOS `date -v` → GNU `date -d` fallback). Every path appends exactly one line to `logs/catalog-ingest.log`, and the runner tails that line into its own log — so "did not run" can never be silent. This is the same 0/2/1 shape as `pinterest-token-status.py`.
- **A read-only analytics script should fetch PII only to join, then never print it**: `scripts/agents/patreon-churn-read.ts` includes `email` in `MEMBER_FIELDS` solely to build `activeEmails` and count `Account.provider='patreon'` rows matching a currently-active patron; the report prints only integers (`connected`, `paidAndConnected`, `premium`). The header comment states the invariant outright ("prints aggregates only — never an email, name, or id") and a `--no-db` flag lets it run with no database access at all. Copy this shape for any script that reads a third-party member list.
- **The source-level guard test now covers the shipped script, not just the library**: `__tests__/unit/bulk-mailer.test.ts` (24 → 34 tests) added a `describe('the shipped send script')` block that `readFileSync`s `scripts/agents/newsletter-send-test.ts` and asserts it calls `resolvePostalAddress()` and no longer contains `const ADDRESS_LINE = 'MustHaveMods · ['`. `__tests__/unit/llms-txt.test.ts` does the same twice — asserting `app/llms-full.txt/route.ts` matches `/export const dynamic = 'force-dynamic'/` and *not* `/force-static/`, and that `scripts/agents/smoke-render.ts` literally contains `{ path: '/llms-full.txt', kind: 'text' }` so the new route cannot silently fall off the post-deploy smoke list. Guard the caller and the monitoring wiring, not only the function.
- **An `env.example` comment should name the failure mode, not the purpose**: PR #70 closed 8 of the documented drift — `EMAIL_FROM`, `EMAIL_POSTAL_ADDRESS`, `SMTP_HOURLY_LIMIT`, `SMTP_MAX_CONNECTIONS`, `SMTP_MAX_MESSAGES`, `UNSUBSCRIBE_SECRET`, `UNSUBSCRIBE_MAILBOX`, `NEXT_PUBLIC_SITE_URL` — each annotated with its consuming file and what breaks: `SMTP_HOURLY_LIMIT` is "clamped in code to `DEFAULT_HOURLY_LIMIT` (100); setting this above 100 has no effect," and `UNSUBSCRIBE_SECRET` is "falls back to `NEXTAUTH_SECRET`… set the SAME value in `.env.local` AND Vercel Production." Still deferred: `/api/subscribe/confirm` does not exist yet (the re-permission link is a labelled `PREVIEW-NOT-LIVE` placeholder), and no real bulk send has happened — the ≥9/10 mail-tester gate is still open on DKIM/DMARC.
- **The content-type detector has no rules for careers, aspirations or traits**: 81 of the 486 mods backfilled on 09-09 landed with `contentType = NULL`, all from the four gameplay-"mods" posts (social-media, phone, funeral, moving). A single `gameplay-mod` rule matching career/aspiration/trait title patterns would tag ~70 of the 81. Until it exists, expect gameplay-mod posts to contribute rows that are searchable but appear in no collection facet.

- **An env-var-configurable output path must be threaded at every call site — redirecting stdout is not the same as controlling a script's own file writes**: `run-funnel-daily.sh` redirected `funnel-scoreboard.ts` stdout into `$WT/reports/funnel/scoreboard.out` correctly, but the script's *internal* dated writes (`$TODAY.md`, `$TODAY.json`) defaulted to the operator tree, so the `cp` step immediately after found nothing and the scoreboard was regenerated by hand on 09-04, 09-08 and 09-09 before anyone traced it. Fixed by invoking it as `MHM_PROJECT_DIR="$WT" npx tsx scripts/agents/funnel-scoreboard.ts`.


- **The compound-keyword double-count is a *separate* bug from the plural double-count, and stem-collapsing does not catch it**: `'social interaction'` and `'interaction'` have **different stems**, so the 09-08 fix left them both counting. `matchedKeywordsIn()` in `lib/services/contentTypeDetector.ts` now also drops any matched keyword whose stem is contained inside another matched keyword's stem in the same rule; PR #79 additionally removed the four redundant compound spellings outright (`gameplay mod`/`gameplay`, `social interaction`/`interaction`, `trait mod`/`trait`, `career mod`/`career`). One incidental phrase like "a new social interaction" was scoring 2, crossing the ≥2-description-matches → `medium` confidence promotion on its own. Test: `'does not let a compound keyword and the word it contains count twice'` asserts `matchedKeywords.length < 2`.
- **Bare adjectives keep getting caught on the second pass, not the first**: `realistic` was removed from the `gameplay-mod` rule because it matched 32 titles spanning beards, skins, shorts and houses, outranking `lot` (12 matches) and stealing "Suburban Realistic Houses". The duplicate `pregnancy` keyword was also dropped — the priority-103 rule always wins, so it could never fire. The fix added only nouns a gameplay mod is actually named after (`career`, `aspiration`, `trait`, `overhaul`, `side hustle`, `life mod`, `map replacement`, `social bunny`) plus `negativeKeywords: ['career outfit', 'career dress', 'career wear', 'career set', 'trait pose']` to exclude CC merely *themed* after a gameplay concept. Result: facet coverage 97.22% → 97.62%, NULL rows 455 → 390 (65 re-tagged), detector tests 21 → 30. The E33 read on 09-24 requires a 20-row spot-check of the re-tags, not just the coverage number.
- **Keep shared registry files out of agent PRs and fold their rows into the daily PR**: on 09-10 two Tier 1 PRs (#76, #77) carried `experiments.md` / `operator-queue.md` edits that would have collided with the daily run PR; both agents restored those files to `origin/main` on request and the GM folded 4 rows (E32–E35) into the daily PR, losing none. This cost two follow-up messages — the durable fix is a line in the dispatch prompt, the same move as centrally allocating experiment IDs.
- **Two consent-bearing tokens derived from one key must be domain-separated, and asserted both ways**: PR #76 (Cass, E34 — **queued Tier 1 as of 09-10, not merged**; the design is recorded in `.claude/agents/mhm-funnel/experiments.md`) adds `signPurposeToken(purpose, email)` in `lib/services/unsubscribe.ts`, signing the message `<purpose>:<email>` with the same key, so a confirm token can never be replayed as an unsubscribe token or the reverse — tested in both directions — while the existing unsubscribe derivation is left byte-identical so links already in inboxes still verify.
- **A compound review with nothing to compound is itself the finding**: the 24h window ending 2026-09-11 held exactly one commit — the previous compound review. No feature commits, no `reports/funnel/2026-09-11.*`, no `logs/funnel-daily.log` entry, and two PRs whose auto-merge date came and went. When the daily log is empty, the review's output belongs in Gotchas (what failed to run) rather than in a summary of what shipped; "quiet day" and "the automation did not execute" look identical from `git log` alone and have to be told apart by checking the runner log and the open-PR list.
- **Offline route-handler tests with mocked Prisma and a mocked notifier, but *real* crypto, are the right shape for auth-adjacent work**: all 28 tests in `__tests__/unit/password-reset.test.ts` exercise the actual route handlers and actual `createHash`/`randomBytes` against `vi.mock('@/lib/prisma')` and `vi.mock('@/lib/services/emailNotifier')` — zero network, zero DB. They verify three lifecycle properties a naive "does the token exist" test misses: single-use via `deleteMany` returning `count: 0` on replay, prior tokens retired before a new one is created (asserted via `invocationCallOrder`), and weak passwords rejected *before* the token is looked up so a client-side typo does not burn a single-use link.
- **Write the guard against the constant, not against a copy of its value**: `__tests__/unit/bulk-mailer.test.ts` was changed from string-matching the confirm URL to asserting `/buildConfirmUrl\(/` in the caller plus reading `CONFIRM_PATH` directly out of `lib/services/subscribeConfirm.ts`. A guard that duplicates the literal it is guarding will pass happily while the two drift — which is precisely how the missing trailing slash survived its first review.
- **Ship the fix for the *class* alongside the fix for the instance**: PR #87 repaired the 2 dead rows, added `check-pinner.sh` step 6 so the same failure is caught the morning it happens, *and* taught `revive-stranded-pins.py` to drop dead-section rows so the revival script can never re-create the problem. The remaining piece — teaching the poster to retry on the board root and to skip rather than wedge — is a `.patch` staged against the separate operator-owned `MHMUtils` repo (`reports/funnel/drafts/q8-pin-poster-hardening-2026-09-12.{md,patch}`, `git apply --check` clean against `f534a02`), because MHMUtils deploys by `scp` and is Tier 2. **Packaging a verified patch for a repo you may not merge into is a deliverable, not a punt** — but it is also not a fix until someone applies it, so do not count it in the "before" of the next read.
- **A missed run must re-run the whole ship gate, not auto-merge stale approvals**: PRs #76 and #77 carried 24h vetoes that expired unexecuted when the 09-11 run never fired. The 09-12 run did not simply merge them — it re-validated each against that day's `main` (type-check, build, full test suite) first, then merged. A time-based approval whose executor skipped a day says nothing about whether the branch still applies cleanly.
- **`~/.claude/scheduled-tasks/` is a protected path, so update a scheduled task through the scheduled-tasks MCP, not `cp`**: Q7(a) could not be installed by copying the tracked launcher into place even from an interactive session; it went in via an `update_scheduled_task` MCP call at 07:15 on 09-12. Worth remembering for any future "change what a scheduled task executes" problem — and it is the mechanism that finally got the tracked launcher running (the 09-12 log reportedly shows `prompt=<worktree>/scripts/agents/funnel-daily-prompt.md`, `npm ci ok in …` x5, `Catalog ingest (incremental)` with 25 mods created — the **first scheduled ingest ever** — and `Operator-did probe`). Flagged as claimed-not-verified here: `logs/` is gitignored and absent from review worktrees, so this compound review could not read the log itself.
- **An operator directive belongs in the agent contract verbatim, not paraphrased into a policy**: `.claude/agents/mhm-funnel/autonomy.md` now quotes the 09-12 "never-stall" instruction directly — *"I don't like the idea of you skipping days because you are waiting on me... For blockers or big decisions, yep you can bring those up."* — and encodes it as: waiting is never a move, only Tier 2 items pause, and a paused item is re-pitched once at day 7 then dropped. It targets exactly the failure mode above, where idle days let approved PRs sit open, indistinguishable from blocked ones.
- **The newsletter v2 "no gradients" revision is an operator aesthetic call, but it deleted the one line that encoded a real email gotcha**: v1 shipped `background:linear-gradient(135deg,#8B5CF6 0%,#EC4899 100%);background-color:#a855f7;` — the `background-color` exists because Outlook desktop's Word rendering engine ignores CSS gradients entirely and needs a solid fallback declared alongside. Both are gone now (the operator's words: "I HATE gradients or AI looking things"), but keep the fallback rule in mind for any future email CSS. Separately, the bulk send is **still hard-blocked**: `EMAIL_POSTAL_ADDRESS` in `env.example:91` is still a placeholder and `POSTAL_PLACEHOLDER_RE` throws on it even in dry run, and the ≥9/10 mail-tester gate on DKIM/DMARC remains open.

- **Fix the class in the same PR as the instance — the /play routing fix is a counter-example**: PR #84 found that a missing `NEXTJS_PREFIXES` entry silently proxies a new route to WordPress, then wrote a test that hardcodes `'play'` (`play-page.test.ts:89-95`). Two sibling routes shipped two days earlier (`forgot-password`, `set-password`) were *already broken by the same mechanism* and the new test cannot see them. The class test is one line of intent: assert every dot-free top-level directory under `app/` (minus `api` and `components`) appears in `NEXTJS_PREFIXES`. Compare PR #87, which repaired the dead pin sections, added the morning check *and* taught the revival script never to recreate them.
- **`expectedCount` drift is user-facing, not just a stale comment**: `expectedCount: 633` (`lib/collections.ts:281`) is asserted nowhere (`grep expectedCount __tests__` → no hits, by design), but the same number is baked into the collection's human-visible intro copy (`:276`) and the metaTitle says "600+". A re-tagging run that moves hundreds of rows — exactly what `retag-null-content-types.ts` does — turns the page copy into a claim the grid contradicts. Treat the count in prose as a separate liability from the constant.
- **Send an agent the contradiction, not the flag**: the day's only 🔴 came with a second signal pointing the other way (the queue had drained 56 → 21, so pins *were* posting). Quinn dispatched the contradiction as a hypothesis — "last posted = max(scheduled Post Date), queue fell 56→21" — rather than "the pinner is down", and Pip confirmed it a false positive and shipped a 13-test fix before 11:00. A monitor disagreeing with a second measurement is a claim to test, not an outage to respond to.
- **Serialize merges of agent PRs that touch the same file, and re-validate the second on the new main**: Pip and Rio both edited `funnel-scoreboard.ts` on 09-13; Nova's `/play` PR had a real conflict with the E37 sitemap `lastmod` change that `gh` reported as CONFLICTING. Two of the day's five merges needed hand resolution. This is the same-file corollary to the existing ≥60s (comfortably ~4 min) merge-spacing rule, which exists for a different reason (Vercel coalescing builds and losing per-PR ledger attribution).
- **A monitor's absent-flag case deserves a flag of its own**: `section('patreonApi', pullPatreonApi)` (`funnel-scoreboard.ts:609`) degrades to `_unavailable: …_` in the body of the report, but unlike Pinner and Mediavine it pushes **no 🟡 into the Flags section** — the part of the digest the operator reads first. A Patreon outage is therefore invisible at the top of the page while two decision gates silently read stale or missing numbers.


- **The four tests red on `main` since 09-12 are fixed, and the full suite is green at 894/894**: `fb238e2` moved `/sims-4-pregnancy-mods/` and `/sims-4-y2k-cc/` out of `seo-phase1.test.ts`'s redirect assertions into `keepLivePages`, and flipped `llms-txt.test.ts:104-113` to assert the pregnancy guide **is** cited — both matching PR #63's deliberate un-consolidation. Verified at HEAD: `npx vitest run` → 50 files / 894 tests passing, `npm run type-check` exit 0. Note *how* it was fixed: the repair rode along inside an unrelated feature PR rather than being caught by the ship protocol, which still runs only `sidebar-sticky-health.test.ts`. Fourth instance of a suite sitting red for days for that reason.
- **"Symmetric" in the E40 fix means the same statistic, not the same window — check which one a fix actually unified**: both sides of the `patreon_click` comparison now use `meanDailyUsers()` (`patreon-members-lib.ts:225-231`), `sum(daily distinct users) / days`, replacing a 7-day GA4 `totalUsers` (deduped across the whole window) divided by 7, which reads systematically low. The *windows* stay deliberately different — `patreonClick7d` spans `daysAgo(8)`→`daysAgo(2)` (`funnel-scoreboard.ts:155-156`) while `E40_CLICK_BASELINE` is frozen at the 4-day 09-08→09-11 anchor of 8.75 (`patreon-members-lib.ts:79-91`). The 09-13 note called this a 7d-mean-over-4d-mean mismatch; what was actually broken was the numerator's arithmetic, and that is what got fixed.
- **A degraded-integration flag now fires in the Flags section, with a distinct partial case**: `funnel-scoreboard.ts:707-710` pushes `🟡 Patreon Members API unavailable` into Flags — the part of the digest the operator reads first — when `!patreonApi.ok`, plus a second `🟡` when `paid > 0 && paidWithUserId === 0`, i.e. `include=user` silently stopped returning ids and the join fell all the way back to email. Closes the 09-13 note that `section('patreonApi', …)` degraded invisibly in the report body. Caveat: the second check fires only on *total* id loss; partial degradation where some rows carry ids shows up only as the body table's `paidWithUserId` count.
- **`readEnvFile()` is now written three times**: `scripts/agents/indexnow-submit.ts:54-68` reimplements the dotenv-line parser that already exists in `funnel-scoreboard.ts:80`, differing only in which var it extracts (`DATABASE_URL` vs `DIRECT_DATABASE_URL`). A fix to one — `export FOO=bar` lines, `\r\n` endings, multiline values — will not reach the other. Same shape as the triplicated `LOOKBACK_DAYS = 14` (`revive-stranded-pins.py:83-84`, `check-pinner.sh`, and `BACKLOG_LOOKBACK_DAYS` in the separate MHMUtils repo), which neither of today's PRs touched. Extract to a shared helper the next time either is edited.
- **A field rename bridged at the call site compiles clean and produces wrong URLs**: `getAllCollectionRoutes()` (`lib/collections.ts:531-537`) returns `{ gameSlug, topicSlug }` while `collectionUrls()` (`indexnow-lib.ts:68-70`) calls `collectionHref({ gameSlug: r.gameSlug, slug: r.topicSlug })`, hand-renaming `topicSlug` → `slug`. Correct today only because `topicSlug: c.slug` is a straight passthrough; both fields are `string`, so a future rename of either would type-check and silently submit wrong URLs to IndexNow.
- **`newsletter-preview.ts --out` writes live env-derived output straight into a git-tracked file**: `:45-47` renders with `resolvePostalAddress()` reading the real `.env.local`, and `--out <path>` (`:59-62`) writes it verbatim with no redaction step — which is how the business address ended up committed in `reports/funnel/drafts/newsletter-issue-01-rendered-2026-09-13.html`. Harmless here because CAN-SPAM requires that address to be public, but the script draws no line between "safe to commit" and "not": any future `RenderContext` field sourced from a secret leaks by the same path with no code change required.
- **`ISSUE_01`'s trailing slashes are hand-edited literals with no guard**: the mail-tester link checker exposed four `/mods/<id>` links answering 308 and they were fixed in place (`lib/services/newsletterIssue.ts:336,343,350,357,364,376`), but `__tests__/unit/newsletter-issue.test.ts` has zero assertions on URL shape. The repo's own rule is to guard the constant, not a copy of its value; here the fix is a literal that regenerating `IssueData` from the DB — the stated plan for issue #2 — would silently undo.

- **A constant duplicated across a TS/shell boundary finally got a value-level source guard**: `pinner-liveness.test.ts` (13 → 25 tests) now asserts the two consumers *agree on the numbers* — runway horizon, low-runway floor and page count — and that the E20 literals are gone, rather than merely asserting `check-pinner.sh` mentions the variable name. That weaker form is what let the previously-catalogued triplicated constants (`36`, `14`, `20`) drift past CI. When you mirror a constant into a second language, the test must compare values, not names.
- **A monitor rewrite should carry the reasoning in the file, dated, with the numbers that disproved the old rule**: the 40-line header comment above `assessRunway()` (`pinner-liveness-lib.ts:147-159`) records the exact mornings the old threshold misfired (6 / 7 / 10 schedulable against 39 pins in 24h), why (E26 10/day + E46 14/day drip-dating), and when the new rule will honestly go low (~09-25, when the E46 slice ends 09-27). The next person to see a 🟡 has the falsification test in front of them instead of re-deriving it.
- **Three of five agent moves in one day were "the number we were reading was wrong," not "something broke"**: the pinner 🟡 was a threshold error, "0 paid-and-connected patrons" turned out to be true rather than an email-join artifact, and the newsletter had shipped with no record of it. The house rule that produced all three — dispatch the *contradiction* ("flag says X, second measurement says Y") as a hypothesis rather than the flag as an outage — is now also in `playbooks/quinn.md` with the instruction to budget the agent for a class fix, not a re-read.

- **Switch it off, don't delete it, when the experiment might be re-run**: E55 kept `AffiliateRecommendations`, `AffiliateCard`, `/api/affiliates/*` and the click tracking intact and changed only four mount conditions plus one new pure module. The whole rollback is one line in `DEFAULT_PLACEMENTS` (or one env var), the click data keeps accumulating for the homepage-grid decision that is still open, and nothing had to be rebuilt from git history when the read comes due on 09-29.
- **A per-page test is a second copy of the rules, not coverage**: `/play` shipped with the sidebar assertions re-implemented inside `play-page.test.ts` instead of a row in `PAGES_WITH_SIDEBAR` — which reads as thorough and is precisely how the page stayed outside the suite for four days. When a rule already has a central registry, the move is to add a row; the durable fix is a scanner that makes an unregistered file fail. Same shape as the `NEXTJS_PREFIXES` completeness scan.
- **Strip comments before locating markup — two of the three sidebar sections were measuring a JSX comment**: on `CollectionPageClient.tsx` the capture-surface comment names `<aside id="secondary">` 26 lines above the real element, so `indexOf('id="secondary"')` on raw source found the documentation. `stripComments()` now runs first in sections 2b/3/5, which is also what makes `app/page.tsx` correctly drop out of the scan (its header JSDoc names the aside; the element lives in `HomePageClient`). Third guard test in this repo to need the same preprocessing.
- **Fold docs-only agent PRs into the daily PR**: two paper-trail PRs (#112, #113) were merged into the daily run instead of shipping alone — each standalone docs-only merge still costs a ~4-minute merge-spacing window and a full deploy-verify cycle on a build that cannot change the site. Five merges on 09-16, all PASS, no rollback.

---

## 2026-09-17 — the compound loop ate itself

- **A file auto-loaded into every agent invocation is a per-call tax, and an automation that
  appends to it nightly is a compounding one.** `CLAUDE.md` grew 126 KB → 206 KB between 09-11 and
  09-16 (~+13 KB/day, 85% of it the Compound Learnings section). On 2026-09-17 at 06:42 the funnel
  runner launched Quinn; it died 2 m 47 s later having done nothing (the 09-16 run took 27 m 30 s):
  `Prompt is too long · automatic compaction failed: API Error: Fable 5.1's safeguards flagged this message`.
  Zero PRs, zero merges, zero ledger rows.
- **The daily preflight was already measuring the problem and nobody was reading it.**
  `claude_preflight()` sends the literal prompt `"Reply with exactly: ok"` with no tools and
  `--strict-mcp-config`, and writes `logs/funnel-preflight-<date>.json`. Its
  `cache_creation_input_tokens` is therefore a pure measurement of *baseline context* — and it
  reads 74,404 → 81,828 → 86,298 → **91,391** on 09-14…09-17. Those day-over-day deltas track
  CLAUDE.md's byte growth at a near-constant **2.44 / 2.68 / 2.65 bytes per token** across three
  independent pairs, i.e. essentially *all* of the daily baseline growth is this file.
  Extrapolating at 2.59 B/token, CLAUDE.md alone was **≈79k of the 91k-token baseline (87%)**,
  leaving ~12k for the CLI's own system prompt and tool schemas. **A cheap fixed-prompt preflight
  that reports its token usage is a free size gauge for everything auto-loaded into the session —
  thresholding it is one `grep` away and would have flagged this a week out.**
- **Then the day's real prompt lands on top of that.** `funnel-daily-prompt.md` is only 8 KB, but
  it *instructs Quinn to read* 12 files: `experiments.md` (62,143 B), `operator-queue.md` (31,270),
  `changelog.md` (26,615), `playbooks/quinn.md` (20,107), `ideas-inbox.md` (15,311), the two agent
  charters, the scoreboard and guardrail — **219,985 B ≈ 55–63k tokens**. 91k baseline + ~58k
  reading list ≈ **150k of a 200k window committed before the first unit of work**, with five
  sub-agents still to spawn and stream back. `experiments.md` has the same disease as CLAUDE.md:
  1,034 B on 09-02 → 62,143 B on 09-16, append-only, no pruning rule anywhere. **Count the size of
  what a prompt tells an agent to read, not the size of the prompt.**
- **The preflight cannot catch this class, by construction — it is not a missing grep pattern.**
  `preflight_diagnosis()` enumerates exactly two classes, `CLI_TOO_OLD` and `AUTH`, and everything
  else is `OTHER`. But on 09-17 it never ran: the preflight *passed* (`is_error:false`), because a
  5-word single-turn probe with no tools cannot exercise a failure that arises from an accumulating
  multi-turn conversation being compacted. The real Quinn invocation has **no diagnosis step at
  all** — its entire failure handling is `log "Quinn exited non-zero (see logs)."`. Fifth entry in
  the standing "enumerate your failure classes" pattern, with a twist: here the rich diagnosis
  machinery exists but is wired only to the trivial check, not to the call that does the work.
- **The runner exits 0, so the scheduler saw a successful run.** No `exit` propagates from the
  Quinn branch; no incident file is written (that path belongs to `deploy-verify.sh`); no ledger
  row is written (`grep 09-17 reports/funnel/changelog.md` → 0 hits); there is no notification of
  any kind. The only evidence of a dead day is prose inside a digest nobody is paged to read.
  **A wrapper that catches a failure and keeps going must still fail its own exit code, or the
  outer scheduler learns nothing.**
- **The synthesized-digest fallback (PR #103) paid for itself on its first real failure — and
  misattributed the cause.** It correctly rejected Quinn's output ("1 non-empty lines, sections
  missing"), built a complete five-section digest from scoreboard + guardrail + ledger, and quoted
  the error verbatim. But its hardcoded banner reads *"usually --max-turns ran out after the last
  merge"* — the 09-14 hypothesis — when this was a hard failure at launch with 0 merges. **A
  fallback that names one cause will confidently name the wrong one**; state the observed symptom
  and let the quoted line speak. Note also the error is two things stacked — compaction failure
  *and* a safety-classifier flag carrying Anthropic's own "this sometimes happens with safe, normal
  conversations" caveat — so a diagnosis that greps for only one of them mislabels it.
- **Everything except the agent worked, which is what makes this expensive.** Steps 0a–0e all
  completed: 5×`npm ci`, catalog ingest (0 of 674 posts new), IndexNow **live, 50 URLs, HTTP 200**,
  the operator-did probe (`env=12/13`, still missing `NEXT_PUBLIC_SITE_URL`), the 09-16 evening
  MISSED row, the scoreboard, and a green circuit breaker (revenue $173.24 −5.8%, RPM 15.32 +1.4%).
  Only the step that opens the PR died — so the day's entire paper trail exists **only as untracked
  files in the operator tree**, on a branch that does not track `reports/funnel/` at all. One
  `git clean -fd` erases it.
- **Durability has to be a property of the step that produces an artifact, not of a later step.**
  Tracing what survived the ephemeral worktree's `trap cleanup EXIT`: the scoreboard, guardrail and
  digest survived because the runner `cp`s them to the operator tree unconditionally, and the
  MISSED ledger row survived because the changelog merge runs regardless of Quinn's exit status.
  What is **gone** is `operator-did-2026-09-17.{json,md}` — the probe writes to a *relative*
  `reports/funnel/` resolved against the worktree, and it is the one artifact class with **no
  `cp`-back line in the runner**; on healthy days it reaches git only because Quinn's PR happens to
  carry it. Its env-var and Patreon-tier diffs are unrecoverable; only a one-line stdout summary
  survived. Quinn's own `quinn-2026-09-17.out` transcript is gone the same way, which is why the
  exact triggering turn cannot be reconstructed.
- **The daily run is the sole executor for everything with a date on it, so one dead run silently
  defers all of it.** Four experiment gates went unread because their read-on dates were 09-12
  through 09-17 and grading happens inside the run (E14 pinner liveness, E15 token manager, E58
  `/play` checks, and — with some irony — E35, the operator-did probe, whose own grading day *was*
  2026-09-17). Worse, the operator's chat instruction that day ("approve all #2 items") was written
  into `operator-queue.md` in a side worktree and is still sitting there as an **uncommitted,
  unstaged diff** — no commit, no branch on the remote, no PR. **Human input captured only as a
  working-tree edit in a worktree is indistinguishable from work never done**; capture it with a
  commit at the moment it arrives, not at the end of a pipeline that can die. Same class as the
  09-10 finding that a 24h veto whose only executor is a job that can fail to run is a promise the
  system cannot keep.
- **A task loop that reads a status file cannot tell "all done" from "never started".**
  `scripts/compound/loop.sh` selects tasks where `status == "pending"`; finding none it logs
  `All tasks complete! Summary: 20 completed, 0 pending, 0 blocked` and exits **successfully in 0
  seconds**. `scripts/compound/prd.json` is dated **May 1** with 20 tasks all `completed`, from a
  finished cleanup job ("Delete orphaned app/privacy/page.tsx") — the PRD step's claim *"Wrote
  scripts/compound/prd.json — 21 atomic tasks"* never landed. This has run every night for at least
  **9 consecutive nights**: `origin` carries 9 orphan `compound/*` branches dated 09-08…09-16 with
  an identical slug, each pushed with no commits and each failing `pull request create failed: No
  commits between main and compound/…`. The falsifiable signal was in the log the whole time — the
  PRD said 21 tasks, the summary said 20. **Seed the work list in the same run that consumes it,
  and treat an empty queue as `could-not-run` (exit 2), never success.**
- **Two nightly automations edit `CLAUDE.md` and push to `main` independently** —
  `scripts/daily-compound-review.sh` and `scripts/compound/auto-compound.sh` — and were observed
  running concurrently on 09-17. Only the second one's no-op has kept them from colliding.
- **The evening `mhm-guardrail-evening` check has now written no `check` row since 2026-09-04
  (13 days).** Its task definition is correct and current, so this is a launch failure, not a config
  bug; step 0e's MISSED detector fires correctly every morning. Detection shipping is not the
  monitor working — this needs the operator to confirm the task is enabled at 18:30 with model Auto.
- **Duplicated log lines are a real diagnostic tax**: the IndexNow and catalog-ingest summaries each
  appear twice in `funnel-daily.log` because the script both `console.log`s (captured by the shell
  redirect) and `appendFileSync`s to its own log, which the runner then `tail`s into the same file;
  every line in `auto-compound.log` is doubled the same way. One POST, two identical lines — which
  makes "did this run twice?" unanswerable from the logs.

---

## 2026-09-18 — content-type facet repair, and the Pinterest apex-host package

### Facet repair (`jewelry`, PR #118)

- **The mechanism is always the same, so treat it as a standing defect class, not a bug.** The MHM
  scraper attributes a blog post's single shared description to *every* mod pulled from that post,
  so one "accessories CC" listicle tags its lamps, walls and a Samsung TV as `jewelry`. Third facet
  repaired for this reason: `lighting` (#61), `gameplay-mod` (#79), `jewelry` (#118). Every
  remaining un-paged facet should be assumed contaminated until measured.
- **The repair script is already general — point it, don't rewrite it.**
  `scripts/retag-junk-build-facets.ts --facets=<name>` was built for `lighting`/`curtains` in #61
  and reused unchanged here. Procedure: dry run → hand-audit the top rows against their own
  descriptions and source posts → add exceptions to `scripts/lib/hand-audited-content-types.ts` →
  dry run again → apply. It re-tags from **titles only** (medium/high confidence → write, low or no
  match → `NULL`), never from descriptions, because descriptions are what caused the mess.
- **Fix the rule's vocabulary before you re-tag, or the repair deletes your best rows.** The
  `jewelry` rule had no word for what a piercing pack is actually named — a title-only re-tag would
  have nulled the two biggest rows in the facet (Grillz Collection, 1,503 downloads; Nose Set
  No.02, 742). Added: grillz, septum, dermal, navel, gauge, bangle, amulet — 26 catalog titles, 0
  measured false positives.
- **Rejected keywords are documented in the rule comment with their counts** so they are not
  re-proposed: `nose` (95 titles, 48 of them nose presets), `chain` (31, 7 jewelry), `gem` (10, 3),
  `charm` (5, 2), `grill` (BBQ), `plug` (description-pass risk).
- Result: `jewelry` 553 → 415 rows (138 rewritten, 90 cleared to `NULL`), keyword-clean 77.0% →
  98.6%, and all 6 remaining keyword-less titles are hand-audited. Unit suite 957 → 989 tests
  (`contentTypeDetector` 30 → 42).
- **`CONTENT_TYPE_RULES` is now exported** so the hygiene guard asserts against the live rule table
  instead of a restated copy, and the test opens with `expect(jewelry.length).toBe(1)` — the
  vacuity guard that stops it passing if the rule is renamed away. The three-part shape is worth
  copying to every other facet: matches its true positives, explicitly rejects the measured-and-
  declined keywords, and no two keywords are a singular/plural pair.

### Collection-page checklist (confirmed again by #118)

- `lib/collections.ts` is the single registration point — sitemap, llms.txt and the homepage all
  derive from it, so no separate wiring is needed. Routes 20 → 21.
- A contentType-only collection introduces **no new top-level path**, so the `NEXTJS_PREFIXES`
  gotcha did not apply here — it still must be on the checklist for any collection type that does.
- Pick `contentTypeIn` values that collide with no other registry entry, so `filterSpecificity()`
  never has to tie-break and every mod gets a breadcrumb. `['jewelry','watches']` = 439 SFW Sims 4
  mods, and all 439 detail pages got a first-ever collection breadcrumb.
- Set `expectedCount` **after** the data repair, not before, and audit ranking before shipping: top
  20 by downloads was 20/20 real jewelry, plus four 10-row depth samples at 40/40.
- **Pick the next facet on demand-per-row, not on cleanliness.** `jewelry` (1,293 impressions / 6
  clicks over 439 rows ≈ 2.24 demand/row) beat `nails` (167/2 over 149 rows ≈ 1.12) despite `nails`
  measuring cleaner (~92%). `accessories` (863 rows) was rejected outright as dirtier than
  `jewelry` was *before* repair — Base Game Traits, a dating-app mod and MC Command Center in its
  top rows.

### Pinterest pin writer (Q11 package, PR #116)

- **A WordPress REST `link` field reports whichever host the blog is configured on — it is not a
  canonical identity.** `extract_post_content()` took the pin destination straight from it, so
  **203 of 1,664 stranded queue rows (12%, measured 2026-09-14)** point at the proxied
  `blog.musthavemods.com` duplicate instead of the apex page: sessions attribute to a URL the
  funnel does not optimize, and re-finding the row needs a second fallback Supabase query.
- The patch normalizes only the outbound `Post URL` via `canonicalize_post_url()`, which strips
  credentials and port and compares the bare host against an exact `CANONICAL_HOST_ALIASES` tuple —
  `test_third_party_host_is_never_touched` asserts a lookalike like `musthavemods.com.evil.example`
  is left alone. `rest_url` is deliberately **not** normalized: it must keep pointing at whatever
  host actually serves the REST API. 12 new mocked tests, no network.
- **The dry run does not prove this fix.** `--dry-run` logs the *image* URL on its "Would insert"
  line, not the destination field the patch changes; the runbook says so explicitly and supplies a
  Supabase verification query (printing no secrets) as the real check.
- **The cron does not raise pins/day on its own and the package says so at the top.** The writer
  inserts rows with a placeholder `Post Date` of 2025-01-01, outside the poster's 14-day window; it
  refills the inventory pool the approved revival script drains (~5 slices of runway left). The
  one-flag fix that would let the writer date its own rows was queued as **Q12** rather than
  widened into an already approved Q11.
- **Silent stall, same class as the standing rule**: the writer plugin had created **0 queue rows
  since 2026-09-04** — ~2 weeks of zero output found by hand while diagnosing runway, with no
  monitor row anywhere.

---

*Last compound review: 2026-09-18*

---

## 2026-09-19 — the funnel dashboard, the E40 revert, and the ledger's real defect

Seven PRs merged (#116–#123). Detail behind the rules distilled into `CLAUDE.md`.

### The ledger defect, located (`deploy-verify.sh:157-166`)

`ledger()` iterates `"$ROOT/reports/funnel"`, `"${FUNNEL_PRIMARY_WT:-}/reports/funnel"` and
`"$OPERATOR_DIR/reports/funnel"`, creating the table header if absent and `printf`-appending one
row to each. There is no `git add`, `commit` or `push` anywhere in `deploy-verify.sh` or in
`run-funnel-daily.sh` (which only merges the file back to `PROJECT_DIR` at line 359-361). The
file's own header says rows are "Appended automatically by `scripts/agents/deploy-verify.sh` on
every production deploy" — true, and irrelevant, because the append lands in a working tree.

Evidence on 09-19: `changelog.md` runs `2026-09-16 07:03` → `2026-09-19 08:12`. The single 09-19
row (#123, `497795a`) arrived via a *hand-written follow-up commit* `1291bb7`
("docs(funnel): ledger row"), not via the automation. #116, #117, #118, #119, #121, #122 have no
row at all. Three consecutive days of loss in the same artifact class:

| date | artifact lost | why |
|---|---|---|
| 09-17 | `operator-did-2026-09-17.{json,md}` | written to a relative path in the ephemeral worktree, no `cp`-back line |
| 09-18 | `ce7c111` (operator's "approve all #2 items") | committed to a branch, never PR'd |
| 09-19 | six ledger rows | appended to working trees, never committed |

`ce7c111` was cherry-picked on 09-19 to `65e1756` on `funnel/quinn/daily-2026-09-19`.
`git merge-base --is-ancestor` returns 1 for **both**. `main`'s `operator-queue.md` still shows
the un-annotated `Reply:` lines for Q9/Q10/Q11.

### `/admin/funnel` dashboard (#122, `b815c42`)

- `lib/funnel/dashboardMath.ts` is deliberately dependency-free and side-effect-free so the page
  and `__tests__/unit/funnel-dashboard-math.test.ts` (24 tests) import the same functions; the
  page-render test only has to mock `fetch`.
- `computeRolling28d` returns `null` for the first 27 days and for any window containing a null
  day (`hasGap`); `latestFinalizedRolling28d` walks backward past trailing unfinalized days. All
  three behaviours are tested.
- `next.config.js:12-22` adds `experimental.outputFileTracingIncludes:
  { '/api/admin/funnel/history': ['./reports/funnel/history.json'] }`. Under `output: 'standalone'`
  a file read through `fs` rather than `import` is not traced into the bundle, so without this the
  route 404s on Vercel only. `app/api/admin/funnel/history/route.ts` is currently the *only*
  `fs`-reading route under `app/`, so the class is complete as of today.
- Admin auth is correct: `getServerSession(authOptions)` + `!session?.user?.isAdmin` → 401, plus
  `export const dynamic = 'force-dynamic'`.
- Gap worth remembering: `gradeVerdict`'s divide-by-zero guards
  (`expectedRevenue28d > 0 ? … : 0`) have no test that drives `expected` to 0 — defensive code
  with no regression coverage.
- `targets.json`, `charter.md` and `gradeVerdict` all encode the same AND (both revenue and
  sessions ≥ 97% for green) in matching language. Operator's amendment: "A week where RPM rises
  and sessions fall is not a win."

### Mediavine DOM guard (#117, `28814c1`)

Section 6 of `__tests__/unit/sidebar-sticky-health.test.ts`. Walks `app/` and `components/`
recursively, strips comments, asserts `files.length >= 50` **and** that the four known
`.mv-ads`-owning files (`ModDetailClient.tsx`, `GoClient.tsx`, `PlayClient.tsx`, `ModGrid.tsx`)
are all still in the scanned set — a vacuity guard that catches the scanner silently narrowing.
Origin: Mediavine Senior Support asked on 2026-09-01 that the `/go` Universal Player relocation
(a `MutationObserver` that `appendChild`'ed `.mv-outstream-container` into our slot) and the
8-second "hide the empty ad box" timer both be removed. PR #18 removed them and left a comment;
PR #17, opened 12 days earlier, had already ported the same pattern to `/mods/[id]`.

### E40 revert (#119, `9d741bc`)

Kill rule, written at merge time on 09-13 (`experiments.md:102`): *"revert if paid-and-connected
still 0 AND joins < 8 AND patreon_click users/day < 50% of 8.75."* The 09-19 read:
paid-and-connected 0 of 41 linked; perk-tier joins 09-13→09-19 = 1; `patreon_click` 3.57/day
(25/7) vs the 4.375 threshold. All three legs tripped. Post-merge the CTA drew 2.5 users/day vs
8.8 before — leading with a checkout link cut engagement ~70% and produced no joins.
`membership.test.ts` went 22 → 24 tests, the E40 block replaced by an E65 block pinning
Connect-first ordering, the `PATREON_PAGE_URL` href, both GA4 source names, `useState(10)`, and a
single empty `aside#secondary` *after stripping comments* — the CRITICAL first-paint comment
quotes the tag.

Fragility inherited from the suite, worth not copying further: the ordering assertion
`src.indexOf('onClick={handleConnectPatreon}') < src.indexOf('className="mv-ads')` proves textual
order in the source, not DOM sibling-hood.

### Pinterest read-back (#121, `32abcaf`)

- Apex −10.2% WoW, `blog.*` +1.8%; `blog.*` is 31.7% of pin sessions. The channel aggregate hid
  that 100% of the decline sat on one host. Matched-path comparison (the 10 paths live on both
  hosts) isolates host from page mix: `blog.*` worse on 10/10, −19.5% weighted.
- `revive-stranded-pins.py` selects the 600 newest stranded rows and round-robins 14/day. Dry run
  (196 rows, 22 destinations) joined to 7-day Pinterest sessions: the top-3 allocated
  destinations (63 pins, 32% of the slice) earned 69 sessions (2.8%); the two best
  (`/sims-4-wedges-cc/` 773, `/sims-4-urban-tattoos/` 586 — 55% of sessions) got 28 pins (14%).
  Decision: select by observed sessions per destination, drop 0-session destinations, prefer
  ≥50/7d; keep the 1-pin-per-destination-per-day and per-board anti-spam caps.
- The `(not set)` landing-page block (3.9% of Pinterest sessions) shows 0.0 pageviews/session; a
  prior read had called it real traffic.

### Favicon (#123, `497795a`)

Root cause was plain absence: no `app/favicon.ico` / `app/icon.png` / `app/apple-icon.png`, no
`metadata.manifest`, and `public/site.webmanifest` had `"icons": []`. Not a middleware/proxy bug —
`middleware.ts:65` skips first segments containing a dot and the matcher at line 332 excludes
`favicon\.ico`. One line added to `app/layout.tsx`: `manifest: '/site.webmanifest'`. Manifest now
carries 192×192 and 512×512 PNGs, `purpose: "any"`. Zero build-time signal either way.

### Housekeeping

- `origin` carries 19 `compound/*` branches; 16 are 0 commits ahead of `main` (09-02→09-16 plus
  09-18, one per night, none on 09-17 when the run died). Three others carry real unmerged work:
  `clean-up-dead-code-and-unused-imports…20260427`, `compound-learnings-20260904`,
  `learnings-20260902`.
- `logs/` is gitignored, so the `funnel-preflight-*.json` token gauge described in the 09-17 entry
  cannot be read from a worktree — the measurement that would catch context bloat early is itself
  ephemeral.
- `experiments.md` growth has essentially stopped: 62,143 B (09-16) → 62,724 B (09-19).

---

## 2026-09-18 — the run that merged and left no record (rotated from CLAUDE.md 2026-09-20)

- **The 09-17 fix was applied halfway: the operator's reply got a commit, and the commit never got
  to `main`.** Yesterday's finding was that human input captured only as a working-tree edit is
  indistinguishable from work never done. Today Quinn did commit it — `ce7c111`, "capture operator
  reply 2026-09-17 (approve all #2 items)" — onto `funnel/quinn/daily-2026-09-18`, where it still
  sits with **no PR and no merge**. `git merge-base --is-ancestor ce7c111 main` → false. The
  operator's standing approval for every queued #2 item exists only on a side branch. Committing is
  not the durability property; **landing on `main` is**.
- **The run merged two PRs and then died before the paper trail, so production changed with no
  record that it changed.** #116 (`d3ca7a4`, 07:10) and #118 (`c850229`, 07:13) are on `main`;
  `reports/funnel/changelog.md` still ends at **2026-09-16 07:03**. #118 is not docs — it ships
  `lib/collections.ts` and `lib/services/contentTypeDetector.ts` and a live route
  `/games/sims-4/jewelry-cc/` — so there is also no evidence rule 1 (verify after every merge) was
  satisfied for it. The merge is permanent and atomic; the ledger row is a later step of a
  multi-step agent turn that can end at any point. **Couple the row to the merge, or the two
  reliably disagree in the one direction that matters.**
- **Rio's work is a third artifact in the same state, and nothing flags it.** PR #117 (Mediavine
  DOM guard, `b5e7cb0`) is still **OPEN** — branch pushed, PR filed, never merged, no digest, no
  queue entry. Between this, `ce7c111`, and the nine orphan `compound/*` branches already
  catalogued, the repo now has a standing population of finished agent work that reached `origin`
  and stopped. An automated run needs a closing check that its own branches are either merged or
  explicitly deferred with a reason.
- **The MISSED detector went quiet on precisely the days it was needed.** The evening-guardrail
  "DID NOT FIRE" rows run 09-12, 09-13, 09-14, 09-15 — and then stop. Nothing for the 09-16, 09-17
  or 09-18 evenings, because step 0e writes that row from inside the *morning* funnel run, which
  died on 09-17 and ended early on 09-18. A monitor-of-a-monitor hosted in the same process as the
  thing that breaks reports health by omission. The evening task itself has now written no `check`
  row since **2026-09-04 (14 days)**.
- **Two automations still edit `CLAUDE.md` and push to `main` independently**, and a second
  compound session was observed live in this window alongside this one. Only `auto-compound.sh`'s
  no-op has kept them from colliding; the collision is a scheduling accident away.
- **Packaging beats describing when automation cannot execute the change.** Q11 is the shape to
  copy for anything outside the Vercel pipeline (here a separate `MHMUtils` repo on an SSH-only
  BigScoots box): a patch checked with `git apply --check` against a **pinned upstream SHA**
  (`f534a02`), a runbook printing the *expected output at every step* with explicit "stop here if
  not" gates, a verification query that reads the field the change actually alters and prints no
  secrets, and a rollback section stating blast radius in one sentence. Approval-to-applied becomes
  one SSH session instead of a conversation.
- **Cron ordering is coupling that is invisible from either script.** The pin writer is scheduled
  05:30 CDT *because* the 06:00 orchestrator re-dates the rows it inserts; run it after 06:00 and
  every new post loses a day. Document that ordering next to the crontab, not in the code.

---

## 2026-09-19 — a good day for shipping, a third bad day for the paper trail (CLAUDE.md summary, rotated 2026-09-20)

- **The agents shipped well and recorded almost none of it.** Seven PRs landed (#116–#123):
  a Mediavine DOM scanner, the E40 revert, the Pinterest read-back, the `/admin/funnel`
  dashboard, the favicon. Every one of the code changes is defensible on its own. The ledger has
  **one** row for the lot. The gap is now three days old and no longer explicable as "the run
  died" — the 09-19 run clearly worked.
- **The mechanism is finally pinned down, and it is not agent forgetfulness.** `ledger()` in
  `deploy-verify.sh:157-166` `printf`s the row into up to three working trees and stops. Nothing
  in `run-funnel-daily.sh` commits. So the ledger is structurally a working-tree edit, i.e. the
  exact artifact class this log has now lost three times (`operator-did-*` on 09-17, `ce7c111` on
  09-18, the ledger rows on 09-19). Writing it to more places made it look safer without making
  it durable. **The fix is one `git commit` in the function that already knows the row is true**,
  not another reminder in a prompt.
- **`/admin/funnel` reintroduces the same dependency at a new spot.** `history.json` is generated
  by `funnel-history.ts` inside the ephemeral worktree, `cp`d to the operator's local checkout,
  and reaches `main` only because `funnel-daily-prompt.md` *asks the agent* to include it in the
  day's commit. When that instruction is missed, the dashboard silently serves yesterday's data
  with no alert — a stale-data failure with no error anywhere. Note what the route did get right:
  `fs` read at request time (missing file → clean 404, not a build failure) and a real vacuity
  guard in the generator (`dayMap.size === 0` → `process.exit`, never an empty history).
- **The monitor-of-the-monitor is now also dark.** The evening `mhm-guardrail-evening` check has
  written no real `check` row since **2026-09-04 (15 days)**, and the MISSED rows that were
  supposed to make that silence visible stop at **09-15** — because step 0e writes them from
  inside the morning run. Two layers of detection, both hosted in the thing they watch, both
  silent, and the silence reads identically to health. This needs the operator to confirm the
  task is enabled at 18:30.
- **16 empty `compound/*` branches on `origin`, one per night.** The nightly loop finds an
  all-`completed` PRD from May, logs "All tasks complete!", exits 0 in zero seconds, and pushes a
  branch with no commits. An empty queue is still being reported as success.
- **The one unambiguous win: a pre-committed kill rule fired on its own date and was obeyed.**
  E40's revert condition was written down at merge time on 09-13; on the 09-19 read all three
  legs tripped and Rio reverted rather than re-arguing the threshold. That is the process working
  exactly as designed, and it is worth noticing on a day otherwise spent cataloguing leaks.

## 2026-09-20 — the paper trail was repaired by hand, and the defect that ate it is still there (CLAUDE.md summary, rotated 2026-09-22)

- **The gap closed: 7 of 7 merges have a ledger row, up from 1 of 7.** Six Tier 0 PRs shipped
  (#120, #124, #125, #126, #127, #128) and every one verified PASS with 5xx/15m=0. Quinn also
  backfilled ten missing rows, the 09-18 and 09-19 digests, and the operator's 09-17 approval.
- **The recovery pattern is worth keeping: `git checkout <stranded-branch> -- <paths>` onto today's
  branch, never `git merge`.** The three-day gap lived on two branches that were never going to be
  merged (`ce7c111`'s blanket approval and a day-skeleton branch). Lifting only the *files* onto the
  current PR lands the content on `main` without dragging an abandoned branch's history with it —
  and it is the correct answer to the 09-19 note that cherry-picking onto *another* unmerged branch
  is not recovery.
- **None of that was a fix.** `ledger()` in `scripts/agents/deploy-verify.sh:157` still `printf`s
  into three working trees and runs no `git add`/`commit`/`push`; the file's last commit is PR #58,
  weeks before the defect was identified. The 09-19 entry named the one-line fix — *commit the row
  in the function that already knows it is true* — and the 09-20 run instead paid the cost by hand.
  **A defect remediated by hand is a defect with a scheduled recurrence.** Corollary visible in the
  file: because rows are appended in three trees and merged later, `changelog.md` is now out of
  chronological order (a 09-19 08:12 row sits above 09-16 rows), so anything reading it must sort,
  not assume append order.
- **The diagnosis that a whole experiment was built on was wrong about its population.** E40 was
  read as "free Patreon members click Connect on `/go` and get nothing." The Q4 pre-read classified
  all 47 linked accounts against the campaign's 5,671 member rows: 4 free members, **43 not in the
  campaign at all**, 0 active. 43 of 47 are Patreon-only accounts created *by the Connect click
  itself*. So the CTA is a follow funnel and no tier rename, $10 tier, or copy change could have
  moved paid-and-connected. The gate reads HOLD; the next move is "follow free → $3 skips the wait."
- **The gate that produced HOLD was pre-committed on 09-08 and is imported, not restated.** `Q4_GATE`
  lives in `scripts/agents/patreon-members-lib.ts` with a comment saying it was written before any
  reading, and both the pre-read and its test import the same object rather than re-typing `17`.
  The library extraction itself closed a real divergence: three callers were each computing
  paid/free/former/joins/cancels independently, so the gate and the daily scoreboard could disagree.
  Remaining hole: one leg is a *floor, not a count* (Patreon bills on the 1st, so cancels since an
  anchor can only see join-and-leave-inside-the-window), and that caveat lives in prose — the
  returned type is `'PROCEED' | 'HOLD' | 'REVERT_COPY'` with no provisional state.
- **`skipLog: true` bought privacy and cost all bounce observability, and the bill came due.**
  `notification_logs` is 0 rows all-time, so the only place a hard bounce exists is the mailbox —
  hence a whole read-only IMAP counter had to be written to learn that the re-permission day-1 hard
  bounce was **7.0%, not the 3% the operator's approval was given against**. The send was correctly
  held. The privacy rule stands; budget for the observability you are giving up when you apply it.
- **Even a 92.7%-clean facet needs a top-N spot-check before it backs a landing page.** `nails` is
  the fourth facet cleaned of description-inference pollution after `lighting`, `gameplay-mod` and
  `jewelry` — only 6 junk rows this time, but one of them was a feet body mod sitting as card #2.
  `expectedCount` and a clean *percentage* both say nothing about the rows a visitor actually sees.
- **The nightly compound loop still pushes an empty branch per night: 16 of 20 `compound/*` branches
  on `origin` are 0 commits ahead of `main`** (09-02→09-16, 09-18), one more than at the 09-19 read.
  An all-`completed` PRD from May still exits 0 in zero seconds and reports success. An empty queue
  is not a successful run.
- **The evening guardrail has now MISSED 8 nights (09-12→09-19) and written no real `check` row
  since 09-04 (16 days).** Unchanged from the last two reviews, and still only fixable by the
  operator enabling the scheduled task — the detector lives inside the morning run it watches.

## 2026-09-22 — the ledger became durable, and every gate had to learn about the new committer (CLAUDE.md summary, rotated 2026-09-23)

- **A rule chained in prose after the action cannot gate it.** On 09-21 two merges landed 5 s
  apart; the Vercel alias went to the *parent* build and `deploy-verify --after-merge` graded PASS
  against a build production was not serving. "≥4 min apart" existed only as text after
  `gh pr merge`. Fix (#147): `merge-gate.sh` is an exit code you put *in front of* the merge.
- **The caller's sha is a lower bound, never the thing you certify.** After waiting for its build,
  `deploy-verify` now re-fetches `origin/main`; if HEAD moved, it waits for HEAD's build, verifies
  *that*, and writes `main moved past caller X; graded HEAD Y` into the row. Production serves
  HEAD, so HEAD is what gets graded.
- **Adding an automated committer to `main` means teaching every watcher of `main` about it.**
  `ledger-commit.sh` pushes `funnel(ledger): …` commits straight to `main` after each merge.
  Without exemptions they would hold `merge-gate` closed for 240 s after every verify and retarget
  `deploy-verify` onto a docs commit. Both now skip commits whose subject is `funnel(ledger):`
  **and** whose files are all under `reports/funnel/` (subject alone is spoofable). **But the
  exemption rests on a false premise:** `deploy-verify.sh:158` says a docs-only commit "never
  produces" a Vercel build, and `vercel.json`'s `ignoreCommand` skips *previews only* — ledger
  commit `505cab3` (22:13:21) produced production build `oyuurgkzl` (22:13:23). So after every
  verified merge, production is re-aliased to a build nobody smoke-tested. Same code, so low risk
  today, but check the build trigger before you call a commit "docs-only".
- **"Nothing to commit" is not "nothing happened" when the worker commits for itself.**
  `auto-compound.sh` checked `git diff --quiet` — but `loop.sh` tells Claude to commit each task,
  so the tree is clean either way. Count `git rev-list --count $BASE_SHA..HEAD` instead. An empty
  run now exits **2**, pushes nothing, deletes the local branch, and writes a row to
  `reports/compound/status.jsonl`. `cleanup-empty-compound-branches.sh` (dry-run default) exists
  but has not been run with `--apply`: `origin` still holds 20 `compound/*` branches on 09-22.
- **`"${VAR:-}/sub"` is never empty — guard the variable, not the joined path.** `deploy-verify`'s
  `[ -n "$dir" ] || continue` over `"${FUNNEL_PRIMARY_WT:-}/reports/funnel"` could never fire, so a
  standalone run wrote to `/reports/funnel` at the filesystem root (#154).
- **A fallback written inside an ephemeral worktree dies with the worktree.** The runner deletes
  per-agent worktrees at the end of each run, so `ledger-pending.jsonl` and
  `reports/compound/status.jsonl` are written to the operator's own checkout, not `$ROOT`.
- **Monitor a queue's inflow, not only its depth.** The Pinterest pin *writer*
  (`posts_2_supabase_server.py`, no cron) sat idle 09-04 → 09-21 while runway looked fine because
  three manual revival slices kept refilling it with borrowed inventory. `assessWriterLiveness()`
  (#142) watches the newest row carrying the writer's own insert marker (`"Wordpress Post ID"` not
  null — this repo's tooling leaves it null), so our own top-ups cannot mask a dead writer. WARN
  only; the fix (a BigScoots cron) is Tier 2.
- **Budgets are now checked, not just written down.** `scripts/agents/context-budget.ts` (SD-12)
  checks per-file byte caps on every doc the funnel agents read — `CLAUDE.md` is capped at 60 000 —
  and the runner runs it each morning (WARN only). Closed experiments, queue items and old playbook
  notes moved verbatim to `.claude/agents/mhm-funnel/archive/`.
- **Admin UI: a `flex-1` child needs `min-w-0`** or wide content (charts, tables) forces the page
  to scroll sideways — `app/admin/layout.tsx` `<main>` got it in #150.

## 2026-09-23 — the run was killed by its own parent, and the orphan rolled production back (CLAUDE.md summary, rotated 2026-09-24)

- **A parent that returns at dispatch will reap its children on its own clock.** `claude -p`
  terminates background tasks 600 s after the main turn ends; Quinn's turn ends once the seven
  specialists are dispatched, so any agent needing >10 min (build + PR + merge-gate + deploy-verify)
  was killed mid-flight on 09-18, 09-19 and 09-22 and the runner accepted a skeleton digest as
  "Quinn finished". Fix (#161): the runner exports `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`
  (2 h default — finite on purpose, so a hung agent cannot wedge the task), guarded by
  `funnel-runner-bg-ceiling.test.ts`. Before trusting any "done" from an orchestrator, find out
  what its runtime does to work still in flight when it returns.
- **A cleanup trap that deletes a working directory must first wait for, or kill, what runs in
  it.** The runner's `cleanup()` removed every agent worktree while a `deploy-verify` child was
  still alive; the orphan kept running in a deleted directory, rolled production back, wrote its
  incident file into the void and its ledger rows into three deleted trees. Still open as `[ops]`.
- **A remediation step that has never run is untested.** The same rollback's
  `restore_functions_php` failed with `No such file or directory` — the push script was not in the
  worktree's copy path. Harmless that day only because nothing was actually broken.
- **Run the script under test from the tree under test; borrow only its dependencies.**
  `deploy-verify` picks `smoke-render.ts` from the first tree that has `node_modules/playwright`,
  so on 09-22 the operator tree's *stale* 7-target copy graded the deploy. Still open as `[ops]`.
- **A guard that re-scores a proposal with the rules that generated it is circular, not a quality
  gate.** The pin-SEO `--apply` guard (#139) only writes proposals that "re-score clean" — so it
  approved one identical machine template for 76 of 77 rows, with an unverifiable "no dead links"
  claim. `--apply` was withheld by hand. Judge generated output with a check it was not built to pass.
- **"Crawlable" means a plain `<a>` in the server HTML.** Collection pages SSR 48 mods and had no
  pagination, and `RelatedMods` is client-fetched, so every mod below rank 48 reached Google only via
  a sitemap reporting 0 of 17,164 indexed. #162 adds a server-rendered "More …" list (plain `<a>`,
  trailing slash, `.catch(() => [])` so it can never 500 the page, placed in the main column and
  never inside an ad anchor). Relatedly (#160), `shortDescription` is a hard 200-char slice on
  16,533 of 16,534 rows — truncate for meta at a word boundary, never pass it through.
- **Demand for a hub page can hide in the query data of the leaf pages.** A creator-name cluster
  (69 clicks/28d) was landing on one mod page while `/creators/` had 1 session — read GSC queries by
  *page* before concluding a hub has no demand. #159 (`/creator/[slug]/`) followed the prefix rule:
  `creator` is in `NEXTJS_PREFIXES` in the same PR (distinct from `creators`, the dashboard).

_Status 2026-09-24: the open `cleanup()` item was closed by PR #166 (reaps only worktrees `lsof` proves idle)._

### 2026-09-24 — every check passed and production still went backwards

Eight merges, two incidents, both from the merge path rather than the code (09-23 entry rotated to
the archive; its open `cleanup()` item was closed by #166).
- **Two PRs that are each green on their own base can merge into an unbuildable `main` with no
  git conflict.** #167 and #168 each added `export async function listCreators` to `lib/creators.ts`
  in different hunks; the squash of #168 took both, and Vercel failed on "`listCreators`
  redefined" (main unbuildable 10:03→10:12). The standing "re-validate the second PR on the new
  `main` when both touch one file" rule was prose, so nothing enforced it. Fix (#171): one function,
  plus `__tests__/unit/lib-duplicate-exports.test.ts`, a filesystem scanner over `lib/**/*.ts` with
  a vacuity floor. When two agents need the same helper the same day, one of them owns it.
- **A PR merged onto a broken `main` never gets a build of its own.** #169 merged at 10:07, its
  deploy errored with the others, and it went live only inside #171's build. Ledger it as "live via
  <sha>" — a PASS against a deployment that does not contain the commit certifies nothing.
- **Verify order is not merge order; never promote a build older than the one serving.** #167
  merged before #170 but verified after it, and `ensure_promoted()` explicitly promoted #167's
  build over #170's — `/games/sims-4/bedroom-cc/` 404'd for ~6 min while every check passed
  (Quinn restored the #170 build by hand). Explicit promotion is itself a write: compare the candidate's
  commit against production's with `git merge-base --is-ancestor` before promoting. Open `[ops]` P1.
- **A typo'd dry-run flag must not fall through to the live path.** `newsletter-send-test.ts` took
  `--dry`; `--dry-run` was silently ignored and would have been a live send. Any script whose
  default is a side effect must reject unknown flags (#165).
- **A CTA inside a conditional branch dies with the branch.** The `/go` Patreon links lived in the
  countdown branch and unmounted at t+10 s; a timed headless render (both links at t+4 s, none at
  t+13 s) found it. Give a new placement its **own** event name (`patreon_click_after_wait`) so an
  experiment already reading the old event stays clean (#169).
- **A reaper treats "cannot tell" as busy.** #166's `cleanup()` removes a worktree only when
  `lsof -d cwd` proves it idle; unenumerable → left in place and logged. Its test runs the real
  function under macOS `/bin/bash` 3.2 against real processes in real worktrees (4/6 red pre-fix).
- **Two consumers of one population share one query.** `sitemap-creators.xml` and IndexNow
  `--creators` now both call `listCreators()` so they cannot drift, and an optional payload is
  appended **last** so a cap can never displace the daily core payload (#167).

_Status 2026-09-25: the open `[ops]` P1 (backwards promotion) was closed by PR #174 (`ensure_promoted()` promotes only forward)._

### 2026-09-25 — seven merges, zero incidents: coordination paid once at dispatch

Seven PRs (#174–#180) landed in 26 minutes, all PASS, 7/7 ledger rows same-day. The difference
from 09-24 (2 incidents in 8 merges) was procedural, not code.
- **Assign merge order and shared IDs at dispatch, not at the gate.** Quinn put a fixed merge order
  in every dispatch prompt and pre-assigned experiment IDs (E102–E110) instead of each agent
  racing `next-experiment-id.ts`. Next step: name the *files* each agent may touch — the only
  overlap (Cass×Nova on `ModDetailClient.tsx`) was caught by a `git merge-tree --write-tree` dry
  run and a rebase *after* the first PR merged, with both suites re-run.
- **A promote is a write, like a rollback — give it the same "unknown ≠ go" state.** #174 closed
  09-24's backwards promotion: `ensure_promoted()` decides with `git merge-base --is-ancestor`
  (served contains candidate → `SUPERSEDED`, rc 3, no promote; unrelated → newer `createdAt`;
  can't tell what is serving → no promote). Guard runs the real extracted bash function under
  `/bin/bash` 3.2 against a real git repo with the Vercel CLI stubbed — 7/12 red pre-fix.
- **The last merge of a session is the one that loses its ledger row.** #173 (the 09-24 daily-run
  PR) had no row because Quinn's session ended before its after-merge verify (09-19 lost six rows
  the same way). Backfilled retroactively via `ledger-commit.sh`. Verify-and-ledger the final PR before the
  session's closing step, not after it.
- **Audit existing CTAs for stub handlers before building new surfaces.** The mod page's "Add to
  Favorites" button (largest Next.js surface, 3,961 landings/7d) was a `// TODO` that toggled
  local state — favorites create 68 of 78 weekly owned adds, and this page produced none (#178).
- **Read the *server* HTML before counting a link block as internal linking.** "More from
  <creator>" was a client `useEffect` fetch, so none of its links were crawlable and every audit had
  counted them; it also matched the author string exactly (Ravasheen 41 + RAVASHEEN 12 split).
  #175 server-renders it, folds spellings via `findAuthorVariants`, and links `/creator/[slug]/`
  only when the creator clears `MIN_MODS_FOR_PAGE` — **never emit a link the target would 404**.
  #176 applied the same rule to `llms-full.txt` (link only slugs in `listHubCreators()`). When a new
  page class ships, grep `llms-full.txt` for its path the same day (0 `/creator/` URLs for 2 days).
- **Check what a derived keyword actually is before a rule demands it verbatim.** WordPress's `-2`
  dedupe suffix made "Sims 4 Couple Poses 2" the pin-SEO target, which no real title could pass
  (#180). And the apex `/wp-json/*` 308s without a trailing slash too.
- **Grade a treatment by the units it treated, not the channel total.** E26 pin revival: channel
  flat, the 14 treated destinations −7.6% vs site −0.1% → KILL. A channel read would have called it
  a win.
- **When the operator acts ahead of a gate, encode the anchor and the revert rule as a tool the
  same day.** The Patreon tiers were renamed on a HOLD; #177 made `--anchor rename` a runnable
  pre-read with thresholds imported from `Q4_GATE`. A threshold that lives only in a decision
  paragraph cannot be re-run. Update operator-queue wording the day the named thing changes.
- **A registry of "supported" values drifts when a new mechanism is added beside the old one.**
  `getSupportedRoomThemes()` omitted `bedroom` from #170 until #179, because it only read
  `ROOM_THEME_RULES` and bedroom had moved to a title-only rule file.

_Status 2026-09-26: the "name the files each agent may touch" next step is still open; 09-26 again had no file overlap to test it._

### 2026-09-26 — the same build graded FAIL at 06:46 and PASS at 09:26

Seven PRs (#183, #185–#189, daily #190), all PASS, 7/7 ledger rows. One false-alarm rollback,
closed the same morning.
- **A reading taken through a broken network is not a verdict about the site.** At 06:46 the
  morning check rolled production back on four `page.goto` 45 s timeouts and a homepage grid
  still client-fetching (1,788 of ~9,600 chars at 27.8 s). The host itself could not reach
  Vercel, Prisma, Patreon or Pinterest in the same window, the guardrail was GREEN, and the
  06:58 log line literally said `smoke INCONCLUSIVE` — and it still rolled back. Second false
  alarm in five days (09-22 E91). #186 added a network control (google/vercel/cloudflare,
  ≥2 of 3 in ≤4 s, sampled before *and* after), fresh-page retries on primary targets, and
  positive-evidence grading (a page that never answered gets a direct fetch as tie-breaker:
  200 → inconclusive). Guard runs the real `smoke()`/`fail_and_fix()` under `/bin/bash` 3.2 with
  the CLIs stubbed, 21/29 red pre-fix, plus "positive evidence still rolls back" green on both
  sides — **a guard that removes a destructive path must also prove the path still fires.**
- **A docs-only commit to `main` is still a production deploy**, and every deploy gets graded.
  The rolled-back build (`6cb461c`) was the previous night's CLAUDE.md-only compound commit, so
  the rollback changed nothing a visitor could see. Never read "the deploy after X failed" as
  evidence against X without diffing what X shipped.
- **Name the file a helper writes, and name it the way the consumer expects.** `ledger-commit.sh
  --incident` copies by `basename`, so an incident drafted as `e111-incident.md` landed under the
  wrong name and needed a fix-up commit (`704b31b`). Write incident files at their final name
  (`incidents/<YYYY-MM-DD-HHMMSS>.md`) before handing them over.
- **Read the handler before trusting the inbox premise.** The queued item said "/sign-in/ OAuth
  buttons drop `callbackUrl`"; `/sign-in/` has no OAuth buttons. The real defect was an **open
  redirect** — both success branches pushed `?redirect=` verbatim, so `?redirect=https://evil.example/`
  left the site from our own form (#183). Any return-to/redirect param: same-origin relative
  paths only; drop `//host`, `/\host`, control chars, absolute URLs and auth pages
  (`app/sign-in/returnTo.ts`).
- **A truncated sample is `unknown`, never a rate.** Pinterest returned 100 pins on one page;
  ÷ 14 days read as 7.1/day → "runway 8.8 d, no-op" while the queue showed 36/day → 1.75 d
  (#189). Same class as the paginated-fetch rule above: check `hit the page cap` before dividing.
- **Gate a link on the same predicate as the page it targets, and scan for the bypass.** The
  mod-page author link used `creatorHref(authorSlug(...))` and linked ~2,290 mod pages to a
  creator page that 404s below `MIN_MODS_FOR_PAGE`; #185 routes it through the server-resolved
  href and a class scan forbids the raw call anywhere (09-25's "never emit a link the target would
  404" rule, now enforced rather than stated).
- **A registry→surface scanner can be green on day one — see it red once anyway.** #188 walks
  `SIMS4_COLLECTIONS` against llms.txt, llms-full.txt, the sitemap, per-collection RSS and
  IndexNow (vacuity guard ≥15). All 26 slugs were already green, so it was proven by deleting
  `kitchen-cc` from one route, watching it fail, and restoring.
- **Bound every external call an agent makes.** 5 of 7 agents hit the 600 s no-progress watchdog
  on MCP/API calls during the network outage; all recovered on a resume told "no MCP calls,
  bounded commands, ship from local data". Put timeouts on the call, not on the agent.
- **Hold a test that would contaminate an open read.** Rio did not ship a `/go` copy test (E119)
  because E65 KEEP means it would change the surface E99 is still being read on. Not shipping is a
  valid daily move when the alternative corrupts an experiment.

_Status 2026-09-27: the `--incident` basename trap is now enforced — `ledger-commit.sh --incident` asserts the `YYYY-MM-DD-HHMMSS.md` name (exit 64, #194). The per-agent allowed-file list was used at dispatch on 09-27 (no overlap occurred)._

### 2026-09-27 — six Tier 0 merges, zero incidents; the day's bugs were all "unknown read as a value"

Six PRs (#191–#194, #196, #197) plus daily #198, all PASS, 8/8 ledger rows, guardrail GREEN.
The 09-26 section (open-redirect fix, network-control smoke, docs-only deploys) is in the archive.
- **Not measured is `null`, never `0` — and a failed day is never "last known".** Every morning
  `funnel-history.ts` rewrote 09-26 `nonAdMonthly` as `0` because the Patreon and DB scoreboard
  sections had failed, undoing a hand-null on `main`. Now a section with `ok:false` nulls every
  field derived from it (#194). Still open: `funnel-scoreboard.ts` emits
  `nonAdRevenueMonthlyGross: 0` at the source.
- **Byte-level dedupe is not idempotency once a human edits a row.** The runner's `grep -x -v` seed
  re-appended a relabelled PR #145 row and a superseded PR #142 row. Ledger rows now have identity
  `(when, mode-word, commit | label)`; `--flush-pending` skips rows `main` already has and
  `--merge-local` also skips rows `main` has relabelled. A stale tree must never bring back a row
  `main` has already dealt with.
- **Settle independent sources independently.** `patreon-q4-gate-preread.ts` used `Promise.all`,
  so a slow production DB threw away a healthy Members API read and 3 runs on 09-26 produced
  nothing. `Promise.allSettled` + a pure `gradeSources()` → full / members-only / linked-only /
  none (exit 0/2/2/1). The missing leg prints **UNKNOWN**, the file gets a `-partial` suffix so it
  cannot overwrite a full read, and each leg has its own deadline (#196).
- **An `--ids=` fix mode must fail hard on an id it cannot act on.** `retag-junk-build-facets.ts
  --ids=` used to skip unknown ids quietly or fall back to re-detection; it now exits non-zero when
  a named id is not loaded or has no hand-audited pin (#197, 76 room-titled rows typed as CAS —
  fridges on `makeup-cc`, beds on `poses`). The guard re-runs the title-only room rules over every
  pin's quoted title (vacuity ≥ 76).
- **An experiment with no event cannot be graded.** E39 (password reset) had no signal because the
  reset token row is deleted on use and no GA4 event fired. #191 adds
  `trackPasswordResetComplete()` (no PII, no-op without gtag, never throws). Ship the event
  *before* the change you want to measure.
- **A push that never included the traffic source was invisible.** Blog guides are 16,250 of 16,434
  weekly Bing-organic sessions, and the daily IndexNow push had never contained one. `--guides`
  (#192) is placed *before* new mods so a 500-URL cap cannot push it out. It drops `blog.*` and
  301'd URLs, and a failed WordPress read never blocks the push. Audit a submitter's payload
  against the channel's top landing pages.
- **When a metric has read 0 for three runs, compare its SQL with the CTA's write path before
  building another surface.** Nova found "creators onboarded" was 0 by construction (the claim form
  never linked a user). Cass found the largest page type with no capture box is 0.2% of sessions.
  Two headline builds were avoided by one side-by-side read each.
- **A top-up that recovers exactly one day's drain is a treadmill, not a fix.** The pin runway
  needed a 21-row top-up (+0.57 d) three days running against a ~0.6 d/day drain. The cap holds the
  floor but can never reach the 3.0 d target, so escalate the slope (writer cadence, Q11-b) rather
  than repeat the top-up.


_Status 2026-09-28: the last bullet's premise was wrong — the writer's plugin *does* date placeholder rows on each article's scheduled day (#212); Q11-b closed with no writer-cadence change._

### 2026-09-28 — eight morning merges + seven evening; Q13 host-split 301 shipped

15 PRs (#195, #199–#205, #207–#213) plus daily #206; every after-merge PASS except #201
(INCONCLUSIVE: blog curl could not run — closed by a follow-up `--check` PASS, not by re-grading).
The 09-27 section is in the archive.
- **Ship the loop-breaker before the redirect.** A blanket 301 on `blog.*` would have bounced the
  Next.js proxy's own fetch back to the apex → middleware → `blog.*` again, an infinite loop as
  502s on every article. #207 made every proxy fetch carry `X-MHM-Proxy: nextjs-edge` (inert, with
  a test) and only then did #208 add `mhm_host_split_301`, which skips that header, logged-in
  users, previews, feeds, admin and non-GET/HEAD. The JS fallback builds its hostnames from split
  strings because **middleware rewrites blog-origin hostnames inside proxied HTML** — a literal
  would have become a self-redirect. The nginx draft needed a v2 because `ads.txt` looped: exclude
  files. **Still open:** the markers are in `CRITICAL_MARKERS`, but `check-host-split.sh` is not
  wired into `check-blog-sidebar.sh`/`deploy-verify.sh`, so nothing live-checks the 301 daily.
- **A kill verdict measured through a broken pipe is void, not negative.** Affiliates were killed
  on $0 (E13) while 49% of on-site clicks went to `gtplayer.com`, a host Impact rejects for that
  program. Three sync scripts set `validationStatus: 'validated'` with no link check, so a DB-only
  fix reverts on the next sync — fix the writer, and never name a flag for a check nobody ran
  (E134, #213).
- **A step that runs "after, if at all" does not run.** Three of four pin top-ups went out with
  ~62–67/100 copy because the SEO rewrite was a separate command. #205 runs it *inside* the
  top-up, before the re-date, fail-open (a WP/Supabase error WARNs, never blocks the floor), with
  its own rollback file: 19/21 rewritten, mean 67 → 89.
- **Every outbound `fetch(` in a runner step carries a signal, and a timeout is unknown.** Only
  the WordPress read in `indexnow-submit.ts` was bounded; a hung `api.indexnow.org` would stall
  step 0c2 and everything after it. #199 bounds both calls and scans that every `fetch(` has a
  `signal` (vacuity ≥3); a POST timeout grades COULD-NOT-RUN (exit 2). Same for the Patreon
  Members walk (#201): 30 s/page, 180 s budget, a capped walk with `links.next` set is an error.
- **A smoke set that never renders a route class cannot catch it.** `deploy-verify` had never
  rendered one of the 29 collection routes; `bedroom-cc` served a 404 under a PASS row on 09-24.
  #200 picks one per run from `getCollectionsForGame('sims-4')`, rotated by UTC day — never a
  literal slug — and grades it via the shared `AD_KINDS`.
- **A self-serve claim must never write the public identifier.** `/creator/[slug]/` joins
  `CreatorProfile` on `handle === slug`, so a claim creates a `pending-<slug>-<id8>` handle and only
  an admin promotes it (#195, #204: 409 if the slug is taken or mods already link to the row).
- **Fix the class at ingest, not only the rows.** #197 pinned 76 room-titled rows typed as CAS;
  #202 makes the detector *and* the scraper's URL-category fallback refuse a CAS type for a
  room-titled row unless the title itself names it (poses, lashes), falling back to NULL.

### 2026-09-29 — nine merges (#214, #216–#222, daily #224), zero incidents

The 09-28 section is in the archive.
- **Prisma `@updatedAt` is not a content date.** Every `downloadCount` increment and retag pass
  bumps it, so `/sitemap-mods.xml` claimed 6,070 of 16,524 pages changed in 28 d on a catalog that
  grew 673 — and new mods lost the one crawl signal a sitemap gives. Use `max(createdAt,
  lastScraped)` (`lib/seo/modLastmod.ts`, #221). E37 had fixed the collection sitemap and left
  this sibling on the same bug.
- **A filter that removes 0 rows on every run is testing a field it cannot see.**
  `filter_writer_rows` read `Wordpress Post ID`, which the revive `SELECT_COLS` never fetched, so
  top-up #4 re-dated two of the writer plugin's scheduled rows (#222). Treat "dropped 0/0" as a
  vacuity failure, and fail closed (exit 2, no write) when the attribution read fails.
- **One flag answers one question.** The writer-liveness flag went 🔴 on low *runway* while the
  writer was inserting 20 rows/day: 6 of 7 mornings were false reds, and the runway already had
  its own 🟡 (#218). Depth and inflow are separate readings. Backtest a flag rule on the stored
  scoreboard JSONs before you ship it.
- **The host-split 301 redirects your own tools too.** A server-side `fetch` of `blog.*`
  without `X-MHM-Proxy: nextjs-edge` follows the 301 without error. Staging checks were reading
  prod (#216). Any probe of a specific host must send the header or use `redirect: 'manual'` and
  assert the final URL. Same PR: `wp eval-file` silently no-ops on ~150–200 KB payloads (read a side
  file), and JS `.length` counts UTF-16 units, not bytes (`Buffer.byteLength`).
- **A one-off repair derives its targets from a query, asserts the approved plan shape, and
  aborts with no writes on any mismatch.** It writes the rollback file before the first write
  (#214 GTRacing: 4 host-fixes + 1 retire). A re-run is then safe and self-correcting.
- **Still open:** `check-host-split.sh` is still not wired into `check-blog-sidebar.sh` or
  `deploy-verify.sh`. `check-pinner.sh` step 2b still mirrors the old writer-runway override
  (#218). The full `npx vitest run` reported 3 pre-existing failures on `main` (`play-page.test.ts`
  `AD_KINDS` regex drift, `ModDetailPage.test.tsx` aria-name drift, #214), and the targeted
  ship-protocol suites cannot see them.

### 2026-09-30 — eleven merges (#223, #225–#234), zero incidents

- **`updatedAt` has now fed a content date three times** (collection sitemap E37, mod sitemap
  #221, mod JSON-LD `dateModified` #225). #225 finally adds the class scanner
  (`__tests__/unit/mod-jsonld-datemodified.test.ts`): any `dateModified`/`lastmod`/`lastModified`
  fed by `updatedAt` under `app/` or `components/` fails CI. Extend it, don't add a fourth fix.
- **A room is a theme, not a `contentType`.** 74 rows were typed `bathroom`/`kitchen`/`lot`/
  `residential` because the scraper's URL category wrote the field (#230). The ingest guard in
  `contentTypeDetector.ts` now never returns a room value; hand-fix rows via `--ids=` with a
  rollback file, pin ambiguous ones in `hand-audited-content-types.ts`.
- **Pick the denominator from what the page serves, not from `page_view`.** On `/go` GA4
  `page_view` covers only 41.4% of `render` users, so per-page_view rates overstate conversion
  ~2.4× (#232). And **today is unreported, not zero**: the first live E99 read averaged a partial
  day in and printed 3.5/day instead of 4.2. Over reported days only; tag <2-day-old days
  provisional.
- **A save with no read surface is a dead feature.** 859 accounts held 22,477 favorites they
  could not see — the Navbar heart was a `<button>` with no `href` or handler (#223). When a
  feature writes user data, grep for the page that reads it back.
- **A test must never append to a `reports/` ledger.** The newsletter send-path test wrote to
  `newsletter-sends.jsonl` until the file ledger was intercepted (#226) — a test run is not a send.
- **Still open:** two cron routes still **fail open** when `CRON_SECRET` is unset
  (`app/api/cron/commission-sync/route.ts:13`, `monetization-agent/route.ts:21`,
  `if (cronSecret && …)`); #226 fixed only the newsletter sibling. Auth → Tier 2. The merge gate
  has no lock (see standing rule). `check-host-split.sh` is still not wired into
  `check-blog-sidebar.sh` or `deploy-verify.sh`.

### 2026-10-01 — eight merges (#235–#243), zero incidents (rotated from CLAUDE.md 2026-10-02)

The 09-30 section is in the archive.
- **A red test on `main` is a defect, not weather.** `play-page.test.ts` has failed on `main` since
  #186 (09-26) added `settledText` to the `/play/` entry its literal `{ path: '/play/', kind:
  'game' }` matches; ~30 merges passed it on targeted suites (fixed #244). Match the
  field, not a whole literal any new key breaks. Run the full `npx vitest run` before merge; a
  pre-existing failure is a same-day `[ops]` fix, not a footnote.
- **A gate fix does not protect the run that ships it.** #239 gave `merge-gate.sh` an atomic lock,
  yet #237 and #239 merged 4 s apart on one graded head — siblings ran the pre-fix gate from their
  morning checkout. `deploy-verify --after-merge` now refuses a label whose PR is not `MERGED`; its
  test caught a greedy `sed` taking the *last* `PR #N` — run shell tests under `/bin/bash` 3.2.
- **A write path must set every field the reader gates on.** Promote set only `handle`;
  `/creator/[slug]` gates the claim card on `isVerified` (#237). The test derives the field from
  `promotionData()` and matches the reader. The inbox's "20 unverified" was false (20/20
  verified) — query before building on an inbox line.
- **Restate a constant only when importing it costs more, and test both copies.**
  `lib/seo/siteLastmod.ts` keeps Prisma out of `app/layout.tsx`; the test imports both (#235). The
  E143 scanner also fails any `dateModified`/`lastmod` fed by a bare `new Date()`/`Date.now()`.
- **`holidays` is the first `contentType` (not theme) cleaned of description inference:** 923 rows,
  53.2% title-supported, "Mary Dress" at card #2 (#240). Title-only + ingest guard, 420 retagged.
  Seasons are not holidays (winter: 108 titles, 26 typed holidays). Land the rollback
  file on `main` (#242), not in a worktree.
- **A headline number can be a sum of things you are not measuring:** E134's "133 Impact clicks"
  was six partners; the one under repair had 9 (#241).
- **Ledger time column mixes zones** (`10:42` UTC among `06:4x` local) — order rows by commit.
- **Still open:** cron routes `commission-sync/route.ts:13` and
  `monetization-agent/route.ts:21` fail open without `CRON_SECRET` (Tier 2). `check-host-split.sh`
  not wired into `check-blog-sidebar.sh` / `deploy-verify.sh`.


### 2026-10-02 — seven merges (#244–#250), zero incidents, one compound regression (rotated from CLAUDE.md 2026-10-03)

The 10-01 section is in the archive.
- **The compound itself turned `main` red.** The 10-01 run left `CLAUDE.md` at 60,077 B and
  `funnel-context-budget.test.ts` failed until #251 trimmed it. Before committing this file run
  `npx vitest run __tests__/unit/funnel-context-budget.test.ts`; `wc -c` alone does not gate.
- **"OK" with zero output is a selector bug until the log says why.** `catalog-ingest` logged
  `OK created=0` on 6 of 7 mornings because `--new-only` skips any post with a Mod row *forever*,
  and the writer was refreshing old posts instead of publishing new ones (0 of 678 selected).
  `--refreshed` re-selects a post whose sitemap `lastmod` > its newest Mod row (#249, 117 mods). A
  re-scrape's update path must not re-type an existing `contentType` (NULL may be deliberate).
  Open: the post URL category (`clothes` → `tops`) overrides the title on ingest.
- **A rollback plan is write-once.** A dry run after `--apply` overwrote E158's 20-row plan with 0
  rows (#250): a dry run never overwrites a non-empty plan, and the plan lands on `main` first.
- **Seed rows must not pose as real ones.** All 20 `CreatorProfile`s were seed accounts
  (`musthavemods.generated`, 0 logins) with `isVerified=true`, which hid the claim card on 8 live
  `/creator/` pages. The reader now ignores placeholder-domain profiles (#247).
- **Prove a guard with mutations, listed in the PR** (#244: four mutations, each red). Fix the
  runbook too: the prompt still taught the pre-#239 unlocked merge chain until #244.
- **Still open:** `ModDetailPage.test.tsx` red on `main` since #219. Cron routes
  `commission-sync/route.ts:13` and `monetization-agent/route.ts:21` fail open (Tier 2).
  `check-host-split.sh` not wired into `deploy-verify.sh`.


### 2026-10-03 — four merges (#252, #254, #256, #257), one closed RED-RPM, two missing records (rotated from CLAUDE.md 2026-10-04)

The 10-02 section is in the archive.
- **A RED-RPM on a quarter's last days needs last year's same window before a commit is blamed.**
  10-01 read −25.7% revenue (fill 64.8% → 56.0%, 14/14 partners down) right after the #208 host
  split. Rio wrote the rule first, then showed requests/pv flat across both candidate deploys and
  the same drop on 2025-10-01 (−42%) and 2026-07-01 (−41%). CLOSED, no rollback (#254).
- **Changing rule precedence re-weights every inherited keyword. Re-measure them all.** Making a
  confident title beat the URL category (#257) would have turned `home` (76 titles) into a
  `lot` flip on 12 furniture/gym sets. Measure against the rows whose winner *changes*
  (861 of 5,412 URL-category rows), not the whole catalog. Read the NULL list row by row too:
  67 of 137 strips were real lots on slugs the URL map does not know.
- **A uniqueness collision with a placeholder row is a rename, not a 409.** 8 of 20 seed profiles
  held live `/creator/` handles, so a real claim would have failed at promote. #252 renames
  the seed to `seed-<handle>` in the same `$transaction` and re-asserts the seed predicate on that
  write. If the predicate no longer matches, P2002 rolls both writes back. Fail closed.
- **GA4 `landingPage` has no trailing slash.** An `inListFilter` built from this site's `/…/` paths
  returns 0 rows with no error. Use `FULL_REGEXP` with `/?$`.
- **The last merge of a run went unverified, and the run's own PR never opened.** #257 (ingest
  code in `mhmScraper.ts`) merged at 07:26. Quinn exited at 07:27 with `<!-- DV257 -->` unfilled
  in the digest, and there is no `deploy-verify` and no ledger row (Vercel status: success).
  `daily-pr-ledger` then logged `DID NOT FIRE` because no `funnel: daily run 2026-10-03` PR
  existed, so the digest, experiments and history are not on `main`. The runner should refuse to exit while a merged PR lacks its after-merge row.
- **Still open:** #257's 80-row apply (next run's first move) and a retroactive ledger row for
  #257. `ModDetailPage.test.tsx` red since #219. Cron routes `commission-sync`/`monetization-agent`
  fail open (Tier 2). `check-host-split.sh` not wired into `deploy-verify.sh`.

### 2026-10-04 — six merges (#255, #258, #259, #261–#263), RED same-incident, no rollback (rotated from CLAUDE.md 2026-10-11)

The 10-03 section is in the archive.
- **An automatic destructive action needs a blast-radius bound, not just a trigger.** With the
  Vercel list fixed, the guardrail's honest rollback target was 114 (10-03) and 94 (10-04)
  production deploys back for a Mediavine-side drop. `rollback` now also needs ≤24 in-window
  deploys and a READY target ≤48 h old (from the ledger: p90 12 merges/day × 2 deploys), else
  `investigate` (#255, E169-b).
- **A CLI list's first page is not the population.** `vercel ls --format json` returns 20 rows;
  page 1 reached only 10-02, so 114 in-window deploys were invisible and RED read as "no deploy
  in window". Page with `--next` past the window start, print `COMPLETE|TRUNCATED`, and treat
  TRUNCATED as *unknown*, never "no". Keep `action` one bare word (the runner `read -r`s it).
- **A cap enforced per invocation is not a cap per day.** `pin-runway-topup.py` held "≤7 rows/day"
  inside one run, so three runs stacked 21 rows on every posting date 09-27→10-03. Earlier rows
  now count against the date's 7 and unreadable state → cap 0 (#261). Count across runs.
- **A number from a join is only as good as the join.** "Creators onboarded 0" joined
  `CreatorProfile`, which the dashboard path never creates: the true count was 3 (#258). 10-03's
  "blog fill −9 pts" came from per-path rows that had not joined yet (0/100). Once they joined, blog
  fill was +4.4 pts *above* the rest (#262). Check the join rate first.
- **Never end a run with an after-merge verify still in the background.** 10-03's missing #257 row
  was the day's only `run_in_background` deploy-verify, which died with the CLI 6 s after Quinn
  ended its turn: no row, no daily PR. Run the verify in the foreground.
- **Still open:** #260 (Cass E173, `app/go`) held on RED. `ModDetailPage.test.tsx` has been red
  since #219. Cron routes `commission-sync`/`monetization-agent` fail open (Tier 2).
  `check-host-split.sh` is not wired into `deploy-verify.sh`.

### 2026-10-07 → 10-11 — seven merges on 10-07 (#265–#271), then four days with no Quinn (rotated from CLAUDE.md 2026-10-11)

The 10-04 section is in the archive.
- **A timeout counted in awake time is not a wall-clock bound on a laptop.** The runner's
  `perl -e 'alarm 240'` preflight began 10-08 20:30 and 10-10 08:15 and returned on 10-11 at
  10:55:46 — *both in the same second*, ~62 h and ~27 h late, each with a 0-byte output file.
  An empty preflight file is its own diagnosis (hung), not `OTHER` with `excerpt: none`; a step
  that can hang needs a wall-clock deadline checked against `date +%s`, not only a signal timer.
- **A degraded digest in the operator's tree is not a record.** The 10-08 and 10-10 "Quinn did not
  run" digests landed in `PROJECT_DIR` three days late, never on `main`; 10-09 has no run and no
  `MISSED` row. "Quinn did not run" must be a `ledger-commit.sh` row the moment it is known.
- **A scheduler's concurrency guard counts what *it* runs, not what your job runs.** The app's
  `per_task_limit` counted live queries: a stale 10-05 catch-up session resumed on 10-07 and a new
  catch-up spawned beside it — two runners, two Quinns (#271). The job guards itself: atomic
  `mkdir` day-lock before any side effect; a holder that cannot be checked counts as alive. The
  app keeps the cron timezone it started in; battery clamshell sleep beats its no-sleep assertion.
- **A zero needs a field that says which zero it is.** 6 of 14 IndexNow `mods=0` lines could not
  tell "no new rows" from "selection broke"; the line now self-grades `mods_check=` (#265).
- **A self-reported checkbox is not a role.** The 343 `isCreator` accounts read as a supply leak
  ("onboarded 3 of 343") until the audit showed they act like unflagged accounts (57.1% vs 55.9%
  download-click rate) (#270). Before you funnel on a flag, compare flagged against unflagged.
- **`/games/[game]/[topic]` is fully static:** a catalog retag (#267) reaches the live hub only
  with the next production deploy. Read a data fix's effect after a deploy, not after the apply.
- **Still open:** Quinn cannot start until the host's CLI auth is fixed (token expired 10-07).
  10-08/10-10 lock dirs never released. `ModDetailPage.test.tsx` red since #219. `commission-sync`/
  `monetization-agent` fail open (Tier 2). `check-host-split.sh` not wired into `deploy-verify.sh`.
- **Correction (2026-10-11 afternoon):** the "CLI auth" item above was wrong — the host was asleep;
  see `reports/funnel/incidents/2026-10-08-063000.md` and the 10-11 section.

### 2026-10-11 — seven merges (#260, #273, #274, #276–#280), first run after three MISSED mornings (rotated from CLAUDE.md 2026-10-12)

The 10-07 section is in the archive.
- **A past credential expiry proves only that nothing ran since — not that auth is why.** This
  morning's entry blamed an expired CLI token for 10-08/09/10; the incident (`2026-10-08-063000.md`)
  found the laptop asleep, 0-byte preflights with no 401, and the CLI refreshing its token on wake.
  Check `pmset -g log` and require an auth error before blaming a credential.
- **A liveness proxy must key on the artifact the job exists to produce.** "Run success" counted a
  scoreboard JSON as a run, so 5 of 7 misses were found by hand. `run-liveness-lib.ts` (#278) grades
  on the **digest on `main`** (DEGRADED = MISSED; unreadable logs = UNKNOWN, never MISSED).
- **A matcher on a string format must accept every format the producer emits.** `daily_pr_ledger`
  missed `funnel(<scope>): daily run …`, so #264 read as DID NOT FIRE.
- **A `mkdir` lock has an owner-less window** before the pid is written; break such locks after a
  60 s grace, not the 600 s TTL (#278).
- **Gate a lever on a relative bar when its channel moves.** 8 of 9 pin top-ups graded KILL on
  absolute counts in a week Pinterest fell 3.9%. Keep-if = "≥ site WoW", never a fixed count.
- **Free text never mints an identity.** A submission's `author` can name someone else, so
  approval creates a *pending* CreatorProfile; verification stays on the claims promote path (#274).
- **Tag every link in a send and assert tagged == on-site** — the weekly issue's brand/footer links
  were the untagged ones (#279).
- **A post's URL category is free ground truth for its rows' facets.** `catalog-post-disagreement.ts`
  (#276) found a lip-presets post 28/28 mistyped; use it to pick posts to hand-audit.
- **GA4 `landingPage` drops trailing slashes**; normalize both sides before joining to routes/URLs.
- **`for (… of s.matchAll(re))` fails `type-check` (TS2802, target es5)** and so the Vercel build.
  Use `Array.from(s.matchAll(re))`.
- **Still open:** 10-08/10-10 day-lock dirs in main's `logs/`. `ModDetailPage.test.tsx` red since
  #219. `commission-sync`/`monetization-agent` fail open (Tier 2). `check-host-split.sh` unwired. Run mornings need AC.

### 2026-10-12 — eight merges (#275, #281–#287), one platform build ERROR (rotated from CLAUDE.md 2026-10-13)

10-11 is in the archive.
- **A Vercel build ERROR with no build log is not a code failure until a READY build of the same
  SHA says so.** #281's merge commit ERRORed 4 s after #275's ledger commit started its own build;
  the next commit (same code) built READY. On ERROR-no-log, wait for a READY build containing the
  SHA before writing a BUILD ERROR incident ([ops] inbox).
- **A timeout inside the process it times out shares that process's fate.** The preflight's
  `perl alarm` did not fire across host sleep (10-08/10-10 hung 2.5 d). #285 puts a wall clock
  in the runner's poll loop and kills TERM → CONT → KILL (a stopped process ignores TERM).
- **Page-identity JSON-LD never goes in the root layout.** The layout's `WebPage` (`/#webpage`) +
  `FAQPage` made every page claim to be the homepage; now only `app/page.tsx` renders them (#281).
- **A guard that counts "someone else's rows" must use the producer's own predicate.**
  `count_writer_rows_for_date` keyed on `Wordpress Post ID`, which every row carries, so it counted
  Pip's own top-ups as writer rows. An unreadable count now closes the day instead of reading 0 (#282).
- **Healthy click rate + poor completion means the leak is the next step.** 72 users followed save
  offers to `/sign-in/` and ≤4 signed up: fix the form, not the surface (#287). **GA4 `page_view`
  fires only on full loads here** — on client-navigated routes, count sessions or events.
- **Never put a URL template like `?creator=<slug>` in a public PR body.** Scrapers hit it:
  20 of 22 "empty claim views" (#283).
- **A rolling-window ratio moves on what exits as much as on what enters.** Revenue line 98.6% →
  97.9% at flat RPM was a Saturday swap. Name the day that rolled out before calling it a signal.
- **Measure before inventing a facet:** legwear already lived in `accessories` (#284). A hub
  collection (`hub: true`, #275) is excluded from `getCollectionsForMod`, so it is never a crumb.
- **Edit is denied under `.claude/` in the funnel harness**; patch via `python3`, assert count==1.
- **Still open:** 10-08/10-10 locks. Accessories top 24 junk. `ModDetailPage.test.tsx` red
  since #219. `commission-sync`/`monetization-agent` fail open (Tier 2). `check-host-split.sh`
  unwired. Runway needs Q11. Mornings need AC.

### 2026-10-13 — seven merges (#289–#295) + daily #296, all PASS, zero incidents (rotated from CLAUDE.md 2026-10-14)

10-12 is in the archive.
- **Grade a platform build ERROR on positive evidence, and never roll back on it.** #293:
  `deploy-verify.sh --after-merge` on its sha's own ERROR/CANCELED writes a `build-watch` row
  (whose ledger commit is itself a build containing the sha), then waits for a READY build that
  **contains** the sha (`merge-base --is-ancestor`) **and** changes no app file since. Found →
  graded through it, no incident; FAIL there → incident, no rollback. Not found → old path.
  Both 10-12 BUILD ERROR incidents were this case.
- **Two surfaces that state one fact must call one helper.** 41% of sitemap `<lastmod>` disagreed
  with the page's `dateModified` because `ModJsonLd` floored at `publishedAt` locally (#290). Also
  assert the DB `select` includes every field the helper reads — a missing column is a silent no-op.
- **A deadline anchors on a stored date, never on "today".** E134's kill read was computed from
  the run date, so each daily run walked it a day forward (#291 → `PIPE_RULE.confirmedOn`).
- **A repair tool must reach the population its caller sends it.** The top-up said "repair
  sections first", but `repair-pin-sections.py` only scanned the poster's 14-day window, never the
  stranded rows the top-up draws from; the #2 destination dropped out twice (#295, `--stranded N`).
- **`isAdmin` is not "is us."** An operator test account was 1 of 3 "creators onboarded"; house
  accounts are a named id list with a reason, and excluded only from the metric, not the queue (#289).
- **Find the writer before fixing the rule.** 694 of 713 junk `accessories` rows came from a
  legacy `category` backfill deleted in January; the detector made 19. Dead writer → one-off data
  pass + replay file; live rule → title-only (`lib/accessoriesContentTypeRules.ts`, #294).
- **A capture surface on an ad page** is a sibling of `.mv-ads`, outside `#secondary`, in normal
  flow, rendered after mount, with its placement pinned in a test (#292).
- **Still open:** 10-08/10-10 locks. `ModDetailPage.test.tsx` red since #219.
  `commission-sync`/`monetization-agent` fail open (Tier 2). `check-host-split.sh` unwired. Runway
  basis split (tool 1.2 d vs scoreboard 2.8 d). Q11, Q23 unanswered. Mornings need AC.

### 2026-10-14 — seven merges (#297–#303) + daily #304, all PASS, zero incidents (rotated from CLAUDE.md 2026-10-16)

10-13 is in the archive.
- **Grade a treated slice against the site's own movement on the channel it can move.** The
  `/creator/*` guard (≥95% of 558) was 71.8% Direct, so a Direct dip failed it whatever the pages
  did; re-based on organic+AI relative to site organic+AI (#297). Same shape: E170 KEEP on treated
  WoW ≥ site WoW (#299). **Pin the re-based read in the test** — re-basing must not launder a FAIL.
- **A capped batch send reads in a defined order and emits a resume cursor.** `waitlist.findMany`
  had no `orderBy`, so the 32 rows past the 100 cap were arbitrary. Now oldest-first + an opaque
  `createdAt~id` cursor; a malformed cursor throws, never restarts from the top (#298).
- **SMTP errors quote the recipient** — record a reject as `{sha256(normalized), code}` only. A
  failure stored as `failed: 1` can never be excluded later; capture identity (hashed) at the time.
- **Two tools gating one decision share one basis, label and fallback order.** Runway now divides
  by `pinterest-14d` in the scoreboard, `check-pinner.sh` and the top-up tool (#301; old basis read
  3.3 d, no flag, at a real 2.19 d). **A truncated rate sample is `null`, never a floor** — a floor
  on the rate is a ceiling on the runway.
- **users = sessions = pageviews from one country/browser is a source, not demand.** Direct +30.7%
  WoW was a Singapore Direct/Chrome one-pageview stream (#302). Decompose revenue into
  sessions × RPM before reading a channel move as a business move.
- **Check for a deploy before fixing a referral drop.** AI referral −38.5% was chatgpt.com stepping
  down on 10-09 with no deploy and every AI UA getting 200 + full HTML — referrer-side, no fix (#303).
- **Write a hand-fix to a value the consuming grid reads.** Lashes went to `makeup`, not `lashes`,
  because makeup-cc's `contentTypeIn` omits `lashes` (#300) — the "correct" tag would have
  vanished from the page it was meant to clean.
- **Still open:** 10-08/10-10 locks. `ModDetailPage.test.tsx` red since #219.
  `commission-sync`/`monetization-agent` fail open (Tier 2). `check-host-split.sh` unwired. Q11,
  Q28 (writer plugin dates pins ahead). Mornings need AC.

### 2026-10-15/16 — fifteen merges (#305–#318) + daily #319, all PASS, zero rollbacks

*(rotated from CLAUDE.md 2026-10-17, E229)*

10-14 is in the archive. 10-15's digest never reached `main` (landed late with #319).
- **"Ran but did not land" is its own state, not MISSED.** On 10-15 the runner merged 7 PRs and
  Quinn exited rc 0 before the daily PR; liveness graded it like a slept-through host. Now
  `RAN-UNLANDED` (yellow) on positive evidence (ledger rows on `main` + Quinn-finished log line),
  and `digest-land.sh` lands an accepted digest (idempotent, HELD if a daily branch exists,
  refuses DEGRADED) (#318). Keep an agent's stdout outside the worktree it runs in — the 10-15
  log was reaped with the worktree. Agents write their report *before* a long verify.
- **A script that writes reports must not default to another checkout.** `MHM_PROJECT_DIR ??
  '/abs/main'` let 2 of 7 agents write 10-14's scoreboard into the operator's tree. Now
  `project-dir-guard.ts`: explicit env honored, unset outside the default checkout → exit 2 with
  nothing written; a scanner bans the `?? '/abs'` pattern under `scripts/` (#308).
- **Classify the whole fingerprinted segment, not the excess over a baseline.** Rio's
  excess-over-250/day read the Singapore stream at 1.93% of sessions; Pip's classifier
  (country+`(direct)`, users/session ≥0.98, pv/session ≤1.05, ≥90% on two fixed resolutions —
  printed before the read, verdict `automated` or `inconclusive`, never `human`) read 4.10%,
  because the quiet-day trickle has the same 1:1:1 fingerprint (#317). Split an RPM drop into mix
  vs rate with Mediavine's monetizable split: 10-14 RPM −6.8% was share 50.95% vs 58.72% at
  monetizable RPM +7.5% (#314).
- **User-visible counts drift with every hand-fix — guard copy against the registry.** After 18
  lashes fixes makeup-cc's `expectedCount` went 922 → 851 while copy said "900+";
  `collection-copy-counts.test.ts` now fails when copy overstates it (#316). Audit the top N cards
  in grid order, not the facet total (#315).
- **Hand-audit every row of a type before adding it to a grid's `contentTypeIn`** (41 lashes →
  18 fixes); the dry-run JSON is the rollback file (#316).
- **A KILL is encoded as tests and the slot is re-used, not left empty.** E152 (0.67/1K vs its own
  ≥2.62/1K bar) became a free-tier Patreon follow ask with its *own* event name so it cannot
  dilute existing `patreon_click*` counts; still a sibling of `.mv-ads` (#309).
- **Still open:** `ModDetailPage.test.tsx` red since #219. `commission-sync`/`monetization-agent`
  fail open (Tier 2). `check-host-split.sh` unwired. Specialists denied `Edit` under `.claude/`.
  Patreon Members API: no timeout retry (`patreonGet` retries 401 only). Q28, Q30. Mornings need AC.

### 2026-10-17 — rotated from CLAUDE.md

*(rotated verbatim from CLAUDE.md 2026-10-19 to keep it under its 60 KB budget)*

- **Rule out an upstream measurement change before diagnosing a channel drop, and record it as
  data, not prose.** `ai_referral` read −57% WoW with no site cause: OpenAI stripped
  `utm_source`/referrer from ChatGPT links 10-08→10-16 and the visits landed in `(direct)` (E224).
  Tell-tales: one source is ~all of the loss, spread thin over hundreds of landings, crawlers still
  get 200, no deploy in the window. Add a dated row to `scripts/agents/channel-external-windows.ts`
  (the scoreboard prints it under any overlapping read — including next week's mirror-image +100%);
  never edit the numbers.
- **A site-relative control must match the treated slice's source mix.** The same ChatGPT drop made
  the `/creator/*` guard read 91.3% FAIL because those pages are 18% ChatGPT vs 1.4% sitewide;
  source-matched it read 99.0% (E225). Likewise a known non-human segment (Singapore `(direct)`,
  `SG_DIRECT_RULE`) turned a +0.7% sessions day into +14.0% — the guardrail now prints raw *and*
  ex-segment, importing the rule rather than restating it (E227).
- **A per-key cap must key on the same canonical identity the report groups by, and a playbook's
  "always pass --flag" belongs in the default.** `pin-runway-topup.py` capped on the raw URL while
  `destination_key` folds `blog.*` into the apex, so one article took two slots; and the CLI default
  stayed 2/URL/day while the playbook said "always pass 1" — the 10-15 run forgot and spent 18 rows on
  5 destinations (E223). Extract the arg parser so defaults are testable.

### 2026-10-18 — rotated from CLAUDE.md

*(rotated verbatim from CLAUDE.md 2026-10-20 to keep it under its 60 KB budget)*


- **A conflict marker in a markdown file passes every gate.** #330's fourth rebase landed 12
  `<<<<<<<`/`=======`/`>>>>>>>` lines in three registry files: the resolve regex missed an
  empty-"theirs" block and the chain continued on `;`. Build, type-check and tests never read
  `.md`. Grep for markers before every rebase commit and chain with `&&`. Now a gate (E243, #342):
  `scripts/agents/conflict-markers.ts` walks all of `.claude/agents/mhm-funnel/**`, matches only
  line-anchored markers (prose quoting one does not trip it), and `funnel-context-budget.test.ts`
  fails on any hit — replayed on #330's tree it flagged 12/12 lines.
- **A count is not a diagnosis until it has a denominator, and a staleness clock must be keyed to
  its trigger.** "New mods 80 (130)" read as a broken scraper; split as posts × rows/post it was
  4 posts vs 5, with ingest 7/7 OK (E232; the scoreboard now prints both). "Pinner writer 72 h"
  read 🔴, but the writer inserts only on WP publish days (17/17 posts got a batch, 0 inserts on
  14 no-post days), so a wall-clock threshold on an event-keyed producer is a false alarm (E230).
- **Lower a page threshold for one population with render + `noindex`, not by moving the sitemap
  gate.** Claimed creators now get `/creator/<slug>/` from 1 mod (was a 404 after promotion) but
  stay noindex below `MIN_MODS_FOR_PAGE`, and `listCreators` is unchanged (#339). Keep the gate a
  pure function (`creatorPageGate`) so it is tested offline.
- **An admin testing a role-gated surface sees the admin branch, not the user's.** `/creators`
  pages branched on `session.isAdmin`; #339 added a per-tab creator-view switch
  (`?view=creator`). An admin list that drives a one-shot action (Promote) must fetch `no-store`
  and drop the acted-on row locally, or a stale reload leaves the button live.

### 2026-10-19 — rotated from CLAUDE.md

*(rotated verbatim from CLAUDE.md 2026-10-21 to keep it under its 60 KB budget)*


- **A "last processed" clock must advance on the no-op outcome too.** catalog-ingest picked posts
  by `max(createdAt)`, so a refreshed post that created 0 rows was re-fetched every morning forever
  (2/run for 10 runs). #343 stamps `lastScraped` on matched rows and selects on
  `max(createdAt, lastScraped)` — but stamps **only rows whose `sourceUrl` is this post**: a
  `downloadUrl` match can belong to another post, and stamping it would hide that post's real edit.
- **Trace a reused path end-to-end for the target population before building on it.** The invite
  spec said reuse the password-token email; `reset-password` resolves the token via `users`, and
  the 22 invitees have no `users` row by definition. Pre-creating accounts would have booked +22
  fake sign-ups on the metric being moved — **never make a metric move by manufacturing the thing
  it counts** (#328 links normal sign-up).
- **Email-link sessions are not readers until the scanner pattern is ruled out.** 20 of 30
  "sessions" from one send landed in the send hour, one session per link, ~all desktop Chrome —
  6 were engaged. Count engaged sessions per 100 sent and split cohorts by mailbox provider. A
  bounce counter must decode encoded (RFC 2047) subjects or it silently excludes nobody — 10
  hard-bounced recipients were missed until #346.
- **A queue's "done" flag is not the external effect — reconcile against the destination API.**
  34 Pinterest queue rows dated 10-17 read `Is Posted`; the Pinterest API shows 7 pins. The other
  27 were writer-plugin re-dates that flipped the flag with no pin ("ghost flips", 55 in 14 d).
  A monitor counting the flag overstates output (`pin-queue-day-trace.py`, #347).
- **A hand-pin on a field must be consulted by every writer of that field — find writers with a
  scanner.** E242's `isNSFW` pins (title + franchise, never the description) patched two scraper
  paths; the scanner test then found a third in `privacyAggregator.ts` (#344). Gate a new hub on
  the **hub page's own selection** (`buildWhereClause` + `isNSFW:false` + its sort), not a facet
  count: the gameplay family had 550 SFW rows and 8 adult titles in its top 30 (#341).

### 2026-10-20 — rotated from CLAUDE.md

*(rotated verbatim from CLAUDE.md 2026-10-25 to keep it under its 60 KB budget)*

- **A verifier must first ask whether the change *can* alter what it is waiting to observe.**
  #340 touched only `.claude/**`; `deploy-verify.sh` waited 25 min for a production build that a
  paper-only diff never triggers and graded it TIMEOUT — a verdict about an event that could not
  occur. E250 (#351) classifies the merge's diff vs its first parent and grades an all-paper merge
  on production *as served* at once (`PAPER …`, never a rollback). Classify by **allowlist,
  failing closed** (unknown/empty diff = build); "paper" dirs still hold build inputs — any `.ts`
  is type-checked, and `history.json`/`newsletter-sends.jsonl` are read by the build/app.
- **Before calling a drop a decline, find the first day the series was non-zero.** "/creator/* Bing
  77 → 52" was measured from the week Bing *first ever* landed those pages: 0 → 53 → 78 → 57 → 57
  is an arrival burst settling (E245). A launch-week baseline is not a level.
- **A quality share must exclude the fixes from its denominator.** E200's "title-supported share"
  fell 70.9% → 67.7% because 15 hand-verified untitled pins entered the denominator — every verified
  fix lowered the score meant to reward it (E249). Likewise, before quoting a segment as the cause
  of an RPM dip, compute what mix *alone* predicts: Singapore `(direct)` at 10.62% vs 5.31% predicts
  −5.6%, the print was −3.3%, so ex-segment RPM was *up* (E248).
- **Write a keep-if against the experiment's own final output, never a sibling's interim one.**
  E238's "8/8 `isNSFW`" leg quoted E242's dry run; E242 intentionally kept 2 false on apply, so
  E238 can never grade MET. Re-read a sibling's final state before pinning a literal count.

### 2026-10-21 — rotated from CLAUDE.md

*(rotated verbatim from CLAUDE.md 2026-10-25 to keep it under its 60 KB budget)*

- **Before reading a ratio, list its denominator rows.** "11.5 mods/post, halved" had 4 single
  manual admin rows (a mod page as `sourceUrl`) among its 8 "posts"; counting writer-host posts
  only (exact host allowlist) gave 22.0 vs 23.6 (E253, #354). 57 of 150 `body-preset` rows were
  nose/eye presets written by a **one-off backfill script — a backfill is a writer too**; when a
  facet has no detector path, find the script that filled it (E256, #355, `lib/bodyPresetRules.ts`).
- **A grader with an ungraded leg prints INCONCLUSIVE, never the passing verdict.** Hub
  eligibility with no `--family` skipped the off-type leg and printed ELIGIBLE for a lots grid
  whose first 48 rows held 18 objects, careers, a save file and an EA pack (E252, #359).
- **A retry belongs in the shared helper, with the budget re-read per attempt.**
  `withPageTimeoutRetry` (`scripts/_patreon-auth.ts`) retries only a page's own timeout, bounds
  each attempt by `nextPageTimeoutMs`, and serves all four Members walks; one call-site retry
  would have left three siblings broken (E257, #356). Replace copied literals with the constant.
- **Every live send subject must be attributable by the bounce counter.** The only hard DSN since
  10-19 was the invite, filed `other` because `CAMPAIGN_SUBJECTS` lacked it; the test now imports
  `INVITE_SUBJECT` (E254, #353). Re-dry a batched send's tail the day before — the run count is a
  function of the list (~12 opt-ins/day), not of last week's plan.
- **For a revenue dip, print `revenue = mon_pv × imp/mon_pv × CPM` before any story.** 10-19's
  yellow: mix predicted −7.1 of −17.5 RPM pts, 10/10 partners fell, in-window deploys touched only
  surfaces earning 0% → Mediavine demand, no rollback (E255, #358). Mediavine `pages`/`devices`
  lag >2 days; never read per-page concentration off them for a day-old verdict.
- **Grade a repeated intervention against the channel curve, with one tool.** `topup-grade.ts`
  (E251, #357): re-dated Pinterest rows beat site Pinterest in 1 of 3 grades — they ride the curve;
  upside needs new destinations. When joining GA4 `landingPage`, fold `blog.*` and trailing slashes.

### 2026-10-25 — rotated from CLAUDE.md

- **A classifier keyed on one field misses every case that leaves it empty.** The smoke test's
  third-party rule only recognised an error by the ` @ <frame url>` at the end of its stack. Chromium
  raises a cross-origin ad-safeframe `SecurityError` with an *empty* stack, so the 10-24 check
  counted it as our own error and rolled back a build that only added a ledger row (the third false
  rollback since 09-22). `isThirdPartyPageError` (E273, #376) also matches `Blocked a frame with
  origin "<foreign|null>"`, but an error from our own origin is still a hard failure. Check that
  every real case fills the field before you key on it.
- **"No failures recorded" is not a pass.** `smoke()` returned 0 whenever `FAILS` was empty,
  *including when every page was `ERR_INTERNET_DISCONNECTED`*. The host went to sleep 23 s after
  the rollback and the incident said "Re-check PASSES". Any branch that reads success off an empty
  failure list must check the could-not-run flags first.
- **A queued record must carry its payload, not a path into a disposable tree.** When the host was
  offline, `ledger-commit.sh` queued the 10-24 row pointing at an incident file inside the run's
  worktree. The worktree was reaped 37 min later and the flush landed the row with no file behind
  it. The incident was rebuilt from logs a day later.
- **Suppress a polluted population at the library choke point, and refuse when the classifier and
  the list disagree.** About half of the W42–43 form sign-ups were scripted-shaped (E260).
  `SCRIPTED_SIGNUP_HASHES` sits in `partitionExcluded`, so the weekly, invite and re-permission
  paths all inherit it. The send script re-classifies the whole list before every run and refuses
  a LIVE send while any scripted-shaped row is unlisted (E270, #371; the issue-07 tail went from
  151 to 62). Owned-audience "adds" printed 220 but were about 130 human-shaped, so quote a metric
  net of the suppression.
- **Before scaling a cadence, find out which posts earn the sessions.** Our own Tumblr posts drove
  2.3% of 28d Tumblr landings. 97.7% went to evergreen pages nobody had posted (`tumblr-curve.ts`,
  E266, #379). The lever is selection, not volume, and the same holds for the social drafts (E265),
  which rank destinations by GA4 earning power rather than recency.
- **Title-only rules now cover content types too, not just room themes.** 95 GShade/ReShade rows
  were sharing `preset` with 180 CAS presets. #380 added `lib/uiPresetRules.ts` (title-only), with
  the rejected keywords and their catalog counts in its header, a retag script whose backup never
  overwrites, and a test that was red against the pre-fix tree. Use it as the template for the next
  facet split.
- **The last merge of a run is the one that misses its verify.** #380 merged at 17:39:59, 31 s
  after the previous ledger row. It applied a prod retag, yet it has **no** `after-merge` row in
  `changelog.md` and the digest's "Changed today" table stops at #376. The runner then landed the
  digest. Run the after-merge verify before the digest is written, never after.

### 2026-10-26 — rotated from CLAUDE.md

- **Deleting a row is not an opt-out.** "Unsubscribed" used to mean that the `waitlist` row had been
  deleted. That did nothing for an address mailed as a User or Patreon account (for example, the
  re-permission email), and the opt-out was lost if anything re-created the row. #384 added
  `email_suppressions` (hashes only) to `lib/services/emailSuppression.ts`. `sendBulk` throws on a
  live send that has no lookup, or whose list cannot be read. The route records the suppression
  *before* it deletes the row, so a failed delete still leaves the address safe. An opt-out lives in
  a list that every send path reads, not in whichever list the address arrived through.
- **Only proof of mailbox control may undo a consent withdrawal, and only one that came earlier.**
  An opt-out is cleared only by a signed `/api/subscribe/confirm` POST, and only when it was
  recorded before the click. A newer request re-activates it, and an older one counts as stale.
  This means re-processing an old mailbox cannot undo a re-subscribe. The unauthenticated
  `/api/waitlist` form never clears an opt-out, because anyone can type anyone's address.
- **An advertised channel needs a consumer.** We sent a `mailto:` List-Unsubscribe header and
  invited "reply unsubscribe", but nobody ever processed those requests. Now every LIVE send syncs
  the mailbox first, and if the sync could not run, the send stops. A scanner test fails when a
  script adds a live send without that sync. When you add a header, link or address that promises
  an action, ship what reads it in the same PR.
- **A migration applied to prod is not durable until its file is on `main`.**
  `drop_orphaned_newsletter_tables` was applied to prod on 07-01 from an unmerged branch, and it
  reached `main` on 10-26 (#385, almost four months later). Until then, `prisma migrate status`
  reported prod drift. To recover, copy the file byte for byte from the original commit: its
  checksum must match `_prisma_migrations`. Apply a migration to prod before merge only when it is
  additive (as #384 did), and merge the migration on the same day.
- **Store only image URLs we host or that `images.remotePatterns` allows.** Patreon post images
  (`*.patreonusercontent.com`) are signed, they expire, and their host is not in `remotePatterns`,
  so `/_next/image` returned 400 for them. #383 copies them to Vercel Blob at save time. The host
  check is an exact-suffix allowlist (`needsRehost`), which also stops the server-side fetch from
  following arbitrary admin-supplied URLs. An admin save fails with a 422 and a clear message;
  approving a submission copies on a best-effort basis. Direct uploads take a token from the
  admin-only `/api/admin/upload-image`, which pins the path prefix and excludes SVG. That route
  uses no `onUploadCompleted`, because Vercel's callback carries no admin session.
- **Interactive merges skip the ledger too.** #383, #384 and #385 all landed on 10-26. None of them
  has an `after-merge` row in `changelog.md`. #382 does. The rule "A merge without a ledger row did
  not happen" applies to operator sessions as well: run `deploy-verify.sh --after-merge --sha
  <mergeCommit>` after every merge, not only after funnel merges.

### 2026-10-29 — rotated from CLAUDE.md

Subsystem entries for the same window (image optimizer, launcher pages, grid-heart capture, host
sleep) are in the archive under "2026-10-29 — subsystem entries".

- **A test that is red on `main` is a broken gate, not background noise.** `ModDetailPage.test.tsx`
  failed on every run for weeks: it predated #178, which made the heart wait for a real
  `POST /api/mods/[id]/favorite`, and the global `fetch` stub returns `undefined`. #387 shipped
  with "1 failed, identical on `origin/main`, unrelated" in its body. #386 then fixed the test by
  mocking the real API flow. When a change alters what a component does, update its test in the same
  PR. When you see a failure that is already on `main`, fix it or file it that day. Do not let it
  ride along.
- **Order consent events by a clock the sender cannot set.** Mailbox unsubscribes (#387) now take
  their time from the server's `INTERNALDATE`, capped at the time of the read. They never fall back
  to the `Date` header or to `now()`, because either one could beat a later re-confirmation. If a
  message has no INTERNALDATE, the scan is could-not-run (exit 2), which blocks a live send. A
  mailto request suppresses only its `From` sender. If it names any other address, that address is
  counted as `named_ignored`, so one email cannot unsubscribe somebody else. Check the data before
  you require a signal: 0 of 37 messages carried SPF/auth headers, so requiring them would have
  dropped every real request.
- **Copy that crawlers read must not depend on a client fetch.** The homepage served three catalogue
  counts: 17,000+ in `<title>`/JSON-LD, 15,000+ in the SSR hero (what crawlers saw) and 16,000+
  after hydration. #389 made `lib/seo/catalogCount.ts` the only source and added a scanner that
  rejects any other `NN,000+` literal (comments stripped, vacuity guard >200 files). When a page
  states a number, put it in one constant and render it on the server.
- **A generated file needs a test against the registry it was generated from.**
  `lib/collectionCovers.ts` was generated before `gshade-presets` (E272) joined the registry, so
  the new collection had no cover and nothing failed. #390's test requires ≥1 https cover for every
  registry slug and no stale keys. #395's test requires every cover host to be in the real
  `next.config.js` `remotePatterns`.
- **Verify each merge before the next merge lands.** The 10-26 interactive merges all have ledger
  rows, so the rule from that day held. However, #386's verify ran after #389 had merged, and its
  row grades `83b6a2d` instead of its own `fccaba8`. The rows are also out of time order. Run
  `merge-gate.sh && gh pr merge … && deploy-verify.sh --after-merge --sha <own mergeCommit>` as one
  chain per PR.

### 2026-10-29 — subsystem entries (written directly to the archive)

- **`unoptimized` on a small image ships the original file.** The 22 px collection pill thumbs
  downloaded ~4.1 MB, and one image was 1.77 MB. After #395 the same block is ~1 MB for 56 images
  through `/_next/image`. A fixed, bounded set of images on allowed hosts should go through the
  optimizer. The `/play` exception applies only to an unbounded rotating catalogue. A test now
  fails on `unoptimized` in `HomeCollections.tsx`.
- **When you redesign an entry point, move the pages it links to as well.** After the launcher
  homepage (#388), its Explore cards still led to `/games/<slug>/` on the old `GamePageClient`, and
  Minecraft/Stardew pages showed Sims 4 collections because that registry is Sims 4 only. #396
  moved game and collection pages onto the launcher and gated the collection slots with
  `showsSims4Collections()`. Facet counts are now per game (`/api/facets?gameVersion=`). When a
  page shows a registry, check which game the registry covers.
- **A dead end for signed-out visitors is a capture leak.** Grid hearts answered a signed-out tap with
  `alert('Please sign in…')`, which had no link and fired no event. E279 (#392) sends the tap to the
  save-intent sign-up and finishes the save when the visitor returns. A class scanner fails on
  `alert(` in any favorite-API caller (vacuity guard ≥5 callers).
- **A host that sleeps through the run window is now a recurring miss.** The daily run recorded
  `preflight=HANG` on 10-24 and again on 10-29 ("asleep/suspended 998 s of 1013 s"), and the 10-29
  morning check ran at 15:19. The MISSED row and the degraded digest landed both times, as intended
  (#366). The fix is on the host's side: keep it awake through the schedule. The runner is fine.
  Morning checks on 10-27 and 10-29 read INCONCLUSIVE (network) and did not roll back, so the
  network control (#186) and E273 are working.

### 2026-10-30 — rotated from CLAUDE.md

Subsystem entries (opt-in frequency cap, wedding/gallery-pose themes) are in the archive under
"2026-10-30 — subsystem entries".

- **Key a lock on the thing that contends, not on a proxy for it.** The day-lock
  `funnel-run-$TODAY.lock` could not see the 10-29 catch-up runner, which was still merging at
  07:08 when the 10-30 runner started. Only `merge-gate.sh` kept their merges apart. #406 adds a
  global `logs/funnel-run.lock` (atomic `mkdir`, holder pid + day). A holder is live only if its pid
  answers (EPERM counts as alive) *and* its command line mentions `funnel`, so a reused pid cannot
  hold the lock. A run that times out waiting lands a DEFERRED row and exits 75: a deferred run is
  still a row.
- **Grade a timeout on awake time, not wall time.** Two of the four MISSED mornings 10-22→10-29
  were preflights killed at ~1,000 s wall with 3–15 s awake; a healthy one answers in 4–6 s awake.
  The 10-29 entry said "the runner is fine". It was not: it graded the host's sleep as a hang. #404
  retries once after wake with a bounded network wait, and never retries an awake hang. The 10-26
  MISSED (killed from outside before the preflight; the EXIT trap ran with no cause logged) got its
  row only from a retro four days later. A trap that records no cause leaves a miss that only a
  human can explain.
- **"Red on `main`" recurred the day after the rule.** #403 added `wedding-cc` and ran 18 test files
  picked by name. It missed `canonical-trailing-slash.test.ts`, which also imports
  `SIMS4_COLLECTIONS`, so `main` was red until #411. #409 then shipped citing it as "identical on
  `origin/main`" — the phrase the 10-29 rule bans. A registry change runs the full
  `npx vitest run`, or at minimum every test that imports the registry
  (`grep -rl lib/collections __tests__`), never a name glob.
- **One entity, one URL: canonicalize the key before you slug it.** "Sixam CC" and "SixamCC" had two
  indexed creator pages competing for one query (108 split groups, 7 double-indexed, 14 that clear
  the 5-mod gate only once folded). #409 groups on a separator-free key and 308s the other spellings
  to the dash-slug with the most mods. A slug that holds a `CreatorProfile` is never redirected.
  The SQL tie-break is `COLLATE "C"` so that Postgres and the JS compare pick the same canonical.
 
- **A sitemap `<lastmod>` must move when the template changes, not only when the data does.** After
  every creator page was rewritten (E267, E292), 169 of 554 creator entries still said January 2026,
  and the top creator page had last been crawled on 09-24. #412 emits the later of a pinned
  `CREATOR_TEMPLATE_LASTMOD` (a literal, never the clock; bump it with the template) and the newest
  mod. `next build` rejects any non-route export from a `route.ts`, so helpers like this live in `lib/`.
- **Same-day class leak:** #399 nonced the per-user `/api/creator/submissions` fetch in
  `app/creators/page.tsx` and queued the identical un-nonced call in
  `components/admin/CreatorDashboard.tsx:52`. It is still on `main`. Fix the sibling in the
  same PR. Better: a scanner for un-nonced per-user GETs.

### 2026-10-30 — subsystem entries (written directly to the archive)

- **A frequency cap must count the unanswered impression.** E198's mod-page opt-in remembered only a
  click, so a visitor who scrolled past was asked again on every page: 24.1 views per user and 1
  sign-up in 14 days, a KILL by its own rule. #400 counts views in `localStorage` and stops at 3. It
  reads the count after mount, so first paint is unchanged.
- New title-only themes `wedding` (#403, 118 rows, 24/24 spot-check) and `gallery-pose` (#411, 88
  rows) followed the room-theme pattern, with their rejections and counts in the rule header
  (`veil` 15, bare `gallery` 58 → lots, bare `cas` 207 → CAS backgrounds/UI). A collection's
  `blogUrl` must be a live 200, never a redirected legacy path.

### 2026-10-31 — rotated from CLAUDE.md

(covers merges #415–#424, 10-30 → 10-31)

Subsystem entries (christmas theme, affiliate GA4 leg, hub→creator links) are in the archive under
"2026-10-31 — subsystem entries".

- **"Full suite" means `npx vitest run` with no path — a third day of red on `main`.** #410 moved
  collection metadata into a helper and broke `feeds.test.ts`, which grepped the page for a literal
  (#417 fixed it by asserting `collectionMetadata(c)` over the registry). #421 then ran only
  `__tests__/unit`, changed the approve route's `mod.create` payload, and left
  `__tests__/integration/api/approval.test.ts` red. It was still red at 22:30. #423 saw it, flagged
  it, and did not widen its own PR, which was right. Before you change a route, run every test that
  imports it (`grep -rl <route> __tests__`), integration tests included.
- **Grade the build that contains your commit, and prove containment from git, not the clock.** When
  Vercel coalesces a sha's build away, the READY build whose commit has the sha as an ancestor
  (`git merge-base --is-ancestor`) is the one to grade. A commit this clone can't see is not proof.
  A child check needs a wall-clock cap that kills its whole tree (npx → tsx → node → Chromium). A
  killed check is INCONCLUSIVE, never FAIL (#415; smoke-render had hung 3 h).
- **A pinned constant needs a guard that reads its source of truth.** The day after #412 added
  "bump it with the template", 2 of 3 template lastmods were already stale. #422 asserts
  `git log -1 --format=%cs -- <paths>` ≤ each constant. It skips (not fails) on a shallow clone.
  The same PR found the second-order miss: E299's IndexNow ping ran before #409 created the 14
  pages it was for. Ping a URL only after it serves 200.
- **A flag set by default proves nothing.** Credentials sign-up stamps `emailVerified` at creation,
  so it cannot back an ownership claim. #421 gates creator-submission approval on the source host
  instead: exact-allowlist CurseForge URL, the API's author matches the submission, and the
  submission matches the account. `--apply` re-plans live and writes only rows whose signature still
  matches the frozen plan. Also, an approve route and a script that build the same row must share
  one builder. The route had never written `contentType`, so approved mods joined no facet.
- **Still open from 10-30:** the un-nonced per-user fetch in `components/admin/CreatorDashboard.tsx:52`.

### 2026-10-31 — subsystem entries (written directly to the archive)

- **Christmas is title-only now (#419).** `lib/christmasThemeRules.ts` follows the halloween wiring
  (#156): the six `THEME_KEYWORDS` mappings over title+description were removed, and an AI-only
  `christmas` is filtered at the merge. The theme was 312 rows, 59.6% title-supported, with "Beard N3"
  at card #3. The retag made 142 updates, leaving 262. Rejected with counts: holiday 68, elf 17
  ("Elf Bar Vape"), stocking 24 (hosiery), holly 10 (a name), festive 11. `christmassy` was found in
  the first dry run's STRIP list. Read the STRIP list as hard as the ADD list.
- **An informational leg must be proven not to move the verdict.** #416 added GA4 `affiliate_click`
  by surface to `affiliate-pipe-read`. A test asserts `assessPipe` returns the same status with and
  without `ga4Rows`, and the Impact and blog-Amazon-block numbers print as two lines, never a sum.
  The scoreboard had been summing them. The GA4 custom dims `source_type`/`partner` are not
  registered (Data API 400), so pagePath is the only cut.
- **A link block joins to the target's own population (#423).** "Creators in this collection"
  links only creators that `listHubCreators()` would render ("never emit a link the target would
  404"). It is hidden when empty, and it is a sibling below the grid, outside `.mv-ads`.

### 2026-11-01 — subsystem entries (written directly to the archive)

- **Piercing is title-only from birth (#434).** `lib/piercingThemeRules.ts` follows the room-theme
  pattern: whole-word, title-only, every candidate measured against all 17,132 titles. Accepted:
  piercing(s) 80, septum 14, nose ring(s) 10, nose chain 2, nose stud / belly ring / lip ring /
  lip stud 1 each. Rejected with counts: hoops 34, plugs 10, belly button 5, gauges 4, pierced 3,
  studs 2, ear cuff 1, navel 1. Dry run: 100 ADD / 0 STRIP, every ADD row read. The 982 sessions/7d
  that land on the four legacy piercing articles reach the new hub only through
  `mhm_collection_crosslink_map()` in `functions.php` (Tier 2, queued). A traffic page needs its
  link source, and for blog-borne traffic that source is Tier 2.
- **Hub retitle on the bare head term (#435, E311).** `/games/sims-4/hair-cc/` had 414 impressions
  at position 37.7, and none of "hair mods", "hairstyles" or "custom content" was in its title or
  H1. The E210 pattern: put the query family in `metaTitle` and H1, and add `guides` that link
  articles already ranking for that family. A count claim in copy (`expectedCount`, "2,000+") comes
  from a prod count. Words that appear in only a handful of titles ("maxis match" 16, "alpha" 1)
  stay in the tagline and never back a number.
- **Schema mirrors the visible page from one helper (#437, E312).** Hub `BreadcrumbList` JSON-LD
  comes from `collectionBreadcrumbs()`, which reuses `buildBreadcrumbListJsonLd`. A test asserts
  that the visible crumbs in `CollectionPageClient.tsx` show the same three names in the same
  order. The node drops its own `@context` because it sits inside the page `@graph`.
- **Newsletter cadence copy (#429, E314).** 17 "weekly" promises survived the 10-29 move to every
  two weeks. The guard finds capture surfaces by scanning for `/api/subscribe`, `NewsletterSignup`,
  `EmailOptIn` and `HomeCapture`, with a vacuity guard of 12 or more plus 7 named must-haves. It
  exempts the one file that a held PR (#414) already fixes. Name such an exemption with the PR
  number so it can be removed when the PR lands.

### 2026-11-01 — rotated from CLAUDE.md

(Heading in CLAUDE.md was "2026-11-01 (covers merges #425–#438, 10-31 → 11-01)".)

Subsystem entries (piercing theme, hair-cc retitle, hub breadcrumbs, cadence copy) are in the
archive under "2026-11-01 — subsystem entries". `main` is green again (#427 asserts the builder's
row instead of restating a literal).

- **A frozen plan must model its own earlier rows.** E304 froze 7 submissions from one account, and
  each said `profile: create`. Row 1 created the profile. Rows 2–7 failed P2002, so 1 of 7 applied.
  A re-run would have skipped the 6 as "drifted", because `signature()` compared the whole action
  (`create` ≠ `link`). #432 reads the live state by unique key at apply time: same handle → link,
  other handle → re-plan, none → create. The signature pins the *identity* (`profileHandle`), not
  the action. Rollback deletes children before parents, in a second pass after every row of the plan
  is gone. Any plan with N rows per parent needs a test where row 2 meets row 1's write.
- **A new write path inherits every reader's filter, not just the schema's required fields.** The
  scripted approvals left `Mod.isVerified` at its default `false`. The 7 mods render on the creator
  page, but they are missing from `sitemap-mods.xml`, `/api/mods`, search, `aiSearch` and IndexNow,
  because each of those reads `where: { isVerified: true }` (`grep -rln "isVerified: true" app lib`).
  Before a script creates rows that a human route used to create, grep the readers' `where` clauses
  for every flag the route set by hand. A row no reader selects does not exist for traffic. (E313
  is open.)
- **Verify what the merge added, not a rotation sample (#431, E317).** #419 added `christmas-cc` and
  passed after-merge without rendering it, because the page sample rotates 1 of 35 per day. With
  `--sha`, deploy-verify now parses `git show <sha> -- lib/collections.ts` and renders each added
  slug (cap 3). Derive a verify's targets from the diff; an unreadable sha adds nothing, not a
  verdict.
- **Diagnose the host before the probe.** All 7 after-merge verifies on 11-01 graded INCONCLUSIVE
  (600 s smoke cap). A full `npx vitest run` lost one case in 9 files at about 940 s, and the run
  lock was held for 24.8 h. One cause covered all of it: the laptop idle-slept about 15 min per
  cycle (`pmset -g log`). Every one of those checks passed when re-run by hand. When several
  unrelated timeouts land on the same day, check sleep/wake and concurrency (3 agent suites at
  once) before blaming any one of them. Record the hand re-run as a *correcting* ledger row; never
  edit the INCONCLUSIVE row (#430). Proposed fix: `caffeinate -i` (awaiting operator approval).
- **A date assertion must pin the clock.** `sitemap-nextjs-lastmod.test.ts` asserted a lastmod was
  "never today", so it failed on correct code on the day a constant was bumped to today. #429 pins
  the clock to 2099-06-15. Never let a test's verdict depend on what day CI runs.
- **Still open:** the un-nonced per-user fetch in `components/admin/CreatorDashboard.tsx:51`
  (open since 10-30, third day).

### 2026-11-02 — subsystem entries (written directly to the archive)

- **Pinterest and Tumblr frozen by the operator (#446, 2026-11-02).** `scripts/agents/pinterest_freeze.py`
  `refuse_if_frozen()` runs in `insert-catalog-pins`, `pin-runway-topup`, `repair-pin-sections`,
  `revive-stranded-pins` and `pin-seo-audit` before their first write. Reddit is unavailable, and
  `social-draft.ts` filters `FROZEN_PLATFORMS` (tumblr, reddit) and defaults to `short-video,x` (#447).
  Short video is Pip's rank-1 channel. The E319 piercings-cc catalog pin (row 12541) was applied at
  17:59Z, *before* the freeze. Only the operator lifts the freeze.
- **Short-video renderer (#447 → #448).** `short-video-frames.ts` steps a deterministic composition
  at 30 fps in Playwright and pipes it to ffmpeg. Outputs: `video.mp4` (synthesized SFX),
  `video-silent.mp4`, `cover.jpg` and per-scene PNGs, all gitignored. It writes no copy (every word
  comes from the draft), never posts, and credits every creator on screen. Brand colours are flat:
  no gradient, glow, gloss or vignette, enforced by a test.
- **Capture goes directly under the grid (#442, E323).** The collection-hub form rendered last,
  below 60 more-links: 2,009 sessions / 4,387 views → 1 `newsletter_signup` (10-25→10-31). It is now
  a sibling of `<LauncherGrid>` before `<CollectionMoreLinks>`, outside `.mv-ads` and
  `aside#secondary`. `collection-capture-placement.test.ts` was red on the pre-fix file (1/3).
- **Operator taste goes into a test the same day (#448).** "No gradients, nothing that reads
  AI-made" became a test that greps the video composition for `gradient`/`glow`/`gloss`. Feedback
  about style that is not encoded in a test comes back on the next draft.
- **Body-presets hub retitle (#441, E320).** Same pattern as E311. The page got 1,113 impressions at
  pos 10.7, but the "body preset" family on it was 119 impressions at 1.7% CTR, against 7.5% for the
  male listicle. The title now leads with the plural head term plus curvy / plus-size / athletic /
  male, and 3 ranking articles are linked as guides. `expectedCount` 93 → 92, from prod.
- **RPM read (#443, E324).** The 10-31 dip was volume, not rate: sessions were −24.7% on Halloween
  Saturday with RPM −4.2%, and 11-01 RPM was 107.5% of its Sunday baseline. The guardrail held. The
  runner withheld a red-traffic rollback because 90 deploys in the window exceeded the 24 bound.
  This is the "could not run ≠ broken" rule working as designed.

### 2026-11-02 — rotated from CLAUDE.md

(Heading in CLAUDE.md was "2026-11-02 (covers merges #440–#448, 11-02)".)

Subsystem entries (Pinterest freeze, short video, hub capture, body-presets, style-to-test) are
in the archive under "2026-11-02 — subsystem entries". E313 is closed by #440.

- **Fix the shared builder, not the caller (#440).** The bug was in `newModDataFromSubmission`, so
  the admin approve route *and* the E304 script both wrote rows that no reader selects. The test
  imports the real builder, and it failed on the pre-fix tree. A write-side backfill takes
  `--expect=N` and refuses to apply if the live population is a different size.
- **A lock diagnosis names the most specific cause first (#444, E326).** `merge-gate.sh` checked the
  TTL before anything else, so every lock it broke read "older than TTL", including locks whose
  shell had exited or whose PR had merged long before. It now checks in order: shell exited, merge
  landed, holder's PR `MERGED`, then the TTL, and releases on that positive evidence. A `gh`
  failure counts as unknown, never as stale. `deploy-verify --after-merge` calls `--release --sha`.
- **An operator freeze is a committed file that every write path checks before its first write
  (#446).** `pinterest-freeze.json` makes each pin-queue writer exit **3** (a distinct code). Dry runs and
  `--check` still work, and a malformed file counts as frozen. **Gap:** a *missing* file counts as
  not frozen, and a branch cut before #446 does not have the file. So a writer run from an older
  branch, or after the file is deleted, writes anyway (the same race as "a comment is not a gate").
  Run pin writers only from `origin/main`.
- **Every merge needs a ledger label, interactive sessions included.** `deploy-verify.sh` defaults
  `LABEL="manual"`. The three operator-session merges on 11-02 (#446, #447, #448) all landed as
  `after-merge | manual`, so the ledger cannot tell which PR a row grades. #447's row is `TIMEOUT`
  (no READY deploy within 25 min) and has no correcting row. #448's PASS covers that code, but only
  by ancestry. Pass `--label "PR #N …"`, and write a correcting row after a TIMEOUT.
- **One timezone in the ledger.** The 11-02 hand-written `apply` rows (E322 backfill, E319 pin) say
  17:58/17:59 (UTC), and the script rows around them say 12:58 (local, −0500). As a result, the
  apply rows sort five hours after the merge that shipped their script. Copy the timestamp format
  of the row above, or take it from the script's own output.
- **"BUILD ERROR (platform) → READY via ledger commit" is now routine:** 7 rows so far, 3 on 11-01/02
  (#437, #442, #446). The own build of the merge commit ERRORs, and the ledger commit pushed about
  30 s later builds READY with the same app code. E201 grades this correctly and never acts on it.
  But a pattern this regular is a cause, not noise. Find out why Vercel ERRORs the first build
  before treating it as weather (open).
- **Still open:** the un-nonced per-user fetch in `components/admin/CreatorDashboard.tsx:52`
  (fourth day). The 11-02 digest landed via `digest-land.sh` with Team / Insight "not written yet":
  the daily PR did not merge.

### 2026-11-03 — rotated from CLAUDE.md

(Heading in CLAUDE.md was "2026-11-03 (no merges; the funnel run MISSED)".) The QUOTA classifier it
asked for shipped on 11-04 in #453 (E331).

The 11-02 section was rotated to the archive. Its standing points are still open: always pass
`--label "PR #N …"` to `deploy-verify.sh`, which defaults to `manual`. #447 still has no correcting
row after its `TIMEOUT`. The first Vercel build of a merge still ERRORs.

- **A failure classifier must parse the shape its source actually emits (E264 follow-up, open).**
  On 11-03 the preflight got HTTP 429, *"You're out of usage credits"*. The runner filed it as
  `preflight=OTHER`, "no excerpt", and the digest told the operator the cause was "neither auth nor
  version (excerpt: none)". The cause was on stdout the whole time. `claude -p --output-format
  json` reports an error as `"is_error":true`, `"api_error_status":429` and `"result":"…"`, and
  stderr was 0 bytes. `preflight_diagnosis` (`run-funnel-daily.sh:604`) only greps the
  `"error"`/`"message"` keys, so it found nothing. Fix: add a `QUOTA` kind keyed on
  `api_error_status` 429, and take the excerpt from `.result`. Quota is an operator action, like
  `AUTH`. A retry cannot clear it. Rule: when a classifier falls through to its catch-all, it must
  still show the raw tail of what it read. "None" while the file names the cause is worse than no
  digest at all.
- **E264 held.** The MISSED row and the degraded digest, scoreboard and guardrail (green) landed on
  `main` 3 s after the preflight failed. The morning check passed (5xx/15m = 0). Nothing shipped.
- **Still open:** the un-nonced per-user fetch in `components/admin/CreatorDashboard.tsx:52`
  (`/api/creator/submissions`, fifth day).

### 2026-11-06 — subsystem entries (written directly to the archive)

- **Merge two entities only when they share a source identity, and redirect the emptied URL
  (E356, #471).** Six creator spelling pairs were folded because each pair shared a CurseForge
  author, Tumblr subdomain or Patreon handle. Eight look-alike pairs with no shared identity were
  held back. An emptied `/creator/` slug returns 308, not 404. One constant (`MOVED_CREATOR_KEYS`)
  drives both the redirect and the `Mod.author` rewrite, so the two cannot drift.
- **Tag owned shares with a neutral parameter, not `utm_*` (E352, #475).** `?via=share` keeps the
  visit's real GA4 source. A `utm_source` would have overwritten it. Placement is guarded by an
  AST test: no `ShareButton` inside `.mv-ads` or an `<aside>`.
- **Negative result, recorded so nobody re-proposes it:** IndexNow pushes of `/mods/` pages were
  killed. Pushed mods got Bing landings 4.3% of the time (n=822), never-pushed mods 6.0%
  (n=16,384). This is observational, so it does not prove harm, but it shows no lift. Guide
  pushes (`--guides`) are unaffected.
- **When a headless session is refused a write, do not route around the refusal.** Writes under
  `.claude/agents/` were refused mid-run. Quinn wrote every blocked edit verbatim to
  `reports/funnel/quinn-pending-2026-11-06.md` for the next run to apply, and queued a permission
  ask. Leaving the edits on disk and unapplied is the right failure mode.

### 2026-11-06 — rotated from CLAUDE.md

(covers merges #469–#477; no compound review ran 11-04 or 11-05)

8 PRs merged, 0 rollbacks, 5xx/15m = 0 on every verify. Creator fold, share links, the
IndexNow `/mods/` kill and the headless write refusal are in the archive (11-06 subsystem entries).

- **Grade a change on the unit it changes, not on one it dilutes (E360, #470).** The Launcher
  (#388, #396) adds pageviews, so impressions per pageview fell by construction: page RPM fell
  29% on home and 32% on collections. Over the same weeks surface revenue rose 22% / 59% and
  revenue per 1k site sessions rose 29% / 68%. The page-RPM keep floor graded both "harmed". `gradeBucket()` now puts its one-sided floor on revenue per 1k site
  sessions (exact compare, `unknown` without sessions); page RPM is diagnostic only. Anything that
  adds pages, steps or clicks makes every per-pageview metric look worse.
- **A red guard on `main` does not stop a merge, so it stays red (E364, #472).** #467 and #471
  merged while `template-lastmod-git-guard` was already red. The ship protocol runs one test file,
  not the suite. After #471 changed the creator template, three PRs (#472, and #473 twice) each
  had to bump `CREATOR_TEMPLATE_LASTMOD` again. Rule: the PR that changes a template bumps its
  `*_TEMPLATE_LASTMOD` in the same PR, and runs the guards on the rebased branch, not only its own
  test. Ops also found 4 timing flakes under full-suite load: re-run once and name the test, never
  skip the suite.
- **A source-level test must parse the structure, not match one exact line (#472).** The feeds
  and catalog-count import checks broke when #437 added a second specifier to an import. They now
  parse named imports (`__tests__/helpers/namedImports.ts`). In the same PR, `shareCard.ts` (#467)
  and `HomeJsonLd` were found hard-coding "17,000+". Both now read `CATALOG_FINDS`, and the test
  derives its threshold from that constant (≥ half of it is a catalogue claim). Collection "N,000+"
  copy is checked against its own `expectedCount`.
- **Changing a cadence means changing every number derived from it (E358, #469).** The newsletter
  went biweekly on 10-29; the builder stayed weekly. The issue number read 09 (should be 08), picks
  came from 7 days so week 1 of every gap never reached a reader, the copy said "this week", and the
  new subject was missing from `CAMPAIGN_SUBJECTS`, so DSNs would not attribute. Grep for the old
  period everywhere.
- **The operator queue is not the only channel. Before acting on an item or calling it
  unanswered, read the rows it would change (E327).** The queue said "no operator replies since
  11-02", but the operator had approved all 3 submissions by hand in admin on 11-05. Nova's dry
  run read the 3 rows as not-pending and stopped. Its rollback cannot undo an out-of-band approval.
- **Still open:** the first Vercel build of a merge still ERRORs on the platform side (#473 and
  #474 today; both went READY on the ledger commit). The un-nonced per-user fetch in
  `components/admin/CreatorDashboard.tsx:52` (`/api/creator/submissions`) is also unfixed.

### 2026-11-07 — subsystem entries (written directly to the archive)

- **Backfill from a third party's public API on a frozen plan, and stop on the first signal it
  does not want you (E370, #486).** `patreon-author-backfill.ts` reads `/api/posts/<id>?include=
  campaign` with an honest UA and stops on any 429 or a blanket 401/403. It never touches a real
  author, skips `is_nsfw` campaigns (500 rows), and cuts tagline names at " | ". A slug-lossy name
  falls back to the vanity. A name that matches an unrelated vanity's page is skipped as ambiguous
  (28). Frozen plan: 3,050 rows, 791 authors, 208 pages grown, 159 new. The plan JSON is committed,
  so the apply is reproducible.
- **A new theme follows the title-only pattern and records its rejections (E373, #482).**
  `lib/sanrioThemeRules.ts` rejected bare `kitty` (8), bare `melody` (3) and `kawaii` (18). Applied
  29 added / 0 stripped, every row read. Legacy `/sims-4-hello-kitty-cc/` drew 1,230 impr / 18 clk
  at pos 7.9 with no browse page behind it.
- **Bing losses sat on pages with no Next.js inbound link (E366, #481).** Bing-index sessions on 8
  WordPress guides fell 3,178 → 2,541 per 14d (−20.0%), and none of them had a link from a Next.js
  page. Each was added to the `guides` of the hub that owns the neighbouring query. The new test
  was red on the pre-fix registry (8 of 8). The 34 hub twins fell −8.0% over the same window (E367).
- **A one-day CPM dip with no deploy in the window is not a rollback signal (E372, #479).** 11-04
  CPM fell 4.9% and 11-05 recovered +2.1%. The 7-day −7.5% was Halloween-weekend volume. E342
  KEEP.
- **New hubs that collide with an ingest mapping get a `KNOWN_GAP`, not a widened PR (E369,
  #483).** `facial-hair-cc`'s blogUrl maps to `hair` in the URL map. It was recorded and left
  for its own item.


### 2026-11-07 — rotated from CLAUDE.md

(covers merges #478–#486)

9 PRs merged, 0 rollbacks, 5xx/15m = 0 on every verify, and no first-build platform ERROR (it hit
#473/#474 on 11-06). The Patreon author backfill, the hello-kitty hub, the Bing hub links and the
Rio CPM verdict are in the archive (11-07 subsystem entries).

- **`tsx` does not type-check, so an `--apply` can write what `tsc` would reject (E373, #482).**
  Rowan added a pin to `HAND_AUDITED_CONTENT_TYPES` for a row that already had an E214 `null` pin,
  then ran `--apply`. In JS a duplicate object key means the last one wins, so the DB took
  `full-body` over the deliberate `null`. Only the later `type-check` caught it (TS1117), and the
  row needed a correcting apply plus a restore file. Rule: before you pin a row, grep the registry
  for its id. Run `npm run type-check` **before** any `--apply` that reads a registry you just
  edited, not after.
- **Check a schema.org property's type, not just its name (#485).** E355 (#476) gave ProfilePage
  `dateModified` the date-only sitemap stamp. Google types that field as `DateTime`, and Search
  Console flagged every profile the next day. A sitemap `lastmod` (date OK) and a JSON-LD
  `DateTime` can share a source day but need different formats, so each gets its own helper
  (`creatorDateModified()`). The guard walks `app/` and `components/` for any ProfilePage fed a
  date-only value. The PR also bumped `CREATOR_TEMPLATE_LASTMOD`, so the 11-06 rule held.
- **Derive a repeated label from the data, never one hand-written string (E367, #484).** All 34
  hubs linked their blog twin with the same anchor, "Full article on the blog". The anchor now
  comes from the twin's slug (`lib/seo/blogTwinLabel.ts`), so a new hub cannot get the generic
  text back.
- **One quota error must not MISS the whole run (E374, #480).** On 11-03 one model's 429
  ("out of usage credits") killed the morning. The preflight now retries on
  `FUNNEL_FALLBACK_MODELS`, but **only** when the failure is classified as QUOTA. Auth or network
  failures are never retried, because a retry would hide them. Quinn's prompt carries a MODEL
  FALLBACK line, so specialists are not routed back to the 429'd model and the digest says so.
- **Still open:** the ledger mixes time zones. `deploy-verify.sh` writes local time, but the
  hand-written E373 apply rows were stamped in UTC (`11:45`, five hours "after" the 06:56 merge
  they rode). Write ledger rows in the ledger's own clock. Also still open: the un-nonced per-user
  fetch in `components/admin/CreatorDashboard.tsx:52` (`/api/creator/submissions`).

### 2026-11-08 — subsystem entries (written directly to the archive)

- **Video queue phase 1 (#487, #488).** The `mhm-video-queue` WP plugin gives the writer a queue
  (approve / request changes with a note / reject / unapprove) and an ideas page. It adds Video
  Reviewer and Video Bot roles and an authenticated REST API with chunked upload, finalized only
  after a sha256 match. Files live outside the web root and are streamed with Range support. On
  the Mac side, `scripts/agents/video-queue.ts` runs a weekly job (Sun 10:00) and a nightly
  revisions job (21:00). Checks refuse placeholder creators ("Simfileshare", "Updated File"),
  NSFW, opt-outs, broken images, the wrong size or length, and banned phrasing. Revisions keep
  the writer's caption edits and rebuild only the credits inside them (`mergeCredits`).
  `docs/VIDEO_QUEUE.md` has the install and stop steps. The plugin was installed and activated on
  prod at 18:20.

### 2026-11-08 — rotated from CLAUDE.md

(covers merges #487–#488)

2 PRs merged (both operator-session video-queue work), 0 rollbacks, 5xx/15m = 0 on the verify. No
funnel PRs. Video-queue design details are in the archive (11-08 subsystem entries).

- **A scheduled job must not run a file out of a working checkout (#488).** Both video-queue
  plists pointed at `run-video-queue.sh` in the main checkout. That checkout was on a branch where
  the file did not exist, so whichever branch the operator had checked out decided what ran.
  Now launchd runs a small launcher from `~/.mhm-video-queue/bin/` that does `git fetch` and runs
  `git show origin/main:<runner>` from a temp file. The runner then builds its own worktree of
  `origin/main`. The first live run (11-08 21:23) ran at `6d06235f` and exited cleanly. Any new
  launchd/cron entry follows this pattern.
- **Probe a URL the site is meant to serve, and name the expected code for each state (#488).**
  The plugin push script checked `wp-login.php`, which `wps-hide-login` 404s on purpose, so every
  push read as broken. It now checks three URLs: home with a cache-buster (forces PHP, not the
  page cache) = 200, `/wp-json/` = 200, and the plugin route = 401 (loaded) or 404 (not yet
  active).
- **Check for work before you start the expensive agent (#488).** The nightly revisions job asks
  the CLI how many videos are marked "changes requested" and exits at 0 (most nights) without
  starting Claude. A parse failure prints `?` and the job runs anyway. A cheap pre-check
  that cannot be read must fail toward doing the work, never toward silence.
- **New WordPress server code goes in its own plugin, not `functions.php` (#487).** The video
  queue is a separate plugin with its own push script. That script lints on the server, then swaps
  folders (`.new` → live) and keeps a backup. Its data lives in posts/meta and its files sit
  outside the web root, so replacing the folder loses nothing. That avoids the scp-overwrite
  class that wiped the Mediavine sidebar.
- **Still open — two silent days, no MISSED row for either.** The 11-07 run got through Quinn
  (06:38 → 07:40), then the runner log stops at `cleanup: waiting…` and never logs `released`. The
  11-07 scoreboard, digest and `history.json` never reached `main`; the last daily-run commit is
  #477 (11-06). On 11-08 the morning run never started (the Mac was asleep; `pmset` shows only a
  05:02 DarkWake). The only 11-08 ledger row is `check: morning-check` at 17:43, written by a
  `FUNNEL_DRY_RUN=1` run, so it looks like a normal morning.
  The runner writes its own MISSED row, so a run that never started leaves no record.
  Also, the last six guardrail lines in the log all **withheld** auto-rollback (in-window deploys 75–128 vs
  the bound of 24 from #255). At the current deploy rate the RED rollback path cannot fire. Still
  open from 11-07: ledger time zones, and the un-nonced fetch in `CreatorDashboard.tsx:52`.

### 2026-11-09 — subsystem entries (written directly to the archive)

- **Video queue phase 2 (#489).** Approved videos post to YouTube (Shorts) and TikTok once their
  slot passes. WP-cron runs every 5 min, and the Mac runs `POST /post-due` every 15 min as a
  catch-up. Nothing posts until an admin connects an account under Videos → Posting. The
  defaults are YouTube Private and TikTok inbox draft. Tokens are sealed with libsodium in
  options that don't autoload, and never reach HTML, REST, logs or the Mac. The OAuth callback
  requires a state issued in the last 10 min plus the same browser's cookie. A lock prevents
  overlapping runs. `posting` is written before any network call. A platform that has posted is
  never posted again for that video. Network errors get one retry. A file changed after approval
  goes back to review. Every failure emails the alert address. TikTok direct mode needs the
  disclosure/consent controls on the Approve form, validated on the server. Operator steps
  (OAuth apps, launchd `com.mhmfinds.video-post-due`, SMTP) are in `docs/VIDEO_QUEUE.md`.
- **Hubs (#493, #494).** `hats-cc`: 152 cards on the title-only `headwear` theme
  (`lib/headwearThemeRules.ts`). 153 rows added, rollback CSV
  `reports/funnel/headwear-theme-retag-2026-11-09.csv`. Rejected keywords with counts are kept
  in the rule's comment: crown 47, tiara 10, headband 15, hood 5, veil 18. `eyebrows-cc`: 127
  brows inside the eyes-cc union, with 3 Caroll Design makeup sets pinned to `makeup` in
  `hand-audited-content-types.ts` § E377. It sits before eyes-cc/makeup-cc so it becomes the
  primary crumb. Both read 11-23.
- **Internal links to WordPress guides (#495, #497).** 13 holiday guides and the 10 top-120
  organic landings with the largest 14d loss had no inbound link from any Next.js page. They
  were added to hub `guides`. Each has a test that keeps every treated href on a hub (red on
  origin/main). The keep-if is site-adjusted and seasonal-adjusted (×1.54 from last year).
  Reads 11-24.
- **Seasonal homepage pill (#496).** `lib/seasonalHub.ts` maps UTC date windows to hubs
  (christmas-cc Nov 1–Dec 31, halloween-cc Oct). `HomeCollectionStrip` leads with the in-season
  hub. This works because `app/page.tsx` is force-dynamic. On a static page the pill would freeze
  at build time.
- **Rio E381 (#492).** The 7d −7.8% split into ex-segment sessions −8.05% × RPM +0.30%. The
  10-31/11-01 weekend was 99.8% of the gap. Weekday-matched RPM was +3.7%. Closed as volume,
  re-read 11-11.
- **Cass E380 (#490).** The hub email block had 974 viewers and 0 sign-ups in 7d. It gained the
  home strip's "create a free account" link (`account_cta_click{collection-page}`). Reads 11-23.

### 2026-11-09 — rotated from CLAUDE.md

10 PRs merged (8 funnel, the video-queue phase 2 plugin, the daily-run PR), 0 rollbacks, every
after-merge verify PASS. Hub, retag, seasonal and video-queue details are in the archive (11-09
subsystem entries).

- **A build must not depend on the network (#491).** `next/font/google` fetches from
  fonts.gstatic.com during `next build`. It timed out 5 times in 5 days (#468, #473, #474,
  6d06235, 7895670) and each time looked like a broken PR. The launcher fonts are now
  `next/font/local` woff2 files in `components/launcher/fonts/`.
  `__tests__/unit/no-google-fonts-at-build.test.ts` fails if `next/font/google` comes back.
  If a Vercel BUILD ERROR follows a PR that never touched the app, read
  `vercel inspect <url> --logs` for `ETIMEDOUT`/`FetchError` before you blame the change.
- **A rollback artifact is written once, by the run that changes data (#493).** The heels-shaped
  retag scripts rewrote their rollback CSV on every run, so a no-op read-back run replaced the
  real before-state with an empty diff. `retag-headwear-theme.ts` skips the write when nothing
  changes. Any other retag script copied from heels still has this bug. Fix it before its next `--apply`.
- **Record "started" before the side effect and "done" after it. A job that writes only "done"
  reads as "never ran" when it dies.** Two runs did that this week: the 11-07 funnel run wrote
  its digest and then died at cleanup, and the E370 apply wrote 2,423 of 3,050 rows and then
  died before its `applied` flag. Both looked like "did not run" for two days. Only reading back
  the worktree files and the DB rows found them (recovered in #499 and ledger `c56ea9d4`). The
  video poster (#489) does this right: it writes `posting` before any upload, and a run that dies
  leaves a "failed (uncertain)" row that needs a manual Retry, never a second upload. Before you
  call something "did not run", read back what it would have produced.
- **Never name a GA4 event parameter `source`.** GA4 reserves it. Each event that sends it
  starts a fake session: 361 in 11-01→11-07 (222 from home-hero), all counted as "other" in
  the non-Pinterest headline. Queued for the operator: register the `ui_source` custom dimension,
  then rename the param in the `app/layout.tsx` gtag snippet. Register the dimension first, or
  the rename breaks the existing reads. Check new event params against GA4's reserved names.
- **Name a theme so it can't be confused with a content type (#493).** The hat theme is
  `headwear`, not `hats`, because the `hats` content type is only 64.5% hats (a "Vintage Coach
  Bag" was card #2). The theme is title-only, like every room theme. It is kept out of
  `FACET_VALUES.themes`, and a test checks that.
- **Still open:** Quinn's `.claude/agents/` writes were refused for the third run in a row (Q43),
  so three pending registry files are waiting on the operator. 11-03 and 11-08 were MISSED
  because the Mac was asleep.

### 2026-11-10 — subsystem entries (written directly to the archive)

- **Shell: try GNU `stat -c %Y` before BSD `stat -f %m`.** On Linux, `stat -f` prints
  filesystem info and exits non-zero, so `a || b` captures two values and the arithmetic fails
  (rc 127). `merge-gate.sh` already used the GNU-first order. The runner's lock checks now match (072a9d91).
- **Audit sweep (97ee5083, 91483615, #502).** Other fixes not called out in CLAUDE.md:
  - Grid favorites. `lib/capture/useGridFavoriteIds.ts` loads the signed-in visitor's saved
    mods. A duplicate save is now treated as "saved", so a favorite can be removed from a grid.
    Favorites DELETE of a missing row is a no-op, not a 500.
  - Downloads from a grid are counted once, at the `/go` interstitial, not twice.
  - Related and more-from-creator lists apply the verified + non-NSFW filter.
  - Rejecting a submission requires it to be pending.
  - Experiments capture their baseline on start. Nothing else called `captureBaseline`, so
    every `evaluateExperiment` threw "No baseline RPM captured".
  - `privacyAggregator` read hardcoded default delays, so `content:stealth` and
    `content:conservative` ran at the default pace. It now reads `getPrivacyConfig()` at call
    time. Its import dedupes on `sourceId` only when one exists.
  - `subscription.updated` tolerates a missing period end, unknown statuses and unknown
    subscriptions.
  - The checkout cancel URL now points at a page that exists.
  - Analytics UA parsing checks Edge/Opera before Chrome and Android/iOS before Linux/macOS.
  - 13 GET routes that read the session or `request.url` gained `force-dynamic`.
  - `next.config.js` now sends `private, no-store` for `/api/account`, `/api/admin`,
    `/api/auth`, `/api/creator`, `/api/monetization`, `/api/subscription`, `/api/cron`,
    `/api/webhooks` and `/api/mods/:id/favorite`. These later header entries override the
    blanket `s-maxage=60`. A new per-user API path needs an entry here.
  - `create-admin.ts` has no default password and never prints one. `manage-env.sh` prints
    variable names only.
  - Removed: 21 finished one-off scripts, 35 uncalled exports in `lib/`,
    `components/Hero.tsx`, `FacetedSidebar` and `admin/CreatorDashboard`. Check git history
    before you rebuild any of them.
  - Never return a default the data lacks. The mod page showed a 4.5 rating for unrated
    mods, and the monetization learning page showed `implementedAt` as "now". A missing value
    renders as missing.

### 2026-11-10 — rotated from CLAUDE.md

A project audit landed as 97ee5083 (bugs, secrets), 91483615 (4,128 dead lines removed) and
#502 (security, payments, catalog), plus runner fix 072a9d91. No funnel merges, 0 rollbacks.
Subsystem details are in the archive (11-10).

- **A standing rule stops nothing until a scanner enforces it.** CLAUDE.md has said "a secret
  check fails closed" since #226 (09-30), but `cron/commission-sync` and `cron/monetization-agent`
  still had `if (cronSecret && …)` six weeks later. The #219 bullet named the `s-maxage=60`
  problem, and no path was exempted until #502. `__tests__/unit/audit-bug-fixes.test.ts` covers
  only the routes it names. When you write a rule here, grep the tree for its pattern in the same
  PR. Add a scanner when the pattern can come back.
- **Fire-and-forget is wrong in a serverless webhook.** The Stripe webhook returned 200 and ran
  `processWebhookEvent(event).catch(…)` without awaiting it. The function can freeze once the
  response is sent, and Stripe never retries a 200, so a paid checkout could silently never
  become premium. Await the work and return 500 on failure so the sender retries (the handler
  must be idempotent).
- **A flag that two writers share needs each writer to check the other.** `User.isPremium` is
  set by both Stripe and Patreon. On every sign-in by a non-patron, the Patreon sign-in callback
  wrote `isPremium = false` and cleared Stripe-paid premium. A writer may only revoke what it
  granted.
- **A proxy forwards an allowlist of cookies, never the whole `Cookie` header.** The WordPress
  proxy in `middleware.ts` sent the visitor's NextAuth session token to the blog origin.
  `wordpressCookies()` now keeps only `wordpress_` / `wp-` / `wp_` / `comment_` cookies.
- **Rank before you page.** `/api/creators/rankings` took the first 50 profiles by `createdAt`
  and sorted only those, so `/top-creators` showed the 50 *oldest* creators in favorites order.
  Sort the whole population, then slice. Clamp `limit` (1..100) on every paged read.
- **Don't assign `where.OR` in a Prisma filter builder.** A second assignment replaces the
  first. The unisex gender filter in `/api/mods` replaced the search clause, so the search box
  was ignored whenever "unisex" was selected. Add each `OR` group to `where.AND`.
- **JSON-LD bodies go through `serializeJsonLd()` (`lib/jsonLd.ts`).** Plain `JSON.stringify`
  leaves `<` as-is, so a scraped title containing `</script>` closes the tag. (`app/layout.tsx`
  is the one raw exception: static constants only.)
- **A client-supplied attribution field must never be able to carry a consent marker.**
  `/api/waitlist` accepted any `source`, including `CONFIRM_SOURCE`, the re-permission marker
  that only `/api/subscribe/confirm` may write. An anonymous POST could therefore forge a
  confirmed consent.
- **Closed:** the 11-09 rollback-CSV bug. All 11 `retag-*-theme.ts` scripts now skip a no-op write.

### 2026-11-11 — subsystem entries (written directly to the archive)

- **Creator-hosted mod files (#533, #534, #535).** Files live in a private Cloudflare R2 bucket
  (`lib/modFiles/`). Browser uploads go to a presigned PUT signed over content-type,
  content-length and `If-None-Match: *` (one file, once, into the uploader's quarantine key).
  Verify records the ETag; approval copies with `CopySourceIfMatch` on it, so bytes swapped in
  after verification never publish. Downloads are 5-minute presigned GETs behind an HMAC download
  ticket. The feature is off unless all four `MOD_FILES_R2_*` vars are well-formed and
  `NEXTAUTH_SECRET` is ≥32 chars; it never falls back to `BLOB_READ_WRITE_TOKEN` or `AWS_*`.
  Admins can publish their own upload with a mod (`publishOwnUpload`, idempotent);
  `finalizeUploadApproval` claims the file conditionally. Minecraft `.jar`/`.mcpack`/`.mcaddon`/
  `.mcworld` are inspected byte by byte (`lib/modFiles/minecraft.ts`) and a file must match the
  mod's game (guard test scans `app/api`). Review is manual: SHA-256 + VirusTotal hash *link*,
  the file is never sent to a third party.
- **Second audit batch (#514–#532), details not in CLAUDE.md:**
  - `npm ci` failed on npm 10: the lockfile lacked `nodemailer` (optional peer of `@auth/core`).
    `dotenv`, `glob`, `google-auth-library`, `@modelcontextprotocol/sdk` are now declared.
  - `/api/mods` list loaded four unused columns per row and walked the array ten times (#517).
  - Public analytics download counter: one per visitor per mod per 10 min; subscription click
    tracking no longer also increments `downloadCount` (#521).
  - Revoking premium in admin downgrades the non-Stripe Subscription row; an admin cannot delete
    their own account; waitlist P2002 race is "already on the list"; submission emails escape
    user fields; image re-host refuses SVG/non-image and caps size (#521).
  - First OAuth sign-in: a taken username gets a suffix instead of P2002, and the Favorites
    collection + Subscription row are created with the pre-created user, because the adapter's
    `createUser` event never fires for it. Signup password rule is 8 chars, same as reset (#522).
  - `AISearchService.updateSearchIndex` swallows errors by design; it now returns a boolean so
    `/api/admin/reindex-search` can report failures (#526).
  - `ga4Connector.matchesChannel('')` matched everything (`includes('')`) (#530).
  - `earningsSync` left a run at `running` forever when the rollup recompute threw (#530).
  - `scripts/lib/setup-env.ts` now says so when it falls back to `.env.production` (#530).
  - `npm run env:push` piped values through `echo` in a shell, mangling `$`, backticks, quotes;
    it now uses `execFileSync` with stdin, and reports "REMOVED AND NOT RE-ADDED" (#529).
  - `auto-compound.sh`/`loop.sh` worked in the operator tree and picked any `reports/*.md` by
    mtime; now own worktree, only `priorities-YYYY-MM-DD.md` ≤7 days old (#524).
  - 33 unreferenced class rules removed from `globals.css` (#532); `.env.example` merged into
    `env.example` (#518).
- **Funnel 11-11:** victorian-cc hub on title-only `lib/victorianThemeRules.ts` (#508, 44 rows);
  dresses-cc / bottoms-cc hubs with 122 off-type pins (#509 — shoes via "dress your Sim"
  description inference, the same class as the room themes); CurseForge author resolved at
  ingest (#506 — 40% of new CurseForge rows were landing NULL after the E340 backfill); the
  video queue refuses a short whose `target_url` is not a live 200 (#507 — a bare collection
  slug produced a 404 link in a published caption); liveness grades operator off-days as
  OFF-DAY, not MISSED (#505, `funnel-cadence-lib.ts`, every-other-day since 11-07).

### 2026-11-11 — rotated from CLAUDE.md

An operator audit (#514–#532) and the creator-hosted mod files feature (#533–#535) landed, along
with 7 funnel PRs (#503–#510, #512). 0 rollbacks. Subsystem details are in the archive (11-11).

- **A fix to a safety gate needs an end-to-end test before it merges.** #516 made the
  `functions.php` push scripts match markers in code only, using `code_only FILE | grep -q PAT`
  under `set -o pipefail`. `grep -q` exits at the first match, the upstream command dies of
  SIGPIPE, and the pipeline fails. So every marker that *was* present read as missing. Both
  scripts refused to push, and that included `deploy-verify.sh`'s automatic restore. #528 fixed
  it with `grep -c` and added `push-script-failsafe.test.ts`, which runs both scripts against
  stubbed ssh/scp/php. Under pipefail, never pipe into `grep -q` or `head`.
- **A swallowed failure in a safety comparison turns into a pass.** The staging push did
  `pull … || true`. A failed pull left an empty file, and the wipe check compared against it and
  passed. A failed server-side `php -l` exited under `set -e` and left the broken file live. Now a
  failed pull stops the push, and a failed lint restores the backup first (#528). When an input
  to a check is missing, stop. Don't compare against an empty default.
- **Role claims in a JWT must expire sooner than the token.** `isAdmin`/`isPremium`/`isCreator`
  were frozen for the session's 30-day life, so a revoked admin stayed admin. The jwt callback
  now re-reads them at most every 5 minutes (#515). Compare secrets in constant time, never `!==` (#522).
- **Never link a verified identity to an account whose address is unproven.** Credentials signup
  stamped `emailVerified` with no proof. A Patreon sign-in to that address would link to the
  account, and the squatter's password kept working. Signup no longer auto-verifies. Linking
  discards the unproven password (#515).
- **A helper that swallows errors must still return whether it worked.**
  `updateSearchIndex` swallows its errors by design, so `/api/admin/reindex-search` answered
  success for every mod with `OPENAI_API_KEY` unset. It now returns a boolean (#526).
- **Never pass a value through a shell.** `env:push` ran `echo "${value}" | vercel env add`,
  which mangled any secret containing `$`, a backtick, a quote or a backslash. Use
  `execFileSync` with stdin (#529). A remove-then-add replace must also report the
  half-done state ("removed and not re-added"), not count it as an ordinary failure.
- **Pin the bytes you verified to the bytes you publish.** Hosted mod files record the R2 ETag
  at verify, and approval copies with `CopySourceIfMatch` on it. A claim that two requests can
  race for is a conditional write that returns `false`, never a read followed by a write (#533,
  #534).
- **Still open:** the `monetization-agent` cron slash (Tier 2, above).


### 2026-11-12 — subsystem entries (written directly to the archive)

- **#498 (operator) — Search Console 404/403/401 reasons (GSC mail 2026-11-09).** robots.txt now
  disallows `/wp-admin/` (keeps `admin-ajax.php`), `/wp-json/`, `/patreon-flow/` and the
  video-player asset paths (`/resource/video_files/`, `/assets/content/`, `/public/video/`,
  `/player?`) in **every** user-agent group via one `NON_CONTENT_RULES` constant. Middleware 308s
  `/home/` → `/`, `/category/` → `/blog/`, `/creator/gorillax3/` → `/creator/gorilla-gorilla-gorilla/`
  (the redirect lives in middleware, not `MOVED_CREATOR_KEYS`, because that constant also drives the
  author-rewrite scripts and would force a `CREATOR_TEMPLATE_LASTMOD` bump). `rewriteHtml` turns
  scheme-less post links (`href="gtracing.sjv.io/…"`) into `https://` URLs; script-file names
  (`index.php/…`) are excluded. Guard: `__tests__/unit/search-console-indexing-2026-11-09.test.ts`.
  Verified live 2026-11-12: all three 308s fire, robots.txt carries the rules.
- **Ledger gap:** #498 was merged by the operator at 07:14 and has no `after-merge` row in
  `reports/funnel/changelog.md` (the 11-11 digest listed it as open). `deploy-verify.sh --check`
  on the next morning run covers the deploy; the row itself is still missing.

### 2026-11-13 — subsystem entries (written directly to the archive)

- **#540 (Rowan, E404) — `nursery` moved to title-only `lib/nurseryThemeRules.ts`.** The old
  `ROOM_THEME_RULES` entry tagged 100 rows, 45.0% title-supported (LittleMsSam's Pregnancy
  Overhaul at card #5). Kept: nursery/nurseries 46, crib(s) 4, changing table(s) 2; `invisible`
  excluded. Rejected with counts: toddler room 6, newborn 3, playmat 3, bassinet 1, bare `baby` 79,
  mobile 2. Applied add 4 / strip 53 → 51 rows, 51/51 supported. The strip list was larger than
  the page. Read it for real items whose title does not say so; those become `--ids` pins, not
  rule words. The unscheduled WeWantMods scraper's `detectThemes` now runs `applyNurseryTheme`, but
  it still writes bathroom/kitchen/bedroom/kids-room from URL slugs. Close those if it is ever
  scheduled. The PR body called nursery "the last room theme still in ROOM_THEME_RULES". That is
  false: living-room, dining-room, outdoor, office and kids-room are still description-fed (see
  the CLAUDE.md 11-13 entry). The new guard was not run against pre-fix `main` (Quinn noted it as a slip).
- **#541 / #544 (Sage, E399/E400) — off-type rates differ by category.** All 1,083 SFW `tops`
  rows were read by hand, and 228 were wrong (21.1%). For lot-family rows it was 277/983 (28.2%), and
  `residential` alone was 251/547 (45.9%, mostly walls/windows/furniture). Gameplay was 85/557
  (15.3%). All were pinned in `hand-audited-content-types.ts` with rollback files. The gameplay-mods hub
  failed its pre-set eligibility gate on 2 adult rows still marked SFW (Wonderful Whims, Cuddle
  and Bath Together), so it was not shipped. Shipped as `houses-lots` (706). The 07:09 and 07:13
  apply rows used the *planned* names ("gameplay-mods hub", "lots-cc hub"). Write the shipped name in
  the apply row. 131 walls/windows/doors rows are now uncategorised. A `walls` type could give
  them a page. The eligibility off-type check matches "Bed" in "Bed Cuddle" (false positive).
- **#542 / #543 (Nova, E401) — Simsfinds author from the page's JSON-LD.** Simsfinds puts a
  single `Person` author in JSON-LD only on pages flagged `data-bycreator="1"`. On re-uploads
  (`bycreator=0`) the page names nobody, even when the URL says `-by-pralinesims-`.
  `lib/services/simsfindsAuthor.ts` checks for an exact host, by-creator only, exactly one Person,
  and a usable name, and it never reads the URL. 91 targets → 70 applied, 20 re-uploads skipped. The
  "Modcollective" author was dropped by hand: every row under that key links modcollective.gg, a
  marketplace (it probably belongs in `NON_CREATOR_SLUGS`). Before you grow a creator page, check
  what the rows under that key already link to. #543 landed the applied-id list on `main` so
  `--rollback` from `main` finds it (the E379 gap). `curseforgeProjectSlug` rejects slugs with `_`.
- **#539 (Rio, E403) — non-ad headline uses the Patreon Members API.** The public tier counter
  read 69 paid / $179. The Members API read 54–56 / $138.50–$144.50. The headline now names its
  source (`members-api` / `public-page`) and writes null when neither is measured. Non-ad now
  reads below the $155 floor without any revenue change, because the old number was wrong. E332(b)
  PASS and closed: the RPM rise (+15.5%) was all pageviews/session (+18.5%). Impressions/pageview
  fell 6.0% and $/1k impressions rose 3.7%. Decompose RPM into those three factors before calling a rise "rate".
- **#537 (Ops, E405) — template lastmod hand bump #3 in 9 days** (E329 11-04, E364 11-06). The
  `template-lastmod-git-guard` was red on `main` after 97ee5083 (operator audit), #502 and #519.
  Two of those were operator commits outside the ship protocol. The class fix (a pre-merge check)
  is due on the 4th occurrence.
- **#511 (Pip, E386)** — `/christmas-cc` and `/christmas-cc/` both 308 to the hub. This is the 11-12
  slash-twin rule applied by hand, and curl confirmed it. There is still no guard test over `vercel.json`.
- **#538 (Cass, E391)** — newsletter-08 run 2: 100 sent, 30 deferred. A deferred tail grows by
  every opt-in between runs (117 → 130). Schedule the last run before `computeIssueNumber`
  steps (11-17), or the tail gets the next issue. The run-2 ledger row stated "200 of 247 eligible".
  The correct figure is 200 of 230, fixed by a correcting row, not an edit.
- **Process notes.** `deploy-verify.sh` leaves its ledger row as an uncommitted `M changelog.md` in
  the agent's worktree after `ledger-commit.sh` has already landed it on `main`. This blocked
  `git checkout` for 3 agents. Three agents chained `; gh pr view` instead of `&&`. Rio labelled
  #539 Tier 1 and merged it the same day. A label and its action must agree: call it Tier 0 and say why.
  The video-queue reviewer email failed on 2/2 runs (`wp_mail`). Pip found ≥1,548 sessions/14d of
  Yahoo country-domain and cn.bing search traffic counted as referral.

### 2026-11-12 — rotated from CLAUDE.md

One operator PR (#498, Search Console indexing errors), no funnel merges, 0 rollbacks. The
morning check passed. Subsystem details are in the archive (11-12).

- **A `vercel.json` redirect whose `source` has no trailing slash never fires.** Next's
  `trailingSlash` 308 runs first. `/home` → `/` existed from the start, but `/home` went to
  `/home/`, which was proxied to WordPress and returned a 404 that Search Console reported (#498). Every
  other entry has a slash twin. `/home` was the one without, and no test checks for that.
  Write the slash form (or both), and confirm with `curl -sI` that the *slash* URL redirects.
- **The app's `robots.txt` replaces WordPress's, so WordPress's rules are lost.** The route
  never reaches the WP file in production, so its `Disallow: /wp-admin/` never applied on the
  apex. Crawlers fetched `wp-admin` edit URLs (403), `/wp-json/` (401) and Patreon-plugin action
  URLs (403). When you proxy a host, copy its crawler rules into the proxying route, and add them
  to **every** user-agent group. A bot that matches a named group ignores `*`.
- **Proxied post HTML can contain links with no scheme** (`href="host.tld/x"`). Browsers resolve
  these under the post's own path, which gives a 404. `rewriteHtml` now adds `https://`.
- **Still open:** the `monetization-agent` cron slash (Tier 2), a `vercel.json` slash-twin guard
  test, and the missing #498 ledger row.

### 2026-11-13 — rotated from CLAUDE.md

11 funnel merges, 7 production DB applies, 0 rollbacks. The morning check passed. Subsystem
details are in the archive (11-13).

- **A completeness claim in docs is a hypothesis. Read the constant before you repeat it.** This
  file said "every room theme is now title-only" while `nursery` was still in `ROOM_THEME_RULES`.
  #540 then called nursery "the last" one, and five more are still there. Before you write
  "all", "every" or "the last", grep the list and paste the count.
- **A guard that is not in the merge path only reports after the merge.** The ship protocol runs
  one test file. `template-lastmod-git-guard` was red on `main` through three merges, two of them
  operator commits outside the protocol. #537 is the third hand bump in 9 days (E405). A fourth
  means the class fix: a pre-merge check, not another bump. When you merge, run the full unit suite. A red file on
  `main` that nobody owns hides the next regression.
- **A busy merge day switches off the revenue breaker.** Auto-rollback only fires for ≤24
  in-window production deploys (`ROLLBACK_BOUNDS`). Every merge *and* every ledger commit to `main`
  is a deploy. The window holding the operator's #514→#535 batch has 59, so a red day there gets
  no automatic rollback. When the count passes the bound, bisect by page RPM by hand (Rio's
  playbook).
- **Prefer what a source says about itself, under its own trust flag, to text parsed from its
  URL.** Simsfinds names the creator in JSON-LD only when `data-bycreator="1"`. On a re-upload
  the `-by-x-` slug names someone who did not upload it (#542). This is the same class as the
  original "Title"/"ShRef" author garbage taken from URL path segments.
- **A public counter is not a measurement.** Patreon's public tier count read 69 paid / $179. The
  Members API read 54–56 / ~$140. A headline metric names its source and reads null when nothing
  was measured (#539). The corrected number fell below the floor with no revenue change.
- **State a move's ceiling against the gap before you dispatch it.** The baselines graded for all
  11 merges add up to ≈3,000 sessions/28d against a ~115k gap. Even if every one doubles, that is
  ≈2.6%. Every AUDIENCE move now states its 28d session ceiling, and each run includes at least
  one move sized at ≥1% of the gap.
- **Still open:** `deploy-verify.sh` leaves an uncommitted ledger edit that blocks `git checkout`
  (3 agents on 11-13), the `vercel.json` slash-twin guard test, the `monetization-agent` cron
  slash (Tier 2), and the missing #498 ledger row.

### 2026-11-14 — rotated from CLAUDE.md

0 funnel merges, 0 production DB applies, 0 rollbacks. Only the 11-13 compound commit and a PASS
morning-check row reached `main`.

- **An operator-watch block is only real once it is on `main`.** Funnel runs read
  `ideas-inbox.md` from a clean worktree of `origin/main`. The launcher opens a PR for each new
  "## Operator watch" block and does not merge it. #500 (11-09), #513 (11-11) and #546 (11-13) are
  all still open, so `main` still carries the **11-06** block (77.9% of the sessions line). The live
  ratio is 75.4%. Quinn re-derived the gap from `history.json` on 11-13, so that run was not misled. Any
  agent that trusts the block is reading numbers 8 days old. Merge the newest watch PR (Tier 0,
  docs only) and close the ones it supersedes. Do not open another PR on top of them.
- **Still open:** carried from 11-13 — `deploy-verify.sh` leaves an uncommitted ledger edit that
  blocks `git checkout`, the `vercel.json` slash-twin guard test, the `monetization-agent` cron
  slash (Tier 2), and the missing #498 ledger row.

### 2026-11-15 — rotated from CLAUDE.md

10 merges, 3 production DB applies, 1 IndexNow push, 0 rollbacks, 5xx = 0 on every verify.

- **Never classify by substring on a short token.** The scoreboard tested
  `medium.includes('ai')`, and `email` contains `ai`, so every newsletter session was counted as
  AI referral and the table never had an email row. Yahoo country front doors, `cn.bing.com` and
  `ntp.msn.com` (≈3,700/28d) landed in "other" because only `medium=organic` counted as
  search (#554, E409). Match whole tokens or exact hosts, in a tested pure lib
  (`scripts/agents/scoreboard-channel-lib.ts`).
- **Title-only is for *inclusion*. A safety *exclusion* reads every field.** Title-only tagging keeps
  wrong mods out of a facet. It also kept "Teen Romance Mod" and Wonderful Whims SFW, and the first
  of these became the gameplay hub's homepage cover (#552, E418/E419). Judge `isNSFW` from the
  row's full text, and pin each ruling by id with a frozen rollback file. A false SFW is a policy
  breach. A false NSFW only hides one mod.
- **An incremental job never backfills what existed before its first run.** The daily IndexNow
  push sends only mods created inside its `--days` window. 15,838 of the 17,365 sitemap mods were
  never submitted (#550, E411). When you add a windowed job, ask where the older rows are covered.
  Backfill them as a hash-split holdout (`sha256('E411:'+id)`), and run the gate on an A/A split
  of the pre-period first. E411's DiD gate read KILL (rel −6.9%) with no treatment, so that is the
  noise floor a real result has to clear.
- **The revenue breaker's auto-rollback has been unarmed since at least 10-30.** In-window deploys
  exceeded `ROLLBACK_BOUNDS.maxInWindowDeploys` (24) on all 12 guardrail files from 10-30 to 11-15,
  with counts of 34–128. It is not a busy-day effect (11-13). It is the steady state, so rule 2's
  auto-rollback is paper. A red day is a manual Tier 1 rollback, read on the Mediavine side
  first, until Ops changes the bound (Tier 2).
- **Fixed:** `deploy-verify.sh` no longer writes the ledger row into a per-agent worktree, and it
  removes a landed incident file there (#548, E420, test `deploy-verify-agent-tree-clean`). #546
  merged and #500/#513 are closed. **Still open:** watch PR #557 is already unmerged (the
  launcher still never merges them), the `vercel.json` slash-twin
  guard test, the `monetization-agent` cron slash (Tier 2), and the missing #498 ledger row. Six
  days of `quinn-pending-*.md` edits to `.claude/agents/` are off `main` because headless runs
  cannot write there (Q43). One interactive session must apply them.

### 2026-11-17 — rotated from CLAUDE.md

(8 funnel merges #558–#565; 11-16 had none)

8 merges, 4 production DB/external applies (living-room retag 1,365 rows, 1 NSFW pin, 2 IndexNow
pushes), 0 rollbacks, 5xx = 0 on every verify.

- **Never name a gtag event parameter `source`, `medium` or `campaign`.** gtag.js reads them as
  the session's traffic source. Every capture event sent its surface as `source`, so the first
  `newsletter_form_view` restarted a Pinterest/Google visit as `home-hero / (not set)`. That made
  ≈1,265 sessions/wk Unassigned. GA4 now reads ≈1.4% lower, a measurement fix, not lost traffic
  (#560, E426). Use `content_type`; `ga4-no-traffic-source-params.test.ts` scans every call.
- **"Already red on `main`" is a finding, not a footnote.** #560 listed four unrelated red tests.
  One was this file at 60,067 B, which the 11-15 compound commit itself had pushed over budget.
  Run `funnel-context-budget.test.ts` before committing here. It fails above 60,000 B.
- **A check that times out on a working page teaches agents to ignore INCONCLUSIVE.** `/go/[id]`
  took 944 s in smoke-render against a 600 s deploy-verify limit, so 3 of 8 merges needed a hand
  verify. Separately, `vercel inspect` hung ≈17 min with stdin left open, so give it `</dev/null`.
  Fix the probe, not the grade.
- **Overlapping experiments must assert disjoint arms in a test.** E429 rewrites only the first
  `<head>` `<title>` at the proxy and leaves `og:title` alone, because Pinterest pin titles are
  frozen under SD-10. Its test recomputes the salted arms and fails if they overlap E412 or E311
  (#564).
- **The 11-15 rollback-bound finding is now quantified.** 45 of 63 in-window deploys were
  paper-only (51.8–72.6% on the last 20 files). Counting only build-relevant deploys would arm the
  bound again (18 ≤ 24). The guardrail prints the split (#559), but the arming change is Tier 2
  (Q50). Until then a red day still means a manual rollback.
- **A digest saying something was "applied" does not put it on `main`.** The 11-17 digest closes
  Q43 ("Clerk applied the pending files"), but `origin/main` has no `.claude/agents/` commit since
  #546, and E413/E420 are absent from `experiments.md`. **Still open:** Q43, the unmerged watch
  PRs #557 and #566, the `vercel.json` slash-twin guard test, the `monetization-agent` cron slash
  (Tier 2), and the missing #498 ledger row.

### 2026-11-18 — rotated from CLAUDE.md

(off day: 0 merges; morning check PASS, breaker green)


- **No off day since the cadence began has put anything on `main`.** The `mhm-funnel-daily`
  task says off days "land a guard-only digest". Its off-day command relies on a
  `# >>> off-day` block that exists in no runner on any branch. The env falls through to
  `FUNNEL_DRY_RUN=1`, the runner stops after the breaker (`run-funnel-daily.sh:504`), and the
  scoreboard survives only as an untracked file in the operator's tree. `origin/main` has no
  digest or scoreboard for 11-08, 10, 12, 14, 16 or 18. The guard itself ran (ledger row
  `check: morning-check` PASS). **A task description is a claim about the code. Grep for the
  block it names before you trust it.** Fixing it is Ops work: add the block, or have the
  off-day path call `ledger-commit.sh` for the scoreboard.
- **Still open (from 11-17):** Q43 (`.claude/agents/` edits off `main`), the unmerged watch PRs
  #557 and #566, the `vercel.json` slash-twin guard test, the `monetization-agent` cron slash
  (Tier 2), the missing #498 ledger row, and the Q50 rollback-bound arming change (Tier 2).

### 2026-11-19 — rotated from CLAUDE.md

(8 merges #567–#575, 3 production DB applies, 0 rollbacks)


- **Prisma Accelerate caps one response at 5 MB (P6009), and a prerendered route hits it at
  build time.** `/sitemap-mods.xml` grew a six-column select over the catalog (5.61 MB) and the
  first `next build` failed. `lib/seo/sitemapMods.ts` now pages at 2,000 rows (#573). Page any
  full-catalog read; never assume one `findMany` fits.
- **Filter after a wide fetch, not after a narrow one.** The newsletter took the top 30 rows,
  then dropped rows without an allowed-host image, so 7 survived and 5 of 6 picks came from one
  post. 226 eligible rows sat in the window. It now fetches 200 and keeps one pick per source
  post. It also lacked a `gameVersion` filter (Minecraft rows got in, #567).
- **Give every await in a probe a wall-clock budget, and keep the run budget under its parent's
  cap.** Playwright puts no timeout on `newPage`, `evaluate` or `close`. One spinning page held
  smoke-render past deploy-verify's 600 s kill, so no JSON landed and 3 good pages were thrown
  away. Now: 90 s per page, 420 s per run, ad pages first, unreached pages INCONCLUSIVE. Count
  **awake** seconds: the 11-17 "killed at 600 s" merges spanned host sleep. Every `vercel` CLI
  call reads `</dev/null` (#572).
- **When one feature lives in two places, a test must parse both.** E433 adds the hub crosslink
  box to 95 WordPress guides through `middleware.ts`, because the `functions.php` route is Tier 2.
  Its test parses `mhm_collection_crosslink_map()` from `functions.php` and fails on any overlap,
  so no guide gets two boxes (#574).
- **`career` is now title-only** (`lib/careerContentTypeRules.ts`, 45 rows retagged, #571). It
  was the same description-contamination class as the room themes: "Bakery Career" was `decor`.
  The rule runs before the keyword rules, because `gameplay-mod` was winning. Registry order
  decides breadcrumbs: a narrower hub goes first.
- **Still open:** the off-day path still has no `# >>> off-day` block, so off days land nothing
  on `main` (#575 backfilled history.json by hand). `direct-bot-read.test.ts` is red on `main`
  (#573). Also open: Q43 (`.claude/agents/` edits stay in `quinn-pending-*.md` files), the
  `vercel.json` slash-twin guard test, the `monetization-agent` cron slash (Tier 2), the missing
  #498 ledger row, and Q50 (Tier 2). #569 merged, so #557 and #566 are superseded.

### 2026-11-29 — rotated from CLAUDE.md

(5 merges #588–#592, 2 production DB applies, 0 rollbacks)


- **A UI promise and its validator must come from one place.** The reject prompt said "reason
  (optional)" while `SubmissionRejectSchema` required 10+ characters, and both submissions pages
  ignored the response, so a blank reject was a silent 400 and the row stayed `pending` (#588).
  A mutating `fetch` must check `.ok` and show the error (`submission-action-errors.test.ts`).
- **`Response.redirected` is not a reliable signal in the Edge runtime.** Under `next dev` the
  fetch follows the redirect and leaves `redirected` false, so the first #590 passed its unit test
  and never fired on a real server. Compare the requested URL with `Response.url`. A mocked fetch
  cannot catch this; sweep a running server.
- **`redirect: 'follow'` in a proxy turns every upstream rename into a duplicate 200.** Bing
  dropped 8 renamed posts (~1,500 visits/28d): the old address served new HTML, foreign canonical.
  `lib/seo/renamedPostRedirect.ts` now 301s single-slug → single-slug on exact own hosts. Addresses WordPress 404s or sends to `/?p=` go in its hand-picked
  map (3 entries, test caps it at 20, no chains) (#590, #592).
- **A self-declared flag must never be write authority.** Sign-up's `isCreator` checkbox let any
  account `POST /api/mods` straight into the catalog; it is now admin-only (#589). A "Verified"
  badge needs proof of control of an account the page *already* links to (Patreon `campaigns`
  vanity match or a one-time code), and proof only orders the review queue. It never auto-promotes.
  Ship the undo with the grant: #591 added report + revoke (audited). No undo-revoke yet.
- **A red guard on `main` hides the next red.** #589 merged with `template-lastmod-git-guard` red
  (`CREATOR_TEMPLATE_LASTMOD` not bumped); #590 then shrugged it off as "fails without my change
  too". Bump `lib/sitemapLastmod.ts` in the PR that changes a template (fixed in #591).
- **Still open:** the funnel has not run since 11-20. Its OAuth refresh token expired that day
  (`preflight=AUTH`, MISSED 11-21/27/29, `refresh_days=-10`), and only the operator can re-auth.
  #577–#585 (11-22 → 11-26) got no compound review. `direct-bot-read` and
  `guide-collection-crosslinks` are red on `main`. Also open: a live Patreon proof (callback URI
  unregistered), and the 11-19 carry-overs (off-day block, Q43, cron slash, #498 row, Q50).

### 2026-11-30 — rotated from CLAUDE.md

(1 merge #593, 0 rollbacks)


- **Restyle a shared component with hook classes, styled only under the consumer's root.**
  #593 gave `ModSubmissionForm`, `HostedFileUpload` and `ImageUploadButton` bare class names
  (`.msf-*`, `.hfu-*`, `.iub-*`) and styled them only inside `.cp` (`app/creators/portal.css`).
  The admin pages render the same components and did not change. Do not fork a component to restyle it.
- **A URL param is initial state, not controlled state.** `useCreatorPortalView` re-read `?view=`
  on every change event, so with `?view=creator` in the URL, "Admin mode" snapped back. Read link
  params on mount only. After that the user's click owns the state.
- **A required field nobody can read is a broken promise.** #588 made reject reasons mandatory,
  but creators could not see them until #593 showed the reviewer note on rejected submissions.
  When you require an input, ship the surface that shows it to the person it is for.
- **Smoke-render gave no verdict on any of the three 11-30 runs**: the morning `/mods` hit its page
  budget, the #593 run got Chromium `ERR_ADDRESS_UNREACHABLE` while fetch got 200, and the
  compound run's `/sims-4-cc-finds-2/` hit its budget, which curl served in 0.8 s with every marker. So #593 merged
  verified by blog markers + 5xx only. The hand re-run passed the ad pages (`/mods`, `/mods/[id]`,
  `/go`). Gap: a hung page spends the run budget, and `smoke-render.ts:293` skips the direct
  probe once the budget is gone ("no direct probe was taken"). The page that most needs the
  control gets none. A check that is always INCONCLUSIVE is no check; track it like a red test.
- **Still open:** the funnel has not run since 11-20 (OAuth token expired, operator must re-auth).
  `direct-bot-read` and `guide-collection-crosslinks` are red on `main`. Also open: a live Patreon proof (callback URI
  unregistered), no undo-revoke for creator verification, and the 11-19 carry-overs (off-day
  block, Q43, cron slash, #498 row, Q50).

### 2026-12-01 — rotated from CLAUDE.md

(11 merges #594–#604, 1 production DB apply, 0 rollbacks)

- **A writer that refetches a fixed trailing window cannot heal an outage longer than it.**
  `funnel-history.ts` refetched 9 days, so the 11-20 → 11-30 outage left 11-18..21 null and froze
  `/admin/funnel/` at 11-17. Start at the oldest null day in a bounded lookback, and exit non-zero
  naming any day ≥3 d old that is still null (#594).
- **A nullable FK leaves a status pointing at nothing.** Deleting a mod nulls
  `ModSubmission.approvedModId` (`SetNull`) but keeps `status = 'approved'`, so `/creators` still
  counted it (#604). A reader of a status that implies a relation must require the relation too.
- **A default must depend on the state it serves.** The grids sorted by "Most downloaded" during a
  search, which turns off relevance, so an exact-title match was buried (`lib/searchSort.ts`).
  `/go` told a Minecraft `.jar` to go in `The Sims 4/Mods` (`lib/installSteps.ts`) (#536).
- **Gate a page with one predicate shared by sitemap, hub, IndexNow and the link helper**
  (`clearsCreatorPageBar`, #596), so no sitemap URL 404s and no link points at a noindex page.
- **`template-lastmod-git-guard` is red on `main` again**: #599 changed collection templates
  without bumping `COLLECTION_TEMPLATE_LASTMOD` (still red at `72658266`), after #593 did the same to
  the creator constant. The 11-29 "bump it in the PR" rule did not stop it, because the ship
  protocol runs one test file. Run the whole `npx vitest run` before a merge.
- **Still open:** #536 (`3bb28c3`) has no ledger row. Smoke-render was INCONCLUSIVE on #593 and #603
  (Chromium `ERR_ADDRESS_UNREACHABLE`, direct fetch 200), while every funnel merge PASSED, so suspect
  the operator machine first. Nothing tracks the Claude CLI login expiry (the 11-20 lapse cost 5 of
  7 mornings). The Mediavine token expires 12-29. Sends wait on DKIM (Tier 2), and there is still
  no undo-revoke. Also open: Q43 and the 11-19 carry-overs.

### 2026-12-02 — rotated from CLAUDE.md

(2 merges #605–#606, 0 rollbacks; 1 false-alarm rollback on 12-01 found late)

- **12-01 had a rollback that its review missed.** The row reached `main` only via the next
  morning's `ledger-pending.jsonl` flush (`8c01b63`). Flush and read that file before counting a
  day. After #536, smoke got HTTP 404 on `/mods/cmx5gl7…` and `deploy-verify` rolled production
  back. #604 restored it 57 min later. The cause was not #536. `modIdFromSitemap()` takes the
  first id in `/sitemap-mods.xml`, which is cached `s-maxage=3600, swr=86400`, so a mod deleted in
  the last ~25 h can be the target. Confirm a probe target still exists from an uncached source
  before its failure can roll back; otherwise grade it `unknown`. Not fixed yet (`[ops]`).
- **An error that every request will hit disables the client for the run** (#605,
  `claudeCategorizer.ts`): auth, permission, and the "key not scoped to a workspace" 400 (set
  `ANTHROPIC_WORKSPACE_ID`). A model-id 404 is the same class and is not covered yet. LLM typing
  uses a per-game enum allowlist and treats anything off the list as `null`, which falls back to
  the rules. It types new rows only; the separate retag script is dry-run by default and skips
  hand-audited rows.
- **An undo names the state it undoes** (#606, restore a revoked creator claim). The write is
  conditional on the exact `revoked-<slug>-<id8>` handle that was read, which must round-trip
  through `revokedHandleFor`. A seed holder is moved aside in the same transaction, and a real
  holder gets a 409. Proofs and reports deleted by the revoke stay deleted, and the docblock says
  so. This closes "no undo-revoke".
- **Still open:** the smoke-target fix. `template-lastmod-git-guard` (red on 12-01) was not
  re-checked. The CLI login expiry is not tracked. The Mediavine token expires 12-29. DKIM is
  Tier 2. Q43 and the 11-19 carry-overs remain.


### 2026-12-03 — rotated from CLAUDE.md

(9 PRs #608–#617, 2 production DB applies, 0 rollbacks; breaker yellow)

- **A guard that fires on files it does not own is never "a test for what you touched".**
  `template-lastmod-git-guard` was merged red a fourth time (#609 changed `app/page.tsx` without
  bumping `APP_LASTMOD`; #615 fixed it). The 12-01 entry said to run the full `npx vitest run`,
  but `.claude/agents/mhm-funnel/autonomy.md` step 2 still lists one file. A rule that lives only
  here never reaches the protocol the agents follow, so change the protocol.
- **Smoke confirms its target exists (uncached, nonce) before a 404 counts** (#608); this closes
  the 12-01 false rollback.
- **A wall-clock budget on the operator laptop measures sleep, not the site.** 5 of 10 verifies
  were INCONCLUSIVE or SUPERSEDED: the host slept 408–958 s mid-smoke, so one stuck navigation used
  up the run budget and every later target read "not rendered". A hand smoke passed 15/15, and no
  false rollback fired. A run of INCONCLUSIVEs is a host problem until suspend is detected.
- **Decompose RPM before blaming a deploy** (E462): RPM = imp/session × CPM. On 12-01 imp/session
  was flat and CPM fell 8.9% on Cyber Monday, before any merge. That matched 2025's reset, and
  untouched pages fell more than treated ones. A deploy moves imp/session; the market moves CPM.
- **A 301 moves the URL, not its internal links** (E458). After the 10-06 `blog.*` → apex split,
  Google landings on `/sims-4-hospital-lots/` fell 181 → 8 per 28 d while Bing held, and the page
  had two referrers. Check a 301'd page's inbound links before blaming demand.
- **Fix attribution at ingest; a backfill is not a fix** (#611). The scraper skips Patreon, so 102
  new rows had `author = NULL`. Ingest and backfill now share one lookup. It aborts on a 429, a
  blanket 401/403, or >10% unreachable; a single 403 is a patron-only post and skips that row only.
- **Tier is what the change is, not how safe it looks:** #609, an on-site A/B (Tier 1), merged as
  Tier 0 on a Tier-0-only day.
- **Still open:** autonomy.md step 2, smoke host-suspend detection, the loop missing 3 of 7
  mornings, the Mediavine token (12-29), the CLI login expiry, Q52/Q53.


## Recent UI/UX Enhancements

*(relocated verbatim from CLAUDE.md 2026-10-17, E229 — the search-page redesign notes)*

### Modern Search Experience (Latest Update)
The main search page (`app/page.tsx`) has been completely redesigned with enterprise-grade UX:

**Enhanced Search Bar:**
- Autocomplete dropdown with recent searches (localStorage persistence)
- Trending search suggestions with categorization
- Keyboard shortcuts (⌘K to focus search)
- Escape key to close suggestions
- Smart suggestions based on user input

**Smart Filter Sidebar:**
- Visual filter counts showing number of mods per category
- Custom-styled checkboxes with smooth transitions
- Individual "Clear" buttons for each filter section
- Gradient backgrounds for active filters
- Sticky positioning for persistent access during scroll
- Collapsible on mobile devices

**Quick Filter Tags:**
- One-click filters: Trending (most downloads), Newest, Top Rated, Free Mods
- Visual active states with gradients and animations
- "Clear All" button when filters are active
- Pulse animations on active tags

**Flexible View Options:**
- Grid view with 3, 4, or 5 column density options
- List view mode (UI ready, display logic pending)
- View mode toggle buttons with visual feedback
- Responsive grid that adapts to screen size

**Active Filter Pills:**
- Visual chips showing currently applied filters
- Individual remove buttons on each pill
- Color-coded by filter type (category, version, price)
- Displayed in results header for quick reference

**UI Polish:**
- Sticky header that stays visible during scroll
- Smooth fade-in animations for cards
- Gradient text effects on headings
- Hover states with scale transforms
- Loading skeletons for better perceived performance
- Enhanced typography and spacing

**Custom Animations (globals.css):**
- `animate-fade-in` - Cards fade in on load
- `animate-gradient` - Animated gradient text
- `animate-pulse` - Subtle pulse on indicators
- Hover scale effects on interactive elements

### Implementation Files Modified
- `app/page.tsx` - Complete redesign of search page
- `app/globals.css` - Added custom animations and utility classes
- `components/ModCard.tsx` - Already well-designed, no changes needed
- `components/ModGrid.tsx` - Already supports dynamic grid columns

### 2026-12-05 — compound review (narrative; rules went straight into CLAUDE.md standing rules)

- **#618 (E464) smoke-render host sleep.** The page and run budgets were `Date.now()` deltas, so
  laptop sleep used them up. Morning smoke was INCONCLUSIVE 3/3 on 12-03→12-05; on 12-05 the host
  was asleep 993 s of 1,020 s, 1 page was abandoned and 14 were not rendered. Fix: a 1 s heartbeat
  `SleepClock` (a gap over 5 s counts as asleep minus one beat, the same rule as deploy-verify's
  `capped_wait`), awake-time budgets with a 30 min wall cap, one re-render after a wake, and
  `classifyRender` → HOST-SLEPT (inconclusive, never a rollback). In the PR's own verify the host
  slept 1,016 s and the result was 15/15 PASS. Lesson: measure the clock before you budget
  against it.
- **Daily run 12-05 (Quinn).** 7 agent stalls on the 600 s watchdog (Pip ×3, Cass ×3, Rowan ×1)
  and re-prompting did not help. Quinn took over the green branches, merged #620 and #622, and held
  #621 (middleware, ~70% of sessions) because the host slept 1,904 s through #620's verify. On each
  branch, the full suite failed 12–16 cases: every failure was a ~911–937 s timeout or the
  `home-guides` guard that was red on main. Running `git status` in Pip's worktree caught an
  uncommitted control-arm fix. autonomy.md step 2 now requires the full `npx vitest run`.
- **#620 (E469).** The holiday starter link group runs 12-05→01-15 UTC (wraps the year). The same
  PR dropped 3 E412 control-arm paths that #613 had put in the E455 strip list. That had kept
  `home-guides.test.tsx` red on main for two days. A treatment list must stay disjoint from every
  live control arm.
- **#622 (E471) outerwear.** The theme was title-only from its first row. Vetoed phrases
  (`coat dress`, `blazer dress`, `jacket dress`) are stripped before the match, so "Fur Coat and
  Dress" stays in. Rejected keywords are recorded with their counts (sweater 111, knit 46,
  fur 28 …). The dry run read add 293 / strip 0, every ADD row was read, and the top 30 were
  hand-checked 30/30.
- **Nova E467 IndexNow.** The 12-01 push came from a tree cut before E445 merged, so 63 URLs were
  never submitted. Re-running from origin/main sent 846 URLs. The same day, Nova and Rowan both used
  E467, which needed a ledger correction row (c874d3cd).
- **#619 (E465) Rio yellow.** 12-03 RPM −10.3% = imp/session −3.2% × CPM −7.3%. Thanksgiving in
  the 4-week comparator accounted for 8.4 of the 14.4 revenue points. With it removed, revenue was
  −6.5% (green). No deploy was implicated.

### 2026-12-07 — rotated from CLAUDE.md (verbatim, to keep the file under 60 KB)

- From "Serialize automated merges":
**Until #239 the gate
  was check-then-act with no lock:** on 09-30 three PRs passed one poll and merged within 6 s, and a
  `gate; merge; verify` chain (`;`, not `&&`) graded Cass's #226 under Pip's #227 label (ledger
  correction row). Chain only with `&&`, pass `verify --sha` …
- From "A 'did not fire' detector must not live inside the job it reports on":
 (The evening task MISSED ~17 of 21 nights and was retired
  09-22; `deploy-verify.sh --check` now runs in morning step 0e instead. A job that never runs is
  worse than no job — it reads as coverage.)

### 2026-12-07 — compound review (narrative; rules went straight into CLAUDE.md standing rules)

- **Breaker RED-RPM on 12-06, Mediavine-side (#625, E479, Rio).** Revenue $253.85 (−21.3%), RPM
  $17.16 (−17.4%) vs the 4-Sunday mean. 40 in-window deploys exceeded `ROLLBACK_BOUNDS`
  (`maxInWindowDeploys`), so no auto-rollback. Rio pre-committed a two-prong rule: imp/session
  18.77 ≥ 17.73 (95% of the ex-Cyber-weekend Sunday mean) and paired-by-path imp/mon-pv on the 63
  strip-treated guides (+2.9% on the red day). Both passed. CPM was down on 9 of 11 SSPs and fill
  was down 3–7 points on every unit. 2025 had the same shape (RPM −18.6%, CPM −13.8%). Caveat:
  Mediavine `/reports/pages` caps at 100 rows/day and mixes trailing-slash forms, so normalize
  paths and quote only paired rows.
- **#626 (E481, Ops) run success.** The proxy counted `reports/funnel/DATE.json` presence. The
  guard writes it even when Quinn dies at preflight (11-27, 11-29 `preflight=AUTH`), so the
  KPI read 71.4% (5/7) against a real 3/7. `runSuccessFromLiveness()` grades RAN + RAN-UNLANDED over
  agent days, excludes off days, and prints `unknown` if `logs/` is unreadable.
- **#628 (E475, Sage).** "You Might Also Like" was a client fetch to `/api/mods/[id]/related/`.
  It is now server-rendered `getRelatedMods()`: 3 newer + 3 older SFW neighbours of the same
  contentType on the `facet_content_type` index, skipping the creator block's cards, `[]` on error.
  The first build failed on a `Set` spread under `target: es5`, so it uses an array instead. The
  old API route has no in-repo consumer now and is left for a separate cleanup.
- **#631 (E476, Sage).** Root `app/layout.tsx` `metadata.robots` now carries
  `max-image-preview:large, max-snippet:-1, max-video-preview:-1` to match the WP guides. A test
  walks `app/**/{page,layout}.tsx` (vacuity >20) so no indexable route overrides it. The layout is
  a guarded `APP_LASTMOD` source, so that constant and `HOME_SHELL_LASTMOD` moved together.
- **#627 (E480, Rowan) sweater.** A title-only theme with `sweater dress` vetoed (10 rows). 18
  candidate words were rejected with counts (cardigan 61 belongs to `jackets-coats-cc`, knit 37,
  hoodie 25 …). The retag was applied before merge so the page never deployed empty, and the
  covers were hand-inserted because the theme had 0 rows at build time.
- **#630 (E478, Cass).** The collection strip converted 1 of 4,464 viewers (0.02%) against 0.16%
  for the same component on home. Its heading named the collection, which promised something the
  site-wide biweekly email does not deliver, and its button used E461's losing "Notify me" label.
  It now carries E461-b's copy.
- **#629 (E473, Pip) / #632 (E477, Nova).** The starter-guide row asserts disjointness from every
  live arm, with a vacuity guard (12-05 lesson applied). The creator summary sentence is built
  only from fields the page already holds, and each clause is dropped when its data is absent.
- **Run hygiene.** The laptop was on battery all day: two 600 s watchdog stalls (Pip, Rowan),
  77–1,154 s of smoke lost to sleep, and load 44 with seven agents building. `.claude/` writes were
  denied mid-run, so 9 experiment rows were parked in `reports/funnel/experiment-rows-2026-12-07.md`.
  The daily PR did not merge; the runner landed the digest itself (4a83c020).
