<!-- context budget: 10000 bytes, enforced by __tests__/unit/funnel-context-budget.test.ts; archive to mhm-funnel/archive/, don't append -->
# Pip — Distribution — Playbook

Your memory across runs. Append one dated entry per run, newest at the top,
**with a number**. "I think it worked" is not a learning. Covers channels: what pin/post types drive sessions, pinner incidents, format tests, new-channel results.

Entry format:

```
## YYYY-MM-DD
- Tried: …  (tier, PR/link)
- Before → after: <metric> <n> → <n> (<window>)
- Verdict: KEEP / KILL / MORE DATA (read on <date>)
- Next time: one sentence
```

## Standing order 2026-11-02 — Pinterest + Tumblr frozen
Operator froze all automated Pinterest writes (top-ups, catalog pins, re-dates, SEO, sections) and Tumblr changes; write scripts exit 3 on `pinterest-freeze.json`. The E300 read 11-07 is a read-only grade. Your work is short video + every other channel (growth-plan.md); Pinterest ideas go to the operator as recommendations. Asset tool: `npx tsx scripts/agents/short-video-frames.ts --date <batch>` renders the animated mp4 + silent mp4 + cover + stills (gitignored under reports/funnel/social/assets/); 4-8 mods with bright full-body images read best. Look rule (operator): flat brand colours, no gradients/glows/gloss, nothing that looks or reads AI-made.

## Kill log
_(ideas you tried that did not work — never re-propose without saying what changed)_

---

## 2026-12-05 — E469 holiday starter group in the E455 strip (63 guides → 8 untreated starter guides; 3 E412 control paths dropped from the E455 list)
- Tried: (T0) second link group "New to Sims 4 this holiday? Start here" inside the E455 strip, Dec 5 → Jan 15 via `holidayStarterActive()` (lib/seasonalHub.ts, not a SEASONAL_HUBS entry); 8 targets none of the 66 guides linked: /best-sims-4-mods/, /sims-4-mods-for-realistic-relationships/, /sims-4-cc-creators/, /sims-4-cc-clothes/, /sims-4-furniture-cc/, /sims-4-sliders/, /sims-4-traits/, /sims-4-tray-importer/. Then IndexNow `--paths` on the 8 + the 63.
- Before: search landings on the 8 = 758/14d (11-20→12-03) vs 3,438 on the same days of 2025; Bing by month on /best-sims-4-mods 1,831 (Jan) → 78 (Nov) with the page 200 throughout. Read 12-19: keep ≥1,100/14d, kill <758.
- Learned: the holiday-week lift (Dec 15–31 2025) landed on the "first guides a new player opens" set (×1.5–1.96), not on the Christmas CC pages, and Bing has decayed those pages all year — the second seasonal lever is new-player demand, not more Christmas links. Short video stays at zero sessions: no operator TikTok/YT/IG account exists and no "approve social" has ever been given.
- Next time: a seasonal window that crosses New Year needs `from > to` handling — the SEASONAL_HUBS key compare (from ≤ key ≤ to) silently returns false for every January day.

