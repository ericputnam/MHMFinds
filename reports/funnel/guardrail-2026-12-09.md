# Revenue guardrail — 2026-12-09 (last finalized day 2026-12-07)

🔴 **RED-RPM** → action: **investigate (in-window deploys 39 exceed rollback bound 24)**

vercel coverage: COMPLETE (80 rows over 4 pages, oldest 2026-12-03T13:21Z ≤ window start 2026-12-04T05:00Z) · deploy in window: yes

rollback bound: in-window production deploys 39 (≤24 to auto-rollback) · target 1.1 h before window start (≤48 h) → withheld: in-window deploys 39 exceed rollback bound 24

rollback bound split (E427, informational — the bound reads all 39): build-relevant 11 ≤ 24 · paper-only 28

- RPM 13.89 vs expected 18.64 (-25.5%) on 2026-12-07; revenue $175.05 vs $227.25 (-23.0%); 3-day revenue -23.6%, 3-day RPM -19.9%
- rollback withheld — in-window deploys 39 exceed rollback bound 24. The newest READY production deploy before the window is https://mhm-finds-dw5l-l6p9kpsuh-ericputnams-projects.vercel.app; rolling back to it would revert every production deploy since 2026-12-04 (39 deploys), which is not a single-bad-deploy hypothesis. Quinn: Rio reads the Mediavine side first; a manual rollback is Tier 1 (`./scripts/agents/deploy-verify.sh --rollback --to <url>`), or roll back one PR by reverting its commit.

| | 2026-12-07 | expected (same weekday, 4-wk avg) | Δ |
|---|---|---|---|
| revenue | $175.05 | $227.25 | -23.0% |
| session RPM | 13.89 | 18.64 | -25.5% |
| sessions | 12,598 | 12,163 | 3.6% |
| sessions, GA4 raw | 12,567 | 12,200 | 3.0% |
| **sessions ex Singapore (direct)** (E216, GA4) | 11,734 | 11,817 | -0.7% |
| **ex-segment RPM** (E271; MV revenue ÷ GA4 ex-segment sessions) | 14.92 | 19.23 | -22.4% → rate |
| 3-day revenue | $682.39 | $893.10 | -23.6% |
| 3-day RPM | 16.66 | 20.81 | -19.9% |

sessions ex Singapore (direct) (E216, GA4): raw 12,567 vs 12,200 (+3.0%) → ex-segment 11,734 vs 11,817 (-0.7%) · segment 833 = 6.63% of the day (controls 3.15%, 4 same weekdays)

ex-segment RPM (E216; Mediavine revenue ÷ GA4 sessions ex Singapore (direct)): $14.92 vs $19.23 (-22.4%) · mix alone predicts raw RPM -3.6% → rate (mix band ±1%)

Mediavine health: all ok

## Production changes since 2026-12-04 (72h before the judged day)

