# Revenue guardrail — 2026-12-05 (last finalized day 2026-12-03)

🟡 **YELLOW** → action: **watch**

vercel coverage: COMPLETE (100 rows over 5 pages, oldest 2026-11-30T02:16Z ≤ window start 2026-11-30T05:00Z) · deploy in window: yes

rollback bound: in-window production deploys 62 (≤24 to auto-rollback) · target 1.8 h before window start (≤48 h) → withheld: in-window deploys 62 exceed rollback bound 24

rollback bound split (E427, informational — the bound reads all 62): build-relevant 22 ≤ 24 · paper-only 40

- Revenue $196.82 on 2026-12-03 is -14.4% vs same weekday avg; 3-day -13.4%

| | 2026-12-03 | expected (same weekday, 4-wk avg) | Δ |
|---|---|---|---|
| revenue | $196.82 | $229.97 | -14.4% |
| session RPM | 17.62 | 19.63 | -10.3% |
| sessions | 11,166 | 11,660 | -4.2% |
| sessions, GA4 raw | 11,490 | 11,609 | -1.0% |
| **sessions ex Singapore (direct)** (E216, GA4) | 11,012 | 11,102 | -0.8% |
| **ex-segment RPM** (E271; MV revenue ÷ GA4 ex-segment sessions) | 17.87 | 20.71 | -13.7% → rate |
| 3-day revenue | $604.28 | $697.70 | -13.4% |
| 3-day RPM | 17.74 | 19.54 | -9.2% |

sessions ex Singapore (direct) (E216, GA4): raw 11,490 vs 11,609 (-1.0%) → ex-segment 11,012 vs 11,102 (-0.8%) · segment 478 = 4.16% of the day (controls 4.37%, 4 same weekdays)

ex-segment RPM (E216; Mediavine revenue ÷ GA4 sessions ex Singapore (direct)): $17.87 vs $20.71 (-13.7%) · mix alone predicts raw RPM +0.2% → rate (mix band ±1%)

Mediavine health: all ok

## Production changes since 2026-11-30 (72h before the judged day)

