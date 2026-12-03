# Revenue guardrail — 2026-12-03 (last finalized day 2026-12-01)

🟡 **YELLOW** → action: **watch**

vercel coverage: COMPLETE (100 rows over 5 pages, oldest 2026-11-26T15:55Z ≤ window start 2026-11-28T05:00Z) · deploy in window: yes

rollback bound: in-window production deploys 46 (≤24 to auto-rollback) · target 15.6 h before window start (≤48 h) → withheld: in-window deploys 46 exceed rollback bound 24

rollback bound split (E427, informational — the bound reads all 46): build-relevant 17 ≤ 24 · paper-only 29

- Revenue $209.59 on 2026-12-01 is -12.0% vs same weekday avg; 3-day 5.5%

| | 2026-12-01 | expected (same weekday, 4-wk avg) | Δ |
|---|---|---|---|
| revenue | $209.59 | $238.11 | -12.0% |
| session RPM | 18.20 | 20.02 | -9.1% |
| sessions | 11,510 | 11,854 | -2.9% |
| sessions, GA4 raw | 11,281 | 11,884 | -5.1% |
| **sessions ex Singapore (direct)** (E216, GA4) | 10,985 | 11,514 | -4.6% |
| **ex-segment RPM** (E271; MV revenue ÷ GA4 ex-segment sessions) | 19.08 | 20.68 | -7.7% → rate |
| 3-day revenue | $791.42 | $750.38 | 5.5% |
| 3-day RPM | 21.04 | 18.95 | 11.0% |

sessions ex Singapore (direct) (E216, GA4): raw 11,281 vs 11,884 (-5.1%) → ex-segment 10,985 vs 11,514 (-4.6%) · segment 296 = 2.62% of the day (controls 3.11%, 4 same weekdays)

ex-segment RPM (E216; Mediavine revenue ÷ GA4 sessions ex Singapore (direct)): $19.08 vs $20.68 (-7.7%) · mix alone predicts raw RPM +0.5% → rate (mix band ±1%)

Mediavine health: all ok

## Production changes since 2026-11-28 (72h before the judged day)

