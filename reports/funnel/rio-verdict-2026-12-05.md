# Rio — yellow verdict 2026-12-05 (E465): the 12-03 yellow is Mediavine-side CPM/fill plus Thanksgiving in the comparator; no 12-03 deploy moved imp/session on its pages

**Tier 0 (paper).** Sources: Mediavine reporting (`mv_metrics_daily` 2026-11-05→12-04, 2025-11-24→12-04; `mv_top_pages` per day, top-150 under `page_revenue` and `pageviews`, de-duplicated by path, classified home / E455-treated (`SEASONAL_STRIP_GUIDES`, 66 paths) / other WP / app), GA4 `hostName` 11-19 vs 12-03, `reports/funnel/guardrail-2026-12-05.md`, `reports/funnel/rio-verdict-2026-12-03.md` (E462), a live curl of `/sims-4-coquette-cc/`. Throwaway aggregation script not committed. All numbers are ratios of sums; no estimates.

**Digest line:** 12-03 yellow (rev −14.4%, RPM −10.3%) = imp/session −3.2% × CPM −7.3%; Thanksgiving (11-26, $288.22) in the 4-Thursday comparator is 8.4 of the 14.4 revenue points (ex-11-26: rev −6.5%, green; imp/session +1.2%); the 66 #613 guides read imp/pv +5.4% and RPM/pv +13.3% on 12-03 vs 12-02 and their −8.4% density step landed 11-19→12-02, before the strip; fill 74% → 62% on treated and 77% → 58% on app pages is demand. Mediavine-side; no rollback, no ticket.

## 1. The reading (finalized 12-03, Thursday)

| | 12-03 | 4-Thu mean (11-05/12/19/26) | Δ | ex-Thanksgiving mean (11-05/12/19) | Δ |
|---|--:|--:|--:|--:|--:|
| Revenue | $196.82 | $229.97 | −14.4% | $210.55 | **−6.5%** |
| Sessions | 11,166 | 11,660 | −4.2% | 11,338 | −1.5% |
| Session RPM | $17.62 | $19.63 | −10.3% | $18.57 | −5.1% |
| imp/session | 17.86 | 18.46 | −3.2% | 17.66 | **+1.2%** |
| CPM (rev / imp × 1000) | $0.987 | $1.065 | −7.3% | $1.055 | −6.4% |
| mon-pv/session | 1.942 | 1.725 | +12.6% | | |
| imp/mon-pv | 9.20 | 10.69 | −13.9% | | |

Thursday series: 11-05 $195.73 / RPM 18.28 / imp-sess 17.73 / CPM $1.031 · 11-12 $200.99 / 17.08 / 15.49 / $1.103 · 11-19 $234.93 / 20.35 / 19.76 / $1.030 · 11-26 (Thanksgiving) $288.22 / 22.82 / 20.84 / $1.095 · 12-03 $196.82 / 17.62 / 17.86 / $0.987.

- The decomposition reproduces the RPM read: 0.968 × 0.927 = 0.897 (−10.3%). Of the 10.3 points, 7.3 are CPM and 3.2 are imp/session.
- The imp/session leg is Thanksgiving: without 11-26 the 12-03 imp/session is +1.2% above the Thursday mean. Thanksgiving carried the highest imp/session (20.84) and the highest CPM ($1.095) of the four comparator days. The guardrail comparator does not drop holidays (CLAUDE.md: "Same-weekday-match or drop holidays"); ex-holiday the day grades green on revenue (93.5%) and the RPM gap is CPM.
- Depth +12.6% × density −13.9% is the same mix trend E462 read on 12-01 (more app-page views per session, fewer slots per view), not a step on 12-03.
- 3-day window ex-Thanksgiving: expected $678.28 → −10.9%, still yellow, still on CPM.

**E462 pre-committed rule for 12-02** (imp/session within ±3% of the Wednesday mean 18.63 → same CPM reset): 12-02 imp/session 18.26 = −2.0%. Within the band. Closed as CPM reset.

