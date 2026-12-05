import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as lib from '../../scripts/agents/smoke-render-lib';

/**
 * E464 (2026-12-05): a wall-clock budget on the operator laptop measures sleep, not the site.
 *
 * Morning checks 12-03, 12-04 and 12-05 were all INCONCLUSIVE with "page budget 90000ms exceeded" on the first page,
 * and every later target was "not rendered: run budget spent". 12-05 runner log: smoke started 06:51:48 and ended
 * 07:08:48, and deploy-verify noted "host was asleep 993s". `pmset -g log`: Sleep 06:52:12, DarkWake 07:08:48. The
 * smoke had about 27 s awake. Its page and run budgets were Date.now() deltas, so the sleep spent all 420 s of them.
 *
 * Pre-fix tree: smoke-render-lib exports no SleepClock / budgetElapsed / HOST_SLEPT_LABEL, and classifyRender ignores
 * hostSleptMs, so every case except the two marked "control" is red.
 */
const L = lib as unknown as Record<string, unknown>;
const strip = (s: string) => s.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
const smoke = strip(readFileSync(join(process.cwd(), 'scripts/agents/smoke-render.ts'), 'utf8'));

/** Heartbeats every second from `from` to `to` (ms, inclusive). */
const beats = (c: lib.SleepClock, from: number, to: number) => { for (let t = from; t <= to; t += 1_000) c.beat(t); };

describe('SleepClock (E464)', () => {
  it('exports the sleep API', () => {
    for (const k of ['SleepClock', 'HOST_SLEEP_BEAT_MS', 'HOST_SLEEP_GAP_MS', 'HOST_SLEPT_LABEL', 'SMOKE_WALL_CAP_MS', 'budgetElapsed']) expect(L[k], k).toBeDefined();
  });

  it('an awake host with a steady heartbeat has slept 0 ms', () => {
    const c = new lib.SleepClock(0);
    beats(c, 1_000, 300_000);
    expect(c.sleptBetween(0, 300_000)).toBe(0);
    expect(c.awakeSince(0, 300_000)).toBe(300_000);
    expect(c.gaps).toHaveLength(0);
  });

  it('a 4 s stall (busy event loop) is not sleep: only gaps > HOST_SLEEP_GAP_MS count', () => {
    const c = new lib.SleepClock(0);
    c.beat(1_000); c.beat(5_000); c.beat(6_000);
    expect(c.sleptBetween(0, 6_000)).toBe(0);
  });

  // 12-05 replay, ms from smoke start 06:51:48. Asleep 06:52:12 (+24 s) until 07:08:48 (+1,020 s).
  const T_SLEEP = 24_000, T_WAKE = 1_020_000;
  const replay = () => { const c = new lib.SleepClock(0); beats(c, 1_000, T_SLEEP); return c; };

  it('12-05 replay: the gap counts as asleep minus one beat (the capped_wait rule); deploy-verify read 993 s', () => {
    const c = replay();
    c.beat(T_WAKE);
    expect(c.sleptBetween(0, T_WAKE)).toBe(T_WAKE - T_SLEEP - lib.HOST_SLEEP_BEAT_MS);
    expect(Math.round(c.sleptBetween(0, T_WAKE) / 1000)).toBeGreaterThanOrEqual(993);
  });

  it('12-05 replay: the render deadline fires on wake BEFORE the heartbeat; the still-open gap is counted', () => {
    const c = replay(); // no beat at T_WAKE yet
    expect(c.sleptBetween(0, T_WAKE)).toBeGreaterThan(900_000);
  });

  it('12-05 replay: the run budget is charged awake time, so the 14 targets that read "not rendered" now get budget', () => {
    const c = replay();
    c.beat(T_WAKE);
    const awake = c.awakeSince(0, T_WAKE);
    expect(awake).toBeLessThan(30_000);
    expect(lib.nextRenderBudget(lib.budgetElapsed(awake, T_WAKE), lib.PAGE_BUDGET_MS.first)).toBe(lib.PAGE_BUDGET_MS.first);
    // control: the pre-fix charge (wall time) leaves nothing, which is exactly the 12-05 row
    expect(lib.nextRenderBudget(T_WAKE, lib.PAGE_BUDGET_MS.first)).toBe(0);
  });

  it('overlap is per render: a render after the wake is not charged the earlier sleep', () => {
    const c = replay();
    beats(c, T_WAKE, T_WAKE + 60_000);
    expect(c.sleptBetween(T_WAKE + 1_000, T_WAKE + 60_000)).toBe(0);
    expect(c.sleptBetween(10_000, 30_000)).toBe(5_000); // partial overlap: asleep from 25 s
  });

  it('the wall cap still ends an awake budget (a host dark-waking 45 s per 16 min cannot hold the morning run for hours)', () => {
    expect(lib.budgetElapsed(60_000, lib.SMOKE_WALL_CAP_MS + 1)).toBe(Number.POSITIVE_INFINITY);
    expect(lib.nextRenderBudget(lib.budgetElapsed(60_000, lib.SMOKE_WALL_CAP_MS + 1), lib.PAGE_BUDGET_MS.first)).toBe(0);
    expect(lib.budgetElapsed(60_000, 1_000_000)).toBe(60_000);
  });
});

