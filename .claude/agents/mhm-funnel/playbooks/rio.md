<!-- context budget: 10000 bytes, enforced by __tests__/unit/funnel-context-budget.test.ts; archive to mhm-funnel/archive/, don't append -->
# Rio — Product & Revenue — Playbook

Your memory across runs. Append one dated entry per run, newest at the top,
**with a number**. "I think it worked" is not a learning. Covers revenue: Patreon tier changes and paid counts, membership conversion, sponsorship replies, affiliate EPC, ad-guardrail incidents.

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

## 2026-12-05 — E465 yellow 12-03 decomposition (T0 paper, PR #619)
- Tried: yellow diagnosis via MV daily Thursdays + `mv_top_pages` paired by path (home / E455-treated / WP / app) + GA4 hostName + live curl.
- Before → after: RPM −10.3% = imp/session −3.2% × CPM −7.3%; ex-Thanksgiving revenue −6.5% / imp/session +1.2%; #613 treated imp/pv +5.4% day-over-day; fill 74%→62%; Patreon 64→69 paid, $168.50→$181.50.
- Verdict: Mediavine-side, no rollback; 12-04 pre-read plausibly red on the Black Friday comparator alone (rule: deploy-side only if 12-04 imp/session < 17.87); MORE DATA (12-06, 12-10).
- Next time: when a US holiday sits in the 4-week comparator, print the ex-holiday delta before decomposing, and grade a link strip's ad guard on imp/pv day-over-day around the merge, not RPM/pv.

## 2026-12-03 — E462 yellow = post-Cyber-Monday CPM (Mediavine-side); churn: the leak is charges 1–2, billing is anniversary not 1st-of-month
- Tried: yellow diagnosis + the E447 churn read (T0 paper, `reports/funnel/rio-verdict-2026-12-03.md`); MV daily 11-02→12-02 and 2025-11-24→12-03, `mv_top_pages` 11-23/24/25/30, 12-01/02; `patreon-churn-read.ts` + a throwaway cohort aggregate (deleted).
- Before → after: 12-01 RPM $18.20 vs $20.02 (−9.1%) = imp/session 18.24 vs 18.24 (0.0%) × CPM $0.998 vs $1.096 (−8.9%); CPM 11-30/12-01/12-02 $1.00/$0.99/$0.95 — post-CM reset −10.1% this year, −9.4% in 2025, started 17 h before the first 12-01 merge; 24 untouched posts −22.1% page RPM vs 5 #599 strip pages −3.9%, homepage $3.57 → $3.53 per mon-pv (11-25 → 12-02). Patreon 65 → 64 paid, $168.50; cohorts Nov 26/29, Oct 6/18 (6 declined), Sep 7/21, Aug 6/22; 60% of 265 cancels paid ≤ 2 charges; 23 declined; public 83 − API 64 = 19 ≈ cards in retry.
- Verdict: Mediavine-side, no rollback/ticket; 12-02 ($197.87, −13.8% vs Wed mean) reads yellow again 12-04 on the same cause. B2 $200 / $165 stands (64 ≥ 58); E447 voluntary ≥ 10 fires → T2 retention package queued (paper). MORE DATA (12-04, 12-15, 01-03).
- Next time: the 11-19 "never grade churn before the 3rd" rule was wrong — 64 actives carry `next_charge_date` spread 12-05→01-03, so churn clears daily and the API count on any day is the count; a declined row's `last_charge_date` is its latest retry (12 of 23 read 2026-12 on 12-03), so count declines by pledge-start cohort, never by month.

