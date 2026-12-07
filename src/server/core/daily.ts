// The daily post, as plain functions over a small store, so the duplicate guard can be tested
// with an in-memory fake. The Reddit call itself is injected (see routes/scheduler.ts).
//
// REDIS KEY:
//
//   dtc:daily   hash   field = UTC date "YYYY-MM-DD"   value = the post id, or "pending"
//                      The field is CLAIMED with an atomic set-if-absent BEFORE the post is made,
//                      so two runs at once (or a scheduler that fires twice) cannot both create it.

import { DAILY_START_DATE, dayIdForDate, postTitle } from '../../shared/daily';
import { utcDate } from '../../shared/streak';
import type { HashStore } from './attempts';

export const DAILY_KEY = 'dtc:daily';
const PENDING = 'pending';

export type DailyOutcome =
  | { readonly created: true; readonly postId: string; readonly dayId: string }
  | {
      readonly created: false;
      readonly postId: string | null;
      readonly dayId: string;
    };

/** Makes the post. It must tie the post to `dayId` (core/post.ts does). */
export type MakePost = (
  dayId: string,
  title: string
) => Promise<{ readonly id: string }>;

export type ScheduledOutcome =
  { readonly skipped: true; readonly date: string } | DailyOutcome;

/**
 * What the scheduler task runs. Before DAILY_START_DATE (UTC) it does nothing: no post and the
 * `dtc:daily` guard is not touched. From that date on it is createDailyPost. The manual menu
 * items call createDailyPost directly, so they keep working before the start date.
 */
export async function createScheduledPost(
  store: HashStore,
  now: Date,
  make: MakePost
): Promise<ScheduledOutcome> {
  const date = utcDate(now);
  // ISO dates compare correctly as plain strings.
  if (date < DAILY_START_DATE) return { skipped: true, date };
  return createDailyPost(store, now, make);
}

/**
 * Creates the post of the day `now` falls on, once. If a post for that date exists (or is
 * being made right now), nothing is created and `created` is false. If making the post fails,
 * the claim is released so a retry can work, and the error is thrown.
 */
export async function createDailyPost(
  store: HashStore,
  now: Date,
  make: MakePost
): Promise<DailyOutcome> {
  const date = utcDate(now);
  const dayId = dayIdForDate(now);
  const claimed = await store.setIfAbsent(DAILY_KEY, date, PENDING);
  if (!claimed) {
    const existing = await store.get(DAILY_KEY, date);
    return {
      created: false,
      postId: existing === undefined || existing === PENDING ? null : existing,
      dayId,
    };
  }
  try {
    const post = await make(dayId, postTitle(dayId));
    await store.delete(DAILY_KEY, date);
    await store.setIfAbsent(DAILY_KEY, date, post.id);
    return { created: true, postId: post.id, dayId };
  } catch (error) {
    await store.delete(DAILY_KEY, date);
    throw error;
  }
}
