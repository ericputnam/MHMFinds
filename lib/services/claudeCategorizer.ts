import Anthropic from '@anthropic-ai/sdk';

/**
 * Claude Haiku content-type categorizer for NEW scraped mods (2026-10-28).
 *
 * The rule-based detector (`resolveIngestContentType`) is Sims-shaped: on the
 * Minecraft Halloween post it typed 2 of 14 mods, and on the Stardew one it left
 * three rows NULL and typed horns `full-body`. Haiku reads the title and blurb and
 * picks from a per-game allowlist, so it can only ever write a facet value the
 * site already serves.
 *
 * Safety:
 *   - The client is built lazily and the key is read at call time (ESM import
 *     hoisting runs before `dotenv.config()`).
 *   - Every failure (no key, API error, refusal, an answer outside the allowlist)
 *     returns null, and the caller falls back to the rule-based detector. A
 *     categorizer outage never blocks a scrape.
 *   - An auth or permission error disables the categorizer for the rest of the
 *     process, so a bad key costs one failed call, not one per mod.
 *   - Only NEW rows are typed this way. Existing rows are never re-typed by the
 *     scraper (E161); `scripts/claude-retag-mods.ts` handles those, with a dry run.
 */

/** Haiku: classification is a small, high-volume task and the operator asked for the cheaper model. */
export const CLAUDE_CATEGORIZER_MODEL = 'claude-haiku-5-5';

/** Sentinel the model returns when no allowed value fits. Maps to null (caller falls back). */
export const NO_FIT = 'none';

/**
 * Per-game allowlists. Values are ones the catalog already uses (or the URL
 * mappings in mhmScraperUtils already emit), so Haiku cannot invent a facet.
 * Room values (bathroom/kitchen/bedroom) are deliberately absent: a room is a
 * theme, not a content type (E147).
 */
export const GAME_CONTENT_TYPES: Readonly<Record<string, readonly string[]>> = {
  Minecraft: [
    'gameplay-mod', 'shaders', 'texture-pack', 'data-pack', 'modpack', 'furniture', 'decor', 'skin',
  ],
  'Stardew Valley': [
    'gameplay-mod', 'script-mod', 'retexture', 'portraits', 'farm-map', 'furniture', 'decor',
    'hats', 'accessories', 'full-body', 'hair',
  ],
  'Sims 4': [
    // CAS
    'hair', 'tops', 'bottoms', 'dresses', 'full-body', 'shoes', 'accessories', 'jewelry', 'makeup',
    'skin', 'eyes', 'eyebrows', 'lashes', 'nails', 'tattoos', 'glasses', 'hats', 'beard', 'preset',
    'body-preset',
    // Build/Buy
    'furniture', 'lighting', 'decor', 'clutter', 'plants', 'rugs', 'wall-art', 'pet-furniture', 'lot',
    // Other
    'poses', 'gameplay-mod', 'script-mod', 'trait', 'career', 'food', 'loading-screen',
    'cas-background', 'ui-preset', 'holidays',
  ],
};

export function allowedContentTypesForGame(game: string | null | undefined): readonly string[] {
  return GAME_CONTENT_TYPES[game || 'Sims 4'] ?? GAME_CONTENT_TYPES['Sims 4'];
}

export interface CategorizeInput {
  title: string;
  description?: string | null;
  game?: string | null;
  /** The blog post the mod was listed in — its slug is a strong hint ("minecraft-halloween-mods"). */
  sourceUrl?: string | null;
}

export interface CategorizeResult {
  contentType: string;
  model: string;
}

/** The subset of the SDK client this module calls — lets tests inject a fake. */
export interface MessagesClient {
  messages: Pick<Anthropic['messages'], 'create'>;
}

let cachedClient: MessagesClient | null = null;
let disabledReason: string | null = null;

/** True when a key is configured and no auth failure has disabled the categorizer this run. */
export function isClaudeCategorizerAvailable(): boolean {
  return !disabledReason && !!process.env.ANTHROPIC_API_KEY;
}

export function claudeCategorizerDisabledReason(): string | null {
  if (disabledReason) return disabledReason;
  if (!process.env.ANTHROPIC_API_KEY) return 'ANTHROPIC_API_KEY is not set';
  return null;
}

/** Test hook: reset the lazily-built client and the disabled flag. */
export function resetClaudeCategorizerForTests(): void {
  cachedClient = null;
  disabledReason = null;
}

