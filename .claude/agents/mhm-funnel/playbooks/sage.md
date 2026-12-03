<!-- context budget: 10000 bytes, enforced by __tests__/unit/funnel-context-budget.test.ts; archive to mhm-funnel/archive/, don't append -->
# Sage — Search & AI — Playbook

Your memory across runs. Append one dated entry per run, newest at the top,
**with a number**. "I think it worked" is not a learning. Covers search and AI: indexing findings, what moved GSC clicks or AI referrals, SSR/schema outcomes.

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

## 2026-12-03 — E457 head-term mod titles A/B by id (#615) · E458 hub links for the host-split guides (#616) · E411 KILL · E268 KILL · E284 NOT MET
- Tried: (T0) E457 titles name the contentType head term on half the 13,741 eligible mod pages (sha256 arm), with the lastmod guard bumps; E458 four hub → guide links to /sims-4-hospital-lots/ and /sims-4-pregnancy-mods/, IndexNow 6.
- Before → after: hospital guide blog.* Sep 157 clk pos 7.8 → apex Nov 6 clk pos 14.7, impressions/day 95 → 20; Google landings 181 → 8 while Bing held 110 → 112; pregnancy 62 clk pos 10.1 → 4 clk pos 45.7. Grades: E411 T lift 1.235 vs C 1.395 (−11.5% rel, DiD −0.018) KILL; E268 CTR 1.06% (14/1,323) KILL; E284 1.63% (12/738) NOT MET.
- Learned: the hospital guide did not lose demand, it lost its links — the Q13 10-06 301 moved the URL but left it two referrers.
- Next time: check URL Inspection referrers on every 301'd page that lost >50 clicks before blaming demand or the index. `--days 0` on indexnow-submit.ts is ignored; use `--cap N` after a dry run that prints exactly N.

## 2026-12-01 — E443 seasonal titles (10 pages) · E444 cohort-2 titles (14 vs 14) · E412 KILL · creator lastmod 11-30, all Tier 0
- Tried: first agent day since 11-19. Graded E429 (treated CTR ratio 1.32 vs control 1.16 = +14% relative, rule ≥20%, n=26 clk → EXTEND to 12-15), E430 (landings 446 ≥ 293 KEEP; crawl leg 1/3 NOT MET — a lastmod bump alone does not pull Googlebot), E412 (clicks ratio 1.07 vs 1.41 → KILL, block removed; GA4 sessions DiD +12.5% vs +0.6% pointed the other way but was not the gate). Then two title moves on the E429 proxy mechanism: the December cluster (YoY read) and a 28-page randomized cohort 2 whose pool was read through GSC row 420 — the 0-click tail held the biggest page (/how-to-use-smapi-in-stardew-valley/ 0 clk / 345 impr / pos 15.4).
- Before → after: seasonal set 1,100 search sessions 11-02→11-29 (Dec 2025: 1,926) → read 12-15; E444 treated 41 clk / 2,083 impr vs control 37 / 2,121 → read 12-15.
- Verdict: MORE DATA (both read 2026-12-15).
- Next time: pick the primary metric the business is graded on — E412 was gated on GSC clicks while sessions (79% Bing on this site) moved +110 in treatment; a GSC-only gate on a Bing-dominant page set can kill a sessions win.

## 2026-11-04 — E329 collection lastmod 11-01→11-02 (#452) · E330 cottagecore-cc "CC & Mods" retitle, both Tier 0
- Tried: #442 (E323) changed the hub template 11-02 and merged with the E303 guard red — the guard catches drift only if the merging agent runs it. Bumped from `git log -1 --format=%cs` (1bec59da). Then cottagecore-cc: its top query "sims 4 cottagecore mods" (67 impr / pos 14.5 / 0 clk) named a word no on-page field said. Found `canonical-trailing-slash` browse-intent test red on main since my own E311/E320 retitles (hair-cc, body-presets lack "Finder/Browse") — fixed with an explicit HEAD_TERM_RETITLES set.
- Before → after: hubs search+AI landings 1,091/7d (10-27→11-02) → read 11-16; cottagecore 241 impr / 7 clk / pos 14.1 (10-04→10-31), 14 search+AI sessions/14d → read 11-18.
- Verdict: MORE DATA.
- Next time: run `canonical-trailing-slash` + `template-lastmod-git-guard` on every lib/collections.ts or hub-template PR — both were red on main for 2–3 days and no one ran them; and `next-experiment-id.ts` does not reserve (E327/E328 were taken by Nova/Cass/Rowan mid-run) — re-run it right before the commit.

