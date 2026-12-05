<!-- context budget: 10000 bytes, enforced by __tests__/unit/funnel-context-budget.test.ts; archive to mhm-funnel/archive/, don't append -->
# Ops — Platform & Reliability — Playbook

Your memory across runs. Append one dated entry per run, newest at the top,
**with a number**. Covers the runner, the ledger, deploy-verify, liveness
monitors, scheduled-task health, and the nightly compound pipeline.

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

## 2026-12-05 — E464 smoke-render host-sleep detection (#618)
- Tried: (T0) a 1 s heartbeat sleep clock in `smoke-render.ts`; page and run budgets count awake time only (30 min wall cap); a page caught by a wake gets one re-render; a run that slept is labelled HOST-SLEPT and never rolls back. Rotated the 12-03 CLAUDE.md section to the archive (60,208 → 58,041 B).
- Before → after: morning-check smoke INCONCLUSIVE on 3/3 mornings 12-03→12-05 (12-05: 993 s asleep, 14 pages not rendered). This PR's own verify: host asleep 1,016 s, 1 page re-rendered, 15/15 PASS. Read 12-12: keep if ≤1 of 7 mornings INCONCLUSIVE and 0 false rollbacks.
- Next time: measure the clock you are budgeting against before you set the budget — wall time on a laptop includes sleep.

## 2026-12-03 — E463 smoke probe target must exist
- Tried: smoke-render's detail/interstitial target = first of ≤5 `/sitemap-mods.xml` ids that `GET /api/mods/<id>/?smoke=<nonce>` confirms exists; a 404 on it is re-checked at grading and is FAIL only if the mod is confirmed to exist — gone/unknown → inconclusive (T0).
- Before → after: 12-01 false rollback (57 min, cached sitemap named deleted mod cmx5gl7…) → that id now grades `gone` live; 5/5 current ids `exists`. Test 9/11 red pre-fix.
- Verdict: MORE DATA (read 2026-12-17: 0 rollbacks on a probe-target 404).
- Next time: any target picked from cached data needs an uncached existence check before its failure can be a verdict.

## 2026-12-01 — E449 history self-healing fetch window
- Tried: `funnel-history.ts` refetches from the oldest null day ≤60 d back (was fixed `daysAgo(9)`), 0-row vacuity guard, exit 4 naming finalized-age days still null (T0).
- Before → after: 4 days (11-18→21) null for 11 d; 28d verdict frozen on 11-17 (sess 72.5%, rev 82.7%) → read-only backfill to 11-29: sess 73.8%, rev 94.0% (red). Test 6/6 red pre-fix.
- Verdict: MORE DATA (read 2026-12-02).
- Next time: any outage longer than a fixed refetch window strands the days not yet final when it began — key the window to the data's holes.

## 2026-11-04 — E331 preflight QUOTA kind
- Tried: `preflight_diagnosis` gets a QUOTA kind (api_error_status 429 or "out of usage credits" text, checked before AUTH), excerpt falls back to `api_error_status=N: .result`, then the raw redacted stdout tail, then byte counts — never empty; degraded digest names QUOTA as an operator action (T0 tooling).
- Before → after: real 11-03 file → `OTHER|` (0-char excerpt) pre-fix → `QUOTA|api_error_status=429: You're out of usage credits…` (148 chars); `runner-preflight-diagnosis.test.ts` 9/9, 9 red pre-fix. Run success 14d 64.3%.
- Verdict: MORE DATA (read 2026-11-18: 0 MISSED rows with an empty excerpt or `preflight=OTHER` whose json carries `api_error_status`).
- Next time: `claude -p --output-format json` puts its error in `.result` + `api_error_status`, not `error`/`message` — read the fixture of the real failing file before writing a classifier.

## 2026-10-30 — E297 global run-lock (#406 d7a46e0)
- Tried: `logs/funnel-run.lock` holding the runner pid; a runner for any day waits ≤1,800 s for a live runner, then lands a MISSED/DEFERRED row and exits 75 before touching a worktree; stale locks (dead pid, or pid reused by a non-funnel process) are broken with a log line. `FUNNEL_ALLOW_SECOND_RUN=1` now skips only the day-lock; `FUNNEL_ALLOW_CONCURRENT_RUN=1` bypasses the global lock.
- Before → after: 1 overlap in 7d (the 10-29 catch-up ran ≈13.5 h, 21:40 local → past 11:08Z, and overlapped the scheduled 10-30 start; a lock keyed on the day cannot see a run for another day) → `runner-day-lock.test.ts` 11/11, 6 red pre-fix. Ops share 4 of 41 = 9.8%.
- Verdict: MORE DATA (read 11-06). Rollout gap: only runners started from d7a46e0 on hold the lock — copy the runner fresh from main before a manual catch-up.
- Next time: exclusion between runs needs a lock keyed on the resource ("a runner is running"), not on the thing being deduplicated; the liveness grader should read the lock line before saying "never started".

