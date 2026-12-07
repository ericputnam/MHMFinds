import { describe, it, expect } from 'vitest';
import {
  assessRunLiveness,
  formatRunSuccess,
  runSuccessFromLiveness,
  type RunLivenessInputs,
} from '../../scripts/agents/run-liveness-lib';
import { computeRunSuccessShare } from '../../lib/funnel/changelogStats';
import { isAgentDay } from '../../scripts/agents/funnel-cadence-lib';

/**
 * E481 (Ops, 2026-12-07): "Run success 14d" printed 71.4% on 12-07 because it counted a scoreboard JSON
 * on main as a run. The guard writes that JSON every morning, including 11-27 and 11-29, when Quinn died
 * at the preflight (AUTH) and the runner landed a DEGRADED digest. Graded on run liveness, the same 14 days
 * are 3/7. This fixture replays that window from the real evidence shapes (logs/funnel-daily.log lines,
 * logs/funnel-preflight-DATE.json, digest-DATE.md on main).
 */

const OK = '{"type":"result","is_error":false}';
const AUTH = '{"type":"result","is_error":true,"result":"Failed to authenticate: OAuth"}';
const DIGEST = '# Digest\n\nShipped 6.\n';
const DEGRADED = '# Digest\n\n> DEGRADED: Quinn did not run (preflight=AUTH)\n';

function replay1207(): RunLivenessInputs {
  // 11-23..11-26: host off (Thanksgiving) — no log lines at all. 11-27/11-29: AUTH. 12-01/03/05: ran.
  const agentRan = ['2026-12-01', '2026-12-03', '2026-12-05'];
  const authMissed = ['2026-11-27', '2026-11-29'];
  const guardOnly = ['2026-11-28', '2026-11-30', '2026-12-02', '2026-12-04', '2026-12-06'];
  const log: string[] = [];
  for (const d of [...authMissed, ...agentRan, ...guardOnly]) log.push(`[${d} 07:00:01] Circuit breaker: status=green action=none`);
  for (const d of [...authMissed, ...agentRan]) log.push(`[${d} 07:01:00] preflight: start (attempt 1)`);
  const preflightByDate = new Map<string, string | null>();
  for (const d of agentRan) preflightByDate.set(d, OK);
  for (const d of authMissed) preflightByDate.set(d, AUTH);
  const digestsOnMain = new Map<string, string>();
  for (const d of agentRan) digestsOnMain.set(d, DIGEST);
  for (const d of authMissed) digestsOnMain.set(d, DEGRADED);
  return { todayIso: '2026-12-07', days: 14, logDirReadable: true, logText: log.join('\n'), preflightByDate, digestsOnMain, changelogText: '' };
}

describe('E481 run success graded by run liveness', () => {
  it('12-07 replay: 3/7 agent days ran (42.9%); the scoreboard-JSON proxy read 5/7 (71.4%)', () => {
    const s = runSuccessFromLiveness(assessRunLiveness(replay1207()));
    expect(s).toEqual({ share: 3 / 7, ran: 3, scheduled: 7, missed: 4, unknown: 0 });
    // The old proxy: a scoreboard JSON landed on every morning the guard ran (11-27 → 12-06).
    const jsonDates = new Set(['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02',
      '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(computeRunSuccessShare(jsonDates, '2026-12-07', 14, isAgentDay)).toBeCloseTo(5 / 7, 10);
    expect(formatRunSuccess(s, 14, 'Ops')).toBe(
      '- Run success 14d: **42.9%** (3/7 agent days ran · 4 MISSED; graded by run liveness, E481) (owner: Ops)',
    );
  });

  it('a DEGRADED digest on main is a miss, never a run', () => {
    const inp = replay1207();
    const r = assessRunLiveness(inp);
    expect(r.days.find((d) => d.date === '2026-11-27')?.verdict).toBe('MISSED');
    expect(r.days.find((d) => d.date === '2026-11-29')?.verdict).toBe('MISSED');
  });

  it('RAN-UNLANDED counts as ran (the team worked; the digest is recoverable)', () => {
    const inp = replay1207();
    inp.digestsOnMain.delete('2026-12-05');
    inp.changelogText = '| 2026-12-05 13:04 | after-merge | Rowan: PR #622 | f08440a | https://x | PASS | |\n';
    const r = assessRunLiveness(inp);
    expect(r.days.find((d) => d.date === '2026-12-05')?.verdict).toBe('RAN-UNLANDED');
    expect(runSuccessFromLiveness(r).share).toBeCloseTo(3 / 7, 10);
  });

  it('off days are out of both numerator and denominator, even one the operator ran by hand', () => {
    const inp = replay1207();
    inp.preflightByDate.set('2026-12-06', OK);
    inp.digestsOnMain.set('2026-12-06', DIGEST);
    const r = assessRunLiveness(inp);
    expect(r.days.find((d) => d.date === '2026-12-06')?.verdict).toBe('RAN');
    expect(runSuccessFromLiveness(r)).toMatchObject({ ran: 3, scheduled: 7 });
  });

  it('logs/ unreadable → unknown, never a rate (the JSON proxy printed a number off-host)', () => {
    const inp = { ...replay1207(), logDirReadable: false, logText: null };
    const s = runSuccessFromLiveness(assessRunLiveness(inp));
    expect(s.share).toBeNull();
    expect(s.unknown).toBeGreaterThan(0);
    expect(formatRunSuccess(s, 14, 'Ops')).toMatch(/^- Run success 14d: \*\*unknown\*\* — \d+ of 7 agent days could not be graded/);
    expect(formatRunSuccess(s, 14, 'Ops')).not.toMatch(/%/);
  });

  it('a window with no agent days → unknown', () => {
    const r = assessRunLiveness({ ...replay1207(), days: 1, todayIso: '2026-12-07' }); // 12-06 is an off day
    const s = runSuccessFromLiveness(r);
    expect(s).toMatchObject({ share: null, scheduled: 0 });
    expect(formatRunSuccess(s, 1, 'Ops')).toMatch(/no agent days in window/);
  });

  it('vacuity guard: the replay window really contains 7 agent days and 7 off days', () => {
    const r = assessRunLiveness(replay1207());
    expect(r.days).toHaveLength(14);
    expect(r.days.filter((d) => !d.evidence.offDay)).toHaveLength(7);
  });
});