- vercel 2026-12-03T11:56 `7583128` READY funnel(ledger): check: morning-check [after judged day — judged tomorrow] — https://mhm-finds-dw5l-ra5m256hp-ericputnams-projects.vercel.app
- vercel 2026-12-03T03:57 `c01d8db` READY chore: compound learnings from 2026-12-02 [after judged day — judged tomorrow] — https://mhm-finds-dw5l-ho296vzqw-ericputnams-projects.vercel.app
- vercel 2026-12-03T00:25 `057c749` READY funnel(ledger): after-merge: operator session / PR #606 [after judged day — judged tomorrow] — https://mhm-finds-dw5l-opi0rf3bt-ericputnams-projects.vercel.app
- vercel 2026-12-03T00:21 `2b85c9a` READY feat(creators): restore a revoked creator claim (#606) [after judged day — judged tomorrow] — https://mhm-finds-dw5l-619xw30to-ericputnams-projects.vercel.app
- vercel 2026-12-03T00:17 `8463a4b` READY funnel(ledger): after-merge: manual: PR #605 Haiku categorizer for scraped mods [after judged day — judged tomorrow] — https://mhm-finds-dw5l-kdb51176m-ericputnams-projects.vercel.app
- vercel 2026-12-03T00:13 `65bf4d8` READY feat(scraper): type new scraped mods with Claude Haiku across all games (#605) [after judged day — judged tomorrow] — https://mhm-finds-dw5l-iwssityfy-ericputnams-projects.vercel.app
- vercel 2026-12-02T12:00 `8e272ea` READY funnel(ledger): check: morning-check [after judged day — judged tomorrow] — https://mhm-finds-dw5l-b71d6l2tk-ericputnams-projects.vercel.app
- vercel 2026-12-02T11:45 `8c01b63` READY funnel(ledger): flush: after-merge: operator / PR #536 [after judged day — judged tomorrow] — https://mhm-finds-dw5l-dxfe56nme-ericputnams-projects.vercel.app
- vercel 2026-12-02T04:06 `eb55be1` READY chore: compound learnings from 2026-12-01 — https://mhm-finds-dw5l-cjbcufwhk-ericputnams-projects.vercel.app
- vercel 2026-12-02T02:41 `7265826` READY funnel(ledger): after-merge: operator session / PR #604 — https://mhm-finds-dw5l-oaja0d40g-ericputnams-projects.vercel.app
- vercel 2026-12-02T02:37 `4798d88` READY fix(creators): deleted mods drop off the creator dashboard (#604) — https://mhm-finds-dw5l-hk2dcm2qe-ericputnams-projects.vercel.app
- vercel 2026-12-02T01:40 `3bb28c3` READY fix(search): searches rank by best match; /go install steps follow the game; admin mods st — https://mhm-finds-dw5l-pq9zmsz2l-ericputnams-projects.vercel.app
- vercel 2026-12-02T01:40 `b4665f2` READY funnel(ledger): after-merge: manual — https://mhm-finds-dw5l-brzqe7ukm-ericputnams-projects.vercel.app
- vercel 2026-12-02T01:34 `7cf0846` READY feat(creators): host thumbnails and images for creator-hosted mods (#603) — https://mhm-finds-dw5l-5e0om8v9k-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:38 `e0ce464` READY funnel(ledger): after-merge: Quinn: PR #602 funnel: daily run 2026-12-01 (Tier 0 docs) — https://mhm-finds-dw5l-1o9aosejz-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:34 `f421507` READY funnel: daily run 2026-12-01 (#602) — https://mhm-finds-dw5l-k0tm8rodn-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:30 `57aee93` READY funnel(ledger): after-merge: Pip: PR #601 funnel(pip): E442 in-season guides row on the ho — https://mhm-finds-dw5l-ibifxe28x-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:27 `1c55432` READY funnel(pip): E442 in-season guides row on the homepage and /games/sims-4/ (#601) — https://mhm-finds-dw5l-jdttd82om-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:26 `f14f120` READY funnel(ledger): after-merge: Pip: PR #599 funnel(pip): E441 December seasonal pack — seaso — https://mhm-finds-dw5l-gp1g8bla7-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:22 `6138a0a` READY funnel(pip): E441 December seasonal pack — in-season strip on every collection page, New Y — https://mhm-finds-dw5l-gmqcrep3j-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:22 `832f451` READY funnel(ledger): Sage: IndexNow after PR #600 — https://mhm-finds-dw5l-609109e5o-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:21 `6c25d14` READY funnel(ledger): after-merge: Sage: PR #600 E443 seasonal + E444 cohort-2 guide title overr — https://mhm-finds-dw5l-pp2y7cprb-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:18 `e67da06` READY feat(seo): E443 seasonal + E444 cohort-2 guide title overrides; E412 read → block removed; — https://mhm-finds-dw5l-cc40bi3x9-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:17 `1acce3b` READY funnel(ledger): after-merge: Nova: PR #596 funnel(nova): demand-gated creator pages for 3– — https://mhm-finds-dw5l-eqyecx1fy-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:14 `8b50c9a` READY funnel(nova): demand-gated creator pages for 3–4-mod creators (E445) (#596) — https://mhm-finds-dw5l-qhmvl7aid-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:13 `bcdfe88` READY funnel(ledger): after-merge: Rowan: PR #597 winter-cc title-only hub (E448) — https://mhm-finds-dw5l-43aci5ee2-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:10 `5670b17` READY feat(collections): /games/sims-4/winter-cc/ on a title-only winter theme (E448) (#597) — https://mhm-finds-dw5l-2fvquyci2-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:07 `d5ef2a1` READY funnel(ledger): after-merge: Rio: PR #598 E447 November non-ad close + December B2 line (p — https://mhm-finds-dw5l-47v0gkb9o-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:06 `b59e643` READY funnel(rio): E447 November non-ad close + December B2 line (paper) (#598) — https://mhm-finds-dw5l-62i1k7eh8-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:05 `a0fa102` READY funnel(ledger): after-merge: Cass: PR #595 E446 sign-up opt-in arm b to 100% (E334 KEEP) — https://mhm-finds-dw5l-efs1v0iux-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:01 `3c1a252` READY funnel(cass): E446 sign-up opt-in arm b to 100% (E334 KEEP) (#595) — https://mhm-finds-dw5l-rnzfkem2x-ericputnams-projects.vercel.app
- vercel 2026-12-01T12:01 `9a1a9ff` READY funnel(ledger): after-merge: Ops: PR #594 funnel(ops): history.json refetches its own gaps — https://mhm-finds-dw5l-e4sy383e1-ericputnams-projects.vercel.app
- vercel 2026-12-01T11:58 `b7763fa` READY funnel(ledger): Rowan: E448 winter theme title-only retag apply — https://mhm-finds-dw5l-h3f0zp6ov-ericputnams-projects.vercel.app
- vercel 2026-12-01T11:57 `fa77153` READY funnel(ops): history.json refetches its own gaps (E449) (#594) — https://mhm-finds-dw5l-5xmsxr6mo-ericputnams-projects.vercel.app
- vercel 2026-12-01T11:49 `16255e1` READY funnel(ledger): check: morning-check — https://mhm-finds-dw5l-dmuxacb74-ericputnams-projects.vercel.app
- vercel 2026-12-01T04:18 `03ef267` READY chore: compound learnings from 2026-11-30 — https://mhm-finds-dw5l-evqk8ehj5-ericputnams-projects.vercel.app
- vercel 2026-12-01T00:54 `5544bf7` READY funnel(ledger): after-merge: operator session / PR #593 — https://mhm-finds-dw5l-jig2xb166-ericputnams-projects.vercel.app
- vercel 2026-12-01T00:50 `5cbad6d` READY feat(creators): restyle the creator portal to the site's launcher look (#593) — https://mhm-finds-dw5l-8f5ols8ie-ericputnams-projects.vercel.app
- vercel 2026-11-30T12:34 `953ac5f` READY funnel(ledger): check: morning-check — https://mhm-finds-dw5l-21xb3mzy9-ericputnams-projects.vercel.app
- vercel 2026-11-30T05:01 `93288c2` READY chore: compound learnings from 2026-11-29 — https://mhm-finds-dw5l-ijy8ec1r5-ericputnams-projects.vercel.app
- vercel 2026-11-30T03:11 `65167e1` READY funnel(ledger): after-merge: operator session / PR #592 — https://mhm-finds-dw5l-6yj2uugi5-ericputnams-projects.vercel.app
- vercel 2026-11-30T03:07 `44239be` READY fix(proxy): 301 two dead blog addresses that still get visits (#592) — https://mhm-finds-dw5l-chn17a0jg-ericputnams-projects.vercel.app
- vercel 2026-11-30T02:20 `07b67af` READY funnel(ledger): after-merge: operator session / PR #591 — https://mhm-finds-dw5l-ay4ggn8jk-ericputnams-projects.vercel.app
- vercel 2026-11-30T02:16 `e896853` READY feat(creators): report a creator page, and revoke a wrong claim (#591) — https://mhm-finds-dw5l-8a3nr0xr2-ericputnams-projects.vercel.app
- vercel 2026-11-30T02:10 `2132096` READY funnel(ledger): after-merge: operator session / PR #590 — https://mhm-finds-dw5l-69s842sa7-ericputnams-projects.vercel.app
- vercel 2026-11-30T02:07 `21b7b37` READY fix(proxy): 301 renamed WordPress posts instead of serving a duplicate (#590) — https://mhm-finds-dw5l-qoo3rjgmf-ericputnams-projects.vercel.app
- vercel 2026-11-29T13:45 `f843165` READY funnel(ledger): after-merge: operator session / PR #589 — https://mhm-finds-dw5l-k30ckegaj-ericputnams-projects.vercel.app
- vercel 2026-11-29T13:04 `7b6af4d` READY feat(creators): prove identity before a creator page gets the Verified badge (#589) — https://mhm-finds-dw5l-jr6f0ipt5-ericputnams-projects.vercel.app
- vercel 2026-11-29T12:45 `46b7de2` READY funnel(ledger): after-merge: operator session / PR #588 — https://mhm-finds-dw5l-2rdpydj0y-ericputnams-projects.vercel.app
- vercel 2026-11-29T12:42 `fdedd3e` READY fix(submissions): reject works with a blank or short reason; pages show failures (#588) — https://mhm-finds-dw5l-cppsaet87-ericputnams-projects.vercel.app
- vercel 2026-11-29T12:12 `1bd9b22` READY funnel(ledger): degraded digest 2026-11-29 landed by runner (Quinn did not run — MISSED re — https://mhm-finds-dw5l-k9z26806a-ericputnams-projects.vercel.app
- vercel 2026-11-29T12:12 `aa68f99` READY funnel(ledger): MISSED 2026-11-29 preflight=AUTH — https://mhm-finds-dw5l-l36lkh0m1-ericputnams-projects.vercel.app
- vercel 2026-11-29T12:11 `97a9c50` READY funnel(ledger): check: morning-check — https://mhm-finds-dw5l-7p5zbmcz9-ericputnams-projects.vercel.app
- vercel 2026-11-28T12:37 `0db7d51` READY funnel(ledger): check: morning-check — https://mhm-finds-dw5l-pyksj5eo5-ericputnams-projects.vercel.app
- commit 2026-12-02T22:57 `c01d8dbb` chore: compound learnings from 2026-12-02
- commit 2026-12-02T19:25 `057c749e` funnel(ledger): after-merge: operator session / PR #606
- commit 2026-12-02T19:21 `2b85c9a6` feat(creators): restore a revoked creator claim (#606)
- commit 2026-12-02T19:17 `8463a4b6` funnel(ledger): after-merge: manual: PR #605 Haiku categorizer for scraped mods
- commit 2026-12-02T19:13 `65bf4d81` feat(scraper): type new scraped mods with Claude Haiku across all games (#605)
- commit 2026-12-02T07:00 `8e272ea9` funnel(ledger): check: morning-check
- commit 2026-12-02T06:45 `8c01b631` funnel(ledger): flush: after-merge: operator / PR #536
- commit 2026-12-01T23:06 `eb55be18` chore: compound learnings from 2026-12-01
- commit 2026-12-01T21:41 `72658266` funnel(ledger): after-merge: operator session / PR #604
- commit 2026-12-01T21:37 `4798d882` fix(creators): deleted mods drop off the creator dashboard (#604)
- commit 2026-12-01T20:40 `3bb28c31` fix(search): searches rank by best match; /go install steps follow the game; admin mods st
- commit 2026-12-01T20:40 `b4665f2a` funnel(ledger): after-merge: manual
- commit 2026-12-01T20:34 `7cf0846a` feat(creators): host thumbnails and images for creator-hosted mods (#603)
- commit 2026-12-01T07:38 `e0ce464a` funnel(ledger): after-merge: Quinn: PR #602 funnel: daily run 2026-12-01 (Tier 0 docs)
- commit 2026-12-01T07:34 `f4215071` funnel: daily run 2026-12-01 (#602)
- commit 2026-12-01T07:30 `57aee932` funnel(ledger): after-merge: Pip: PR #601 funnel(pip): E442 in-season guides row on the ho
- commit 2026-12-01T07:27 `1c554328` funnel(pip): E442 in-season guides row on the homepage and /games/sims-4/ (#601)
- commit 2026-12-01T07:26 `f14f1208` funnel(ledger): after-merge: Pip: PR #599 funnel(pip): E441 December seasonal pack — seaso
- commit 2026-12-01T07:22 `6138a0a7` funnel(pip): E441 December seasonal pack — in-season strip on every collection page, New Y
- commit 2026-12-01T07:22 `832f4513` funnel(ledger): Sage: IndexNow after PR #600
- commit 2026-12-01T07:21 `6c25d140` funnel(ledger): after-merge: Sage: PR #600 E443 seasonal + E444 cohort-2 guide title overr
- commit 2026-12-01T07:18 `e67da064` feat(seo): E443 seasonal + E444 cohort-2 guide title overrides; E412 read → block removed;
- commit 2026-12-01T07:17 `1acce3bd` funnel(ledger): after-merge: Nova: PR #596 funnel(nova): demand-gated creator pages for 3–
- commit 2026-12-01T07:14 `8b50c9ab` funnel(nova): demand-gated creator pages for 3–4-mod creators (E445) (#596)
- commit 2026-12-01T07:13 `bcdfe88b` funnel(ledger): after-merge: Rowan: PR #597 winter-cc title-only hub (E448)
- commit 2026-12-01T07:10 `5670b17a` feat(collections): /games/sims-4/winter-cc/ on a title-only winter theme (E448) (#597)
- commit 2026-12-01T07:07 `d5ef2a14` funnel(ledger): after-merge: Rio: PR #598 E447 November non-ad close + December B2 line (p
- commit 2026-12-01T07:06 `b59e643d` funnel(rio): E447 November non-ad close + December B2 line (paper) (#598)
- commit 2026-12-01T07:05 `a0fa1029` funnel(ledger): after-merge: Cass: PR #595 E446 sign-up opt-in arm b to 100% (E334 KEEP)
- commit 2026-12-01T07:01 `3c1a252c` funnel(cass): E446 sign-up opt-in arm b to 100% (E334 KEEP) (#595)
- commit 2026-12-01T07:01 `9a1a9ff6` funnel(ledger): after-merge: Ops: PR #594 funnel(ops): history.json refetches its own gaps
- commit 2026-12-01T06:58 `b7763fa3` funnel(ledger): Rowan: E448 winter theme title-only retag apply
- commit 2026-12-01T06:57 `fa77153d` funnel(ops): history.json refetches its own gaps (E449) (#594)
- commit 2026-12-01T06:49 `16255e10` funnel(ledger): check: morning-check
- commit 2026-11-30T23:18 `03ef2677` chore: compound learnings from 2026-11-30
- commit 2026-11-30T19:54 `5544bf7f` funnel(ledger): after-merge: operator session / PR #593
- commit 2026-11-30T19:50 `5cbad6d1` feat(creators): restyle the creator portal to the site's launcher look (#593)
- commit 2026-11-30T07:34 `953ac5f6` funnel(ledger): check: morning-check
- commit 2026-11-30T00:00 `93288c28` chore: compound learnings from 2026-11-29
- commit 2026-11-29T22:11 `65167e16` funnel(ledger): after-merge: operator session / PR #592
- commit 2026-11-29T22:07 `44239be8` fix(proxy): 301 two dead blog addresses that still get visits (#592)
- commit 2026-11-29T21:20 `07b67afe` funnel(ledger): after-merge: operator session / PR #591
- commit 2026-11-29T21:16 `e896853c` feat(creators): report a creator page, and revoke a wrong claim (#591)
- commit 2026-11-29T21:10 `2132096c` funnel(ledger): after-merge: operator session / PR #590
- commit 2026-11-29T21:07 `21b7b37e` fix(proxy): 301 renamed WordPress posts instead of serving a duplicate (#590)
- commit 2026-11-29T08:45 `f8431655` funnel(ledger): after-merge: operator session / PR #589
- commit 2026-11-29T08:04 `7b6af4dc` feat(creators): prove identity before a creator page gets the Verified badge (#589)
- commit 2026-11-29T07:45 `46b7de20` funnel(ledger): after-merge: operator session / PR #588
- commit 2026-11-29T07:42 `fdedd3e3` fix(submissions): reject works with a blank or short reason; pages show failures (#588)
- commit 2026-11-29T07:12 `1bd9b22b` funnel(ledger): degraded digest 2026-11-29 landed by runner (Quinn did not run — MISSED re
- commit 2026-11-29T07:11 `aa68f99e` funnel(ledger): MISSED 2026-11-29 preflight=AUTH
- commit 2026-11-29T07:11 `97a9c50b` funnel(ledger): check: morning-check
- commit 2026-11-28T07:37 `0db7d519` funnel(ledger): check: morning-check

## Rules

- red-rpm + a Vercel deploy in the window + at most 24 in-window production deploys + a READY target no more than 48 h before the window start → the runner rolls production back to that target, re-runs the smoke test, then Quinn investigates. Rolling back one harmless deploy is cheap; a day of broken ads is not.
- red-rpm with a deploy in the window but OUTSIDE the bound (E169-b: more than a day's worth of deploys, or a target more than 48 h back) → no automatic rollback; the headline names the bound and the "rollback withheld" reason gives the candidate target. Rio reads the Mediavine side first (10-01 and 10-02 were both Mediavine-side at the quarter boundary); a manual rollback is Tier 1.
- red-rpm with the window's deploys UNKNOWN (vercel coverage TRUNCATED) → no rollback; Quinn pages `vercel ls --next <ms>` by hand before anything else — never read it as "no deploy".
- red-rpm with no deploy in the window (coverage COMPLETE) → run `check-blog-sidebar.sh`; if it fails, re-push functions.php from git (`push-blog-functions-prod.sh --yes`); otherwise Rio opens a Mediavine ticket and the digest leads with it.
- red-traffic → Pip/Sage incident (Pinterest/Google), no rollback.
- yellow → no Tier 1 merges today; Tier 0 continues.
