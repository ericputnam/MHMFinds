# Rio — verdict 2026-12-03 (E462): the 12-01 yellow is Mediavine's post-Cyber-Monday CPM reset, not a deploy; the Patreon leak is the first two charges, billing is per-patron anniversary (there is no 1st-of-month run), and the public 83 is 64 payers plus cards in retry.

Circuit breaker 🟡 YELLOW, action watch (`guardrail-2026-12-03.md`, judged 12-01: revenue $209.59 −12.0%, RPM $18.20 −9.1%, sessions −2.9%, ex-Singapore RPM −7.7% → rate; 3-day +5.5%; health all ok). Auto-rollback withheld by the bound (46 in-window deploys vs 24; build-relevant 17). No Tier 1 merges today. This file is paper only.

**Sources (all read 2026-12-03 ≈12:30–13:30Z, read-only).** Mediavine reporting MCP: `mv_metrics_daily` 2026-11-02→12-02 and 2025-11-24→12-03, `mv_top_pages` for 11-23, 11-24, 11-25, 11-30, 12-01, 12-02 (top 40 by sessions on the two Tuesdays, top 2 on the other days), `mv_health_status`. Patreon Members API via `scripts/agents/patreon-churn-read.ts` (aggregates only; `--md`/`--json` to `/tmp`, not committed) plus a throwaway cohort aggregate in `/tmp` (status × pledge-start month, declined by retry month, actives by `next_charge_date`; no id, email or token read or printed; deleted after the run). `git log origin/main` 11-28→12-03 for the deploy list.

## (a) One line for the digest

