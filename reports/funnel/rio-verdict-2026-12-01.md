# Rio — verdict 2026-12-01 (E447): November non-ad closes at $171.50/mo — HIT the $155 floor, MISSED the $250 line (lapsed with Q37), 22.9% of the $750 line. 28 joins against 19 departures: December is a retention read before it is a join read. The Mediavine token is already renewed (exp 12-29), the 12-03 flag is stale.

Circuit breaker 🟢 GREEN, action none (`guardrail-2026-12-01.md`, judged 11-29: revenue $367.47 +26.0%, RPM $24.67 +29.4%, sessions −2.6%, 3-day +44.8%, health all ok). Auto-rollback withheld by the bound (26 in-window deploys vs 24; build-relevant 12). First agent day since 11-19 (the loop MISSED 5 of 7 mornings — Claude login, not Mediavine).

**Sources (all read 2026-12-01 ≈12:30Z, read-only).** Patreon Members API via `scripts/agents/patreon-relaunch-read.ts --since 2026-11-01` / `--since 2026-11-16`, plus a throwaway (deleted, never committed) call to `summarizePatreonMembers` with anchors 10-01 / 11-01 / 11-16 for the $3-tier split and the join-month histogram — counts only, no id, email or token read or printed. GA4 Data API property 437117335, `eventName` × `eventCount, totalUsers`, 11-01→11-30 and 10-01→10-31. Mediavine reporting MCP: `mv_metrics_summary` 11-01→11-30 and 10-01→10-31, `mv_metrics_daily` 11-27→12-01. `targets.json` → B2. `rio-verdict-2026-11-15.md` §(c) / `rio-verdict-2026-11-19.md` §(d) for the pre-committed rules. Token expiry: the `exp` claim decoded from the JWT in `scripts/mcp-mediavine/.env.local` (date printed, token never).

## (a) One line for the digest

