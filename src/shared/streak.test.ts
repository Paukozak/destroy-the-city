import { describe, expect, it } from 'vitest';
import {
  daysBetween,
  liveStreak,
  nextStreak,
  parseStreak,
  utcDate,
} from './streak';
import type { Streak } from './streak';

const d = (date: string): string => date;

describe('utcDate', () => {
  it('is the UTC calendar date, whatever the local zone', () => {
    expect(utcDate(new Date('2026-12-07T23:59:59Z'))).toBe('2026-12-07');
    expect(utcDate(new Date('2026-12-08T00:00:00Z'))).toBe('2026-12-08');
    // 22:30 at UTC-3 is already the next day in UTC.
    expect(utcDate(new Date('2026-12-07T22:30:00-03:00'))).toBe('2026-12-08');
  });
});

describe('daysBetween', () => {
  it('counts calendar days, across months and years', () => {
    expect(daysBetween('2026-12-07', '2026-12-08')).toBe(1);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2026-12-07', '2026-12-07')).toBe(0);
    expect(daysBetween('2026-12-08', '2026-12-07')).toBe(-1);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2); // leap year
  });
});

describe('nextStreak', () => {
  it('starts at 1 with the first passed mission, and at 0 with a failed one', () => {
    expect(nextStreak(null, true, d('2026-12-07'))).toEqual({
      current: 1,
      best: 1,
      last: '2026-12-07',
    });
    expect(nextStreak(null, false, d('2026-12-07'))).toEqual({
      current: 0,
      best: 0,
      last: '2026-12-07',
    });
  });

  it('grows by one when the mission is passed on consecutive calendar days', () => {
    let s: Streak | null = null;
    for (const day of [
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
    ]) {
      s = nextStreak(s, true, day);
    }
    expect(s).toEqual({ current: 4, best: 4, last: '2026-12-12' });
  });

  it('counts the calendar day, not 24 hours: 23:59 then 00:01 is consecutive', () => {
    const a = nextStreak(null, true, utcDate(new Date('2026-12-09T23:59:00Z')));
    const b = nextStreak(a, true, utcDate(new Date('2026-12-10T00:01:00Z')));
    expect(b.current).toBe(2);
  });

  it('starts again at 1 after a gap, and keeps the best', () => {
    const s = nextStreak(
      { current: 3, best: 3, last: '2026-12-09' },
      true,
      d('2026-12-11')
    );
    expect(s).toEqual({ current: 1, best: 3, last: '2026-12-11' });
  });

  it('resets to 0 on a failed mission, and keeps the best', () => {
    const s = nextStreak(
      { current: 3, best: 5, last: '2026-12-09' },
      false,
      d('2026-12-10')
    );
    expect(s).toEqual({ current: 0, best: 5, last: '2026-12-10' });
    // And the next day's pass starts a new chain at 1.
    expect(nextStreak(s, true, d('2026-12-11')).current).toBe(1);
  });

  it('never counts the same calendar day twice', () => {
    const once = nextStreak(null, true, d('2026-12-09'));
    const twice = nextStreak(once, true, d('2026-12-09'));
    expect(twice).toEqual(once);
    // A failure later the same day does not undo the pass already earned.
    expect(nextStreak(once, false, d('2026-12-09'))).toEqual(once);
  });

  it('a pass after a failure on the same day counts once', () => {
    const failed = nextStreak(null, false, d('2026-12-09'));
    expect(nextStreak(failed, true, d('2026-12-09')).current).toBe(1);
  });

  it('never rewrites the past if the clock goes back', () => {
    const s: Streak = { current: 2, best: 2, last: '2026-12-10' };
    expect(nextStreak(s, true, d('2026-12-09'))).toBe(s);
  });
});

describe('liveStreak', () => {
  it('reads 0 once a whole day was skipped, and keeps the rest', () => {
    const s: Streak = { current: 4, best: 6, last: '2026-12-09' };
    expect(liveStreak(s, '2026-12-09')).toBe(s);
    expect(liveStreak(s, '2026-12-10')).toBe(s);
    expect(liveStreak(s, '2026-12-11')).toEqual({ ...s, current: 0 });
  });
});

describe('parseStreak', () => {
  it('reads a stored streak and treats anything odd as none', () => {
    const s: Streak = { current: 2, best: 3, last: '2026-12-09' };
    expect(parseStreak(JSON.stringify(s))).toEqual(s);
    expect(parseStreak(undefined)).toBeNull();
    expect(parseStreak('nope')).toBeNull();
    expect(
      parseStreak('{"current":-1,"best":0,"last":"2026-12-09"}')
    ).toBeNull();
    expect(
      parseStreak('{"current":5,"best":2,"last":"2026-12-09"}')
    ).toBeNull();
    expect(parseStreak('{"current":1,"best":1,"last":"yesterday"}')).toBeNull();
  });
});