**YELLOW: Mediavine-side.** 12-01 session RPM −9.1% vs the four prior Tuesdays decomposes to **imp/session 18.24 vs 18.24 (0.0%) × CPM $0.998 vs $1.096 (−8.9%)** — the whole gap is price. CPM stepped down on Cyber Monday itself ($1.00 on 11-30, before any 12-01 deploy), then $0.99 on 12-01 and $0.95 on 12-02, and it is the same reset Mediavine showed last year: the first two weekdays after Cyber Monday ran −10.1% CPM vs the Mon/Tue before the holiday week this year, −9.4% in 2025. The pages the team touched on 12-01 did *better* than the pages nobody touched: 24 untouched WordPress posts read page RPM −22.1% (CPM −15.9%) 12-01 vs 11-24, the five collection pages carrying Pip's seasonal strip (#599) read −3.9%, and the homepage with Pip's guides row (#601) read $3.53 per monetizable pageview on 12-02 vs $3.57 on 11-25. No rollback, no Mediavine ticket. 12-02 ($197.87, −13.8% vs the Wednesday 4-week mean of $229.62) will read **yellow again tomorrow on the same cause**; it becomes ours only if imp/session moves more than ±3% from its weekday mean.

## (b) Yellow decomposition

### 12-01 vs the four prior Tuesdays (11-03, 11-10, 11-17, 11-24; Mediavine daily, finalized)

| Leg | 4-Tue mean | 12-01 | Δ | Where it sits |
|---|--:|--:|--:|---|
| Revenue | $238.11 | $209.59 | −12.0% | |
| Sessions | 11,854 | 11,510 | −2.9% | volume |
| Session RPM (mean of days) | $20.02 | $18.20 | −9.1% | |
| **paid imp / session** | 18.245 | 18.244 | **0.0%** | depth × density — flat |
| **CPM** ($ / 1,000 paid imp) | $1.096 | $0.998 | **−8.9%** | demand (Mediavine) |
| mon-pv / session | 1.698 | 1.963 | +15.6% | depth (ours, up) |
| paid imp / mon-pv | 10.76 | 9.29 | −13.7% | density × fill (mix + demand, down) |
| Viewability | 55.0% (11-03 56.4, 11-10 54.8, 11-17 54.8, 11-24 53.5) | 53.5% | −1.5 pt | |

RPM reproduces: 18.244 × $0.998 = $18.21. The depth gain (+15.6% pageviews per session, the Launcher/crosslink work) and the density loss (−13.7% paid impressions per pageview) cancel to the cent, so **the entire −9.1% is CPM**. The density leg is a trend, not a step: imp/mon-pv ran 11.05 → 11.31 → 10.11 → 10.58 on the four Tuesdays, 9.34 on Monday 11-30 (pre-deploy), 9.29 on 12-01, 8.80 on 12-02 — the 11-19 read already attributed it to app-page mix (homepage 3.3 imp/mon-pv, collection pages 3–6, blog posts 15–25) and fill (homepage fill 70.9% → 62.2%, blog posts ~5 pts lower), both of which get worse when demand thins.

### The Cyber-Monday test (hypothesis, then the numbers)

Pre-committed rule: if the CPM drop is a calendar reset, it (1) starts on or before Cyber Monday, not on the deploy day, and (2) matches last year's shape at the same calendar slot.

| | 2026 (CM = 11-30) | 2025 (CM = 12-01) |
|---|--:|--:|
| CPM Mon/Tue before the holiday week | 11-23 $1.04 · 11-24 $1.14 → **$1.084** (11-24/25) | 11-24 $1.38 · 11-25 $1.38 → **$1.38** |
| Black Friday | 11-27 **$1.32** | 11-28 **$1.64** |
| Cyber Monday | 11-30 **$1.00** | 12-01 **$1.42** |
| First two weekdays after | 12-01 $0.998 · 12-02 $0.951 → **$0.974 (−10.1%)** | 12-02 $1.26 · 12-03 $1.24 → **$1.25 (−9.4%)** |
| Session RPM, same slot | $22.23/$20.69 → $18.20 (12-02 sessions not posted) | $24.66 → $18.13 / $18.15 (−26%, imp/session also −20%) |

Both conditions hold: this year's CPM was already at $1.00 on Cyber Monday, 17 hours before the first 12-01 merge (#594 at 06:57 local; the whole batch landed 06:57–07:35 local = 11:57–12:35Z), and the post-holiday reset is −10.1% against −9.4% a year ago. 2025's post-CM day was far worse (−26% RPM) because density also fell −20% that year; this year density per session is flat.

### Deploy check — did any 12-01 merge plausibly touch an ad page?

Rule (CLAUDE.md): split treated from untreated before attributing a drop to a change. Mediavine per-page, 12-01 vs 11-24 (same weekday), pages present in both top-40 lists.

| Set | Pages | 11-24 | 12-01 | page RPM Δ | imp/pv Δ | CPM Δ |
|---|--:|--:|--:|--:|--:|--:|
| **Control** — WordPress posts no deploy touched | 24 | 3,603 pv · 56,907 imp · $69.69 → **$19.34** | 2,825 pv · 41,295 imp · $42.55 → **$15.06** | **−22.1%** | −7.4% (15.79 → 14.62) | **−15.9%** ($1.225 → $1.030) |
| **Treated** — collection pages with the #599 strip (`/games/sims-4`, `/hair-cc`, `/female-clothes`, `/skin-details`, `/male-clothes`) | 5 | 690 pv · 3,953 imp · $4.82 → **$6.99** | 686 pv · 3,990 imp · $4.61 → **$6.72** | **−3.9%** | +1.6% (5.73 → 5.82) | −5.3% ($1.219 → $1.155) |

Homepage (`/`, the #601 guides row; per *monetizable* pageview because the GA session import for 12-02 is still pending):

| | Mon 11-23 | Tue 11-24 | Wed 11-25 | Mon 11-30 (pre-deploy) | Tue 12-01 (deploy mid-morning) | Wed 12-02 (full post-deploy day) |
|---|--:|--:|--:|--:|--:|--:|
| imp / mon-pv | 3.43 | 3.97 | 3.59 | 3.49 | 3.27 | 3.37 |
| fill | 63.6% | 70.9% | 66.9% | 64.9% | 62.2% | 61.8% |
| CPM | $1.02 | $1.10 | $0.99 | $0.96 | $1.00 | $1.04 |
| RPM / mon-pv | $3.53 | $4.39 | $3.57 | $3.36 | $3.29 | **$3.53** |

The first full day with the guides row ($3.53) equals the prior Monday and is −1.1% on the prior Wednesday; 11-24 ($4.39, fill 70.9%) was the week's outlier, not 12-01. The remaining 12-01 merges cannot carry an ad effect: #600 (Sage) changes `<title>` text on 24 proxied guides and nothing in the DOM Mediavine reads; #596 (Nova) and #597 (Rowan) add new URLs with 0–few sessions on day one; #595 (Cass) is the sign-up opt-in; #594/#598/#602 are paper. The 12-01 evening merges (#603, #536, #604; 20:34–21:37 local) landed after Mediavine's 12-01 day closed for most of the audience and touch creator/search/admin surfaces.

**Verdict: Mediavine-side (demand), −8.9% CPM, no deploy implicated, no rollback, no ticket.** What the ad guardrail reads tomorrow is already known: 12-02 revenue $197.87 vs the Wednesday mean $229.62 = −13.8% → yellow (revenue < 90%), not red (red needs revenue < 80% *and* RPM < 85%). Decision rule for 12-04, written before the reading: if 12-02 imp/session is within ±3% of the Wednesday mean (11-04 16.77, 11-11 17.80, 11-18 19.73, 11-25 20.20 → 18.63) the day is the same CPM reset and the digest line is one sentence; if imp/session is below −5%, re-open the deploy check on #599/#601 with GA4 pageviews by path.

## (c) B2 — the churn read E447 promised (Members API, 2026-12-03)

### Base and the 83-vs-64 reconciliation

| | Value | Source |
|---|--:|---|
| Paid, `active_patron` | **64** (17×$1, 43×$3, 3×$5, 1×$7.50) = **$168.50/mo gross** | Members API (E392 basis) |
| vs 12-01 | 65 → 64 (−1); joins since 12-01: 2; **kill-if paid < 58 on 12-03: not hit → the $200 December line stands** (E447 rule) | |
| `declined_patron` (card failing, $0/mo, Patreon retrying) | **23** | Members API |
| `former_patron` | 267 · free members 6,960 | |
| Public page | 83 paid = tier `patron_count` 20 (Espresso $1) + 58 (Cappuccino $3) + 5 (Large Latte $5) ≈ $219/mo | scoreboard scrape |
| Public − API | **83 − 64 = 19** (by tier: $1 +3, $3 +15, $5 +1) | |

**Reconciliation:** Patreon's tier `patron_count` keeps a member in the tier while the card is in retry; `active_patron` does not. The 19-row gap is the same population as the 23 `declined_patron` rows less a small residue (3 of the 23 never paid anything; 3 more were last tried in July or 2025-09 and have presumably lost their tier entitlement). The exact 4-row mapping needs per-member tier ids, which this read does not pull. The rule stands as E392 wrote it: **the public counter is money plus cards-in-retry; the Members API is money.** The scoreboard already uses the API. Revenue in dunning: if the 23 follow the base mix (≈$2.63 average) it is ≈ $60/mo gross; by-amount for declined rows is PENDING (not read today).

### Where the base leaks — by cohort (status today × pledge-start month)

| Cohort | Started | Active | Declined | Former | Retained | Active $/mo |
|---|--:|--:|--:|--:|--:|--:|
| 2026-07 | 15 | 3 | 1 | 11 | 20% | $7.00 |
| 2026-08 | 22 | 6 | 3 | 13 | 27% | $14.00 |
| 2026-09 | 21 | 7 | 3 | 11 | 33% | $17.50 |
| 2026-10 | 18 | 6 | 6 | 6 | 33% | $10.00 |
| **2026-11** | **29** | **26** | 1 | 2 | **90%** (most 2nd charges still ahead) | **$76.00** |
| 2026-12 (to 12-03) | 2 | 2 | 0 | 0 | | $4.00 |

- **The leak is the first two charges**, exactly as the September read said: of 265 dated former patrons, 100 (38%) paid once and 159 (60%) paid at most twice; median charges before leaving = 2; first-30-day churn across 308 relationships ≥ 60 days old is **31%**. Survivorship at ~90 days is one third (Aug 27%, Sep 33%, Oct 33%).
- **October is the cohort E447 pointed at** ("Oct 9 → 5"): 18 started, 6 active, and the 12 lost split **6 voluntary / 6 declined cards** — half of October's loss is involuntary, which no post addresses.
- **November's 29 look fine today (26 active) but have not been tested yet.** 56 of the 64 actives last charged in November; their second charge falls on their own anniversary across December (`next_charge_date` 12-05 → 01-03, 3 on 01-02/03). At the historical 31% first-cycle churn, ≈ 8 of the 26 leave before 01-03; at October's rate (two thirds gone by day 60) it is ≈ 17.
- **Departures split for November (the E447 question):** the Members API dates 16 voluntary cancels to November (former patrons whose next charge would have fallen in November) against the 19 implied (56 + 28 − 65), so ≈ 16 voluntary + ≈ 3 declined. **≥ 10 voluntary → the E447 clause fires** and the Tier 2 retention package below is queued (paper; the operator decides). A declined row's `last_charge_date` is its latest *retry* (12 of the 23 read 2026-12 three days into the month), so declines cannot be dated to a month from this read — count them by pledge-start cohort instead, as the table does.
- **Billing is per-patron anniversary, not a 1st-of-month run.** The 11-19 playbook rule "never grade a month's churn before the 3rd" and E437/E447's "floor until the 12-01 charge run" assumed monthly batch billing; this campaign has none (actives' next charges span every day of December). Churn clears continuously; the API count on any day is the count. The 12-01 read's "floor of 10" was simply the cancels dated so far.

### December B2 projection (slope, not a promise)

64 paid today. November's join pace (29/mo, 0.97/day) against the first three December days (2, 0.67/day) and the ≈ 8–17 second-charge losses above puts 12-31 at **≈ 60–72 paid ≈ $158–$190/mo** on the current $2.63 average. The $200 line (≈ 76 paid) needs November's join pace *and* first-cycle churn held under 20%; the $165 floor (≈ 63 paid) holds unless November's cohort churns at October's rate. Line unchanged by rule (paid ≥ 58); the slope says floor-likely, line-unlikely.

## (d) Decisions

1. **Ad guardrail:** Mediavine-side; no rollback, no ticket, no layout change (SD-5). Tomorrow's yellow on 12-02 is pre-read above with its decision rule.
2. **B2:** December line $200 / floor $165 stands (E447 12-03 rule: 64 ≥ 58). Next reads 12-15 ($3-tier joins 12-01→12-15 ≥ 7 keeps the drift line) and **01-03 for the November cohort: ≥ 20 of 29 still active (≥ 69%, the historical first-cycle survival) keeps the drift line; < 17 (October's rate) cuts December's close to the floor-only grade and reopens a dunning read.**
3. **Tier 2 package queued (paper, fired by the E447 clause; not a price or tier change — Q4 stays closed):** one members-only Patreon post in the writer's voice, Q36 shape, timed for the second week of December (before the bulk of the November cohort's second charges, which cluster 12-12→12-31): "here is what December's lookbook / early first-party mod is, and the two-step site countdown skip you already have." Target population: the 26 November actives + the 23 declined (the post is also Patreon's own card-update surface). Measure: November-cohort active count on 01-03 vs the 69% historical first-cycle survival (keep if ≥ 77% = 20 of 26 current actives). The operator sends; nothing on the site changes. If the operator declines, the 01-03 read still runs and grades the base rate.
4. **Not done today, carried:** the sponsorship-kit refresh promised for 12-03 in E447 (T0 draft) — today's brief limited the move to the two reads above; it is the first item for the next non-yellow Rio day. Declined-by-amount read (PENDING) rides along with the 12-15 read.

## (e) Rows (landed in this PR if `.claude/` edits are allowed from this worktree; otherwise Quinn lands them)

- `experiments.md` E462 row + E447 result update (12-03 leg).
- `playbooks/rio.md` dated entry (kept under the 10,000-byte cap).

— Rio, Product & Revenue
