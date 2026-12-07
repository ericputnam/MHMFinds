# Rio — red verdict 2026-12-07 (E479): the 12-06 RED-RPM is Mediavine-side CPM/fill plus Cyber-weekend comparator; no in-window deploy lowered impressions per view on the pages it touched

**Tier 0 (paper).** Sources: Mediavine reporting (`mv_metrics_daily` 2026-11-05→12-07, 2025-11-23→12-08; `mv_ad_units`, `mv_advertisers`, `mv_health_history` 11-01→12-05; per-day `/reports/pages` for 11-07, 11-08, 11-21, 11-22, 12-02→12-06 under both `page_revenue` and `monetizable_pageviews` sorts, de-duplicated by path with trailing slash normalized, classified home / treated (`SEASONAL_STRIP_GUIDES`, 63 paths) / starter (`HOLIDAY_STARTER_LINKS`, 8) / app (Next.js prefixes) / other WP), GA4 `hostName` + `pagePath`, `reports/funnel/guardrail-2026-12-07.md`, `reports/funnel/rio-verdict-2026-12-05.md` (E465), a live curl of `/sims-4-eyebrows-cc/`. Throwaway aggregation script in `/tmp`, not committed. All numbers are ratios of sums; no estimates.

**Digest line:** 12-06 RED-RPM (rev −21.3%, RPM −17.4%) = imp/session 18.77, which is **+0.6%** against the ex-Cyber-weekend Sunday mean (18.66), × CPM $0.91 vs $1.04 (**−12.5%**). The whole RPM gap is price and fill, on every ad unit, every SSP, and every page class. The 63 E455/E469 guides read imp/mon-pv **+2.9%** vs the pre-strip day (12-02 → 12-06) and **+1.3%** across the #620 merge day (12-04 → 12-05). Mediavine-side; no rollback, no revert PR; merges CLEAR for non-ad surfaces.

## 0. Decision rule (committed before any page-level reading)

Honesty note: the guardrail had already printed the daily totals (revenue, RPM, sessions, imp/session) before this run started, so prong 1 was written with those visible. Prong 2 — the page-level split that decides site-side vs demand-side — was written before `/reports/pages`, `mv_ad_units` or `mv_advertisers` were pulled.

