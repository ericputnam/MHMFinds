import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import {
  CLAUDE_CATEGORIZER_MODEL,
  GAME_CONTENT_TYPES,
  NO_FIT,
  allowedContentTypesForGame,
  buildCategorizerPrompt,
  categorizeWithClaude,
  claudeCategorizerDisabledReason,
  isClaudeCategorizerAvailable,
  parseCategorizerOutput,
  resetClaudeCategorizerForTests,
  type MessagesClient,
} from '@/lib/services/claudeCategorizer';
import { ROOM_VALUE_CONTENT_TYPES } from '@/lib/services/contentTypeDetector';

function fakeClient(response: unknown): MessagesClient & { create: ReturnType<typeof vi.fn> } {
  const create = vi.fn().mockResolvedValue(response);
  return { messages: { create } as unknown as MessagesClient['messages'], create };
}

function textResponse(text: string, stop_reason = 'end_turn') {
  return { stop_reason, content: [{ type: 'text', text }] };
}

describe('claudeCategorizer', () => {
  const savedKey = process.env.ANTHROPIC_API_KEY;

  beforeEach(() => {
    resetClaudeCategorizerForTests();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    if (savedKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = savedKey;
    vi.restoreAllMocks();
  });

  it('uses the cheaper Haiku model', () => {
    expect(CLAUDE_CATEGORIZER_MODEL).toBe('claude-haiku-5-5');
  });

  it('is unavailable (and returns null without a network call) when the key is unset', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    expect(isClaudeCategorizerAvailable()).toBe(false);
    expect(await categorizeWithClaude({ title: 'Witch Hat', game: 'Stardew Valley' })).toBeNull();
  });

  it('never allows a room value as a content type for any game (E147)', () => {
    for (const values of Object.values(GAME_CONTENT_TYPES)) {
      for (const room of Array.from(ROOM_VALUE_CONTENT_TYPES)) expect(values).not.toContain(room);
    }
  });

  it('tells Sims 4 prompts that Deco Sims are decor, and keeps that rule out of other games', () => {
    expect(buildCategorizerPrompt({ title: 'Bar Animated Deco Sims' }, allowedContentTypesForGame('Sims 4'))).toMatch(
      /"Deco Sims".*are decor/,
    );
    expect(
      buildCategorizerPrompt({ title: 'x', game: 'Minecraft' }, allowedContentTypesForGame('Minecraft')),
    ).not.toMatch(/Deco Sims/);
  });

  it('picks the allowlist by game, defaulting to Sims 4', () => {
    expect(allowedContentTypesForGame('Minecraft')).toContain('shaders');
    expect(allowedContentTypesForGame('Stardew Valley')).toContain('portraits');
    expect(allowedContentTypesForGame(undefined)).toBe(GAME_CONTENT_TYPES['Sims 4']);
    expect(allowedContentTypesForGame('Unknown Game')).toBe(GAME_CONTENT_TYPES['Sims 4']);
  });

  it('rejects answers outside the allowlist, "none", and malformed JSON', () => {
    const mc = allowedContentTypesForGame('Minecraft');
    expect(parseCategorizerOutput('{"contentType":"shaders"}', mc)).toBe('shaders');
    expect(parseCategorizerOutput('{"contentType":"hair"}', mc)).toBeNull();
    expect(parseCategorizerOutput(`{"contentType":"${NO_FIT}"}`, mc)).toBeNull();
    expect(parseCategorizerOutput('not json', mc)).toBeNull();
    expect(parseCategorizerOutput('{}', mc)).toBeNull();
  });

  it('sends a per-game enum schema and returns the validated answer', async () => {
    const client = fakeClient(textResponse('{"contentType":"gameplay-mod"}'));
    const result = await categorizeWithClaude({ title: 'Monstrous World', game: 'Minecraft' }, client);
    expect(result).toEqual({ contentType: 'gameplay-mod', model: CLAUDE_CATEGORIZER_MODEL });
    const params = client.create.mock.calls[0][0];
    expect(params.model).toBe(CLAUDE_CATEGORIZER_MODEL);
    expect(params.output_config.format.schema.properties.contentType.enum).toEqual([
      ...GAME_CONTENT_TYPES.Minecraft,
      NO_FIT,
    ]);
    // Sampling params and budget_tokens are rejected by current models.
    expect(params).not.toHaveProperty('temperature');
    expect(params).not.toHaveProperty('thinking');
  });

  it('returns null on refusal or truncation so the caller falls back to rules', async () => {
    expect(await categorizeWithClaude({ title: 'x' }, fakeClient(textResponse('', 'refusal')))).toBeNull();
    expect(await categorizeWithClaude({ title: 'x' }, fakeClient(textResponse('{"conte', 'max_tokens')))).toBeNull();
  });

  it('returns null on an API error without disabling, and disables after an auth error', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-placeholder';
    const failing = (err: Error): MessagesClient => ({
      messages: { create: vi.fn().mockRejectedValue(err) } as unknown as MessagesClient['messages'],
    });

    const overloaded = new Anthropic.InternalServerError(529, { type: 'error' }, 'overloaded', new Headers());
    expect(await categorizeWithClaude({ title: 'x' }, failing(overloaded))).toBeNull();
    expect(isClaudeCategorizerAvailable()).toBe(true);

    const auth = new Anthropic.AuthenticationError(401, { type: 'error' }, 'bad key', new Headers());
    expect(await categorizeWithClaude({ title: 'x' }, failing(auth))).toBeNull();
    expect(isClaudeCategorizerAvailable()).toBe(false);
  });

  it('disables after the run-wide 400 for a key not scoped to a workspace', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-placeholder';
    const create = vi.fn().mockRejectedValue(
      // Body shape as the API returns it; the SDK derives error.message from the body.
      new Anthropic.BadRequestError(
        400,
        {
          type: 'error',
          error: {
            type: 'invalid_request_error',
            message: 'This API key is not scoped to a workspace, so this request must include the anthropic-workspace-id header',
          },
        },
        undefined,
        new Headers(),
      ),
    );
    const client = { messages: { create } as unknown as MessagesClient['messages'] };
    expect(await categorizeWithClaude({ title: 'x' }, client)).toBeNull();
    expect(isClaudeCategorizerAvailable()).toBe(false);
    expect(claudeCategorizerDisabledReason()).toMatch(/ANTHROPIC_WORKSPACE_ID/);

    // A 400 about the request itself is per-mod and must not disable the run.
    resetClaudeCategorizerForTests();
    const perMod = vi.fn().mockRejectedValue(
      new Anthropic.BadRequestError(
        400,
        { type: 'error', error: { type: 'invalid_request_error', message: 'messages: text content blocks must be non-empty' } },
        undefined,
        new Headers(),
      ),
    );
    expect(await categorizeWithClaude({ title: 'x' }, { messages: { create: perMod } as unknown as MessagesClient['messages'] })).toBeNull();
    expect(isClaudeCategorizerAvailable()).toBe(true);
  });
});
