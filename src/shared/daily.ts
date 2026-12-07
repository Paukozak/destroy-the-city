import { DAY_IDS, getDay } from './days';
import { daysBetween, utcDate } from './streak';

/**
 * The first calendar day (UTC, `YYYY-MM-DD`) of the daily rotation: it plays the first day of
 * the catalog. Each following calendar day plays the next one, and after the last it starts
 * again. The scheduler is the only place that reads the clock; the rest gets a Date.
 */
export const DAILY_START_DATE = '2026-12-09';

/** The scheduled post is made at this hour, UTC (10:00 in Buenos Aires, GMT-3). */
export const DAILY_POST_CRON = '0 13 * * *';

/**
 * The catalog day for a moment: `start` is day 0, one more calendar day (UTC midnight to
 * midnight, so the boundary is at 00:00 UTC) plays the next id, cycling through `ids`.
 * A moment before `start` plays the first day. Pure: it only reads its arguments.
 */
export function dayIdForDate(
  now: Date,
  start: string = DAILY_START_DATE,
  ids: readonly string[] = DAY_IDS
): string {
  const first = ids[0];
  if (first === undefined) throw new Error('The catalog has no days');
  const elapsed = Math.max(0, daysBetween(start, utcDate(now)));
  return ids[elapsed % ids.length] ?? first;
}

/** The post title: the game name and the day's own title, e.g. "Destroy the City - Day 003: ACROSS THE ROAD". */
export function postTitle(dayId: string): string {
  const day = getDay(dayId);
  if (day === undefined) throw new Error(`Unknown day "${dayId}"`);
  return `Destroy the City - Day ${day.id}: ${day.title}`;
}