*November non-ad closes at **$171.50/mo gross** (65 paid: 17×$1, 44×$3, 3×$5, 1×$7.50; Members API, E392 basis) vs $144 / 56 paid on 11-01 — +$27.50 (+19.1%), the first month since September that grew. 28 joins (20 at $3; Aug pace was 17) against **19 departures** (base 56 + 28 − 65; the API's cancel count is a floor of 10 until the 12-01 charge run clears). Grade by the 11-15 pre-committed rule: **HIT the $155 floor (110.6%), MISSED the $250 line (68.6%; it lapsed with Q37 on 11-05)**, 22.9% of the `targets.monthly` $750, 17.2% of the charter's $1,000 gate on 12-31. Affiliates $0 (Impact killed 11-11; the Amazon block took 342 clicks in November, earnings operator-only and still unsupplied), sponsorship $0 (no outreach approved). December B2 line: $200 drift / $165 floor, confirmed or cut on 12-03 (§d). Mediavine token: already renewed — exp 2026-12-29 12:21Z; the digest's 12-03 flag is the stale Q32 note.*

## (b) Ad side — November closed (guardrail leg, one paragraph)

| | October (31 d, finalized) | November (29 d finalized, 11-01→11-29) | Δ per day |
|---|--:|--:|--:|
| Revenue | $6,405.58 = $206.63/day | **$7,759.66 = $267.57/day** | **+29.5%** |
| Sessions | 393,668 = 12,699/day | 379,021 = 13,070/day | +2.9% |
| Session RPM | $16.27 | **$20.47** | +25.8% |
| pv/session | 1.547 | 1.862 | +20.4% |
| paid imp/session | 16.29 | 19.49 | +19.7% |
| CPM | $0.999 | $1.050 | +5.1% |
| Viewability | 55.85% | 54.46% | −1.4 pt |

11-30 is posted as $214.36 of revenue with 0 sessions (the E342 lag: Mediavine posts the money a day before the traffic), so the calendar month is ≥ $7,974.02 and the per-day table above stops at 11-29 to keep the RPM legs honest. **RPM +25.8% = imp/session +19.7% × CPM +5.1%**, and imp/session is pv/session +20.4% × imp/pv −0.6% (10.47 vs 10.53). Three quarters of the November RPM gain is *depth* — more pages per session, the #388 Launcher and the crosslink work the team shipped — and one quarter is Q4 CPM. The scoreboard's 7d legs today read the same shape (imp/session +8.0% × CPM +9.6% WoW). Total revenue (ad + non-ad) November ≈ $8,146 vs October $6,549.58 = **+24.4%**; non-ad share 2.1%; revenue per 1K sessions $20.92 ($20.47 ad + $0.45 non-ad) vs $16.64 in October. Against the operator's ramp the funnel page reads 94.1% on revenue and 73.9% on sessions — the whole gap is sessions. No ad action; nothing shipped since 11-19 touched an ad surface (the 11-26→11-30 merges are creator portal, submissions and proxy 301s).

## (c) Non-ad November — closed (E447)

| Line | 11-01 | 11-19 | 12-01 (close) | Δ month | Source |
|---|--:|--:|--:|--:|---|
| Patreon paid (Members API) | 56 | 61 | **65** (17×$1, 44×$3, 3×$5, 1×$7.50) | +9 | Members API; scoreboard `patreonApi` |
| Patreon gross /mo | $144.00 | $165.50 | **$171.50** | +$27.50 (+19.1%) | same |
| Joins since 11-01 | | 14 (8 at $3) | **28 (20 at $3 = 71%)** = 0.93/day | vs Aug 17/mo | Members API, anchor 11-01 |
| Departures since 11-01 | | 9 implied | **19 implied** (API floor 10) ≈ 29%/mo of the base | | base + joins − paid |
| Former patrons by last-charge month | | Aug 18 · Sep 11 · Oct 16 · Nov 3 | Aug 18 · Sep 11 · Oct 17 · **Nov 10 (floor)** | | Members API |
| Paying base by join month | | Nov 14 · Oct 9 · Sep 8 · Aug 8 | **Nov 27 · Oct 5 · Sep 7 · Aug 6** · Jul 3 · Jun 4 · Dec 1 · earlier 12 | 42% joined in Nov | Members API |
| Affiliates (AffiliateEarning) | $0 | $0 | **$0** (0 rows all-time) | — | DB; Impact KILL → E13 (11-11) |
| Amazon block clicks (GA4 `affiliate_click`) | | | **342 events / 320 users / 30 d = 11.4/day** (Oct 85 / 76; block live 10-27) | ≥ 5/day → stays (E392) | GA4 |
| Sponsorship | $0 | $0 | **$0** | — | no outreach approved; kit draft 09-23 (10 weeks stale) |
| **Non-ad total** | **$144.00** | **$165.50** | **$171.50** | **+$27.50** | |
| vs $155 floor | 92.9% | 106.8% | **110.6% — HIT** | | 11-15 pre-committed rule |
| vs $250 line (Q37-A) | 57.6% | 66.2% | **68.6% — MISSED** (lapsed 11-05) | | `operator-queue.md` Q37 |
| vs $750 `targets.monthly` | 19.2% | 22.1% | **22.9%** | | `targets.json` |
| vs $1,000 quarterly gate (12-31) | 14.4% | 16.6% | **17.2%** | | charter |

**Reach, GA4 11-01→11-30 vs 10-01→10-31:** `patreon_click` 737 events / **529 users** (Oct 334 / 270 → users +96%); joins per 100 clickers **5.3** (28 / 529) vs 4.7 in the 30 d to 11-15 and 3.4 before (E416) — the rate is stable, the *reach* doubled, and that is Cass's E152/#309 CTA work, not anything Rio shipped. `patreon_click_after_wait` 207 / 171. `member_skip_countdown` 127 events / **5 users** (Oct 27 / 3) — the perk is a feature for a handful, not a conversion story (E416 stands). `sign_up` 295 / 292, `newsletter_signup` 196 / 179.

**B2 pre-committed window 11-16→11-30 (E416 / E437 rules), read 12-01:** joins 19 (**14 at $3** ≥ 4 ✓), paid 65 ≥ 60 ✓ → the drift line is kept and November grades HIT-floor / MISSED-line with no judgment call. Churn clause ("cancels > 8 reopens the churn read"): the API count is 7 (does not fire); the implied figure is 12 (58 on 11-15 + 19 − 65; fires). Both are printed; the 12-03 read settles it, because on 12-01 Patreon's charge run is mid-flight and declined cards sit in neither `active_patron` nor `former_patron` until it clears.

**What November says about the mechanism.** The paying base is young: 27 of 65 (41.5%) joined in November, 46 of 65 (71%) since 08-01, and the October cohort went 9 → 5 between 11-19 and 12-01. Gross joins ran at 1.6× the August pace while departures ran at ~1.2× (19 vs 16). Net +9 on 28 joins means **two thirds of the acquisition is leaking out within ~60 days**. Halving departures would have doubled November's net add at zero acquisition cost. That is the December lever to *read*, and the only one with a plausible $50+/mo swing inside the numbers we have.

**Amazon block (E392 clause).** The 11-11 rule said "$0 earnings on ≥ 300 clicks → T2 removal". November has 342 clicks and the earnings are **unknown, not $0** — the Associates number has been asked for on 10-31 and 11-11 with no reply. Unknown never writes (CLAUDE.md): no removal is proposed. Third ask, in Operator-only actions: the 10-27→11-30 earnings for tag `musthavemod04-20`, or read access. Until then the block is graded on clicks (KEEP ≥ 5/day) and the earnings leg stays NOT MEASURABLE.

## (d) Decision — E447, December B2

1. **November B2 grade: HIT the $155 floor ($171.50, 110.6%), MISSED the $250 line (68.6%).** Applied, not judged: the 11-05 killIf lapsed the line; the 11-15 rule set the floor-and-paid test; both numbers clear it (paid 65 ≥ 60).
2. **December B2 line: $200/mo gross on the Members API basis, $165 floor** (E437 §d.2 confirmed). Slope check: the full-month slope ($0.92/day) lands at ≈ $199 on 12-31; the 11-19→12-01 slope ($0.50/day, churn catching up) lands at ≈ $186. $200 needs November's join pace *and* departures no worse than 19. **Confirm or cut on 12-03:** paid ≥ 58 after the charge run → $200 stands; paid < 58 → the line is the $165 floor and December is graded on the floor only.
3. **December levers, all inside the Tier 0/1 fence (Q4 pricing/tiers stays CLOSED — not re-pitched):**
   - **12-03 churn read (T0 paper):** split the 19 departures into declined-card vs voluntary cancel once the charge run clears, by cohort (Oct 9 → 5 is the first place to look). This is the number every other December decision keys on.
   - **Sponsorship kit refresh (T0 draft, 12-03):** `drafts/sponsorship-media-kit` rewritten to November's numbers (≥ $7,974 revenue, 379K sessions, RPM $20.47, 529 Patreon clickers, GSC clicks +33%) with a $300/mo "presented by" price on the New This Week page / newsletter. Sending is Tier 2 (one operator email); the kit's job is to make that email a paste. Promised 11-21, never done because the loop was down — it is the first thing I ship when the next run lands.
   - **Reach (Cass's lever, my number):** joins track `patreon_click` users at 5.3/100. Holding ≥ 500 clickers/month holds ~26 joins; the B2 bet names it so the CTA reach is not traded away for a capture surface.
   - **Conditional T2 re-pitch, only on evidence:** if the 12-03 read shows ≥ 10 of the 19 were voluntary cancels, that is the new evidence the 7-day rule demands for a *retention* members-only Patreon post (Q36 shape, writer's voice, Tier 2) — pitched as "keep the 27 November joiners", with the cohort numbers attached, not as acquisition. If departures are mostly declined cards, there is nothing to post about and the pitch is not made.
   - **Not pulled:** no new affiliate placement (E13/E55 stand), no ad layout, no `functions.php`, no membership widening (5 users/month), no price.
4. **The quarterly gate (12-31, $1,000/mo) is not reachable:** from $171.50 it needs +276 $3-patrons on a base that nets +9/month, or ~3 sponsors at $300 with zero outreach approved. The board-level sentence from 11-19 stands unchanged; December's $200 is the honest line.
5. **Mediavine reporting token — nothing to do until ~12-22.** The JWT in `scripts/mcp-mediavine/.env.local` (main checkout and this worktree's copy) decodes to `exp` **2026-12-29 12:21:48Z** (672 h left at read time); `server.ts --selftest` returned OK at 12:3xZ today; `revenue-guardrail.ts` and `funnel-scoreboard.ts` both load the same file via `mcp-mediavine/config.js`, so the breaker is covered too. The "expires 12-03 00:47Z" flag in today's digest is the Q32 closed-note in `operator-queue.md` quoted verbatim, not a live decode — the operator re-pasted a fresh token on or about 11-29 and nobody re-read the file. The scoreboard already imports `tokenDaysRemaining`; printing it as a line (Ops request, SD-11) would have retired the flag by itself.

## (e) What I did not do, and what Quinn needs to apply

No ad layout, no `functions.php`, no pricing, no Patreon post, no env var, no code. Paper trail only — no change to the site. `.claude/` edits are not permitted from the Rio worktree (Edit *and* Write denied today, as on 11-19), so the E447 row, the four 11-19 rows that still have not reached `main` (E437 / E424 / E416 / E392 — `experiments.md` on `main` carries none of them), the two playbook entries (11-19 and 12-01) with the rotation that keeps `rio.md` under its 10,000-byte cap, and the Q32 note correction are in **`reports/funnel/rio-pending-2026-12-01.md`**, verbatim, for Quinn / the Clerk to apply. The 11-19 pending file was never applied; this one supersedes it.

— Rio, Product & Revenue
