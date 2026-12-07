import { describe, expect, it } from 'vitest';
import type { StoredResult } from '../../shared/api';
import { splashChip, splashDayLine, splashStatusLine } from './splash-text';

const result = (score: number) =>
  ({
    dayId: '003',
    stats: { score },
    placements: [],
  }) as unknown as StoredResult;
const streak = (current: number) => ({
  current,
  best: current,
  last: '2026-12-09',
});

describe('splash text', () => {
  it('names the day like the game does', () => {
    expect(splashDayLine('003', 'ACROSS THE ROAD')).toBe(
      'DAY 003: ACROSS THE ROAD'
    );
  });

  it('invites a new player to play', () => {
    expect(splashStatusLine(null, null)).toBe(
      'LIGHT THE CITY. PLAN THE CHAIN.'
    );
  });

  it('shows the result and a streak of 2 or more', () => {
    expect(splashStatusLine(result(68), streak(2))).toBe(
      'YOU SCORED 68. STREAK 2'
    );
  });

  it('shows only the result when there is no streak worth showing', () => {
    expect(splashStatusLine(result(68), null)).toBe('YOU SCORED 68');
    expect(splashStatusLine(result(68), streak(1))).toBe('YOU SCORED 68');
  });

  it('keeps the streak chip for players who have not played yet', () => {
    expect(splashChip(null, streak(3))).toBe('STREAK 3 DAYS');
    expect(splashChip(result(5), streak(3))).toBeNull();
    expect(splashChip(null, null)).toBeNull();
  });
});
