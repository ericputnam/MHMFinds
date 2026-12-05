<!-- context budget: 10000 bytes, enforced by __tests__/unit/funnel-context-budget.test.ts; archive to mhm-funnel/archive/, don't append -->
# Cass — Capture — Playbook

Your memory across runs. Append one dated entry per run, newest at the top,
**with a number**. "I think it worked" is not a learning. Covers capture: per-surface capture rates, email send stats, Patreon free-member funnel, what copy converted.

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

## 2026-12-05 — E466 guide-end email capture (T0)
- Tried: email form + inline script at the end of every Sims 4 WordPress guide, injected at the proxy after the E433 box and E455 strip (`lib/capture/guideEndCapture.ts`, source `guide-end`); no functions.php. 23 tests; the script runs in jsdom with gtag/fetch stubbed. Picked by landing share: the top 60 landing pages 11-27→12-03 are all guides and none carried a capture ask, while every Next.js form together saw 23,080 views.
- Before → after: guide-end rows 0 → read 12-19. Comparators: home-hero 11 signup users / 5,016 viewers = 0.22%, collection-page 0 / 2,288, footer 918 viewers (7d to 12-03).
- Verdict: PENDING (keep if ≥20 rows/14d AND ≥1.0 per 1k viewers AND treated-guide session RPM ≥95%).
- Next time: a proxy injection is a capture surface too — E433/E455 shipped twice through this slot before Capture used it. Look where the landings are before the surfaces are.

## 2026-12-03 — E461 homepage strip copy split (T0)
- Tried: found which surface carries the 23,171 form views before touching copy. Read on `contentType`, because `customEvent:source` has been empty since E426. home-hero is 17,399 of them (5,003 users, 0.22%), collection-page 4,086 (2,259 users, 0 signups in 7d). Split the strip: b names what and how often, and the button says yes.
- Before → after: home-hero 11/5,003 users 7d (14d desktop 19/9,173, mobile 4/593); DB 14 + 13 rows/wk → read 12-17.
- Verdict: PENDING. Low power: ~11 signups/arm in 14d, so only ≥1.5× is readable. Extend to 12-31 if it is in between.
- Next time: read surfaces on `contentType`. `customEvent:source` returns (not set) for 20k of 23k view events after E426.

## 2026-12-01 — E334 graded KEEP b, E446 b to 100% (T0, #595) — appended by Quinn (Cass's playbook edit was permission-denied)
- Before → after: opt-in tick rate a 38.8% (52/134) → b 50.0% (67/134), +11.2 pp, z ≈ 1.8; DB human tick 39/86 = 45.3% (7d to 12-01). Issue 08 (242 sent) drew 3 sessions, 0 engaged (11-11→11-30): E391 FAIL.
- Verdict: KEEP b (re-read 12-15; keep if ≥44.4% on ≥100 exposures). Copy that says what the email is and how often it comes won.
- Next time: grade every newsletter issue's sessions the week it lands; issue 08's zero went unseen for 16 days while the loop was down.

## 2026-11-19 — E436 issue-09 pick spread + draft (T0)
- Tried: read the pre-send preview before trusting it. Picks were 5/6 one skincare listicle: the fetch took 30 rows and 23 had creator-hosted thumbs, and the type spread was keyed on contentType, which differs within one post. Now 1 per sourceUrl, fetch 200, Sims 4 only.
- Before → after: distinct source posts in the 6 picks 2 → 6 (11-19 dry, same DB, same hour); allowed-host pool 7 → 226 rows. Dry: 264 recipients, defers 164.
- Verdict: PENDING (each dry ≥5 posts; sessions D+7 after issue 09).
- Next time: a "spread" rule needs a key shared by everything one source produces. Check the pool size after every filter, not before.

## 2026-11-04 — E334 (PR #451 says E327) sign-up opt-in copy A/B (T0, #451)
- Tried: checkbox copy split (b names the cadence); kept one waitlist source because a signup-optin-b would have bypassed the E270 scripted exclusion, which keys on source === 'signup-optin'; the cadence guard never scanned this form (it posts to /api/waitlist) and now does.
- Before → after: 42/100 human-shaped form sign-ups ticked (42.0%, 10-21→11-03); 32/32 scripted-shaped ticked; accounts 14d: 108 Patreon, 129 form, 3 both → read 11-18.
- Verdict: PENDING.
- Next time: before giving an arm its own source, grep every consumer of the old source; an exclusion keyed on the string would silently miss the new arm.

## 2026-10-31 — E305 connect opt-in copy A/B (T1, #414)
- Tried: split new accounts by sign-in provider before choosing a surface. Patreon sign-in made 52 of 102 accounts 10-24→10-30 and 1 of the 52 is subscribed; password sign-ups 21 of 50. The checkbox converts 46%; the /go box converts 3/77. Both arms drop "once a week".
- Before → after: 3/77 → read 11-15.
- Verdict: PENDING.
- Next time: split new accounts by provider before picking a surface — half of them never saw the offer that converts.

## 2026-10-30 — E294 Patreon members post draft (#405, paper)
- Tried: a monthly "what's new" post to all 6,352 free + 57 paid members, four traffic pages + sign-up, `utm_campaign=patreon-post-2026-11`; posting is Tier 2 (Q36). Rejected a "your favorites got updates" email after a counts-only query: 64 sendable subscribers with favorites, 54 with ≥3 new mods — ≈4 sessions at issue-07's 5–6 per 100 sent.
- Before → after: Patreon brings ≈199 untagged sessions/week with no post (GA4 W32–W43, range 138–256); the member list is ≈23× the sendable email list (6,352 vs 279, 159 sendable). Newsletter-07 tail is finished (run 2: 60 of 62 sent 10-25); issue 08 ≈11-06 is Tier 1.
- Verdict: MORE DATA (read D+7 after the post; NOT-RUN if Q36 drops 11-06).
- Next time: a favorites re-engagement email cannot move sessions until re-permission grows the list; #392's INCONCLUSIVE verify is covered by #400's PASS on 21540f1 (contains 7c40501) — no re-verify needed.

## 2026-10-29
- Tried: E287 /mods/[id] member opt-in capped at 3 unanswered views (T0). No run 3: tail dry = issue #8 to 71 (62 already got 07 in run 2, which deferred 0).
- Before → after: E198 4,168 views / 173 users (24 each) → 1 row in 14d = KILL. Issue 07: run 1 5 sess / 2 engaged per 100 (5 users, NL, 1/link, one hour = scanner shape), 0 DSN; run 2 6 / 2, 6 DSN of 62.
- Verdict: E247 KILL, E184 KILL → biweekly, E240 KEEP (cause = post-10-12 cohort), E254 KEEP, E219 KEEP, E287 PENDING (11-12).
- Next time: a "once" surface needs an impression cap; a click-only memory nags everyone who scrolls past.

## 2026-10-28
- Tried: E279 grid hearts (home, game hubs, collections, creators) → save-intent sign-up + resume, replacing `alert('Please sign in')` (T0). No newsletter run 3: run 2 deferred 0.
- Before → after: E191 offer sign-up completion 16/67 = 23.9% (was ~6%), so the copy was worth reusing. Issue-07 run 2 (post-10-12 cohort): 6 hard DSNs + 2 rejects = 8/62 = 12.9% vs run 1 0/100. E233 invite: 0/22 accounts.
- Verdict: E191 KEEP, E233 KILL, E279 PENDING (read 11-11).
- Next time: before building a new surface, grep for dead ends on the action that already makes accounts. Four grids answered a heart with an alert.