**Same slot in 2025:** CPM Mon/Tue before Thanksgiving week $1.38 → first Thursday after Cyber Monday (2025-12-04) $1.22 (−11.6%, RPM $19.57, rev $199.60). 2026: $1.084 → $0.987 (−9.0%). Same shape, slightly shallower.

## 2. Did a 12-03 deploy move imp/session on the pages it touched?

Paired by path (paths present on both days), ratios of sums. `fill` = (impressions − unfilled) / impressions.

### #613 (E455, Pip) — Christmas link strip on 66 guides

| Pair | n | imp/pv | imp/mon-pv | CPM | RPM/pv | fill |
|---|--:|--:|--:|--:|--:|--:|
| 12-02 → 12-03 (day before strip → strip day) | 57 | 14.33 → 15.10 (**+5.4%**) | +3.3% | $0.943 → $1.015 (+7.6%) | $13.52 → $15.33 (**+13.3%**) | 59.8% → 62.9% |
| 11-19 → 12-03 (baseline Thu → strip day) | 57 | 15.66 → 15.12 (−3.4%) | −2.5% | $1.059 → $1.017 (−4.0%) | $16.59 → $15.38 (−7.3%) | 74.2% → 62.6% |
| 11-19 → 12-02 (baseline Thu → **pre-strip** Wed) | 58 | 15.64 → 14.34 (**−8.4%**) | −5.8% | $1.061 → $0.948 (−10.6%) | $16.59 → $13.59 (−18.1%) | 74.4% → 59.4% |
| 11-12 → 12-03 | 56 | +10.2% | +6.0% | −11.3% | −2.2% | 54.8% → 63.3% |
| 11-26 → 12-03 | 56 | −7.9% | −5.9% | −12.8% | −19.7% | 75.9% → 62.6% |
| 11-19 → 12-04 (mon-pv basis; 12-04 pv not yet populated) | 53 | n/a | 18.65 → 17.51 (−6.1%) | $1.070 → $0.982 (−8.3%) | RPM/mon-pv −13.9% | 75.1% → 64.7% |

- On the day the strip went live, the treated guides' impressions per pageview went **up** 5.4% and their page RPM up 13.3% against the previous day. The density drop against 11-19 (−8.4%) was already fully present on 12-02, 24 hours before #613 merged. A strip that lowered ad density would have shown a 12-02 → 12-03 fall; it shows a rise.
- What did move on these pages is fill (74% → 62%) and CPM (−4% to −13% depending on the comparator). Fill is demand-side.
- Untreated controls on the same pairs: other WP (n=5–11, noisy) 11-19 → 12-03 imp/pv +8.9%, CPM −6.7%, fill 60.8% → 55.2%; app pages (n=17) imp/pv +5.6%, CPM −11.6%, fill 76.8% → 58.5%. The untreated classes lost **more** CPM than the treated guides and the same fill. The strip is not the variable.
- Live check (12-05): `/sims-4-coquette-cc/` returns 200, one `mhm-seasonal-strip`, inserted before `<!-- .entry-content -->` and before `aside#secondary`; Mediavine loader and sidebar markers present. The strip sits where E433's crosslink box sits. E455's own guard (treated session RPM ≥ 95% of baseline for 7 days) reads 2026-12-10 — the RPM/pv read above is CPM-driven and the imp/pv leg is ≥ baseline, so the guard is on track; I will grade it on the imp/pv leg, not on RPM/pv, because the market is moving the latter.

### #609 (Cass, homepage capture copy A/B) and #615 (Sage, mod-title A/B)