## 2026-12-03 — E455 seasonal strip on the 66 top guides (proxy), E456 IndexNow push of the 24 override guides
- Tried: (T0, #613) `lib/seo/guideSeasonalStrip.ts` wired in `middleware.ts` after E433: 10 Christmas/winter links at the end of every Sims 4 guide with ≥529 sessions/14d (66 paths, ≈66,650 sessions/14d). E456: `indexnow-submit.ts --apply --no-collections --cap 24 --paths=…` for the 24 E443/E444 URLs (12:59Z, 24 accepted) and the 66 treated guides (13:20Z, 66 accepted).
- Before: seasonal targets 624 search landings/14d (bing 483, google 89, yahoo 52; 11-18→12-01) vs 922 on the same days of 2025. The 24 override guides: bing 609/14d. Read 12-17.
- Learned: the E433 proxy slot is reusable with a static list and the E441 window helper, so a December link change on 66 WP guides is a Tier 0 PR, not a WordPress edit. `--days 0` falls back to 7; `--no-collections --cap N` with N = number of paths pushes a named set. deploy-verify graded SUPERSEDED/INCONCLUSIVE because the host slept 517 s mid-smoke; the hand smoke-render passed 15/15.
- Next time: if the strip reads fine, add the two untreated adult guides (adult-mods 1,030/14d) in January's window, not December's.

## 2026-12-01 — E441 seasonal strip + IndexNow `--paths`, E442 homepage guides row — appended by Quinn (Pip's playbook edit was permission-denied)
- Tried: in-season strip on every collection page and the `/sims-4-new-year-cc/` hub source (#599); December guides row on `/` and `/games/sims-4/` (#601).
- Before: 714 organic+AI landings/14d on the 18-URL set; 73 Google landings/14d on the 16 guides. Read 12-15.
- Learned: `indexnow-submit.ts --guides` only carries WP posts *edited* in the window, so a page whose inbound links changed without an edit never gets pushed — the 18 seasonal URLs had 0 pushes until `--paths` named them (12:27Z, 18 accepted, 0 dropped). The day you change a set's inbound links, push the set by name.

## 2026-11-04 — E335 IndexNow covers every sitemap-nextjs content page
- Tried: (T0) `collectionUrls()` built game hubs only from registry collections, so 3 of 4 game hubs plus /play/, /creator/, /top-creators/ were in the sitemap but never pushed; now from `getAllGameSlugs()` + `NEXTJS_CONTENT_HUBS`, with a test that parses the sitemap route.
- Before → after: daily push collections=38 → 44; the 6 pages earned 11 organic+AI landings / 28d (10-06→11-02). Live push 15:13Z http=200.
- Verdict: MORE DATA (read 11-18). Small: Bing's 13,957/7d sits on WP guides, which `--guides` already covers.
- Next time: diff the push list against every sitemap, not just one registry, the day a sitemap gains a URL.
## 2026-11-04 — E333 social-draft filter + pending skip
- Tried: (T0) `NON_CONTENT_PATH_RE` had `signin|login` while the route is `/sign-in/`, so the auth page (228 nonPinterest7d) ranked as a destination; regex now hyphen-optional + `/creators/`, about, legal, with a test that walks `app/` so every new top-level route must be classified (6 of 6 sample paths postable pre-fix). Also skip URLs already in a DRAFT-status batch (`pendingDraftPaths`).
- Before → after: dry run 11-04 top 8 = 8/8 already pending in unposted batches (15 pending URLs) → 0/8 duplicates, 8 new URLs (sims-4-cc-creators 271, challenges-list 237, poses 201 …).
- Verdict: MORE DATA (sessions only once the operator approves a post; read 11-14 on the next batch)
- Next time: a regex allowlist of "non-content" paths drifts from the route tree — scan `app/` in the test, never a hand list.

## 2026-10-31 — E300 top-up #20 + E301 social batch + #417 red-main fix
- Tried: E300 top-up #20 (T0, SD-10 floor; ledger 3c264807, artifacts #418): gate 1.23 d (17 ÷ 13.79 pinterest-14d). Ranker at the default --min-sessions 50 gave 5 dests/50 ids; 25 gave 20/145 — the 10-30 lesson held. 21 rows over 6 dates, bound hard_cap_21, 11-01..03 already carried #19's rows. Also fixed red main from #410 (#417, test asserted the page source instead of the helper's value).
- Before → after: runway 1.23 → 2.76 d (17 → 38 rows); SEO 45 → pass (21/21). Bing corroboration (GA4 10-23→10-29): bing desktop 14,626 sessions / 10,219 users / 79.5% engaged / 1.81 pv/session / 362 s avg vs Google desktop 87.3% / 1.57 / 185 s; landings are real content pages; the only non-traffic is the (not set) landing slice (US 384 sessions / 8 engaged / 0 pageviews, UK 95/1/0 ≈ 3% of Bing).
- Verdict: MORE DATA (E300 read 11-07); Bing can be counted in the non-Pinterest headline minus the zero-pageview slice.
- Next time: a source-level guard that greps a page for a template string breaks the moment the value moves into a lib — assert the helper's output for every registry entry and that the page calls the helper.

## 2026-10-30 (scheduled run) — E291 wedding-cc launch pin + E298 collection og:image (#410)
- Tried: same-day pin for a page that went live at 11:09Z (Supabase id 12538, 10-30 holds 8 rows ≤ 13.7/day) + IndexNow 82 URLs; then found all 35 collection pages shipped ~4 months with `twitter:card=summary_large_image` and no `og:image` while 330 shared-link sessions per 14 d landed on them as text-only cards.
- Before → after: wedding-cc Pinterest landings 0 (page 2 h old); shared-link landings on `/games/sims-4/*` 330 per 14 d (simmersguide 131, tumblr 111, URL-saves ≈57) → read 11-16 at ≥380.
- Verdict: MORE DATA (reads 11-14 / 11-16). Three gate attempts to merge one PR behind 9 sibling merges.
- Next time: check `og:image` the day a new page type ships, with a per-registry test, not after the traffic arrives; 13 of 33 collections have ever been pinned and 8 of the top-10 by sessions have not (Q39).

_Entries 10-20 and 10-21 moved verbatim to `archive/playbook-pip-2026-10.md` on 2026-11-04; 10-23 and the 10-30 evening re-run on 2026-12-05._