- vercel 2026-12-09T12:18 `1ebb056` BUILDING funnel(ledger): check: morning-check [after judged day — judged tomorrow] — https://mhm-finds-dw5l-7sollsuj8-ericputnams-projects.vercel.app
- vercel 2026-12-09T03:35 `526382b` READY chore: compound learnings from 2026-12-08 [after judged day — judged tomorrow] — https://mhm-finds-dw5l-9hlaimijg-ericputnams-projects.vercel.app
- vercel 2026-12-08T12:30 `22ffe2b` READY funnel(ledger): check: morning-check [after judged day — judged tomorrow] — https://mhm-finds-dw5l-2kuqu1zxy-ericputnams-projects.vercel.app
- vercel 2026-12-08T03:41 `c3e960f` READY chore: compound learnings from 2026-12-07 — https://mhm-finds-dw5l-7mgow8ytr-ericputnams-projects.vercel.app
- vercel 2026-12-07T18:53 `4a83c02` READY funnel(ledger): digest 2026-12-07 landed by runner (daily PR did not merge) — https://mhm-finds-dw5l-de2adybi9-ericputnams-projects.vercel.app
- vercel 2026-12-07T16:49 `ca4e0a2` READY funnel(ledger): after-merge: Nova: PR #632 E477 /creator/[slug]/ answer-shaped summary par — https://mhm-finds-dw5l-12flz3rae-ericputnams-projects.vercel.app
- vercel 2026-12-07T16:39 `4ffd15a` READY funnel(ledger): after-merge: Sage: PR #631 E476 max-image-preview:large + unbounded snippe — https://mhm-finds-dw5l-a5145stiq-ericputnams-projects.vercel.app
- vercel 2026-12-07T16:32 `d7967cf` READY E477 /creator/[slug]/ answer-shaped summary paragraph (Nova, Tier 0) (#632) — https://mhm-finds-dw5l-7fi6gk84t-ericputnams-projects.vercel.app
- vercel 2026-12-07T16:28 `5c24258` READY funnel(sage): E476 max-image-preview:large + unbounded snippet directives on every Next.js — https://mhm-finds-dw5l-bcnvukrwt-ericputnams-projects.vercel.app
- vercel 2026-12-07T16:24 `fee78b7` READY funnel(ledger): after-merge: Sage: PR #628 E475 server-render "You Might Also Like" neighb — https://mhm-finds-dw5l-53ouf96tb-ericputnams-projects.vercel.app
- vercel 2026-12-07T16:24 `b6d1752` READY funnel(ledger): after-merge: Cass: PR #630 funnel(cass): E478 collection-page capture stri — https://mhm-finds-dw5l-8q2yjgyck-ericputnams-projects.vercel.app
- vercel 2026-12-07T15:22 `586a9ca` READY funnel(cass): E478 collection-page capture strip takes the E461-b copy (Tier 0) (#630) — https://mhm-finds-dw5l-74bpp2ozs-ericputnams-projects.vercel.app
- vercel 2026-12-07T15:18 `e06a2af` READY funnel(ledger): after-merge: Pip: PR #629 E473 Sims 4 essentials starter row — https://mhm-finds-dw5l-9os9aof07-ericputnams-projects.vercel.app
- vercel 2026-12-07T15:12 `d610ea9` READY funnel(sage): E475 server-render "You Might Also Like" as same-facet neighbour links on /m — https://mhm-finds-dw5l-qp1aac7lp-ericputnams-projects.vercel.app
- vercel 2026-12-07T15:11 `dddc6b3` READY funnel(ledger): after-merge: Rowan: PR #627 E480 /games/sims-4/sweaters-cc/ sweater theme — https://mhm-finds-dw5l-ptl45e0kk-ericputnams-projects.vercel.app
- vercel 2026-12-07T15:08 `825222e` READY funnel(ledger): Pip: E473 IndexNow starter-guide push — https://mhm-finds-dw5l-1zvbndqbj-ericputnams-projects.vercel.app
- vercel 2026-12-07T15:07 `8511275` READY feat(home): E473 "Sims 4 essentials" starter-guide row on / and /games/sims-4/ (Dec 5 → Ja — https://mhm-finds-dw5l-mrlw2boof-ericputnams-projects.vercel.app
- vercel 2026-12-07T15:03 `5e3fb21` READY E480 /games/sims-4/sweaters-cc/ on a new title-only `sweater` theme (#627) — https://mhm-finds-dw5l-gddojnzng-ericputnams-projects.vercel.app
- vercel 2026-12-07T15:02 `61ba23b` READY funnel(ledger): after-merge: Ops: PR #626 E481 run success 14d graded by run liveness — https://mhm-finds-dw5l-26vif6yby-ericputnams-projects.vercel.app
- vercel 2026-12-07T15:01 `99ac085` READY funnel(ledger): Rowan: E480 sweater theme apply (101 rows) — https://mhm-finds-dw5l-qurfcq59b-ericputnams-projects.vercel.app
- vercel 2026-12-07T14:31 `95dcbdd` READY funnel(ledger): Pip: E474 IndexNow hair-guide 301 push — https://mhm-finds-dw5l-2xy55oteu-ericputnams-projects.vercel.app
- vercel 2026-12-07T14:09 `9aa6075` READY funnel(ledger): after-merge: Rio: PR #625 red verdict 12-06 (E479, paper) — https://mhm-finds-dw5l-1vrm5rcir-ericputnams-projects.vercel.app
- vercel 2026-12-07T13:57 `c6186e1` READY funnel(ops): E481 run success 14d graded by run liveness, not scoreboard-JSON presence (Ti — https://mhm-finds-dw5l-j7qcf4ntu-ericputnams-projects.vercel.app
- vercel 2026-12-07T13:28 `bab30f6` READY funnel(rio): E479 red verdict 2026-12-07 — 12-06 RED-RPM is Mediavine-side (Tier 0 paper)  — https://mhm-finds-dw5l-a4qedes9r-ericputnams-projects.vercel.app
- vercel 2026-12-07T12:24 `c1a0b25` READY funnel(ledger): check: morning-check — https://mhm-finds-dw5l-m6psef3uu-ericputnams-projects.vercel.app
- vercel 2026-12-06T12:48 `606b1b9` READY funnel(ledger): check: morning-check — https://mhm-finds-dw5l-p5kaa2i5c-ericputnams-projects.vercel.app
- vercel 2026-12-06T04:15 `0782d41` READY chore: compound learnings from 2026-12-05 — https://mhm-finds-dw5l-24hrv74br-ericputnams-projects.vercel.app
- vercel 2026-12-05T18:32 `5ef2b17` READY funnel(ledger): after-merge: Quinn: PR #623 funnel: daily run 2026-12-05 (Tier 0 docs) — https://mhm-finds-dw5l-d2mo4a9d4-ericputnams-projects.vercel.app
- vercel 2026-12-05T18:28 `8fc3a59` READY funnel: daily run 2026-12-05 (#623) — https://mhm-finds-dw5l-bvgm7ctk2-ericputnams-projects.vercel.app
- vercel 2026-12-05T18:04 `f08440a` READY funnel(ledger): after-merge: Rowan: PR #622 E471 /games/sims-4/jackets-coats-cc/ outerwear — https://mhm-finds-dw5l-hf9xdextd-ericputnams-projects.vercel.app
- vercel 2026-12-05T18:00 `4247d1f` READY feat(collections): /games/sims-4/jackets-coats-cc/ on a new title-only outerwear theme (E4 — https://mhm-finds-dw5l-4rh0r3fg8-ericputnams-projects.vercel.app
- vercel 2026-12-05T17:50 `dedd69b` READY funnel(ledger): after-merge: Pip: PR #620 E469 holiday starter link group in the E455 guid — https://mhm-finds-dw5l-1dsfwogdx-ericputnams-projects.vercel.app
- vercel 2026-12-05T16:59 `b0a3a05` READY funnel(pip): E469 holiday starter link group in the E455 guide strip (Tier 0) (#620) — https://mhm-finds-dw5l-hxray6xow-ericputnams-projects.vercel.app
- vercel 2026-12-05T14:32 `c874d3c` READY funnel(ledger): Rowan: ledger correction — 9ff0ca7b E467 → E471 — https://mhm-finds-dw5l-8c3f9k4km-ericputnams-projects.vercel.app
- vercel 2026-12-05T14:14 `79fe082` READY funnel(ledger): after-merge: Ops: PR #618 smoke-render host-sleep detection (E464) — https://mhm-finds-dw5l-mhlojrg81-ericputnams-projects.vercel.app
- vercel 2026-12-05T13:27 `0f43c27` READY Ops: smoke-render host-sleep detection — awake budgets, one awake re-render, HOST-SLEPT la — https://mhm-finds-dw5l-1xpreqc4f-ericputnams-projects.vercel.app
- vercel 2026-12-05T13:27 `76bda2b` READY funnel(ledger): after-merge: Rio: PR #619 funnel(rio): E465 yellow verdict 2026-12-05 — 12 — https://mhm-finds-dw5l-4r4bh5tyf-ericputnams-projects.vercel.app
- vercel 2026-12-05T13:13 `9ff0ca7` READY funnel(ledger): Rowan: E467 outerwear theme title-only tag apply — https://mhm-finds-dw5l-k76m3fnbk-ericputnams-projects.vercel.app
- vercel 2026-12-05T13:12 `b5882e4` READY funnel(rio): E465 yellow verdict 2026-12-05 — 12-03 is CPM/fill + Thanksgiving comparator; — https://mhm-finds-dw5l-9a2q30jhd-ericputnams-projects.vercel.app
- vercel 2026-12-05T12:36 `689d33c` READY funnel(ledger): Nova: E467 IndexNow push, every /creator/ page (E445 gap) — https://mhm-finds-dw5l-501iryus0-ericputnams-projects.vercel.app
- vercel 2026-12-05T12:08 `d8d94a5` READY funnel(ledger): check: morning-check — https://mhm-finds-dw5l-bh5i5lq8u-ericputnams-projects.vercel.app
- vercel 2026-12-04T12:05 `3ff8ec4` READY funnel(ledger): check: morning-check — https://mhm-finds-dw5l-moeedytpn-ericputnams-projects.vercel.app
- commit 2026-12-08T22:35 `526382b3` chore: compound learnings from 2026-12-08
- commit 2026-12-08T07:30 `22ffe2b1` funnel(ledger): check: morning-check
- commit 2026-12-07T22:41 `c3e960f4` chore: compound learnings from 2026-12-07
- commit 2026-12-07T13:52 `4a83c020` funnel(ledger): digest 2026-12-07 landed by runner (daily PR did not merge)
- commit 2026-12-07T11:49 `ca4e0a28` funnel(ledger): after-merge: Nova: PR #632 E477 /creator/[slug]/ answer-shaped summary par
- commit 2026-12-07T11:39 `4ffd15a8` funnel(ledger): after-merge: Sage: PR #631 E476 max-image-preview:large + unbounded snippe
- commit 2026-12-07T11:32 `d7967cf0` E477 /creator/[slug]/ answer-shaped summary paragraph (Nova, Tier 0) (#632)
- commit 2026-12-07T11:27 `5c24258b` funnel(sage): E476 max-image-preview:large + unbounded snippet directives on every Next.js
- commit 2026-12-07T11:24 `fee78b73` funnel(ledger): after-merge: Sage: PR #628 E475 server-render "You Might Also Like" neighb
- commit 2026-12-07T11:24 `b6d17523` funnel(ledger): after-merge: Cass: PR #630 funnel(cass): E478 collection-page capture stri
- commit 2026-12-07T10:22 `586a9ca3` funnel(cass): E478 collection-page capture strip takes the E461-b copy (Tier 0) (#630)
- commit 2026-12-07T10:18 `e06a2afc` funnel(ledger): after-merge: Pip: PR #629 E473 Sims 4 essentials starter row
- commit 2026-12-07T10:11 `d610ea9d` funnel(sage): E475 server-render "You Might Also Like" as same-facet neighbour links on /m
- commit 2026-12-07T10:11 `dddc6b32` funnel(ledger): after-merge: Rowan: PR #627 E480 /games/sims-4/sweaters-cc/ sweater theme
- commit 2026-12-07T10:08 `825222e2` funnel(ledger): Pip: E473 IndexNow starter-guide push
- commit 2026-12-07T10:07 `8511275d` feat(home): E473 "Sims 4 essentials" starter-guide row on / and /games/sims-4/ (Dec 5 → Ja
- commit 2026-12-07T10:03 `5e3fb213` E480 /games/sims-4/sweaters-cc/ on a new title-only `sweater` theme (#627)
- commit 2026-12-07T10:02 `61ba23b2` funnel(ledger): after-merge: Ops: PR #626 E481 run success 14d graded by run liveness
- commit 2026-12-07T10:01 `99ac0859` funnel(ledger): Rowan: E480 sweater theme apply (101 rows)
- commit 2026-12-07T09:31 `95dcbdd0` funnel(ledger): Pip: E474 IndexNow hair-guide 301 push
- commit 2026-12-07T09:09 `9aa6075a` funnel(ledger): after-merge: Rio: PR #625 red verdict 12-06 (E479, paper)
- commit 2026-12-07T08:57 `c6186e1b` funnel(ops): E481 run success 14d graded by run liveness, not scoreboard-JSON presence (Ti
- commit 2026-12-07T08:28 `bab30f69` funnel(rio): E479 red verdict 2026-12-07 — 12-06 RED-RPM is Mediavine-side (Tier 0 paper) 
- commit 2026-12-07T07:24 `c1a0b253` funnel(ledger): check: morning-check
- commit 2026-12-06T07:48 `606b1b9f` funnel(ledger): check: morning-check
- commit 2026-12-05T23:15 `0782d413` chore: compound learnings from 2026-12-05
- commit 2026-12-05T13:32 `5ef2b17b` funnel(ledger): after-merge: Quinn: PR #623 funnel: daily run 2026-12-05 (Tier 0 docs)
- commit 2026-12-05T13:28 `8fc3a59d` funnel: daily run 2026-12-05 (#623)
- commit 2026-12-05T13:04 `f08440af` funnel(ledger): after-merge: Rowan: PR #622 E471 /games/sims-4/jackets-coats-cc/ outerwear
- commit 2026-12-05T13:00 `4247d1f2` feat(collections): /games/sims-4/jackets-coats-cc/ on a new title-only outerwear theme (E4
- commit 2026-12-05T12:50 `dedd69bf` funnel(ledger): after-merge: Pip: PR #620 E469 holiday starter link group in the E455 guid
- commit 2026-12-05T11:59 `b0a3a05e` funnel(pip): E469 holiday starter link group in the E455 guide strip (Tier 0) (#620)
- commit 2026-12-05T09:32 `c874d3cd` funnel(ledger): Rowan: ledger correction — 9ff0ca7b E467 → E471
- commit 2026-12-05T09:14 `79fe082d` funnel(ledger): after-merge: Ops: PR #618 smoke-render host-sleep detection (E464)
- commit 2026-12-05T08:27 `0f43c278` Ops: smoke-render host-sleep detection — awake budgets, one awake re-render, HOST-SLEPT la
- commit 2026-12-05T08:27 `76bda2b7` funnel(ledger): after-merge: Rio: PR #619 funnel(rio): E465 yellow verdict 2026-12-05 — 12
- commit 2026-12-05T08:13 `9ff0ca7b` funnel(ledger): Rowan: E467 outerwear theme title-only tag apply
- commit 2026-12-05T08:11 `b5882e4b` funnel(rio): E465 yellow verdict 2026-12-05 — 12-03 is CPM/fill + Thanksgiving comparator;
- commit 2026-12-05T07:36 `689d33c2` funnel(ledger): Nova: E467 IndexNow push, every /creator/ page (E445 gap)
- commit 2026-12-05T07:08 `d8d94a59` funnel(ledger): check: morning-check

## Rules

- red-rpm + a Vercel deploy in the window + at most 24 in-window production deploys + a READY target no more than 48 h before the window start → the runner rolls production back to that target, re-runs the smoke test, then Quinn investigates. Rolling back one harmless deploy is cheap; a day of broken ads is not.
- red-rpm with a deploy in the window but OUTSIDE the bound (E169-b: more than a day's worth of deploys, or a target more than 48 h back) → no automatic rollback; the headline names the bound and the "rollback withheld" reason gives the candidate target. Rio reads the Mediavine side first (10-01 and 10-02 were both Mediavine-side at the quarter boundary); a manual rollback is Tier 1.
- red-rpm with the window's deploys UNKNOWN (vercel coverage TRUNCATED) → no rollback; Quinn pages `vercel ls --next <ms>` by hand before anything else — never read it as "no deploy".
- red-rpm with no deploy in the window (coverage COMPLETE) → run `check-blog-sidebar.sh`; if it fails, re-push functions.php from git (`push-blog-functions-prod.sh --yes`); otherwise Rio opens a Mediavine ticket and the digest leads with it.
- red-traffic → Pip/Sage incident (Pinterest/Google), no rollback.
- yellow → no Tier 1 merges today; Tier 0 continues.