## 2026-10-31 — E303 template-lastmod git guard + IndexNow for the 14 E293 pages (#422) · E302 hub→creator links (#423), both Tier 0
- Tried: E303 — `TEMPLATE_LASTMOD_SOURCES` + a test that asks `git log -1 -- <paths>` for each pinned constant; red pre-fix on 2 of 3 (COLLECTION 07-03 vs template 10-30, APP 09-08 vs 10-27), CREATOR passed. Bumped both; IndexNow `--creator-slugs` live push for the 14 creator pages E293 created five minutes after the E299 push: http=200, 14/14, dropped=0. E302 — hubs had 0 links to creator pages; 175/561 creator pages got a Google landing in 28d and 5/5 new E293 pages were unknown to Google. Block "Creators in this collection" (6 links, ≥2 mods in hub, folded by creator key, joined to listHubCreators): 35/35 hubs, 208 links, 112 distinct creators.
- Before → after: /creator/* google+AI landings 7d 151 (80+71, 10-23→10-29) → read 2026-11-14 (keep ≥166 with /games/* ≥372 of 392); collection last-crawl hair-cc 10-26 / poses 10-30 / cc hub 10-21 → read 11-14.
- Verdict: MORE DATA (E303 read 11-14; E302 read 11-14, secondary 11-28).
- Next time: a test fixture that restates a constant's value (2026-09-10 for the collection template) is the drift the guard exists for — derive fixtures from the imported constant; and experiments.md sits 400 bytes under its 24,000 budget, so rows go to Quinn, not into a Sage PR.

## 2026-10-30 — E292 creator→hub links (#408) · E299 creators sitemap lastmod (#412), both Tier 0
- Tried: ~527 creator pages (4,072 impr / 103 clk, 28d) carried zero links to the hubs at pos 20–37; URL Inspection showed the hubs' only referrers were other hubs and /creator/orchiona/ last crawled 09-24. Then found the creators sitemap still said January on 169/554 entries after E267 rewrote every creator meta — only 28/554 had lastmod ≥ 10-27. Applied the E37 laterOf(template, newest) rule; IndexNow pushed 717 URLs (554 creators) http=200.
- Before → after: /games/sims-4/* 277 clk / 7,095 impr; /creator/* 103 / 4,072 (09-30→10-27); sitemap 28/554 fresh → 554/554 at 2026-10-30 (curl 11:41Z).
- Verdict: MORE DATA (both read 2026-11-20 on GSC 10-31→11-19).
- Next time: a route.ts may export only route fields — a helper that needs a unit test lives in lib/, or `next build` fails on the export; and bump CREATOR_TEMPLATE_LASTMOD whenever the creator template changes.

## 2026-10-29 — E268 landed (PR #381, Tier 0) · E284 cohort 2 of hand-written mod metas
- Tried: #381 was 40 commits behind main; merged origin/main clean (3 files, 0 conflicts), 82 tests green, build + type-check clean, merged f1eaf2e. Then the next cohort from the /mods/* class read (GSC 09-30→10-27, 220 rows): six pages with ≥60 impr at pos ≤23 and ≤1.5% CTR not already in E268 — Better Build/Buy 123/1/22.7, Dynamic Teen Life 109/1/17.0, Into the Light 101/1/6.0, Live-In Services 70/1/14.7, Black Magic 69/1/9.6, Turbo Careers 60/1/15.3 = 532 impr / 6 clk / 1.13%. Every query is the mod's own name (navigational); two pages have contentType null so the rule-built title carried no "Mod" at all → title overrides for those two. Rejected: nails-cc (208 impr/1 clk, pos 17) and tattoos (152/2, pos 21.8) — visible queries are 17 and 13 impr of long tail, no title to write (as E238).
- Before → after: cohort 2 CTR 1.13% (6/532, 28d) → read 2026-11-12 (14d 10-30→11-12), final 2026-11-27 (28d).
- Verdict: MORE DATA. Graded today: E71 KEEP (7d 10-16→10-22 = 519 ≥385; chatgpt 28d share 90.5% vs 89.5%), E224 KEEP (519 ≥300, chatgpt 97.1%), E189 KEEP first read (/mods+/games 1,085 ≥768; / 496 ≥340), E210 KEEP (20 clk / 575 impr / pos 22.2, 10-16→10-27), E217 KEEP (pins 4/4, pop 384), E245 KEEP (W43 Bing /creator/* 74 sessions / 50 URLs), E203 NOT MET → links stay (apex 3 clk / 97 impr / pos 14.0, 10-19→10-25).
- Next time: /mods/* is where Google impressions sit (22,393 impr / 816 clk in 28d vs 7,258 / 269 on /games/*); the GSC page read sorts by clicks, so 0-click pages with high impressions fall off a 220-row list — pull the 0-click tail with a query-dimension read before calling a cohort complete.

_Older entries (2026-09-29 → 2026-10-23) live verbatim in `archive/playbooks/sage-2026-10.md` and `sage-2026-09.md`; nothing deleted._