- vercel 2026-12-05T12:08 `d8d94a5` BUILDING funnel(ledger): check: morning-check [after judged day — judged tomorrow] — https://mhm-finds-dw5l-bh5i5lq8u-ericputnams-projects.vercel.app
- vercel 2026-12-04T12:05 `3ff8ec4` READY funnel(ledger): check: morning-check [after judged day — judged tomorrow] — https://mhm-finds-dw5l-moeedytpn-ericputnams-projects.vercel.app
- vercel 2026-12-04T03:55 `3fec641` READY chore: compound learnings from 2026-12-03 — https://mhm-finds-dw5l-l6p9kpsuh-ericputnams-projects.vercel.app
- vercel 2026-12-03T15:46 `d3ddb9d` READY funnel(ledger): after-merge: Quinn: PR #617 funnel: daily run 2026-12-03 (Tier 0 docs) — https://mhm-finds-dw5l-da979y2t3-ericputnams-projects.vercel.app
- vercel 2026-12-03T15:24 `cec361c` READY funnel: daily run 2026-12-03 (Tier 0) (#617) — https://mhm-finds-dw5l-oa1clvons-ericputnams-projects.vercel.app
- vercel 2026-12-03T14:19 `f6defbc` READY funnel(ledger): Sage: E458 IndexNow apply row (6 URLs) — https://mhm-finds-dw5l-2nvjn1xe2-ericputnams-projects.vercel.app
- vercel 2026-12-03T14:18 `39a0a5b` READY funnel(ledger): after-merge: Sage: PR #616 E458 hub links for the two host-split guides — https://mhm-finds-dw5l-oaxgdc5bo-ericputnams-projects.vercel.app
- vercel 2026-12-03T13:58 `8db601a` READY funnel(sage): E458 hub links for the two host-split guides (Tier 0) (#616) — https://mhm-finds-dw5l-6k42xmd5w-ericputnams-projects.vercel.app
- vercel 2026-12-03T13:45 `655ea4c` READY funnel(ledger): after-merge: Sage: PR #615 E457 head-term mod titles A/B by mod id + lastm — https://mhm-finds-dw5l-pipusxwh8-ericputnams-projects.vercel.app
- vercel 2026-12-03T13:38 `c6de7f9` READY funnel(ledger): after-merge: Rowan: PR #614 /games/sims-4/pajamas-cc/ on a new title-only  — https://mhm-finds-dw5l-b3ml14jq9-ericputnams-projects.vercel.app
- vercel 2026-12-03T13:21 `16040c7` READY funnel(sage): E457 head-term mod titles A/B by mod id + lastmod guard bumps (Tier 0) (#615 — https://mhm-finds-dw5l-91kyc2k6d-ericputnams-projects.vercel.app
- vercel 2026-12-03T13:20 `e580547` READY funnel(ledger): after-merge: Pip: PR #613 E455 in-season Christmas/winter link strip on th — https://mhm-finds-dw5l-frg0azxlw-ericputnams-projects.vercel.app
- vercel 2026-12-03T13:16 `a6f7011` READY feat(collections): /games/sims-4/pajamas-cc/ on a new title-only pajamas theme (E459) (#61 — https://mhm-finds-dw5l-lwjz25fwo-ericputnams-projects.vercel.app
- vercel 2026-12-03T13:07 `bee9246` READY funnel(ledger): after-merge: Rio: PR #612 E462 yellow diagnosis 12-01 + E447 churn read (T — https://mhm-finds-dw5l-eru7qz64c-ericputnams-projects.vercel.app
- vercel 2026-12-03T13:07 `8f99d0b` READY feat(seo): E455 in-season Christmas/winter link strip on the 66 top Sims 4 guides (proxy)  — https://mhm-finds-dw5l-l0tgkbqux-ericputnams-projects.vercel.app
- vercel 2026-12-03T13:04 `e6c9408` READY funnel(ledger): after-merge: Nova: PR #611 E460 Patreon authors at ingest — https://mhm-finds-dw5l-plrgusvd1-ericputnams-projects.vercel.app
- vercel 2026-12-03T13:03 `f9b2c1a` READY funnel(ledger): Rowan: E459 pajamas theme title-only tag apply — https://mhm-finds-dw5l-c1ugrx7vs-ericputnams-projects.vercel.app
- vercel 2026-12-03T13:03 `8f7908e` READY funnel(rio): E462 yellow diagnosis 12-01 + E447 churn read (Tier 0 paper) (#612) — https://mhm-finds-dw5l-7jvmdamrg-ericputnams-projects.vercel.app
- vercel 2026-12-03T12:58 `10a6abc` READY funnel(nova): E460 Patreon authors at ingest + 79-row backfill of the post-E370 leak (Tier — https://mhm-finds-dw5l-ii0ojec81-ericputnams-projects.vercel.app
- vercel 2026-12-03T12:47 `886442e` READY funnel(ledger): Nova: E460 Patreon author apply (79 rows) — https://mhm-finds-dw5l-ol7uqryws-ericputnams-projects.vercel.app
- vercel 2026-12-03T12:47 `af03ff2` READY funnel(ledger): after-merge: Cass: PR #609 E461 homepage capture strip copy split — https://mhm-finds-dw5l-hhzdixxrz-ericputnams-projects.vercel.app
- vercel 2026-12-03T12:43 `096b9e5` READY funnel(cass): E461 homepage capture strip copy split a/b (Tier 0) (#609) — https://mhm-finds-dw5l-mnxxnf33b-ericputnams-projects.vercel.app
- vercel 2026-12-03T12:43 `c68d3e0` READY funnel(ledger): after-merge: Ops: PR #608 smoke probe target must exist (E463) — https://mhm-finds-dw5l-ge1eguwsm-ericputnams-projects.vercel.app
- vercel 2026-12-03T12:33 `5edd391` READY fix(smoke): a 404 on a sitemap-chosen mod is a verdict only if the mod still exists (E463) — https://mhm-finds-dw5l-6wars4128-ericputnams-projects.vercel.app
- vercel 2026-12-03T11:56 `7583128` READY funnel(ledger): check: morning-check — https://mhm-finds-dw5l-ra5m256hp-ericputnams-projects.vercel.app
- vercel 2026-12-03T03:57 `c01d8db` READY chore: compound learnings from 2026-12-02 — https://mhm-finds-dw5l-ho296vzqw-ericputnams-projects.vercel.app
- vercel 2026-12-03T00:25 `057c749` READY funnel(ledger): after-merge: operator session / PR #606 — https://mhm-finds-dw5l-opi0rf3bt-ericputnams-projects.vercel.app
- vercel 2026-12-03T00:21 `2b85c9a` READY feat(creators): restore a revoked creator claim (#606) — https://mhm-finds-dw5l-619xw30to-ericputnams-projects.vercel.app
- vercel 2026-12-03T00:17 `8463a4b` READY funnel(ledger): after-merge: manual: PR #605 Haiku categorizer for scraped mods — https://mhm-finds-dw5l-kdb51176m-ericputnams-projects.vercel.app
- vercel 2026-12-03T00:13 `65bf4d8` READY feat(scraper): type new scraped mods with Claude Haiku across all games (#605) — https://mhm-finds-dw5l-iwssityfy-ericputnams-projects.vercel.app
- vercel 2026-12-02T12:00 `8e272ea` READY funnel(ledger): check: morning-check — https://mhm-finds-dw5l-b71d6l2tk-ericputnams-projects.vercel.app
- vercel 2026-12-02T11:45 `8c01b63` READY funnel(ledger): flush: after-merge: operator / PR #536 — https://mhm-finds-dw5l-dxfe56nme-ericputnams-projects.vercel.app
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
- commit 2026-12-04T07:05 `3ff8ec4d` funnel(ledger): check: morning-check
- commit 2026-12-03T22:55 `3fec6410` chore: compound learnings from 2026-12-03
- commit 2026-12-03T10:46 `d3ddb9d0` funnel(ledger): after-merge: Quinn: PR #617 funnel: daily run 2026-12-03 (Tier 0 docs)
- commit 2026-12-03T10:24 `cec361cb` funnel: daily run 2026-12-03 (Tier 0) (#617)
- commit 2026-12-03T09:19 `f6defbc0` funnel(ledger): Sage: E458 IndexNow apply row (6 URLs)
- commit 2026-12-03T09:18 `39a0a5b9` funnel(ledger): after-merge: Sage: PR #616 E458 hub links for the two host-split guides
- commit 2026-12-03T08:58 `8db601a3` funnel(sage): E458 hub links for the two host-split guides (Tier 0) (#616)
- commit 2026-12-03T08:45 `655ea4ca` funnel(ledger): after-merge: Sage: PR #615 E457 head-term mod titles A/B by mod id + lastm
- commit 2026-12-03T08:38 `c6de7f9a` funnel(ledger): after-merge: Rowan: PR #614 /games/sims-4/pajamas-cc/ on a new title-only 
- commit 2026-12-03T08:21 `16040c77` funnel(sage): E457 head-term mod titles A/B by mod id + lastmod guard bumps (Tier 0) (#615
- commit 2026-12-03T08:20 `e5805474` funnel(ledger): after-merge: Pip: PR #613 E455 in-season Christmas/winter link strip on th
- commit 2026-12-03T08:16 `a6f7011d` feat(collections): /games/sims-4/pajamas-cc/ on a new title-only pajamas theme (E459) (#61
- commit 2026-12-03T08:07 `bee92469` funnel(ledger): after-merge: Rio: PR #612 E462 yellow diagnosis 12-01 + E447 churn read (T
- commit 2026-12-03T08:07 `8f99d0b7` feat(seo): E455 in-season Christmas/winter link strip on the 66 top Sims 4 guides (proxy) 
- commit 2026-12-03T08:04 `e6c94081` funnel(ledger): after-merge: Nova: PR #611 E460 Patreon authors at ingest
- commit 2026-12-03T08:03 `f9b2c1ab` funnel(ledger): Rowan: E459 pajamas theme title-only tag apply
- commit 2026-12-03T08:03 `8f7908ec` funnel(rio): E462 yellow diagnosis 12-01 + E447 churn read (Tier 0 paper) (#612)
- commit 2026-12-03T07:58 `10a6abca` funnel(nova): E460 Patreon authors at ingest + 79-row backfill of the post-E370 leak (Tier
- commit 2026-12-03T07:47 `886442ed` funnel(ledger): Nova: E460 Patreon author apply (79 rows)
- commit 2026-12-03T07:47 `af03ff2d` funnel(ledger): after-merge: Cass: PR #609 E461 homepage capture strip copy split
- commit 2026-12-03T07:43 `096b9e58` funnel(cass): E461 homepage capture strip copy split a/b (Tier 0) (#609)
- commit 2026-12-03T07:43 `c68d3e07` funnel(ledger): after-merge: Ops: PR #608 smoke probe target must exist (E463)
- commit 2026-12-03T07:33 `5edd391b` fix(smoke): a 404 on a sitemap-chosen mod is a verdict only if the mod still exists (E463)
- commit 2026-12-03T06:56 `75831288` funnel(ledger): check: morning-check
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

## Rules

- red-rpm + a Vercel deploy in the window + at most 24 in-window production deploys + a READY target no more than 48 h before the window start → the runner rolls production back to that target, re-runs the smoke test, then Quinn investigates. Rolling back one harmless deploy is cheap; a day of broken ads is not.
- red-rpm with a deploy in the window but OUTSIDE the bound (E169-b: more than a day's worth of deploys, or a target more than 48 h back) → no automatic rollback; the headline names the bound and the "rollback withheld" reason gives the candidate target. Rio reads the Mediavine side first (10-01 and 10-02 were both Mediavine-side at the quarter boundary); a manual rollback is Tier 1.
- red-rpm with the window's deploys UNKNOWN (vercel coverage TRUNCATED) → no rollback; Quinn pages `vercel ls --next <ms>` by hand before anything else — never read it as "no deploy".
- red-rpm with no deploy in the window (coverage COMPLETE) → run `check-blog-sidebar.sh`; if it fails, re-push functions.php from git (`push-blog-functions-prod.sh --yes`); otherwise Rio opens a Mediavine ticket and the digest leads with it.
- red-traffic → Pip/Sage incident (Pinterest/Google), no rollback.
- yellow → no Tier 1 merges today; Tier 0 continues.
