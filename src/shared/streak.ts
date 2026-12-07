// The daily streak, as pure functions. No clock in here: the caller passes the date.
//
// A streak counts calendar days (UTC) on which the player PASSED the day's mission.
// - Passing on the day after the last day played: the streak grows by one.
// - Passing after a gap of two or more days: the streak starts again at 1.
// - Failing a mission: the streak goes back to 0 (a failure the same calendar day as a pass
//   does not undo that pass).
// - Playing twice on the same calendar day never counts twice: a second pass that day leaves
//   the streak as it is.
//
// The server updates it only on the first scored attempt of a day id (see core/community.ts).

export interface Streak {
  /** Consecutive calendar days with a passed mission, ending at `last`. 0 after a failure. */
  readonly current: number;
  /** The longest streak this player ever had. */
  readonly best: number;
  /** The last calendar date played, `YYYY-MM-DD` in UTC. */
  readonly last: string;
}

/** The UTC calendar date of a moment, as `YYYY-MM-DD`. */
export function utcDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** Whole calendar days from `a` to `b` (both `YYYY-MM-DD`). Negative if `b` is earlier. */
export function daysBetween(a: string, b: string): number {
  const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
  return Math.round((ms(b) - ms(a)) / 86_400_000);
}

/**
 * The streak after one more scored attempt. `today` is the UTC date of the attempt.
 * `prev` is null for a player with no streak record yet.
 */
export function nextStreak(
  prev: Streak | null,
  passed: boolean,
  today: string
): Streak {
  if (prev === null) {
    return { current: passed ? 1 : 0, best: passed ? 1 : 0, last: today };
  }
  const gap = daysBetween(prev.last, today);
  if (gap < 0) return prev; // a clock that went back: never rewrite the past
  if (gap === 0) {
    // Same calendar day. A pass counts once; a failure never undoes a pass of this day.
    if (!passed || prev.current > 0) return prev;
    return { current: 1, best: Math.max(prev.best, 1), last: today };
  }
  if (!passed) return { current: 0, best: prev.best, last: today };
  const current = gap === 1 ? prev.current + 1 : 1;
  return { current, best: Math.max(prev.best, current), last: today };
}

/** Parses a stored streak. Anything odd is "no streak", never a crash. */
export function parseStreak(raw: string | undefined): Streak | null {
  if (raw === undefined) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return null;
    const { current, best, last } = v as Record<string, unknown>;
    if (
      typeof current === 'number' &&
      typeof best === 'number' &&
      typeof last === 'string' &&
      Number.isInteger(current) &&
      Number.isInteger(best) &&
      current >= 0 &&
      best >= current &&
      /^\d{4}-\d{2}-\d{2}$/.test(last)
    ) {
      return { current, best, last };
    }
  } catch {
    // fall through
  }
  return null;
}

/**
 * The streak as it stands today: if the player skipped a whole day since `last`, the chain
 * is already broken, so `current` reads 0 (the stored record is not touched).
 */
export function liveStreak(streak: Streak, today: string): Streak {
  return daysBetween(streak.last, today) > 1
    ? { ...streak, current: 0 }
    : streak;
}
