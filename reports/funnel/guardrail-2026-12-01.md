# Revenue guardrail — 2026-12-01 (last finalized day 2026-11-29)

🟢 **GREEN** → action: **none**

vercel coverage: COMPLETE (60 rows over 3 pages, oldest 2026-11-22T11:39Z ≤ window start 2026-11-26T05:00Z) · deploy in window: yes

rollback bound: in-window production deploys 26 (≤24 to auto-rollback) · target 76.3 h before window start (≤48 h) → withheld: in-window deploys 26 exceed rollback bound 24

rollback bound split (E427, informational — the bound reads all 26): build-relevant 12 ≤ 24 · paper-only 14

- Revenue $367.47 (26.0%), RPM 24.67 (29.4%), sessions -2.6% vs same weekday, prior 4 weeks · 3-day revenue 44.8%

| | 2026-11-29 | expected (same weekday, 4-wk avg) | Δ |
|---|---|---|---|
| revenue | $367.47 | $291.75 | 26.0% |
| session RPM | 24.67 | 19.06 | 29.4% |
| sessions | 14,894 | 15,285 | -2.6% |
| sessions, GA4 raw | 14,905 | 15,427 | -3.4% |
| **sessions ex Singapore (direct)** (E216, GA4) | 14,544 | 15,021 | -3.2% |
| **ex-segment RPM** (E271; MV revenue ÷ GA4 ex-segment sessions) | 25.27 | 19.42 | 30.1% → rate |
| 3-day revenue | $1192.11 | $823.03 | 44.8% |
| 3-day RPM | 26.90 | 19.79 | 35.9% |

sessions ex Singapore (direct) (E216, GA4): raw 14,905 vs 15,427 (-3.4%) → ex-segment 14,544 vs 15,021 (-3.2%) · segment 361 = 2.42% of the day (controls 2.64%, 4 same weekdays)

ex-segment RPM (E216; Mediavine revenue ÷ GA4 sessions ex Singapore (direct)): $25.27 vs $19.42 (+30.1%) · mix alone predicts raw RPM +0.2% → rate (mix band ±1%)

Mediavine health: all ok

## Production changes since 2026-11-26 (72h before the judged day)