function getClient(): MessagesClient | null {
  if (disabledReason || !process.env.ANTHROPIC_API_KEY) return null;
  if (!cachedClient) {
    // A key that is not scoped to a workspace is rejected (400) unless every request names one.
    // Read at call time, like the key, so dotenv has loaded first.
    const workspaceId = process.env.ANTHROPIC_WORKSPACE_ID?.trim();
    cachedClient = new Anthropic({
      maxRetries: 3,
      ...(workspaceId ? { defaultHeaders: { 'anthropic-workspace-id': workspaceId } } : {}),
    });
  }
  return cachedClient;
}

const DESCRIPTION_CHARS = 600;

export function buildCategorizerPrompt(input: CategorizeInput, allowed: readonly string[]): string {
  const desc = (input.description || '').replace(/\s+/g, ' ').trim().slice(0, DESCRIPTION_CHARS);
  return [
    `Classify one ${input.game || 'Sims 4'} mod/custom-content item into exactly one content type.`,
    '',
    `Allowed content types: ${allowed.join(', ')}`,
    `Return "${NO_FIT}" if none of them clearly fits.`,
    '',
    'Rules:',
    '- Judge the ITEM itself, from its title first. The description may be shared by every item in the same blog post, so use it only to break a tie.',
    '- A seasonal theme (Halloween, Christmas) is not a content type: a Halloween pumpkin lamp is lighting, a witch hat is hats.',
    '- "gameplay-mod" adds or changes game mechanics, creatures, events or systems; "script-mod" is a framework or code library other mods depend on.',
    '- "retexture" / "texture-pack" only change how existing things look.',
    // 2026-12-01 dry run: Haiku spread one post's 28 Deco Sims over six types (poses, preset,
    // full-body, gameplay-mod...). They are Buy-mode objects; the catalog's majority is decor (25/52).
    ...((input.game || 'Sims 4') === 'Sims 4'
      ? ['- "Deco Sims" (static or animated Sim-shaped objects, NPC sets placed from Buy mode) are decor, never poses, preset, clothing or gameplay-mod.']
      : []),
    '',
    `Title: ${input.title}`,
    `Description: ${desc || '(none)'}`,
    `Listed in blog post: ${input.sourceUrl || '(unknown)'}`,
  ].join('\n');
}

/** Validate the model's JSON against the allowlist. Anything off-list is null, never written. */
export function parseCategorizerOutput(text: string, allowed: readonly string[]): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const value = (parsed as { contentType?: unknown } | null)?.contentType;
  if (typeof value !== 'string' || value === NO_FIT) return null;
  return allowed.includes(value) ? value : null;
}

/**
 * Ask Haiku for one mod's content type. Returns null on any failure or "no fit";
 * the caller keeps the rule-based answer in that case.
 */
export async function categorizeWithClaude(
  input: CategorizeInput,
  client: MessagesClient | null = getClient(),
): Promise<CategorizeResult | null> {
  if (!client) return null;
  const allowed = allowedContentTypesForGame(input.game);

  try {
    const response = await client.messages.create({
      model: CLAUDE_CATEGORIZER_MODEL,
      max_tokens: 1024,
      output_config: {
        effort: 'low',
        format: {
          type: 'json_schema',
          schema: {
            type: 'object',
            properties: { contentType: { type: 'string', enum: [...allowed, NO_FIT] } },
            required: ['contentType'],
            additionalProperties: false,
          },
        },
      },
      messages: [{ role: 'user', content: buildCategorizerPrompt(input, allowed) }],
    });

    if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') return null;
    const text = response.content.find((b): b is Anthropic.TextBlock => b.type === 'text')?.text;
    if (!text) return null;
    const contentType = parseCategorizerOutput(text, allowed);
    return contentType ? { contentType, model: CLAUDE_CATEGORIZER_MODEL } : null;
  } catch (error) {
    // A key not scoped to a workspace fails every request with the same 400; treat it like auth.
    const isWorkspaceConfigError =
      error instanceof Anthropic.BadRequestError && /workspace/i.test(error.message);
    if (
      error instanceof Anthropic.AuthenticationError ||
      error instanceof Anthropic.PermissionDeniedError ||
      isWorkspaceConfigError
    ) {
      const hint = isWorkspaceConfigError ? ', set ANTHROPIC_WORKSPACE_ID' : '';
      disabledReason = `Claude categorizer disabled for this run (${error.status}${hint}); falling back to rules`;
      console.warn(`   ⚠️  ${disabledReason}`);
    } else if (error instanceof Anthropic.APIError) {
      console.warn(`   ⚠️  Claude categorizer error ${error.status ?? ''} for "${input.title}"; using rules`);
    } else {
      console.warn(`   ⚠️  Claude categorizer failed for "${input.title}"; using rules`);
    }
    return null;
  }
}