describe('classifyRender: a render the host slept through is HOST-SLEPT, never a rollback verdict (E464)', () => {
  const abandoned = {
    kind: 'detail' as const, status: null, ms: 1_020_000, textLength: 0, appError: false,
    pageErrors: [`${lib.PAGE_BUDGET_ERROR} 90000ms exceeded — render did not finish (goto had answered nothing)`],
    failures: ['HTTP no response (navigation: page budget 90000ms exceeded)', 'aside#secondary (Mediavine sidebar anchor) missing'],
  };
  // A frozen renderer: the 200 arrived, hydration did not finish before sleep, so the anchors are missing.
  const frozen200 = {
    kind: 'catalog' as const, status: 200, ms: 5_000, textLength: 5_000, appError: false, pageErrors: [] as string[],
    failures: ['.mv-ads in-content anchors missing'],
  };

  it('navigation abandoned during sleep → inconclusive, labelled HOST-SLEPT', () => {
    const c = lib.classifyRender(abandoned, { networkOk: true, probe: null, hostSleptMs: 993_000 });
    expect(c.verdict).toBe('inconclusive');
    expect(c.why).toMatch(/^HOST-SLEPT: the host was asleep 993 s/);
  });

  it('missing anchors on a 200 that slept mid-hydration → inconclusive (pre-fix: FAIL → rollback)', () => {
    expect(lib.classifyRender(frozen200, { networkOk: true, hostSleptMs: 400_000 }).verdict).toBe('inconclusive');
  });

  it('control: the same 200 without sleep is still positive evidence', () => {
    expect(lib.classifyRender(frozen200, { networkOk: true }).verdict).toBe('fail');
  });

  it('control: the server\'s own non-200 still fails, slept or not; so does a direct awake fetch that gets 503', () => {
    expect(lib.classifyRender({ ...frozen200, status: 500, failures: ['HTTP 500'] }, { networkOk: true, hostSleptMs: 400_000 }).verdict).toBe('fail');
    expect(lib.classifyRender(abandoned, { networkOk: true, probe: { status: 503, ms: 300 }, hostSleptMs: 400_000 }).verdict).toBe('fail');
  });

  it('a direct fetch with the network control degraded is not evidence even with a 503', () => {
    expect(lib.classifyRender(abandoned, { networkOk: false, probe: { status: 503, ms: 300 }, hostSleptMs: 400_000 }).verdict).toBe('inconclusive');
  });
});

describe('smoke-render.ts wiring (E464, source scan, comments stripped)', () => {
  it('runs a heartbeat into a SleepClock and clears it before writing the JSON', () => {
    expect(smoke).toMatch(/new SleepClock\(runT0\)/);
    expect(smoke).toMatch(/setInterval\(\(\) => clock\.beat\(Date\.now\(\)\), HOST_SLEEP_BEAT_MS\)/);
    expect(smoke).toMatch(/clearInterval\(heartbeat\)/);
  });

  it('every render budget and the probe tail are charged awake time (with the wall cap), never Date.now() - loopT0', () => {
    expect(smoke).toMatch(/budgetElapsed\(clock\.awakeSince\(loopT0, now\), now - loopT0\)/);
    expect(smoke).not.toMatch(/Date\.now\(\) - loopT0/);
    expect(smoke).toMatch(/awakeElapsed\(\) < RUN_BUDGET_MS \+ PROBE_TAIL_MS/);
  });

  it('a slept render is re-rendered once, and hostSleptMs reaches classifyRender', () => {
    expect(smoke).toMatch(/const slept = clock\.sleptBetween\(t0, Date\.now\(\)\)/);
    expect(smoke).toMatch(/hostSleptMs: r\.hostSleptMs/);
    expect(smoke).toMatch(/host: \{ sleptMs: hostSleptMs/);
  });
});
