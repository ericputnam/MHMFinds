/**
 * Run liveness — did each of the last N mornings actually run? Pure helpers for
 * funnel-scoreboard.ts "Team health". No network, no git, no secrets: the caller
 * reads the files and passes their contents in.
 *
 * Why this exists (E187, 2026-10-11): the loop produced no digest on 10-05, 10-06,
 * 10-08, 10-09 and 10-10, and every one of those days was found by a human reading
 * logs/funnel-daily.log days later. On 10-08 and 10-10 the runner DID start (a
 * `day-lock: pid N owns DATE` line, a scoreboard, a PASS morning check) and then sat
 * in the Quinn preflight with logs/funnel-preflight-DATE.json at 0 bytes until
 * 10-11 10:55 — so "the runner started" and "a preflight file exists" both read as a
 * run while nothing reached main. A 0-byte preflight is the CLI never answering,
 * not a run. The watcher is the NEXT morning's scoreboard (a "did not fire" detector
 * must not live inside the job it reports on).
 *
 * One verdict per day, three evidence signals, never collapsed:
 *   - preflight: logs/funnel-preflight-DATE.json is ok ("is_error":false) | failed
 *     (non-empty, not ok) | empty (0 bytes) | absent | unknown (log dir unreadable)
 *   - runner: funnel-daily.log has a `day-lock: pid N owns DATE` line or any line
 *     stamped `[DATE ` — true | false | null (log unreadable)
 *   - digest: reports/funnel/digest-DATE.md is on main (the tree the scoreboard runs
 *     in) and is not a DEGRADED one
 * RAN needs the digest on main and no negative signal. MISSED needs at least one
 * negative signal (each one is printed as a reason). A day whose only problem is an
 * unreadable log dir, with a digest on main, is UNKNOWN — never a verdict we cannot
 * back with a file.
 *
 * RAN-UNLANDED (E222, 2026-10-16): on 10-15 the runner started, the preflight was ok,
 * seven PRs merged with after-merge rows on main, the runner logged "Quinn finished."
 * and "digest: Quinn's file digest accepted" — and the daily PR never reached main, so
 * the digest stayed in the operator checkout. The grader printed "MISSED 2026-10-15: no
 * digest on main", the same verdict as a morning the host slept through. When "no digest
 * on main" is the ONLY negative signal and there is positive evidence the team ran —
 * ≥1 same-day after-merge ledger row on main (durable), or a Quinn-finished / digest-
 * accepted line in funnel-daily.log (fallback) — the day is RAN-UNLANDED (🟡, recovery:
 * the digest lands with the next daily PR, or the runner's digest-land step), not MISSED.
 * A 0-byte/failed/absent preflight, a missing runner start or a DEGRADED digest still
 * make the day MISSED whatever the ledger says.
 *
 * OFF-DAY (E394, 2026-11-11): since the operator's 2026-11-07 cadence change Quinn and the specialists run
 * every other day (`funnel-cadence-lib.ts`); the other mornings run the guard only (morning check,
 * scoreboard, history, circuit breaker) and stop before the preflight, so they have no preflight file and no
 * digest on main BY DESIGN. The grader did not know the cadence and printed "MISSED 2026-11-08 / 2026-11-10:
 * no preflight file · no digest on main" — a 🔴 flag and two misses for mornings that did exactly what was
 * scheduled. An off day is now graded on what is scheduled for it: a `[DATE …] Circuit breaker: status=` line
 * in funnel-daily.log = OFF-DAY (guard ran, not counted as ran or missed); no such line = MISSED ("guard did
 * not run"); log unreadable = UNKNOWN. An off day that nevertheless has a full RAN grade (operator ran the
 * loop by hand) stays RAN.
 */

import { isAgentDay as cadenceIsAgentDay } from './funnel-cadence-lib';

export type PreflightState = 'ok' | 'failed' | 'empty' | 'absent' | 'unknown';
export type DayVerdict = 'RAN' | 'RAN-UNLANDED' | 'OFF-DAY' | 'MISSED' | 'UNKNOWN';

