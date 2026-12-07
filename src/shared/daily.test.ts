import { describe, expect, it } from 'vitest';
import { DAY_IDS } from './days';
import { DAILY_START_DATE, dayIdForDate, postTitle } from './daily';

const at = (iso: string) => new Date(iso);

describe('dayIdForDate', () => {
  it('plays the first catalog day on the start date', () => {
    expect(dayIdForDate(at('2026-12-09T13:00:00Z'))).toBe(DAY_IDS[0]);
  });

  it('plays the next day each calendar day', () => {
    expect(dayIdForDate(at('2026-12-10T13:00:00Z'))).toBe(DAY_IDS[1]);
    expect(dayIdForDate(at('2026-12-11T13:00:00Z'))).toBe(DAY_IDS[2]);
  });

  it('cycles back to the start after the last day', () => {
    const n = DAY_IDS.length;
    const last = at('2026-12-09T13:00:00Z');
    last.setUTCDate(last.getUTCDate() + n - 1);
    expect(dayIdForDate(last)).toBe(DAY_IDS[n - 1]);
    const again = new Date(last);
    again.setUTCDate(again.getUTCDate() + 1);
    expect(dayIdForDate(again)).toBe(DAY_IDS[0]);
    const much = at('2027-12-09T00:00:00Z'); // 365 days later
    expect(dayIdForDate(much)).toBe(DAY_IDS[365 % n]);
  });

  it('changes at 00:00 UTC, not before', () => {
    expect(dayIdForDate(at('2026-12-09T23:59:59Z'))).toBe(DAY_IDS[0]);
    expect(dayIdForDate(at('2026-12-10T00:00:00Z'))).toBe(DAY_IDS[1]);
  });

  it('crosses a month and year boundary', () => {
    const start = '2026-12-30';
    const ids = ['a', 'b', 'c', 'd'];
    expect(dayIdForDate(at('2026-12-31T05:00:00Z'), start, ids)).toBe('b');
    expect(dayIdForDate(at('2027-01-01T05:00:00Z'), start, ids)).toBe('c');
    expect(dayIdForDate(at('2027-01-02T05:00:00Z'), start, ids)).toBe('d');
    expect(dayIdForDate(at('2027-01-03T05:00:00Z'), start, ids)).toBe('a');
  });

  it('plays the first day before the start date', () => {
    expect(dayIdForDate(at('2026-12-01T00:00:00Z'))).toBe(DAY_IDS[0]);
  });

  it('is pure: the same moment gives the same day', () => {
    const d = at('2026-12-14T08:00:00Z');
    expect(dayIdForDate(d)).toBe(dayIdForDate(new Date(d)));
    expect(DAILY_START_DATE).toBe('2026-12-09');
  });

  it('throws for an empty catalog', () => {
    expect(() => dayIdForDate(new Date(), DAILY_START_DATE, [])).toThrow();
  });
});

describe('postTitle', () => {
  it('uses the day id and its title', () => {
    expect(postTitle('003')).toBe(
      'Destroy the City - Day 003: ACROSS THE ROAD'
    );
  });

  it('rejects a day that is not in the catalog', () => {
    expect(() => postTitle('999')).toThrow();
  });
});
