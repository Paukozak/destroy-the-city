import type { StoredResult } from '../../shared/api';
import type { Streak } from '../../shared/streak';
import { dayLabel } from './text';
import { streakChip } from './community';

/**
 * The words on the feed card. Pure functions, so they can be tested without a browser.
 * - Not played yet: a short call to action.
 * - Played: "YOU SCORED 68" (+ ". STREAK 2" when there is a streak of 2 or more days).
 */
export function splashDayLine(id: string, title: string): string {
  return dayLabel(id, title);
}

export function splashStatusLine(
  result: StoredResult | null,
  streak: Streak | null | undefined
): string {
  if (result === null) return 'LIGHT THE CITY. PLAN THE CHAIN.';
  const base = `YOU SCORED ${result.stats.score}`;
  return streak !== null && streak !== undefined && streak.current >= 2
    ? `${base}. STREAK ${streak.current}`
    : base;
}

/** The chip only shows for a player who has not played yet (otherwise the line has the streak). */
export function splashChip(
  result: StoredResult | null,
  streak: Streak | null | undefined
): string | null {
  return result === null ? streakChip(streak) : null;
}
