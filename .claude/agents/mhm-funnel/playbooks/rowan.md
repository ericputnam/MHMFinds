<!-- context budget: 10000 bytes, enforced by __tests__/unit/funnel-context-budget.test.ts; archive to mhm-funnel/archive/, don't append -->
# Rowan — Catalog & Product — Playbook

Your memory across runs. Append one dated entry per run, newest at the top,
**with a number**. "I think it worked" is not a learning. Covers catalog data
quality, collection pages, mod-page/`/go` flow quality, and returning-visitor
+ favorites metrics.

Entry format:

```
## YYYY-MM-DD
- Tried: …  (tier, PR/link)
- Before → after: <metric> <n> → <n> (<window>)
- Verdict: KEEP / KILL / MORE DATA (read on <date>)
- Next time: one sentence
```

## Kill log
_(ideas you tried that did not work — never re-propose without saying what changed)_

---

## 2026-12-05 — E471 jackets-coats-cc (new title-only `outerwear` theme, 292 cards)
- Tried: `/games/sims-4/jackets-coats-cc/` on a new `outerwear` theme, title-only from its first row (`lib/outerwearThemeRules.ts`): accepted jacket 152, coat 76, cardigan 61, puffer 12, blazer 10, parka 1, overcoat 1; vetoed phrases 'coat dress' 3, 'blazer dress' 1, 'jacket dress' 1; rejected sweater 111, knit 46, fur 28, hoodie 25, trench 22, vest 20. Retag add 293 / strip 0 / no-op 10 (ledger 9ff0ca7b). Inbound: tops-cc, winter-cc, male-clothes; four legacy guides in the E433 box (`/sims-4-jacket-cc/` pinned, was tops-cc).
- Before → after: theme 0 → 293 rows (292 SFW Sims 4); top 30 hand-read 30/30; the four guides 1,074 landings/28d 11-07→12-04 (85% Pinterest); page 0 → read 12-19 / 01-02.
- Verdict: MORE DATA (keep if page ≥107 landings/28d and legacy guides ≥85% of 1,074).
- Next time: veto a *phrase* (stripped before the whole-word test) rather than a word — "Fur Coat and Dress" stays in while "Coat Dress" drops; a `dress` veto word would have lost 5 real coats. `sweater` (111 rows, 711 legacy landings/28d) is the next un-paged pool. "Puffer Jackets" is typed `furniture` — off-type rows surface in every theme ADD list; read the contentType column too.

## 2026-12-03 — E459 pajamas-cc (new title-only theme, 93 cards, PR #614 a6f7011d)
Tried: new `pajamas` theme, title-only from its first row (`lib/pajamasThemeRules.ts`): accepted pajama/pyjama/pj 67, nightgown/nightdress/nightie 7, sleepwear/nightwear 15, loungewear 8; rejected onesie 13, robe 5, slipper 22, sleep 21, cozy 147, gown 54. 95 rows tagged, add 95 / strip 0 (ledger f9b2c1ab).
Before → after: theme 0 → 95 rows (93 SFW Sims 4); top 30 hand-read 30/30; guide 1,054 landings/28d (84% Pinterest); page 0 → read 12-10 / 12-17. Verdict: MORE DATA.
Next time: when a set of mods exists only under a contentType, a brand-new title-only theme is a 0-strip retag — cheaper than repairing a polluted theme. deploy-verify INCONCLUSIVE from a sleeping host is not a verdict: re-run smoke-render.ts by hand and report its line.

## 2026-12-01 — E448 winter-cc (title-only theme, 168 cards) — appended by Quinn (Rowan's playbook edit was permission-denied)
- Tried: `winter` moved to title-only (`lib/winterThemeRules.ts`; 8 words accepted, 6 phrases vetoed). Retag 317 rows (add 104 / strip 213, ledger b7763fa3). The page links in from christmas-cc, clothes-cc and both winter guides' E433 box.
- Before → after: `winter` 278 rows / 20.9% title-supported ("Teen Lifestyle Gamepack Mod" at #2) → 168 / 100%; top 30 hand-read 30/30. The guide gets 1,076 landings/28d, 83% from Pinterest.
- Verdict: MORE DATA (read 12-08 / 12-15).
- Next time: a seasonal page is worth building before its month, not during it. Bare `sweater` (110) and `coat` (76) look wintry but only 12 sweaters were tagged winter, so read them before accepting.

## 2026-11-19 — E438 career-mods hub (T0, PR #571)
- Tried: `/games/sims-4/career-mods/` (51 cards) on a title-only `career` type (`lib/careerContentTypeRules.ts`, whole word, 6 CC veto words). Retag 45 rows (32 gameplay-mod, 6 decor, 3 workout; ledger 3cb62caa), 2 adult careers flagged NSFW (c8780538), hub grade ELIGIBLE 48/48 read. Demand: legacy article 1,421 landings/28d (almost all Bing); ceiling 1,421 × 10–25% ≈ 140–355 first 28d.
- Before → after: `career` facet 8 → 51 rows; "Bakery Career" and "Nurse Career" sat in `decor` from a shared post description; page 0 → read 12-03 / 12-17.
- Verdict: MORE DATA (keep if ≥140 landings/28d and legacy ≥85%).
- Next time: an existing FACET_VALUES type with <10 rows is a cheap hub — the rows exist under the wrong type, and the keyword rule losing to `gameplay-mod` is the class, not the row. Veto `set` was wrong on all 3 — read the ADD list before adding a veto.

## 2026-11-04 — E328 Atino00 pins (T0 data; traffic page skipped)
- Tried: male hair and male body presets as a traffic page. Neither cleared the bar: 73/259 masculine-tagged hair titles say male (28%) with "Bernard Face Mask" at #16, and male body presets has 14 rows. So 7 `--ids` pins on the Atino00 submissions instead; apply 5, no-op 2 (ledger 60887367).
- Before → after: Atino00 NULL 4 → 0, wrong-type 1 → 0 (a wall portrait in `hair` from "Dark Hair").
- Verdict: MORE DATA (read 11-11 with E327's 3 new rows).
- Next time: the submission resolver reads two-word phrases ("Dark Hair") as a type. Check the next batch on approval, not 3 days later. Male body presets (392 impr, 34 clk) already sits at pos ~7 on the legacy article; a page would compete with it, not fill a gap.