export interface DayEvidence {
  preflight: PreflightState;
  /** null = funnel-daily.log could not be read */
  runnerStarted: boolean | null;
  digestOnMain: boolean;
  digestDegraded: boolean;
  /** E222: after-merge ledger rows on main stamped this day (optional: absent = 0, pre-E222 callers). */
  afterMergeRows?: number;
  /** E222: funnel-daily.log has a `[DATE …] Quinn finished.` or `digest: Quinn's file digest accepted` line; null = log unreadable. */
  quinnFinished?: boolean | null;
  /** E394: true = a guard-only off day under the every-other-day cadence (absent = agent day). */
  offDay?: boolean;
  /** E394: HH:MM of the first `[DATE …] Circuit breaker: status=` line; null = no such line (or log unreadable). */
  guardRanAt?: string | null;
}

export interface DayLiveness {
  date: string;
  verdict: DayVerdict;
  reasons: string[];
  evidence: DayEvidence;
}

export interface RunLiveness {
  window: { from: string; to: string; days: number };
  days: DayLiveness[];
  ran: number;
  /** E222: ran (ledger rows / Quinn finished) but the digest is not on main — not counted in `missed`. */
  unlanded: number;
  /** E394: guard-only off days whose guard ran — not counted in `ran` or `missed`. */
  offDays: number;
  missed: number;
  unknown: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The `n` calendar days before `todayIso`, newest first. Today is excluded: its run is the one reading this. */
export function priorDays(todayIso: string, n: number): string[] {
  const t = new Date(`${todayIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(t)) throw new Error(`bad date ${todayIso}`);
  return Array.from({ length: n }, (_, i) => new Date(t - (i + 1) * DAY_MS).toISOString().slice(0, 10));
}

/**
 * `content` = the file's text, `null` = the file does not exist; `dirReadable=false` = we could not look.
 * A 0-byte (or whitespace-only) file is EMPTY: the runner's redirect created it and the CLI never answered.
 */
export function classifyPreflight(content: string | null, dirReadable = true): PreflightState {
  if (!dirReadable) return 'unknown';
  if (content == null) return 'absent';
  if (content.trim() === '') return 'empty';
  return /"is_error"\s*:\s*false/.test(content) ? 'ok' : 'failed';
}

/** Dates on which the runner logged a start: a day-lock `owns DATE` line, or any line stamped `[DATE `. */
export function runnerStartDates(logText: string): Set<string> {
  const out = new Set<string>();
  // exec loops, not matchAll: tsconfig's target cannot iterate a RegExpStringIterator (TS2802).
  for (const re of [/day-lock: pid \d+ owns (\d{4}-\d{2}-\d{2})/g, /^\[(\d{4}-\d{2}-\d{2}) \d{2}:\d{2}:\d{2}\]/gm]) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(logText)) !== null) out.add(m[1]);
  }
  return out;
}

/** Dates with a `[DATE hh:mm:ss] Quinn finished.` or `[DATE hh:mm:ss] digest: Quinn's file digest accepted` line (line start only). */
export function quinnFinishedDates(logText: string): Set<string> {
  const out = new Set<string>();
  const re = /^\[(\d{4}-\d{2}-\d{2}) \d{2}:\d{2}:\d{2}\] (?:Quinn finished\.|digest: Quinn's file digest accepted)/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(logText)) !== null) out.add(m[1]);
  return out;
}

/**
 * date -> count of `after-merge` ledger rows (column 2 starts with "after-merge") whose `when` cell starts with
 * that date. `check`, `apply`, rollback and build-watch rows are not team merges and do not count.
 */
export function afterMergeRowsByDate(changelogText: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const line of changelogText.split('\n')) {
    const m = line.match(/^\|\s*(\d{4}-\d{2}-\d{2})[ T]\d{2}:\d{2}\s*\|\s*after-merge\b/);
    if (m) out.set(m[1], (out.get(m[1]) ?? 0) + 1);
  }
  return out;
}

/** date -> HH:MM of the first line-start `[DATE hh:mm:ss] Circuit breaker: status=` line (the guard's last step). */
export function guardRanTimes(logText: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = /^\[(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}):\d{2}\] Circuit breaker: status=/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(logText)) !== null) if (!out.has(m[1])) out.set(m[1], m[2]);
  return out;
}

export function isDegradedDigest(text: string): boolean {
  return /DEGRADED: Quinn did not run/.test(text);
}

export function gradeDay(date: string, ev: DayEvidence): DayLiveness {
  const asAgentDay = gradeAgentDay(date, ev);
  if (!ev.offDay || asAgentDay.verdict === 'RAN') return asAgentDay;
  // E394: an off day is graded on the guard, the only thing scheduled for it.
  if (ev.runnerStarted === null) {
    return { date, verdict: 'UNKNOWN', reasons: ['off day (guard only) — logs/ unreadable, guard not checked'], evidence: ev };
  }
  if (ev.guardRanAt) {
    return { date, verdict: 'OFF-DAY', reasons: [`off day (guard only) — guard ran, circuit breaker ${ev.guardRanAt}; specialists not scheduled`], evidence: ev };
  }
  const reasons = ['off day: guard did not run (no circuit-breaker line)'];
  if (ev.runnerStarted === false) reasons.push('no runner start in funnel-daily.log');
  return { date, verdict: 'MISSED', reasons, evidence: ev };
}

function gradeAgentDay(date: string, ev: DayEvidence): DayLiveness {
  const reasons: string[] = [];
  if (ev.runnerStarted === false) reasons.push('no runner start in funnel-daily.log');
  if (ev.preflight === 'absent') reasons.push('no preflight file');
  if (ev.preflight === 'empty') reasons.push('preflight 0 bytes (CLI never answered)');
  if (ev.preflight === 'failed') reasons.push('preflight failed');
  if (!ev.digestOnMain) reasons.push('no digest on main');
  else if (ev.digestDegraded) reasons.push('digest on main is DEGRADED (Quinn did not run)');
  // E222: "no digest on main" alone, with positive evidence the team ran, is RAN-UNLANDED — not MISSED.
  const rows = ev.afterMergeRows ?? 0;
  if (reasons.length === 1 && !ev.digestOnMain && (rows > 0 || ev.quinnFinished === true)) {
    const ran = [ev.quinnFinished === true ? 'Quinn finished' : null, rows > 0 ? `${rows} after-merge row${rows === 1 ? '' : 's'} on main` : null]
      .filter(Boolean).join(', ');
    return { date, verdict: 'RAN-UNLANDED', reasons: [`ran (${ran}) · no digest on main — the digest lands with the next daily PR`], evidence: ev };
  }
  if (reasons.length) return { date, verdict: 'MISSED', reasons, evidence: ev };
  if (ev.preflight === 'unknown' || ev.runnerStarted === null) {
    return { date, verdict: 'UNKNOWN', reasons: ['digest on main, but logs/ unreadable — preflight/runner not checked'], evidence: ev };
  }
  return { date, verdict: 'RAN', reasons: [], evidence: ev };
}

export interface RunLivenessInputs {
  todayIso: string;
  days?: number;
  /** false when the operator's logs/ dir is missing or unreadable (e.g. not on the runner host). */
  logDirReadable: boolean;
  /** date -> preflight file text, or null when the file does not exist. Missing key = absent. */
  preflightByDate: Map<string, string | null>;
  /** funnel-daily.log text, or null when unreadable. */
  logText: string | null;
  /** date -> digest text, for digest-DATE.md files present in the main tree. */
  digestsOnMain: Map<string, string>;
  /** E222: reports/funnel/changelog.md text from the main tree, or null/absent when unreadable (rows = 0). */
  changelogText?: string | null;
  /** E394: cadence predicate (default: funnel-cadence-lib's isAgentDay). Off days are graded on the guard. */
  isAgentDay?: (iso: string) => boolean;
}

export function assessRunLiveness(inp: RunLivenessInputs): RunLiveness {
  const n = inp.days ?? 7;
  const dates = priorDays(inp.todayIso, n);
  const started = inp.logText == null ? null : runnerStartDates(inp.logText);
  const finished = inp.logText == null || !inp.logDirReadable ? null : quinnFinishedDates(inp.logText);
  const rowsByDate = afterMergeRowsByDate(inp.changelogText ?? '');
  const guards = inp.logText == null || !inp.logDirReadable ? null : guardRanTimes(inp.logText);
  const agentDay = inp.isAgentDay ?? cadenceIsAgentDay;
  const days = dates.map((d) => {
    const digest = inp.digestsOnMain.get(d);
    return gradeDay(d, {
      preflight: classifyPreflight(inp.preflightByDate.get(d) ?? null, inp.logDirReadable),
      runnerStarted: started == null || !inp.logDirReadable ? null : started.has(d),
      digestOnMain: digest != null,
      digestDegraded: digest != null && isDegradedDigest(digest),
      afterMergeRows: rowsByDate.get(d) ?? 0,
      quinnFinished: finished == null ? null : finished.has(d),
      offDay: !agentDay(d),
      guardRanAt: guards == null ? null : guards.get(d) ?? null,
    });
  });
  return {
    window: { from: dates[dates.length - 1], to: dates[0], days: n },
    days,
    ran: days.filter((d) => d.verdict === 'RAN').length,
    unlanded: days.filter((d) => d.verdict === 'RAN-UNLANDED').length,
    offDays: days.filter((d) => d.verdict === 'OFF-DAY').length,
    missed: days.filter((d) => d.verdict === 'MISSED').length,
    unknown: days.filter((d) => d.verdict === 'UNKNOWN').length,
  };
}

/**
 * E481 (2026-12-07): run success over scheduled agent days, graded by the liveness verdicts above — NOT by
 * "a scoreboard JSON for that date is on main". The guard (step 1) writes the scoreboard JSON every morning,
 * including mornings Quinn never started, so the old proxy counted 11-27 and 11-29 (preflight=AUTH, DEGRADED
 * digest, zero specialist work) as successful runs and printed 71.4% for a 14d window whose true rate was
 * 3/7 = 42.9%. The KPI is "mornings with a completed digest ÷ mornings scheduled" (mhm-platform-ops.md).
 *
 * Numerator: agent days graded RAN or RAN-UNLANDED (the team ran; the digest is recoverable).
 * Denominator: agent days (offDay false). OFF-DAY verdicts are not scheduled runs and are excluded, even when
 * an operator ran the loop by hand (graded RAN) — the same scope as the old cadence-aware share (E394).
 * Any UNKNOWN agent day (logs/ unreadable — in practice all-or-nothing) → share null: a run we could not grade
 * is never folded into a percentage. Off-host the old proxy read 0 of N; this one reads unknown.
 */
export interface RunSuccess {
  share: number | null;
  ran: number;
  scheduled: number;
  missed: number;
  unknown: number;
}

export function runSuccessFromLiveness(r: RunLiveness): RunSuccess {
  const agentDays = r.days.filter((d) => !d.evidence.offDay);
  const ran = agentDays.filter((d) => d.verdict === 'RAN' || d.verdict === 'RAN-UNLANDED').length;
  const missed = agentDays.filter((d) => d.verdict === 'MISSED').length;
  const unknown = agentDays.filter((d) => d.verdict === 'UNKNOWN').length;
  const scheduled = agentDays.length;
  const share = unknown > 0 || scheduled === 0 ? null : ran / scheduled;
  return { share, ran, scheduled, missed, unknown };
}

/** One scoreboard line. Unknown prints as unknown, never as a percentage. */
export function formatRunSuccess(s: RunSuccess, days: number, owner: string): string {
  if (s.share == null) {
    const why = s.scheduled === 0 ? 'no agent days in window' : `${s.unknown} of ${s.scheduled} agent days could not be graded (logs/ unreadable)`;
    return `- Run success ${days}d: **unknown** — ${why}; never read as a rate (owner: ${owner})`;
  }
  return `- Run success ${days}d: **${(s.share * 100).toFixed(1)}%** (${s.ran}/${s.scheduled} agent days ran · ${s.missed} MISSED; graded by run liveness, E481) (owner: ${owner})`;
}

/** Markdown lines for the scoreboard's "Team health" section: one summary line, then one MISSED/UNKNOWN line per day. */
export function formatRunLiveness(r: RunLiveness): string[] {
  const lines = [
    `- Run liveness ${r.window.days}d (${r.window.from} → ${r.window.to}): **${r.offDays ? `${r.ran}/${r.window.days - r.offDays} agent days ran` : `${r.ran}/${r.window.days} ran`}**${r.unlanded ? ` · ${r.unlanded} 🟡 RAN-UNLANDED` : ''}${r.offDays ? ` · ${r.offDays} off-day (guard ran)` : ''} · ${r.missed} MISSED · ${r.unknown} unknown`,
  ];
  for (const d of r.days) {
    if (d.verdict !== 'RAN') lines.push(`  - ${d.verdict === 'RAN-UNLANDED' ? '🟡 ' : ''}${d.verdict} ${d.date}: ${d.reasons.join(' · ')}`);
  }
  return lines;
}