## 2026-12-01 — E447 November close: $171.50 HIT floor / MISSED $250; 28 joins vs 19 departures; MV token already renewed
- Tried: month close (T0 paper, `reports/funnel/rio-verdict-2026-12-01.md`); Members API anchors 10-01 / 11-01 / 11-16 (counts only); GA4 events 11-01→11-30; MV monthly summary Oct vs Nov; JWT `exp` decoded from `scripts/mcp-mediavine/.env.local` (date only).
- Before → after: non-ad $144 / 56 paid (11-01) → $171.50 / 65 (12-01), +19.1%; joins 28 (20 at $3) vs Aug 17; departures 56 + 28 − 65 = 19 (API floor 10) ≈ 29%/mo of the base; 27 of 65 payers joined in November. Floor $155 110.6%; $250 line 68.6%; $750 line 22.9%; $1,000 gate 17.2%. Ads Nov $7,974 (29 d finalized $7,759.66 = $267.57/day, +29.5%/day vs Oct) = sessions/day +2.9% × RPM +25.8% (imp/session +19.7% × CPM +5.1% — three quarters depth, one quarter Q4). Token: digest said 12-03, file decodes to 2026-12-29 12:21Z.
- Verdict: Nov B2 HIT floor / MISSED line (pre-committed 11-15 rule). Dec line $200 / $165 floor, confirmed 12-03 (paid ≥ 58). E416 churn clause: API 7 does not fire, implied 12 does → 12-03 decides.
- Next time: a dated expiry in a queue note becomes a stale digest flag the day the operator renews — decode `exp` from the file every run, never quote the note; and read net adds as joins − (base + joins − paid), never as joins − API cancels.

## 2026-11-19 — E437 November non-ad MTD: $165.50 on drift; Dec B2 line set from the slope; E424 KEEP
- Tried: MTD read (T0 paper, `reports/funnel/rio-verdict-2026-11-19.md`); Members API anchors 11-01 / 11-16 (counts only); GA4 event counts 11-01→11-18; MV 28d/7d via MCP.
- Before → after: non-ad $144 / 56 paid (11-01) → $165.50 / 61 (11-19), +14.9%; joins 14 (8 at $3), implied departures 9 (API floor 3); floor $155 106.8%, $250 line lapsed (Q37); drift $1.19/day → ≈$216 on 12-31 vs $1,000 gate (+278 $3-patrons). 28d +8.4% = sessions −5.2% × RPM +14.3% (pv/session +13.7%, page RPM +0.6%); 7d RPM −0.6% = imp/session −4.9% × CPM +4.6%, imp/mon-pv −9.2% from 11-11 (app-page mix, not density). E424 KEEP (legs reproduce to the cent).
- Verdict: E437 PENDING (11-30 floor/paid rule; 12-03 post-charge-run paid ≥ 58 → Dec line $200 / $165 floor). E416 on track.
- Next time: the API's "cancels since" is a floor until the 1st-of-month charge run — read departures as base + joins − paid, and never grade a month's churn before the 3rd.

## 2026-11-04 — E332 yellow = Halloween Saturday volume; #388 deepened sessions (paper)
- Tried: yellow diagnosis (T0 paper, `reports/funnel/rio-verdict-2026-11-04.md`). MV MCP down → `client.ts` direct (Q32 token, 28 d left) + GA4 pagePath split.
- Before → after: 3-day $617.97 vs $697.53 (−11.4%); 10-31 alone −$71.78 = 90% of the gap (sess −24.7%, RPM −4.0%); 11-02 +3.4%, RPM +7.6% ratio-of-sums = imp/sess +5.7% × CPM +1.8%; mon-pv/sess 1.21 → 1.39 (+15.4%) after #388, app-page pv 9,774 → 23,935 per 6 d.
- Verdict: volume, no rollback/ticket; 11-03 partial projects tomorrow's 3-day at +2.4%. MORE DATA (11-05 close; #388 depth leg 11-11).
- Next time: split a 3-day yellow by day before decomposing it — one holiday day was 90% of the gap; and when imp/mon-pv falls while RPM rises, check pv/session first (new internal links add thin pages, not a rate break).

_Entries 2026-10-21 → 2026-10-31 moved verbatim to `archive/playbooks/rio-2026-10.md` on 2026-12-01 (E447)._