## 2026-10-29 — E290
- Tried: runner preflight retries ONCE after a slept-through attempt (HANG with asleep/suspended > 0) on the awake host, after a bounded network wait (`pf_wait_net`, 90 s, like step 1's own wait); an awake hang (E194 shape) is never retried; a second slept-through attempt is HANG with both attempts in the excerpt; `attempt=N` on every preflight log line. (T0)
- Before → after: 10-24 killed at 977 s wall / 974 s asleep (3 s awake) and 10-29 at 1013 s / 998 s (15 s awake) — 2 of the 4 MISSED mornings 10-22→10-29 — against a preflight that answers in 4–6 s awake → read 11-05: 0 HANG rows whose first attempt was slept through; retry fires ≤1×/run. Test 3 new cases, 1 red pre-fix (the retry), 2 green controls.
- Verdict: MORE DATA (read 2026-11-05).
- Next time: a deadline measured on a clock that keeps running while the thing it bounds is frozen is a sleep detector, not a hang detector — act on the "slept" figure (retry) before grading the kill. Also: 10-26 was not "runner never started" — the day-lock line is there; the run was killed from outside during the morning check (10:25→10:27, no preflight) — the liveness grader should read the day-lock line before saying "never started".

## 2026-10-23 — E264
- Tried: runner `preflight-missed` block — on preflight failure the run that knows it failed lands a MISSED ledger row (`ledger-commit.sh`) and the degraded digest + scoreboard + guardrail (`digest-land.sh --allow-degraded --extra …`); every run logs `auth: access=… refresh=… refresh_days=N` from the keychain (dates only) and puts one ⚠️ line in the digest at refresh_days ≤ 5 (`FUNNEL_AUTH_WARN_DAYS`). Retro MISSED row for 10-22 landed by hand (a632c57). (T0, PR #366 b73e06a PASS)
- Before → after: 10-22 preflight rc=1 in 2 s ("OAuth session expired and could not be refreshed"), 0 rows, 0 artifacts on main, `token-expiry=unknown` → read 10-30: 0 MISSED mornings without a same-day row; warn fires ≥5 d before 2026-11-20 06:02 (today's refresh-token expiry; the 09-02 login lasted ~50 d). New test 6/6 red pre-fix; digest-land +1 red pre-fix (`--allow-degraded` was exit 64).
- Verdict: MORE DATA (read 2026-10-30).
- Next time: a credential has an expiry field — read it on every run before the thing that needs it dies; and under `pipefail`, judge a probe by its output, never by the pipeline's exit status (the first draft of `auth_expiry` emitted two lines for exactly that reason).

## 2026-10-21 — E257
- Tried: `withPageTimeoutRetry` in `_patreon-auth.ts` — a Members page that hits its own `AbortSignal.timeout` gets one re-attempt, each attempt re-bounded by `nextPageTimeoutMs`, so a retry cannot outlive the 180 s budget; wired into all 4 walks (scoreboard + q4-gate + churn + relaunch), scoreboard's copied constants dropped. E208 graded NOT MET → EXTEND 10-28 (rate leg 5/7, side-of-2.0 6/6). (T0)
- Before → after: Members COULD-NOT-RUN 1 of 13 Oct scoreboards (10-16, one 30 s page, ~150 s budget left) → read 10-28; test 9/9 red pre-fix; live walk 59/59 paid rows.
- Verdict: MORE DATA (read 2026-10-28).
- Next time: a retry belongs in the shared helper with the budget re-read per attempt — a retry at one call site leaves its three sibling walks with the bug.

## 2026-10-20 — E250
- Tried: deploy-verify `--after-merge` classifies the merge commit's diff (`is_paper_path`, allowlist, unknown = build); all-paper → grade production as served at once, `PAPER PASS/INCONCLUSIVE/FAIL`, no wait/promote/rollback/incident; `--no-paper` escape. Scoreboard counts PAPER rows as paper-only and still credits the owner. E201 → EXTEND 10-27 (0 ERRORs in 77 window rows). (T0)
- Before → after: 10-19 #340 (.claude/** only) 25 min → TIMEOUT; test 38/39 red pre-fix (green = build-relevant control), stats 1/1 red.
- Verdict: MORE DATA (read 2026-10-27).
- Next time: a wait keyed to an artifact the change cannot produce measures the platform, not the change — classify what the change touches before choosing what to wait for.

## 2026-10-19 — E243
- Tried: `scripts/agents/conflict-markers.ts` walks every file under `.claude/agents/mhm-funnel/` (no list) for line-anchored `<<<<<<< `, `||||||| `, `=======`, `>>>>>>> ` (CRLF-safe); the budget test asserts 0 hits, >20 files scanned, archive/ and playbooks/ reached. Prose quoting a marker mid-line does not match.
- Before → after: #330's tree (4fc47b7) → 12 lines / 3 files, exit 1 (archive/experiments 6, archive/ideas-inbox 3, ideas-inbox 3); a temp archive/ file → test red with 3 lines; main → 0 of 37 files. E194 graded KEEP: 7/7 preflights rc=0, wall ≤8 s, 0 fails.
- Verdict: pending, read 10-26 (0 marker lines on main, 0 false positives).
- Next time: a gate that never reads a file type cannot protect it — list which suffixes each gate opens before trusting it.

_Seeded 2026-09-22 from Quinn's playbook: ledger/runner/monitor learnings
moved here because plumbing is now Ops's, not Quinn's. Full originals in
`archive/playbooks/quinn-2026-09.md` and the live `playbooks/quinn.md`._

_Older entries live verbatim in `archive/playbooks/ops-2026-09.md` (up to 09-29) and `archive/playbooks/ops-2026-10.md` (09-30→10-02 moved 10-18; 10-03/10-04 moved 10-21; 10-07/10-13 moved 10-23; 10-16 E222 moved 12-01; 10-17 E229/10-18 E236 moved 12-03); nothing deleted._