- vercel 2026-12-01T11:49 `16255e1` BUILDING funnel(ledger): check: morning-check [after judged day — judged tomorrow] — https://mhm-finds-dw5l-dmuxacb74-ericputnams-projects.vercel.app
- vercel 2026-12-01T04:18 `03ef267` READY chore: compound learnings from 2026-11-30 [after judged day — judged tomorrow] — https://mhm-finds-dw5l-evqk8ehj5-ericputnams-projects.vercel.app
- vercel 2026-12-01T00:54 `5544bf7` READY funnel(ledger): after-merge: operator session / PR #593 [after judged day — judged tomorrow] — https://mhm-finds-dw5l-jig2xb166-ericputnams-projects.vercel.app
- vercel 2026-12-01T00:50 `5cbad6d` READY feat(creators): restyle the creator portal to the site's launcher look (#593) [after judged day — judged tomorrow] — https://mhm-finds-dw5l-8f5ols8ie-ericputnams-projects.vercel.app
- vercel 2026-11-30T12:34 `953ac5f` READY funnel(ledger): check: morning-check [after judged day — judged tomorrow] — https://mhm-finds-dw5l-21xb3mzy9-ericputnams-projects.vercel.app
- vercel 2026-11-30T05:01 `93288c2` READY chore: compound learnings from 2026-11-29 [after judged day — judged tomorrow] — https://mhm-finds-dw5l-ijy8ec1r5-ericputnams-projects.vercel.app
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
- vercel 2026-11-27T13:24 `07e283d` READY funnel(ledger): degraded digest 2026-11-27 landed by runner (Quinn did not run — MISSED re — https://mhm-finds-dw5l-pus4uic9o-ericputnams-projects.vercel.app
- vercel 2026-11-27T13:24 `39a217a` READY funnel(ledger): MISSED 2026-11-27 preflight=AUTH — https://mhm-finds-dw5l-hyqkx9dp4-ericputnams-projects.vercel.app
- vercel 2026-11-27T13:15 `1d11ac8` READY funnel(ledger): check: morning-check — https://mhm-finds-dw5l-qw9e8fnlq-ericputnams-projects.vercel.app
- vercel 2026-11-26T16:34 `3856eec` READY fix(seo): the careers guide's crosslink box points at the Career Mods hub (#585) — https://mhm-finds-dw5l-6e3hrakjx-ericputnams-projects.vercel.app
- vercel 2026-11-26T16:28 `fca4e27` READY test(funnel): direct-bot-read mirror test follows the Direct selector to scoreboard-channe — https://mhm-finds-dw5l-o2qehux37-ericputnams-projects.vercel.app
- vercel 2026-11-26T16:24 `26ccc70` READY fix(seo): E433 crosslink map catches up with the career-mods hub (#583) — https://mhm-finds-dw5l-apn67fcz0-ericputnams-projects.vercel.app
- vercel 2026-11-26T16:20 `4acd956` READY test(submissions): approval fixtures carry an image, as #579 now requires (#582) — https://mhm-finds-dw5l-cy4qocydz-ericputnams-projects.vercel.app
- vercel 2026-11-26T16:06 `c291b99` READY funnel(ledger): after-merge: operator session / PR #581 — https://mhm-finds-dw5l-h0br3ghul-ericputnams-projects.vercel.app
- vercel 2026-11-26T16:02 `f10a8d6` READY feat(submissions): require a preview image on /submit-mod (#581) — https://mhm-finds-dw5l-fh92ks077-ericputnams-projects.vercel.app
- vercel 2026-11-26T15:57 `e861ca8` READY fix(vercel): mod-upload-cleanup cron path gets its trailing slash; guard every cron path ( — https://mhm-finds-dw5l-qkvgim9wv-ericputnams-projects.vercel.app
- vercel 2026-11-26T15:52 `e44cb10` READY funnel(ledger): after-merge: operator session / PR #579 — https://mhm-finds-dw5l-ix3cbt392-ericputnams-projects.vercel.app
- vercel 2026-11-26T15:49 `d8ab9ed` READY feat(submissions): require a thumbnail to approve; show the whole hero image (#579) — https://mhm-finds-dw5l-fya8fl9fx-ericputnams-projects.vercel.app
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
- commit 2026-11-27T08:24 `07e283d4` funnel(ledger): degraded digest 2026-11-27 landed by runner (Quinn did not run — MISSED re
- commit 2026-11-27T08:24 `39a217a6` funnel(ledger): MISSED 2026-11-27 preflight=AUTH
- commit 2026-11-27T08:15 `1d11ac8a` funnel(ledger): check: morning-check
- commit 2026-11-26T11:34 `3856eec8` fix(seo): the careers guide's crosslink box points at the Career Mods hub (#585)
- commit 2026-11-26T11:28 `fca4e27f` test(funnel): direct-bot-read mirror test follows the Direct selector to scoreboard-channe
- commit 2026-11-26T11:24 `26ccc704` fix(seo): E433 crosslink map catches up with the career-mods hub (#583)
- commit 2026-11-26T11:20 `4acd9562` test(submissions): approval fixtures carry an image, as #579 now requires (#582)
- commit 2026-11-26T11:06 `c291b990` funnel(ledger): after-merge: operator session / PR #581
- commit 2026-11-26T11:02 `f10a8d6d` feat(submissions): require a preview image on /submit-mod (#581)
- commit 2026-11-26T10:57 `e861ca81` fix(vercel): mod-upload-cleanup cron path gets its trailing slash; guard every cron path (
- commit 2026-11-26T10:52 `e44cb101` funnel(ledger): after-merge: operator session / PR #579
- commit 2026-11-26T10:49 `d8ab9ede` feat(submissions): require a thumbnail to approve; show the whole hero image (#579)

## Rules

- red-rpm + a Vercel deploy in the window + at most 24 in-window production deploys + a READY target no more than 48 h before the window start → the runner rolls production back to that target, re-runs the smoke test, then Quinn investigates. Rolling back one harmless deploy is cheap; a day of broken ads is not.
- red-rpm with a deploy in the window but OUTSIDE the bound (E169-b: more than a day's worth of deploys, or a target more than 48 h back) → no automatic rollback; the headline names the bound and the "rollback withheld" reason gives the candidate target. Rio reads the Mediavine side first (10-01 and 10-02 were both Mediavine-side at the quarter boundary); a manual rollback is Tier 1.
- red-rpm with the window's deploys UNKNOWN (vercel coverage TRUNCATED) → no rollback; Quinn pages `vercel ls --next <ms>` by hand before anything else — never read it as "no deploy".
- red-rpm with no deploy in the window (coverage COMPLETE) → run `check-blog-sidebar.sh`; if it fails, re-push functions.php from git (`push-blog-functions-prod.sh --yes`); otherwise Rio opens a Mediavine ticket and the digest leads with it.
- red-traffic → Pip/Sage incident (Pinterest/Google), no rollback.
- yellow → no Tier 1 merges today; Tier 0 continues.