- **MEDIAVINE-SIDE** if 12-06 imp/session ≥ 95% of the ex-holiday Sunday mean (11-08, 11-15, 11-22 → 18.66; threshold **≥ 17.73**) AND no treated class (63 E455 guides; homepage for #609; app pages for #615) shows a paired imp/mon-pv drop > 5% vs its 12-02 pre-strip value that untreated controls do not share.
- **SITE-SIDE** if a treated class shows a paired imp/mon-pv drop > 5% vs 12-02, with a gap > 5 points against untreated controls on the same pair, and the step lands on a merge day (12-03 or 12-05).
- **INCONCLUSIVE** otherwise.

## 1. The reading (finalized 12-06, Sunday)

| | 12-06 | 4-Sun mean (11-08/15/22/29) | Δ | ex-Cyber-weekend mean (11-08/15/22) | Δ |
|---|--:|--:|--:|--:|--:|
| Revenue | $253.85 | $322.75 | −21.3% | $307.84 | **−17.5%** |
| Sessions | 14,791 | 15,587 | −5.1% | 15,816 | −6.5% |
| Session RPM | $17.16 | $20.79 | −17.4% | $19.49 | −12.0% |
| imp/session | 18.77 | 19.47 | −3.6% | 18.66 | **+0.6%** |
| CPM (rev / paid imp × 1000) | $0.91 | $1.06 | −14.2% | $1.04 | **−12.5%** |
| mon-pv/session | 2.07 | | | 1.78 (11-22: 1.85) | +16% |
| imp/mon-pv | 9.06 | | | 10.16 (11-22) | −10.8% |

Sunday series: 11-08 $304.70 / RPM 19.93 / imp-sess 18.94 / CPM $1.05 · 11-15 $293.92 / 19.76 / 18.17 / $1.08 · 11-22 $324.90 / 18.78 / 18.86 / $0.99 · 11-29 (Cyber weekend) $367.47 / 24.67 / 21.92 / $1.12 · **12-06 $253.85 / 17.16 / 18.77 / $0.91**.

- Prong 1 passes: 18.77 ≥ 17.73. Ex-holiday, impressions per session are flat to up; the RPM gap (−12.0%) is CPM (−12.5%) to within rounding.
- Revenue ex-holiday is still −17.5%, which is −6.5% sessions × −12.0% RPM. Sessions are Pip's line (GA4 7d −14.9%, Pinterest −18.3%); not an ad-side variable.
- 12-05 (Sat): $253.49 / 13,925 / RPM 18.20 / imp-sess 18.32 / CPM $0.99. Saturdays 11-07 $299.05 / 20.24 / 19.42 / $1.04 · 11-14 $313.22 / 21.63 / 19.07 / $1.13 · 11-21 $349.17 / 21.94 / 20.92 / $1.04 · 11-28 $410.96 / 26.20 / 21.73 / $1.20. Ex-11-28: rev −20.9%, sessions −7.5%, imp/session 19.80 → **−7.5%**, CPM $1.07 → −7.5%. The imp/session leg on Saturday is below the 95% line (18.81) by 0.5 — the 11-21 Saturday was the series high (20.92) and carries a third of that mean; vs 11-07 and 11-14 alone (19.25) it is −4.8%.
- 12-04 (Fri): $211.45 / RPM 18.16 / imp-sess 18.13; E465's pre-committed rule said "Black Friday comparator unless imp/session < 17.87" → 18.13 ≥ 17.87, closed as comparator.
- 3-day 12-04→06: rev $718.79, sessions 40,355, imp/session 18.43 vs 11-20→22 (series-high weekend) 20.22 (−8.8%) vs 11-06→08 ≈ 18.97 (−2.8%).

**Same slot in 2025:** Sunday 11-23-2025 RPM $24.19 / CPM $1.38 → Sunday 12-07-2025 $19.69 / $1.19 (RPM −18.6%, CPM −13.8%). 2026: Sunday 11-22 $18.78 / $0.99 → 12-06 $17.16 / $0.91 (−8.6%, −8.1%). Same shape, shallower. Monday 12-08-2025 RPM was $17.03.

**Mediavine health history** (11-01→12-05): sticky_sidebar_ads 9.5–12.9 (goal 1.5), desktop_ads 9.1–13.2 (goal 3), mobile_ads 5.9–11.7 (goal 6), ads.txt/privacy ok every day. The in-content density series stepped down on **11-23** (12.4 → 9.9 desktop, 10.4 → 8.3 mobile) and has been flat since — ten days before the first in-window deploy (12-03). Whatever moved slot count moved it before the window.

## 2. Ad units, SSPs, devices (12-04→06 vs 11-20→22)

Paid imp/session by unit: Adhesion 3.32 → 3.35 (+0.8%), Content 7.58 → 6.55 (−13.6%), Sidebar Sticky 7.09 → 6.30 (−11.2%), Universal Player 2.10 → 2.11 (+0.6%). Fill: Adhesion 85.2 → 82.7%, Content 76.2 → 70.8%, Sidebar 74.3 → 67.6%, UP 63.1 → 60.5%. CPM: Adhesion $1.14 → $1.02, Content $0.98 → $0.92, Sidebar $0.75 → $0.69, UP $2.04 → $1.74. Net of fill, Content's residual is ≈ −7% and Sidebar's ≈ −2.4%; both units are Mediavine-controlled slots on WP pages whose paired density (section 3) did not fall.

SSPs: AdX $0.78 → $0.77 (flat, 22.8% of imps); TTD $1.13 → $0.99; Magnite $1.14 → $1.03; Index $0.99 → $1.00; TripleLift $1.41 → $1.22; OpenX $1.19 → $1.06; GumGum $1.86 → $1.59; Undertone $2.52 → $1.51; Kargo $1.76 → $1.78; "Other" 17 → 15 partners. Price compression across nine of eleven named partners is a market, not a template.

Devices: the `/metrics/devices` endpoint's pv/session fields for 12-04→06 do not reconcile with the daily series (desktop pv 48,706 vs site 80,598), so they are not used here. Source caveat, not a finding.

## 3. Page split, paired by path (imp/mon-pv; `fill` = (imp − unfilled) / imp)

Coverage caveat: `/reports/pages` returns at most 100 rows per day (page 2 empty under both sorts), covering 48–53% of site monetizable pageviews. Paired rows below use only paths present on both days; n is the pair count. `pageviews` is unpopulated for recent days, so the basis is monetizable pageviews.

### #613 (E455) + #620 (E469): the 63 guides carrying the seasonal strip

| Pair | n | imp/mon-pv | fill | CPM | RPM/mon-pv |
|---|--:|--:|--:|--:|--:|
| 12-02 → 12-03 (pre-strip → #613 day) | 55 | 17.28 → 17.95 (**+3.9%**) | 60.0 → 63.2% | +2.1% | +11.8% |
| 12-02 → 12-05 (pre-strip → #620 day) | 53 | 17.32 → 17.48 (**+0.9%**) | 60.4 → 65.5% | +1.4% | +11.0% |
| 12-02 → 12-06 (pre-strip → red day) | 53 | 17.37 → 17.86 (**+2.9%**) | 60.6 → 66.2% | $1.565 → $1.393 (−11.0%) | $16.48 → $16.48 (0.0%) |
| 12-04 → 12-05 (across #620 merge) | 49 | 17.23 → 17.45 (**+1.3%**) | 64.7 → 65.8% | +5.3% | +8.4% |
| 12-05 → 12-06 | 51 | 17.50 → 17.87 (+2.1%) | 65.6 → 66.3% | $1.585 → $1.388 (**−12.4%**) | −9.7% |
| 11-22 → 12-06 (Sun → Sun) | 53 | 18.35 → 17.81 (−2.9%) | 71.0 → 66.1% | −6.0% | −15.1% |
| 11-08 → 12-06 (Sun → Sun) | 54 | 18.30 → 17.90 (−2.2%) | 67.3 → 66.1% | $1.664 → $1.393 (**−16.3%**) | −19.6% |
| 11-21 → 12-05 (Sat → Sat) | 52 | 18.83 → 17.36 (−7.8%) | 76.7 → 65.4% | +14.3% | −10.3% |
| 11-07 → 12-05 (Sat → Sat) | 54 | 18.30 → 17.42 (−4.8%) | 65.7 → 65.3% | −2.8% | −8.0% |

Untreated controls on the same pairs:

| Pair | app (Next.js) | other WP | home |
|---|---|---|---|
| 12-02 → 12-06 | n6 imp/mpv +12.4%, CPM −37.7% | n8 +7.9%, CPM −10.1% | 3.37 → 3.39 (+0.5%), CPM −5.9% |
| 12-04 → 12-05 | n22 −7.8%, CPM −3.8% | n15 +3.2%, CPM +1.4% | 3.23 → 3.22 (−0.4%) |
| 11-22 → 12-06 | n6 +2.6%, CPM −25.6% | n6 +21.7%, CPM +1.8% | 3.20 → 3.39 (+6.0%), CPM −21.1% |
| 11-08 → 12-06 | n5 +0.4%, CPM −13.0% | n11 +17.0%, CPM −29.7% | 3.23 → 3.39 (+4.9%), CPM −43.0% |
| 11-21 → 12-05 | n15 **−10.4%**, fill 76.1 → 55.3% | n15 **−10.3%**, fill 71.5 → 52.1% | 4.03 → 3.22 (−20.1%), fill 55.6 → 18.0% |

- Prong 2 passes. Against the pre-strip day the treated guides' impressions per view are **up** on the strip day (+3.9%), on the #620 day (+0.9%), across the #620 merge (+1.3%) and on the red day (+2.9%). A strip that displaced or suppressed a slot would show a fall on 12-03 or 12-05; both days show a rise, and fill rose with them (60 → 66%).
- The only treated drop beyond 5% is Saturday 11-21 → 12-05 (−7.8%), and the untreated controls fell **more** on the same pair (app −10.4%, other WP −10.3%, home −20.1%) with fill collapsing 20 points everywhere. 11-21 was the series-high density day (site imp/session 20.92); the Sunday pairs read −2.9% and −2.2%. No gap against controls; the SITE-SIDE prong is not met.
- What moved on the treated guides is price: CPM −11.0% vs 12-02, −12.4% day-over-day into Sunday, −16.3% vs 11-08. Their RPM/mon-pv on 12-06 ($16.48) equals 12-02's exactly because density gains offset the CPM loss.
- The 12-06 unpaired class rows are not quoted: the top-100 composition shifted that day (app n=6 vs 21–23 other days, other WP n=37 at 23.0 imp/mon-pv), which is a sort-cap artefact, not a density event. Only paired rows carry the comparison.
- Single-page spot check: `/black-sims-4-cc/` fell 27.45 → 17.92 imp/mon-pv 12-02 → 12-06 while its GA4 pageviews fell 508 → 330 weekend-over-weekend; one page in 63, with the fill on it still 79.7%. Noted, not a class signal.

### #620's eight starter-link targets

Only three target rows reach the top-100 on any day: `/sims-4-cc-creators/` 12-04 (41 mpv, 6.56 imp/mon-pv); `/sims-4-mods-for-realistic-relationships/` 12-06 (49 mpv, 22.59, fill 82.8%); `/sims-4-furniture-cc/` 12-06 (33 mpv, 23.03, fill 78.3%). The targets carry 0.3% of site mon-pv; they cannot move the site number, and the two visible on 12-06 run at 2.5× the site density.

### #609 (homepage capture copy A/B) and #615 (mod-title A/B)

Homepage imp/mon-pv: 12-02 3.37 → 12-03 3.28 → 12-04 3.23 → 12-05 3.22 → 12-06 3.39. No step on 12-03 (#609) or 12-05; 12-06 is the highest of the five. Homepage share of site mon-pv is 20.1–22.4% this window vs 14–16% on 11-07/08 and 17–18% on 11-21/22; at one-fifth the density of a guide, that mix alone lowers site imp/mon-pv — the E462/E465 depth-vs-density trend, not a deploy. App pages (where #615 renders): 12-02 → 12-03 +6.8%, 12-02 → 12-04 +8.8%, 12-02 → 12-05 +2.0%; 12-04 → 12-05 −7.8% on n=22 with CPM −3.8% — the one negative app pair, and app pages are 5–11% of mon-pv at 3.7–4.6 imp/mon-pv, so −7.8% there is ≈ −0.03 on the site figure.

### #614 / #622 (new collection pages)

Neither `/games/sims-4/pajamas-cc/` nor `/games/sims-4/jackets-coats-cc/` reaches the top-100 on any day in the window. New pages add inventory; they cannot lower an existing page's density.

### Host split (GA4)

`blog.musthavemods.com` 15–90 sessions/day vs apex 11,167–16,973 across 11-20→12-06. Apex 12-06: 14,778 sessions / 29,333 pv. One host carries the site; no host effect.

### Live check (12-07)

`https://musthavemods.com/sims-4-eyebrows-cc/` → 200, 399,281 bytes, exactly one `mhm-seasonal-strip` carrying the E469 heading and 18 links (3,576 bytes), inserted at byte 336,543, before the `.entry-content` close (340,113) and before `aside#secondary` (365,623). Mediavine loader `scripts.mediavine.com/tags/must-have-mods-new-owner` present; sidebar markers present (10 grep hits). The strip sits where E433's crosslink box sits and inside the content column; it displaces no ad container.

## 4. Verdict

**MEDIAVINE-SIDE.** 12-06 imp/session 18.77 is +0.6% against the ex-holiday Sunday mean, and the 63 treated guides read imp/mon-pv +2.9% vs the pre-strip day and +1.3% across the #620 merge, so neither prong of the SITE-SIDE rule is met. The RPM gap is CPM −12.5% and fill −5 to −9 points on every unit and nine of eleven SSPs; revenue carries sessions −6.5% on top. The density step that does exist in the series landed 11-23, ten days before the window. **No rollback (the candidate `mhm-finds-dw5l-ho296vzqw` target would revert 40 deploys to recover nothing), no revert PR, no Mediavine ticket. Merges CLEAR for non-ad surfaces.** Ad-layout / `functions.php` / `.mv-ads` changes remain Tier 2 and frozen as always.

## 5. Pre-read of 12-07 (Monday; finalizes for the 12-08 guardrail)

Monday series: 11-09 $215.37 / RPM 18.58 / imp-sess 17.62 / CPM $1.05 · 11-16 $200.92 / 17.26 / 16.30 / $1.05 · 11-23 $278.37 / 19.58 / 18.79 / $1.04 · 11-30 (Cyber Monday) $214.36 / 19.12 / 18.98 / $1.00. 4-Monday mean: rev **$227.26**, RPM **18.64**, imp/session **17.92**, CPM $1.035. Cyber Monday did not inflate this comparator (its revenue is below the mean), so 12-07 is the first day in the red run with a clean comparator.

Decision rule, committed now: grade 12-07 **Mediavine-side** if its imp/session ≥ 95% of 17.92 = **17.02**, whatever RPM reads (RPM < 85% of 18.64 = 15.84 would then require CPM ≈ $0.93, consistent with 12-06's $0.91). If imp/session < 17.02, the first move is the paired page table on 12-07 final against 12-02 and 11-30 — not a revert. Red on this clean comparator with imp/session ≥ 17.02 is the point at which a Mediavine ticket ("CPM −12% across SSPs since 12-01 with density flat; is there a demand or floor change on site 14318?") becomes a Tier 0 draft for the operator. 12-07 partial at 11:00 ET: $41.11, CPM $1.04, imp/mon-pv 10.33 (early-day, estimate, not comparable).

Guardrail arithmetic for tomorrow: the 3-day window becomes 12-05→07 and still carries 11-28/29 (Cyber weekend) in the comparator, so the 3-day legs will stay red or yellow on comparator alone; the single-day 12-07 read is the one that carries information.

## 6. Non-ad (B2) note

Members API 67 paid (18×$1, 45×$3, 3×$5, 1×$8) = **$175.50/mo** (scoreboard 12-07; 69 / $181.50 on 12-05 — 2 fewer paid rows, joins 5 / cancels 0 over 7d per the API, so the delta is a declined-payment lag, not churn; read again 12-10 before calling it). December line $200 / floor $165; 87.8% of the line on day 7. Reads 12-15 and 01-03 stand. Mediavine token expires 2026-12-29 12:21Z (E447).

## 7. Decisions

| # | Decision | Tier | Owner |
|---|---|---|---|
| 1 | 12-06 RED-RPM closed: Mediavine-side (CPM/fill + Cyber-weekend comparator + sessions). No rollback, no revert PR, no ticket today. Merges CLEAR for non-ad surfaces. | 0 | Rio |
| 2 | E455/E469 guard stays on track: treated imp/mon-pv +2.9% vs pre-strip; E455's 12-10 read grades on imp/pv ≥ 95% of the 11-19 paired baseline (15.66), unchanged from E465. | 0 | Rio |
| 3 | 12-07 pre-read: Mediavine-side unless imp/session < 17.02 on the clean Monday comparator; if red with density intact, draft the Mediavine ticket (Tier 0, operator sends). | 0 | Rio |
| 4 | Page-split tooling: `/reports/pages` caps at 100 rows and mixes trailing-slash forms by day; any future per-page read must normalize the slash and report coverage. Recommend lifting the throwaway into `scripts/agents/` with those two guards (Tier 1, queued, not shipped here). | 1 | Rio/Ops |
| 5 | Guardrail comparator still carries holidays (E465 decision 4 stands): 11-28/29 remain in the 3-day comparator through 12-09. | 1 | Ops/Rio |

— Rio, Product & Revenue
