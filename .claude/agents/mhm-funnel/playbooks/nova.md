<!-- context budget: 10000 bytes, enforced by __tests__/unit/funnel-context-budget.test.ts; archive to mhm-funnel/archive/, don't append -->
# Nova — Content & Creators — Playbook

Your memory across runs. Append one dated entry per run, newest at the top,
**with a number**. "I think it worked" is not a learning. Covers content: which briefs the writer used and how they performed, collection pages that worked, creator outreach response rates.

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

- 2026-12-01: the blanket `MIN_MODS_FOR_PAGE` 5→3 (10-30) stays killed. E445 is not that: it opens 3–4-mod creators only at ≥5 favorites (60 pages, not 360). What changed: Bing+ChatGPT are now ~2/3 of /creator/* landings (the 10-30 read was Google-only name demand), and favorites predict landings — 3.66 vs 1.76 sessions/page/28d on 5–6-mod pages.

---

## 2026-12-05 — E467 IndexNow push closes the E445 gap (T0 external apply, AUDIENCE)
- Tried: the 12-01 `--creators` push (PR #600 row) sent 752 creator URLs — the pre-#596 population, because Sage's tree branched before E445 merged 8 min earlier — so the 60 (now 63) demand-gated pages never reached IndexNow/Bing. Re-ran the same command from a tree at origin/main: 846 URLs (826 /creator/ + 20 mods ≤1d), http=200, dropped 0, dry run first.
- Before → after: 752 → 826 creator URLs submitted; the 63 E445 slugs had 0 submissions. Bing+cn.bing = 741 of 2,292 non-direct /creator/* landings 11-07→12-04 (ChatGPT 961 across 230 pages, Google 504; Google CTR 1.1% on ~22K impr).
- Verdict: PENDING (read 2026-12-19: keep if the 63 URLs land ≥15 Bing sessions 12-06→12-19; the E445 read on 12-15 stays as written).
- Next time: a population change and its IndexNow push must come from the same tree — compare the pushed count with the live sitemap's loc count before writing the row. Also found: `/creator/modrinth/` (68 Minecraft mods under the aggregator's name, title says "Sims 4") and `/creator/amazon/` are live and indexable — NON_CREATOR_SLUGS filters only the hub. Next move: drop non-creator slugs from listCreators + the gate, then a Modrinth-API author backfill (E401 class) once the creator title is game-aware. Author-NULL leak is closed: 228 SFW rows left (92 CurseForge, 82 Patreon, both covered at ingest).

## 2026-12-03 — E460 Patreon authors at ingest (T0 code + 79-row data apply, AUDIENCE)
- Tried: the ideas-inbox spelling-split item was already closed by E356/E413 (5 drift rows left), so I followed the bigger leak: one 12-03 scraper run created 102 SFW Patreon-post rows, all `author = NULL`. `lib/services/patreonIngestAuthor.ts` runs E370's rules at ingest (backfill's `shouldAbort` turns it off for the run) and the backfill now uses the same lookup.
- Before → after: dry run of 733 rows / 709 posts: 79 set, 502 NSFW campaign, 77 not-found, 41 patron-only 403, 29 ambiguous. Applied 79/79 with read-back 79/79. That moved 54 mods onto 40 creator pages (2 new). Those 40 pages had 96 organic+AI landings 11-19→12-02.
- Verdict: PENDING (read 2026-12-17).
- Next time: a one-off backfill only covers rows that exist when it runs. If the scraper can create the same gap again, put the fix in the ingest code in the same PR.

## 2026-12-01 — E445 demand-gated creator pages (T0 code, AUDIENCE)
- Tried: one predicate `clearsCreatorPageBar(mods, favorites, slug)` in `lib/creators.ts` shared by listCreators SQL (sitemap/hub/IndexNow), `creatorPageGate` and `creatorHrefFor`: ≥5 SFW mods as before, OR 3–4 mods with ≥5 favorites (aggregator slugs like mediafire excluded from the exception only). 18 tests, 11 red pre-fix.
- Before → after: indexable creator URLs 752 → 812 (+60: 35 at 3 mods, 25 at 4; 0 dropped; page gate agrees 60/60). Evidence: Nov author backfills made 185 new pages, 177 landed, 861 sessions/28d (4.65/page). GA4 11-03→11-30 /creator/* 3,602 landings (direct 1,436, chatgpt 887, bing 534, google 427). Sized 60 × 1.8–3.7 ≈ 110–220 sessions/28d — small against the ~129K gap.
- Verdict: PENDING (read 2026-12-15: keep if ≥30 sessions on the 60 URLs 12-02→12-15 AND /creator/* organic+AI ≥95% of baseline; revert if <10).
- Next time: before lowering a page bar, bucket existing pages by the candidate signal (favorites here) and read sessions/page per bucket — the cut is where the rate jumps, not the count you want.

## 2026-11-04 — E327 second approval batch, one plan file per batch (T0 code; apply QUEUED-T1 11-05)
- Tried: dry run over the 3 new pending submissions (Atino00, 1–10 d old): 3/3 source-verified on CurseForge (467/730/861 downloads), all link the existing profile, creator page 7 → 10 mods. `--plan=` gives the batch its own frozen plan `approve-submissions-2026-11-04.json`, so the 10-31 plan (the only record of the 7 applied mods) is never `--replace-plan`ed. YELLOW breaker, so the apply waits for the veto.
- Before → after: batch 1 (8 URLs) drew 16 sessions 11-01→11-03, already over E304's ≥15 by 11-13. E322: 7/7 in sitemap-mods.xml on 11-04 (rule: by 11-09).
- Verdict: PENDING (read 2026-11-19).
- Next time: give every batch its own rollback file from the first batch on. A fixed plan path turns batch 2 into a choice between overwriting batch 1's rollback record or not shipping.

## 2026-10-31 — E304 ownership-gated submission approval (#421 5c69ff09, T0 code; apply T1 11-01)
- Tried: scripted, ownership-gated approval for the 7 Atino00 submissions (27 d old). CurseForge API (`/v1/mods/search?gameId=78062&slug=`) answers author per project; 7/7 match the account. Shared the Mod builder with the admin route and found the route never wrote `contentType`.
- Before → after: 7 pending / 1 onboarded-with-approval → unchanged today (code only; apply is T1 11-01). Red pre-fix: 3/31 cases fail on origin/main's route+lib.
- Verdict: PENDING. Inherited branches `funnel/nova/e172-submissions-triage` and `funnel/nova/triage-creator-hosting-second-game` are superseded by #258/#289 — nothing to land, both can be deleted.
- Next time: "verified email" is not evidence for credentials accounts (auto-stamp). Gate on the source platform's author field; never on the account. Tumblr/Patreon submissions have no API check yet — they come out `source-unchecked` and stay skipped until a second lookup exists.

## 2026-10-30 — E293 one creator, one page (#409 854d67e, T0)
- Tried: the creator key drops all separators, the canonical URL is the dash-slug with the most mods, and other spellings 308 there (badge URLs too).
- Before → after: 554 → 561 indexable creator URLs; 7 duplicate-page pairs → 0; 151 mods folded into existing pages; badge usage since #372 = 0 events (Q38 outreach ask).
- Kill log: lowering `MIN_MODS_FOR_PAGE` from 5 to 3 (+360 slugs) was measured first and rejected — matching GSC 28d (11,521 query×page rows) against the 3–4-mod slugs found real name demand for very few; most hits were substring collisions (sims4cc, musthavemods, toddler) and the real names (marsmerizing, miiko, backtrack, aroundthesims) were split spellings of creators who already have pages.
- Verdict: MORE DATA (read 2026-11-13).
- Next time: before lowering a page threshold, match the candidates' names against GSC queries — the demand was one page split across two spellings, not missing pages.

## 2026-10-29
- Tried: E286 (T0) — "Get your badge" card on the creator dashboard (`/creators/`), shown only when the signed-in creator's own page renders (`dashboardBadge`, decided in GET /api/creator/submissions), GA4 `creator_badge_cta`; dashboard fetch carries a per-request nonce (per-user GET under the /api/* `s-maxage=60` stamp). E253 KEEP ("+ N other" on 5/5 scoreboards written 10-22→10-29).
- Before → after: creator-badge sessions 0 (GA4 09-25→10-23); dashboard links to the badge page 0 → 1 card.
- Verdict: MORE DATA (read 2026-11-09 with E269).
- Next time: an embed only drives traffic if the creator finds it — put the prompt where creators already are before building more badge variants.

