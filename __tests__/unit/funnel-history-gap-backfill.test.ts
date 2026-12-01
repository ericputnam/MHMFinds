import { describe, it, expect } from 'vitest';
import { computeFetchStart, unhealedDays, HISTORY_LOOKBACK } from '../../scripts/agents/funnel-history';

/**
 * E449 (2026-12-01) — a gap older than the default refetch window must heal itself.
 *
 * The loop ran on 11-20 (Mediavine had not finalized 11-18/19; 11-20/21 were in the future), was down
 * until 11-30, and on 12-01 funnel-history.ts fetched only daysAgo(9) = 11-22 -> today. 11-18..11-21
 * stayed null, every 28-day window through them had a gap, and the /admin/funnel/ verdict froze on
 * 11-17 for two weeks.
 *
 * Seen red against the pre-fix tree (origin/main 03ef2677): computeFetchStart / unhealedDays did not
 * exist, and the inline rule `backfillFrom ?? daysAgo(9)` gave 11-22 for this exact history.
 */

type Row = { date: string; revenue: number | null; sessions: number | null };

function shift(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function range(from: string, to: string, nulls: string[] = []): Row[] {
  const rows: Row[] = [];
  for (let d = from; d <= to; d = shift(d, 1)) {
    const isNull = nulls.includes(d);
    rows.push({ date: d, revenue: isNull ? null : 250, sessions: isNull ? null : 13000 });
  }
  return rows;
}

const TODAY = '2026-12-01';
const OUTAGE = ['2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21'];

describe('funnel-history.ts: self-healing fetch window (E449)', () => {
  it('reaches back to the oldest null day of the 11-20 -> 11-30 outage, not just daysAgo(9)', () => {
    const days = range('2026-06-01', TODAY, [...OUTAGE, '2026-11-30', '2026-12-01']);
    const r = computeFetchStart(days, TODAY);
    expect(shift(TODAY, -HISTORY_LOOKBACK.defaultDays)).toBe('2026-11-22'); // the pre-fix start
    expect(r.start).toBe('2026-11-18');
    expect(r.gapDays).toEqual(OUTAGE);
  });

  it('is idempotent: once healed, the window falls back to the default', () => {
    const days = range('2026-06-01', TODAY, ['2026-11-30', '2026-12-01']);
    expect(computeFetchStart(days, TODAY)).toEqual({ start: '2026-11-22', gapDays: [] });
  });

  it('treats a day absent from history (not just null) as a gap', () => {
    const days = range('2026-06-01', TODAY).filter((d) => d.date !== '2026-11-10');
    expect(computeFetchStart(days, TODAY).start).toBe('2026-11-10');
  });

  it('is bounded: a gap older than maxDays is not chased every run', () => {
    const old = shift(TODAY, -(HISTORY_LOOKBACK.maxDays + 5));
    const inside = shift(TODAY, -(HISTORY_LOOKBACK.maxDays - 1));
    const days = range('2026-06-01', TODAY, [old, inside]);
    const r = computeFetchStart(days, TODAY);
    expect(r.start).toBe(inside);
    expect(r.gapDays).not.toContain(old);
  });

  it('does not invent gaps before history begins', () => {
    const days = range('2026-11-28', TODAY);
    expect(computeFetchStart(days, TODAY)).toEqual({ start: '2026-11-22', gapDays: [] });
  });

  it('completeness check names finalized-age days still null after a fetch, ignores the unfinalized tail', () => {
    const days = range('2026-06-01', TODAY, ['2026-11-19', '2026-11-29', '2026-11-30', '2026-12-01']);
    // 12-01 - 3 = 11-28: 11-29 onward is still inside Mediavine's finalization lag.
    expect(unhealedDays(days, '2026-11-18', TODAY)).toEqual(['2026-11-19']);
    expect(unhealedDays(range('2026-06-01', TODAY, ['2026-11-30']), '2026-11-18', TODAY)).toEqual([]);
  });
});
