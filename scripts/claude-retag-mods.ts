// CRITICAL: Import setup-env FIRST to configure DATABASE_URL for scripts
import './lib/setup-env';

import { prisma } from '../lib/prisma';
import {
  CLAUDE_CATEGORIZER_MODEL,
  categorizeWithClaude,
  claudeCategorizerDisabledReason,
  isClaudeCategorizerAvailable,
} from '../lib/services/claudeCategorizer';
import { guardRoomTitledContentType } from '../lib/services/contentTypeDetector';
import { handAuditedContentType } from './lib/hand-audited-content-types';

/**
 * Re-type a NARROW, named set of existing mods with Claude Haiku (2026-10-28).
 *
 * The scraper never re-types an existing row (E161), so rows ingested before the
 * Haiku categorizer — the Stardew Halloween post's three NULLs and its
 * `full-body` horns — need this. Selection is deliberately narrow: one post or
 * explicit ids, never the whole catalog.
 *
 *   npx tsx scripts/claude-retag-mods.ts --post https://musthavemods.com/stardew-valley-halloween-mods/
 *   npx tsx scripts/claude-retag-mods.ts --ids=abc,def
 *   ... --apply      write the changes (default is a dry run that prints current → proposed)
 *
 * Hand-audited rows (scripts/lib/hand-audited-content-types.ts) are never touched.
 */
async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const postIdx = args.indexOf('--post');
  const post = postIdx >= 0 ? args[postIdx + 1] : undefined;
  const idsArg = args.find(a => a.startsWith('--ids='));
  const ids = idsArg ? idsArg.slice('--ids='.length).split(',').map(s => s.trim()).filter(Boolean) : [];

  if (!post && ids.length === 0) {
    console.error('❌ Pass --post <blog post URL> or --ids=a,b,c (this script never walks the whole catalog)');
    process.exit(1);
  }
  if (!isClaudeCategorizerAvailable()) {
    // Refuse rather than "propose" nothing: an empty dry run reads as "all rows are right".
    console.error(`❌ Claude categorizer unavailable: ${claudeCategorizerDisabledReason()}`);
    process.exit(1);
  }

  const where = ids.length > 0
    ? { id: { in: ids } }
    : { sourceUrl: { in: [post!, post!.replace(/\/?$/, '/'), post!.replace(/\/$/, '')] } };
  const rows = await prisma.mod.findMany({
    where,
    select: { id: true, title: true, description: true, gameVersion: true, sourceUrl: true, contentType: true },
    orderBy: { title: 'asc' },
  });
  if (rows.length === 0) {
    console.error('❌ No rows matched — check the URL / ids');
    process.exit(1);
  }

  console.log(`${apply ? '✍️  APPLY' : '🧪 DRY RUN'} — ${rows.length} row(s), model ${CLAUDE_CATEGORIZER_MODEL}\n`);
  const changes: { id: string; title: string; from: string | null; to: string }[] = [];

  for (const row of rows) {
    if (handAuditedContentType(row.id)) {
      console.log(`   📌 pinned   ${row.title} [${row.contentType ?? 'null'}]`);
      continue;
    }
    const ai = await categorizeWithClaude({
      title: row.title,
      description: row.description,
      game: row.gameVersion,
      sourceUrl: row.sourceUrl,
    });
    const proposed = ai && ((row.gameVersion || 'Sims 4') === 'Sims 4'
      ? guardRoomTitledContentType(row.title, ai.contentType)
      : ai.contentType);
    if (!proposed) {
      console.log(`   ⏭️  no fit   ${row.title} [${row.contentType ?? 'null'}] (kept)`);
    } else if (proposed === row.contentType) {
      console.log(`   ✅ same     ${row.title} [${proposed}]`);
    } else {
      console.log(`   🔁 change   ${row.title} [${row.contentType ?? 'null'} → ${proposed}]`);
      changes.push({ id: row.id, title: row.title, from: row.contentType, to: proposed });
    }
  }

  console.log(`\n${changes.length} change(s) proposed`);
  if (apply && changes.length > 0) {
    for (const c of changes) {
      await prisma.mod.update({ where: { id: c.id }, data: { contentType: c.to } });
    }
    console.log(`✍️  Wrote ${changes.length} row(s)`);
  } else if (!apply && changes.length > 0) {
    console.log('Re-run with --apply to write them.');
  }
  await prisma.$disconnect();
}

main().catch(async error => {
  console.error('Fatal error:', error);
  await prisma.$disconnect();
  process.exit(1);
});
