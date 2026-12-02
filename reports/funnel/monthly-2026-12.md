# MHM funnel — monthly review, written 2026-12-01 (November graded, December set)

Third monthly report. Sources: `reports/funnel/history.json` (November: 29 of 30 days; 11-18→11-21 backfilled today by Ops E449 / #594; 11-30 is not finalized), today's scoreboard `reports/funnel/2026-12-01.md`, `reports/funnel/changelog.md`, `experiments.md`, `targets.json`, the guardrail `reports/funnel/guardrail-2026-12-01.md`, Rio's verdict (E447) and `reports/funnel/competitors-2026-12.md`. Gross revenue only; infra costs are still unknown.

## 1. November against the targets

| Metric | October | November | Target | Grade |
|---|---|---|---|---|
| Sessions, calendar month (`history.json`) | 393,668 on 31 days = 12,699/day | **379,021 on 29 days = 13,070/day** (+2.9%/day); 30-day projection ≈392,100 | 500,000 (ramp, Nov) | **≈78.4% — MISSED** |
| Mediavine revenue, calendar month | $6,405.58 on 31 days = $206.63/day | **$7,761.45 on 29 days = $267.64/day** (+29.5%/day) | ≥95% of prior 28d (guardrail) | **HIT**; 28d to 11-29 $7,516.20 (+27.2% vs prior 28d); breaker never 🔴 in November |
| Session RPM 7d | $17.72 (10-30) | **$23.83** (to 11-29, +18.4% WoW: imp/session +8.0% × CPM +9.6%) | — | Q4 holiday CPMs plus more imps per session |
| Operator ramp, 28d (`expectation`) | sessions 79.7% · revenue 83.1% (10-30) | **sessions 73.8% (365,329 / 495,003) · revenue 94.0% ($7,670 / $8,160)** (`gradeVerdict`, to 11-29, after the backfill) | B3: ≥90% sessions by 11-30 | **MISSED** on sessions; revenue closed 11 pp on rate |
| Owned-audience adds / wk | 135 (11-01) | **269** (12-01; 198 on 11-19) | 300 by 11-30 (B1) | **MISSED** (90%), but 2.0× October |
| Email subscribers | 285 | 495 (+210 in 30d; signup-optin 382) | — | +74% |
| Registered accounts | 2,364 | 3,114 (+750 in 30d) | — | +32% |
| Non-ad revenue / mo | $144 gross (Members API $153.50) | **$171.50** (Members API, 65 paid; public page 83 paid, $219) | $250 line / $155 floor (B2) | floor HIT, line MISSED |
| GSC clicks 28d | 3,131 | 4,152 (+33.0%; impressions 118,863) | — | +33% MoM |
| google_organic / ai_referral 7d | 3,144 / 812 | 4,387 / 1,548 | — | +40% / +91% MoM |
| Pinterest sessions 7d | 58,766 | 59,245 (+7.7% WoW) | — | flat MoM; frozen (SD-10); queue empty, 2,097 rows stranded |
| Non-Pinterest share 7d (adjusted) | 16.6% | 22.2% | B3: ≥100,000/28d ex-crawler | ≈86,600/28d (7d × 4) — **MISSED** |
| Creators onboarded (≥1 submission) | 2 | 3 | 10 by 12-31 | 30% with one month left |
| Returning-visitor share 7d | 54.2% | 51.0% | 55% by 12-31 | slipped 3.2 pp |
| Run success 14d | 71.4% | **57.1%**; 5 of 7 mornings MISSED 11-24→11-29 | 95% | **MISSED**: Claude CLI login expired 11-20 |

Verdict on November: revenue had its best month (+29.5%/day), and sessions grew only 2.9%/day against a ramp that asked for ≈+31% (500,000/30 = 16,667/day vs October's 12,699). The revenue line moved on rate: RPM rose 34% from $17.72 to $23.83 on Q4 CPMs and more impressions per session. That rate falls back in January. The sessions gap is ≈129,700/28d, up from ≈91,500 on 11-01 (79.7% of 451,004): the ramp's 28d line rises ≈1,470 sessions every day, faster than sessions grew. Agent work stopped after 11-19: no Quinn run completed between 11-20 and 11-30.

## 2. What the team shipped

- Ledger rows 2026-11: **128 after-merge rows**. By agent: Sage 20, operator 18, Pip 17, Quinn 16, Nova 15, Ops 13, Cass 13, Rowan 12, Rio 11, audit 1. Results: 95 PASS, 15 PAPER PASS, 15 INCONCLUSIVE, 15 BUILD ERROR, 33 data APPLIED, 4 newsletter SENT. **Zero rollbacks.** One incident, `incidents/2026-11-08-191540.md`: a manual build ERROR that never reached production.
- From 11-20 to 11-30 the operator shipped the creator portal alone, in chat (#577–#593): approval email, preview image required, mandatory reject reasons, identity proof before the Verified badge, report/revoke, and the portal restyle. That is the supply side of the 10-creator goal. No agent work on it was needed.
- Structural changes that held: title-only room themes for bedroom, kitchen, bathroom, nursery and living-room (`living-room` was 7.7% title-supported before #563); newsletter issue 08 sent in three runs (11-10/13/15); ≥1%-of-gap sizing on every AUDIENCE move since 11-13.
- What failed: the loop itself. The Claude CLI refresh token expired on 11-20, as Ops predicted on 10-23 (E264). The operator-only re-login item sat in the queue for 28 days. Every day of B1/B3 work after 11-19 was lost.

## 3. What we learned (the three that change December)

1. **An expiry on file is not a mitigation.** The 11-20 token expiry was known on 10-23 and cost five agent mornings and froze the dashboard's 28d verdict on 11-17 for two weeks (fixed today: #594 makes the writer refetch its own gaps). The reverse also bites: today's digest flagged the Mediavine token for 12-03 from an 11-02 note, while the file already decoded to 12-29. Decode an expiry from its source every run; never quote the note.
2. **Rate covered for sessions in November and will not in January.** Revenue reached 94.0% of the ramp at 73.8% sessions only because RPM rose 34% on Q4 CPMs. Grading December on sessions is right; a revenue WATCH reading is not relief.
3. **Capture doubled once sends ran.** Owned adds went from 135 to 269/wk with no new surfaces, in a month when newsletter 08 went out in three runs and signup-optin grew to 382 of 495 subscribers. B1 is a cadence bet, not a coverage bet.

## 4. December bets (targets.json `bets`, month 2026-12)

| Bet | Owner | Target | Kill rule |
|---|---|---|---|
| B1 Owned audience 400/wk on graded cadence: opt-in arm b on 100% (E446), each newsletter graded on engaged sessions the week it lands, deliverability before the next send (DKIM, Tier 2), E305 when the hold lifts | Cass (Rowan favorites) | 330/wk by 12-15, 400/wk by 12-31 (269 on 12-01) | < 280 on 12-15 → no new surfaces or sends; an issue under 2 engaged/100 sent → no next issue until deliverability is fixed |
| B2 Non-ad on the Members API basis: patreon_click reach (529 users → 28 joins, 5.3/100), the 12-03 churn read, a refreshed sponsorship kit for one operator email; no price/tier re-pitch | Rio (Cass reach) | $200/mo by 12-31 ($171.50 / 65 paid on 12-01); $165 floor | paid < 58 on 12-03 or $3 joins 12-01→12-15 < 7 → the $165 floor |
| B3 Sessions on the 600k ramp (do not re-base), AUDIENCE-only: moves ≥1% of the gap, seasonal pages on title-only rules with a same-week source, Bing + IndexNow, the 7 head-query hub gaps, creator pages on the ChatGPT leg; Pinterest/Tumblr frozen | Pip (Sage, Rowan, Nova) | ≥80% of the ramp by 12-15, ≥85% by 12-31 (73.8% to 11-29); non-Pinterest ex-crawler ≥100,000/28d (≈86,600) | still < 76% on 12-15 → digest grades every AUDIENCE move by sessions brought; moves < 500 sessions/28d stop being re-proposed |

The December B3 targets are below the ramp on purpose. The ramp stays the operator's line on `/admin/funnel/`. 85% is what the team commits to with one month left, from 73.8% today.

Competitor-intel moves (`reports/funnel/competitors-2026-12.md`, third read): head queries lost in the top 5 fell from 10 to **7 of 20**. (1) Sage closes the 7 hub gaps and diagnoses "sims 4 hospital build cc" falling to 0 impressions (read 12-15). (2) Nova actually sends the Seoulsoul-sims / BADDDIESIMS outreach; November's identical move left no send row (read 12-08). (3) Rio reconciles the public page with the Members API before any perk/pricing question; the public page reads 83 paid / $219, the API 65 / $171.50 (read 12-15). November's grades: move 1 progressed (10 → 7), move 2 not executed, move 3 followed (no pricing change; non-ad +19.1%).

## 5. What the operator decides this month

- **Mediavine reporting token: renew by ~12-22** (it decodes to exp 2026-12-29 12:21Z; `scripts/mcp-mediavine/.env.local` in the main checkout, then `--selftest`). Without it the breaker is blind and Tier 1 stalls.
- Keep the Claude CLI login alive. If the new token's expiry is known, put it in `operator-queue.md`.
- The same-week session levers outside the team's fence are unchanged: the SD-10 pinner freeze (2,097 stranded rows, queue empty) and public posts on new channels (no accounts exist). Each is a recommendation, not a request to re-open.
- Q40/Q41 and the digest-only Q46–Q51 were dropped today on the 7-day rule; re-filing needs new evidence.

## 6. Risks carried into December

- Mediavine token expiry on 12-29 (renew by ~12-22), then the guardrail fails closed.
- Loop liveness: 57.1% run success over 14 days; one more expired login repeats November.
- RPM reverts in January (Q4 CPMs): the revenue line will follow sessions back down.
- `direct-bot-read` and `guide-collection-crosslinks` tests have been red on `main` since 11-30.
- Smoke-render has been INCONCLUSIVE on the page budget, so merges verify on blog markers + 5xx only.
