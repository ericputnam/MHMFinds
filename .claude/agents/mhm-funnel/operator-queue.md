<!-- context budget: 16000 bytes, enforced by __tests__/unit/funnel-context-budget.test.ts; archive to mhm-funnel/archive/, don't append -->
# Operator Queue

The only file the operator has to touch. Agents append packages; the operator
replies inline. Quinn processes replies every morning and removes closed items.

**How to reply:** edit the `Reply:` line, or just tell Claude "approve 2",
"reject 4 because …", "stop 3". Silence on a Tier 1 item = it ships when the
window closes. Tier 2 items older than 7 days get one smaller re-pitch, then
are dropped and logged.

**Operator directive 2026-09-12:** waiting on a reply is never a reason to skip
work — ship every Tier 0/1 move regardless of open Tier 2 items; bring only
board-level decisions and true blockers here (see `autonomy.md`, "Operator
directive 2026-09-12"). Replies given in chat are recorded and executed the same
day.

**Quinn 12-03:** no replies here since 11-02. PR #607 (November special issue) is the operator's own; the team does not merge it. Breaker 🟡: #414 stays held.
**Tier 1 disclosure (Quinn 12-03):** Cass's #609 (E461, homepage capture strip copy A/B; copy only, outside ad anchors, verify PASS) merged as Tier 0 on a yellow day, but autonomy.md lists on-site A/Bs as Tier 1. Reply **"stop 609"** and Cass reverts it in a new PR; otherwise it reads 12-17.
**Q52 (Nova, Tier 2 — creator outreach, filed 12-03, drop 12-10):** the E137 outreach template was never approved (Q23 dropped 10-14). Reply **"approve E137 A+B own-channel + Seoulsoul-sims, BADDDIESIMS"** to send it.
**Q53 (Rio, Tier 2 — retention post, filed 12-03, drop 12-10):** members-only Patreon post package to keep new patrons through charges 1–2 (60% of cancels): `reports/funnel/rio-verdict-2026-12-03.md` §d.3. It is in your voice, so you post it, or reply "drop Q53".

**Tier 2 queue (Quinn 12-01):** no operator replies since 11-02 in this file (the operator worked in chat 11-26→11-30 on the creator portal, #577–#593). Q40 (social batch 10-31, drop date 11-07) and Q41 (piercing/hair crosslinks in `functions.php`, drop date 11-15) **dropped today** on the 7-day rule; Q37 (lapsed 11-05) closed with the November grade. Q46–Q51 were filed only in digests 11-13→11-19 and never reached this file; all are past 7 days and are dropped and logged, not re-pitched. All three blocks and the 11-06 status paragraph are verbatim in `archive/operator-queue-2026-11.md` § "Moved 2026-12-01". December bets: `targets.json` (rewritten 12-01).

## Operator to-do — growth plan 2026-10-24 (`growth-plan.md`)
Decided in chat 10-24: Dec target 600k sessions; posts on new social channels need your approval until 11-07 and must not read as AI-written.
- [ ] Create TikTok, YouTube, Instagram, Tumblr accounts; grant posting access (operator: "today", 10-24)
- [ ] Approve each social draft batch — reply "approve social <date>" (Tier 2 until 11-07)
- [ ] Set the paid-ads test budget (proposal: $100–200, one pack launch)
- [ ] Set the biweekly contest prize budget
- [ ] Approve the contest rules when Nova drafts them

## Tier 1 — shipping unless you say stop

| Tier 1 | Owner | What | Reply to block |
|---|---|---|---|
| T1 | Nova | **E304 apply — DONE 2026-11-01 14:5xZ (no "stop E304 apply" received): 7/7 approved after a one-account fix-forward (#432 79b87971), pending 7→0, `/creator/atino00/` + 7 mod pages 200, IndexNow 200. Rollback stays available until the 11-14 read.** Was: approve the 7 pending Atino00 creator submissions through the ownership gate, applies 2026-11-01 unless "stop E304 apply". CurseForge API confirms author Atino00 on all 7 projects (262–13,215 downloads each); account atino00 is the submitter; no terms, no money; identity still needs `/admin/creator-claims` promotion, so the profile stays unverified. Creates 7 `/mods/[id]` pages + `/creator/atino00/` (PR #421 5c69ff0 PASS shipped the code only). Reversible: `npx tsx scripts/agents/approve-submissions.ts --rollback`. Command (from a `main` checkout): `npx tsx scripts/agents/approve-submissions.ts --ids=cmus9uhjzfcbk3nf48hbrbede,cmus9yh4wfccn3nf4b2dc64sj,cmusa21whfcdz3nf4zrdbumlm,cmusa4yypfcf73nf478xwohl2,cmusa73z8fcg73nf4ra0ffp9w,cmusac86cfcic3nf4t1bo835g,cmusahftdfckg3nf4dmbqbh8k --apply`, then a `ledger-commit.sh` row + `reports/funnel/triage/` report the same day. Read 11-14. | `stop E304 apply` (now = rollback) |
| T1 | Cass | **E305 — /go post-Patreon-connect email opt-in copy A/B (PR #414), **HELD 11-01 by Quinn** (not AUDIENCE while sessions read 79.7% of the ramp); merges on `approve 414` or the first run reading ≥97%.** Half of new accounts (52 of 102, 10-24→10-30) come from Patreon sign-in and only 1 of them is subscribed; the one email ask they get converts 3 of 77 viewers. Copy-only, outside ad anchors, both arms now say "every two weeks". Read 11-15. | "approve 414" / "stop 414" |

Closed Tier 1 row for newsletter issue 07 (runs 1–3 finished 10-25, E247/E184 graded 10-29) is verbatim in `archive/operator-queue-2026-10.md` § "Closed Tier 1 rows moved 2026-11-01". Closed Tier 1 rows (#275 cc hub, #335 eyes-cc hub, #328 invite-01, issue 05/06) and the Q28 / Q-E21 closed stubs are verbatim in `archive/operator-queue-2026-09.md` § "Parked 2026-10-23 (Quinn)".

## Tier 2 — needs your decision

Q32 (Mediavine reporting token) — **CLOSED 2026-11-04 by Rio**: operator renewed 11-02 ("Q32: done"); that 30-day token expired 2026-12-03 00:47Z. **Renewed again on or about 11-29 (E447, read 12-01):** the JWT in `scripts/mcp-mediavine/.env.local` (main checkout and the 12-01 worktree copy) decodes to **exp 2026-12-29 12:21Z**, `--selftest` OK 12-01; `revenue-guardrail.ts` and `funnel-scoreboard.ts` load the same file. The 🟡 "expires 12-03" flag in the 12-01 digest was this note quoted, not a live decode. Next renewal ~12-22 (Operator-only actions below).

Dropped under the 7-day rule and moved verbatim to `archive/operator-queue-2026-10.md` § "Dropped items moved 2026-10-31": Q34 (social batch 10-25, dropped 11-04, moved to `archive/operator-queue-2026-11.md`), Q33 (gate scripted sign-ups at the route, dropped 10-30), Q31 (DKIM + seed mailboxes, dropped 10-28), Q30 (Singapore crawler edge challenge, dropped 10-23), Q29 (Amazon tag in one post, dropped 10-22). Each can be re-pitched with new evidence only.

Closed/shipped items Q8 (poison-row hardening, deployed 09-21), Q4 (Patreon tier relaunch — **CLOSED 09-28 by operator: won't do; do not re-pitch tier or pricing changes**), Q5 (Patreon OAuth membership, shipped 09-07/08; E19 read 10-07), Q6 (pregnancy/y2k un-consolidation, shipped 09-12) and the Q10/Q14/Q15 closing notes were moved verbatim to `archive/operator-queue-2026-09.md` § "Closed items parked 2026-10-07" by Quinn. Nothing in them needs you.

## Operator-only actions (no decision needed, nobody else can do them)

- **Mediavine reporting token (Rio, Q32), ~2026-12-22:** the current token expires **2026-12-29 12:21Z** — re-paste a fresh one the same way as 11-02 (`scripts/mcp-mediavine/.env.local` in the main checkout, then `npx tsx scripts/mcp-mediavine/server.ts --selftest`) by ~12-22; on expiry the guardrail cannot run and Tier 1 merges stall. Nothing to do before then.
- **GA4 custom dimensions (Rio, E295/E306, re-asked 10-31, ~2 min):** register `source_type` and `partner` as event-scoped custom dimensions (property 437117335 → Admin → Custom definitions) so the affiliate read can split the blog Amazon block from the grid by parameter instead of by path (the Data API 400s on `customEvent:source_type` today).
- **Amazon Associates earnings (Rio, E392/E447, 3rd ask 12-01):** the 10-27→11-30 earnings for tag `musthavemod04-20` (or read access). The #391 block took 342 clicks in November (11.4/day); its E392 removal clause ("$0 on ≥ 300 clicks") cannot be graded on an unknown, so the block stays and the leg stays NOT MEASURABLE until a number arrives.
- **Claude CLI login (Ops, E264):** the 11-20 expiry caused 5 MISSED mornings (11-24→11-29); today's run worked, so a re-login happened. Expiry of the new token is unknown — Ops reads it on the next run.

- **[operator, host] 10-11 (Ops, incidents `reports/funnel/incidents/2026-10-05-063000.md`, `2026-10-08-063000.md`):** 5 of the 7 mornings before today did not run (10-05/06/08/09/10) — the host was asleep on battery each time; the 10-08 and 10-10 runners started in a dark wake, hung at preflight and left 0-byte files. **Run mornings: laptop on AC with the lid open (or an external display) by 06:30. Takes 10 s.** Fallback (~1 min): run `claude auth login` only if the scoreboard or `funnel-daily.log` shows `preflight=AUTH` — today's preflight succeeded in 4.5 s and the CLI renews its own token, so no re-auth is needed now. If the Claude app restores a stale scheduled session, close it (a stale session restored on a new day is a real start).
- Earlier operator-only items (all cleared 09-28; Q13 shipped 09-28 as #208) are verbatim in the archive.

Resolved/closed items (Q9 closed 09-22, E74 shipped 09-21, evening-check item closed 09-22, Q12 applied, Q1 shipped, Q3 closed, and the last-30-days closed log) plus the full dated status history of every open item live verbatim in `archive/operator-queue-2026-09.md`. The file as it stood before the 2026-09-23 rewrite is appended there in full.
