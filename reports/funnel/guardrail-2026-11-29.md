# Revenue guardrail — 2026-11-29 (last finalized day 2026-11-27)

🟢 **GREEN** → action: **none**

vercel coverage: COMPLETE (40 rows over 2 pages, oldest 2026-11-20T03:48Z ≤ window start 2026-11-24T05:00Z) · deploy in window: yes

rollback bound: in-window production deploys 12 (≤24 to auto-rollback) · target 28.3 h before window start (≤48 h) → eligible

rollback bound split (E427, informational — the bound reads all 12): build-relevant 7 ≤ 24 · paper-only 5

- Revenue $413.68 (69.4%), RPM 30.10 (48.4%), sessions 14.6% vs same weekday, prior 4 weeks · 3-day revenue 47.4%

| | 2026-11-27 | expected (same weekday, 4-wk avg) | Δ |
|---|---|---|---|
| revenue | $413.68 | $244.16 | 69.4% |
| session RPM | 30.10 | 20.28 | 48.4% |
| sessions | 13,740 | 11,986 | 14.6% |
| sessions, GA4 raw | 13,738 | 11,970 | 14.8% |
| **sessions ex Singapore (direct)** (E216, GA4) | 13,252 | 11,505 | 15.2% |
| **ex-segment RPM** (E271; MV revenue ÷ GA4 ex-segment sessions) | 31.22 | 21.22 | 47.1% → rate |
| 3-day revenue | $978.38 | $663.77 | 47.4% |
| 3-day RPM | 24.63 | 19.00 | 29.6% |

sessions ex Singapore (direct) (E216, GA4): raw 13,738 vs 11,970 (+14.8%) → ex-segment 13,252 vs 11,505 (+15.2%) · segment 486 = 3.54% of the day (controls 3.89%, 4 same weekdays)

ex-segment RPM (E216; Mediavine revenue ÷ GA4 sessions ex Singapore (direct)): $31.22 vs $21.22 (+47.1%) · mix alone predicts raw RPM +0.4% → rate (mix band ±1%)

Mediavine health: all ok

## Production changes since 2026-11-24 (72h before the judged day)

- vercel 2026-11-29T12:11 `97a9c50` BUILDING funnel(ledger): check: morning-check [after judged day — judged tomorrow] — https://mhm-finds-dw5l-7p5zbmcz9-ericputnams-projects.vercel.app
- vercel 2026-11-28T12:37 `0db7d51` READY funnel(ledger): check: morning-check [after judged day — judged tomorrow] — https://mhm-finds-dw5l-pyksj5eo5-ericputnams-projects.vercel.app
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