Homepage, per monetizable pageview: 11-19 imp/mon-pv 3.88 / fill 57.9% / CPM $0.933 / RPM $3.62 → 11-30 3.49 → 12-01 3.27 → 12-02 3.37 ($3.53) → 12-03 **3.28** / 37.4% / $0.955 / **$3.13**. 12-03 sits inside the post-11-30 range (3.27–3.49); no step on the merge day. Homepage share of site mon-pv 20.1% on 12-03 vs 16.6% on 11-19 — the homepage carries 1/3 the density of a guide, so a larger homepage share lowers site imp/mon-pv by mix, which is the E462 depth/density trend, not a deploy. App pages (where #615 renders): 12-02 → 12-03 imp/pv +5.6%, imp/mon-pv +7.9%, CPM −0.4%.

### Host split (GA4)

Apex 11-19 11,566 sessions / 20,889 pv → 12-03 11,477 / 21,945; `blog.*` 49 → 15 sessions. One host carries the site; no host effect.

### #608, #611, #612, #614, #616, #617

Smoke-test fix, Patreon author attribution (DB rows, no render change on pages with ads), paper, new hub page (adds pages, cannot lower existing pages' density), hub links, docs. None renders on the pages whose RPM fell.

## 3. Verdict

**Mediavine-side.** 12-03 RPM −10.3% = imp/session −3.2% (which is +1.2% once Thanksgiving leaves the comparator) × CPM −7.3%; revenue −14.4% is 8.4 points Thanksgiving comparator and 6.0 points CPM/fill. No 12-03 deploy lowered impressions per view on the pages it touched; the one that touched the most ad-bearing pages (#613) reads +5.4% imp/pv and +13.3% RPM/pv day-over-day. **No rollback, no revert PR, no Mediavine ticket.** Health ok.

## 4. Pre-read of 12-04 (Friday; finalizes for the 12-06 guardrail)

Printed before the guardrail grades it, so the rule is pre-committed:

- 12-04 partial: revenue $211.45 vs 4-Friday mean $294.68 (Black Friday 11-27 $413.68 inside) = **−28.2%** (< 80%). Monetizable-session RPM 26.74 vs Friday mean 33.52 (−20.2%); session RPM will likely read < 85%. **RED-RPM is plausible on the comparator alone.** Ex-Black-Friday Friday mean $255.01 → −17.1% (yellow grade), RPM $20.67.
- Decision rule: grade 12-04 as the Black Friday comparator (Mediavine-side, no action) **unless** 12-04 imp/session < 95% of the ex-BF Friday mean (18.39, 16.90, 21.14 → 18.81), i.e. **below 17.87**. Treated guides 11-19 → 12-04 already read imp/mon-pv −6.1%, CPM −8.3%, fill 75.1% → 64.7% — the same fill/CPM pattern as 12-03.
- Auto-rollback will be withheld in any case (in-window deploys > 24), so a red would be a digest lead and a Tier 1 freeze, not a rollback. If it reds, the first move is this table on 12-04 final, not a revert.

## 5. Non-ad (B2) note

Members API 69 paid (18×$1, 47×$3, 3×$5, 1×$8) = **$181.50/mo**, up from $168.50 / 64 on 12-03 (+5 paid, +$13 in two days; joins 8 / cancels 0 over 7d). December line $200 (≈ 76 paid at the current mix) / floor $165. 90.8% of the line on day 5. Reads 12-15 and 01-03 stand. Q53 (retention post, Tier 2) still awaits the operator. Mediavine token expires 2026-12-29 12:21Z (decoded from file, E447).

## 6. Decisions

| # | Decision | Tier | Owner |
|---|---|---|---|
| 1 | 12-03 yellow closed: Mediavine-side (CPM/fill + Thanksgiving comparator). No rollback, no revert, no ticket. | 0 | Rio |
| 2 | E455 guard: grade on treated imp/pv ≥ 95% of the 11-19 paired baseline (15.66), not on RPM/pv, which the market is moving. Read 12-10. | 0 | Rio |
| 3 | 12-04 pre-read: red is the Black Friday comparator unless imp/session < 17.87. | 0 | Rio |
| 4 | Comparator carries holidays — recommend the guardrail's digest line print the ex-holiday delta next to the raw one when a US holiday falls in the 4-week window (code, Tier 1; queued, not shipped here). | 1 | Ops/Rio |

— Rio, Product & Revenue
