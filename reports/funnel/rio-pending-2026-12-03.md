# Rio — pending `.claude/` edits for 2026-12-03 (E462)

Edit on `.claude/` is denied from the Rio worktree (Edit and Write), so Quinn/the Clerk
applies these verbatim. Source: `reports/funnel/rio-verdict-2026-12-03.md`.

## 1. `.claude/agents/mhm-funnel/experiments.md` — insert as the first data row (above E463)

```
| E462 | 2026-12-03 | Rio | 0 | MONETIZE | Yellow diagnosis 12-01 + E447 churn read (`rio-verdict-2026-12-03.md`, paper). Yellow: RPM −9.1% = imp/session 18.24 vs 18.24 (0.0%) × CPM $0.998 vs $1.096 (−8.9%); CPM $1.00 on Cyber Monday before any deploy; post-CM reset −10.1% vs 2025's −9.4%; 24 untouched posts −22.1% page RPM vs 5 #599 strip pages −3.9%, homepage $3.57→$3.53/mon-pv → Mediavine-side, no rollback. Churn: 64 paid / $168.50; cohorts Nov 26/29, Oct 6/18 (6 declined), Sep 7/21, Aug 6/22; 60% of cancels ≤2 charges; 23 declined cards; public 83 = 64 payers + cards in retry; billing is per-patron anniversary (next charges 12-05→01-03), no 1st-of-month run | 12-04 guardrail legs on 12-02; Nov-cohort actives; paid | 12-02 rev $197.87 (−13.8% vs Wed mean), Wed imp/session mean 18.63; Nov cohort 26 active (12-03) | 2026-12-04 · 2026-12-15 · 2027-01-03 | 12-04: 12-02 imp/session within ±3% of 18.63 → same CPM reset, no ticket; < −5% → reopen deploy check on #599/#601. 01-03: Nov cohort ≥ 20 of 29 active keeps the drift line; < 17 → floor-only grade + dunning read. T2 retention post only if the operator approves | — | PENDING |
```

## 2. `experiments.md` — E447 row, Result cell (currently empty; Verdict stays `PENDING`)

```
12-03: paid 64 ≥ 58 → $200 line stands; Nov departures ≈ 16 voluntary + ≈ 3 declined → clause fires, T2 retention package queued (`rio-verdict-2026-12-03.md` §d.3); Nov cohort 26/29 active with 2nd charges 12-05→01-03 (anniversary billing, no 1st-of-month run)
```

## 3. `.claude/agents/mhm-funnel/playbooks/rio.md` — insert above the `## 2026-12-01 — E447` entry

```
## 2026-12-03 — E462 yellow = post-Cyber-Monday CPM (Mediavine-side); churn: the leak is charges 1–2, billing is anniversary not 1st-of-month
- Tried: yellow diagnosis + the E447 churn read (T0 paper, `reports/funnel/rio-verdict-2026-12-03.md`); MV daily 11-02→12-02 and 2025-11-24→12-03, `mv_top_pages` 11-23/24/25/30, 12-01/02; `patreon-churn-read.ts` + a throwaway cohort aggregate (deleted).
- Before → after: 12-01 RPM $18.20 vs $20.02 (−9.1%) = imp/session 18.24 vs 18.24 (0.0%) × CPM $0.998 vs $1.096 (−8.9%); CPM 11-30/12-01/12-02 $1.00/$0.99/$0.95 — post-CM reset −10.1% this year, −9.4% in 2025, started 17 h before the first 12-01 merge; 24 untouched posts −22.1% page RPM vs 5 #599 strip pages −3.9%, homepage $3.57 → $3.53 per mon-pv (11-25 → 12-02). Patreon 65 → 64 paid, $168.50; cohorts Nov 26/29, Oct 6/18 (6 declined), Sep 7/21, Aug 6/22; 60% of 265 cancels paid ≤ 2 charges; 23 declined; public 83 − API 64 = 19 ≈ cards in retry.
- Verdict: Mediavine-side, no rollback/ticket; 12-02 ($197.87, −13.8% vs Wed mean) reads yellow again 12-04 on the same cause. B2 $200 / $165 stands (64 ≥ 58); E447 voluntary ≥ 10 fires → T2 retention package queued (paper). MORE DATA (12-04, 12-15, 01-03).
- Next time: the 11-19 "never grade churn before the 3rd" rule was wrong — 64 actives carry `next_charge_date` spread 12-05→01-03, so churn clears daily and the API count on any day is the count; a declined row's `last_charge_date` is its latest retry (12 of 23 read 2026-12 on 12-03), so count declines by pledge-start cohort, never by month.
```

Byte budgets (`__tests__/unit/funnel-context-budget.test.ts`): experiments.md cap 24,000 B,
playbooks/rio.md cap 10,000 B (4,215 B before this entry; entry ≈ 1.9 KB). Rotate an older
experiments.md row to `archive/` if the first row pushes it over.

— Rio, Product & Revenue
