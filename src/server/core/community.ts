// Community features: the heatmap, the day's stats and ranking, and the streak.
// Plain functions over a small store (see CommunityStore), tested with an in-memory fake.
//
// REDIS KEYS (see also core/attempts.ts):
//
//   dtc:heat:<dayId>     hash   field = "<tool>:<cell>" (cell = row * 12 + col)
//                               value = how many players put that tool on that cell
//   dtc:stats:<dayId>    hash   fields "players" and "passed"
//   dtc:scores:<dayId>   hash   field = a score, value = how many players got exactly it
//   dtc:streaks          hash   field = user id, value = JSON of a Streak
//
// WHY A HASH OF SCORES AND NOT A SORTED SET: Devvit Redis has ZADD, ZRANK, ZSCORE and ZCARD, but
// no ZCOUNT, and ZRANK breaks ties by member name, so two players with the same score would be
// ranked one above the other. "You beat N percent" needs the number of players with a strictly
// LOWER score, which a score -> count hash gives exactly (the table has a handful of entries,
// one per distinct score).
//
// Everything is written only after the atomic set-if-absent of the result succeeded (that is
// `fresh` in submitAttempt), so a double tap or two parallel requests count once. The writes
// are not one transaction: if the server dies between them a counter can miss a player, but
// no player is ever counted twice.

import { GRID_SIZE } from '../../shared/sim';
import { HEAT_TOOLS } from '../../shared/api';
import type {
  CommunityResponse,
  HeatTool,
  StoredResult,
} from '../../shared/api';
import {
  liveStreak,
  nextStreak,
  parseStreak,
  utcDate,
} from '../../shared/streak';
import type { Streak } from '../../shared/streak';
import type { Day, Placement } from '../../shared/sim';
import { readResult, submitAttempt } from './attempts';
import type { HashStore, SubmitOutcome } from './attempts';

/** What the community code needs from Redis, on top of the result store. */
export interface CommunityStore extends HashStore {
  /** Writes a field, replacing any value. */
  set(key: string, field: string, value: string): Promise<void>;
  /** Adds to a numeric field (HINCRBY; a missing field counts as 0). Returns the new value. */
  increment(key: string, field: string, by: number): Promise<number>;
  /** Every field of a hash (HGETALL). Empty if the hash does not exist. */
  getAll(key: string): Promise<Record<string, string>>;
}

export const heatKey = (dayId: string): string => `dtc:heat:${dayId}`;
export const statsKey = (dayId: string): string => `dtc:stats:${dayId}`;
export const scoresKey = (dayId: string): string => `dtc:scores:${dayId}`;
export const STREAKS_KEY = 'dtc:streaks';

const CELLS = GRID_SIZE * GRID_SIZE;

function isHeatTool(tool: string): tool is HeatTool {
  return (HEAT_TOOLS as readonly string[]).includes(tool);
}

/** The heat field a placement counts into, or null for a tool with no cell (Wind). */
export function heatField(p: Placement): string | null {
  if (!isHeatTool(p.tool) || !('row' in p)) return null;
  return `${p.tool}:${p.row * GRID_SIZE + p.col}`;
}

// ---- Streak ----

export async function readStreak(
  store: HashStore,
  userId: string
): Promise<Streak | null> {
  return parseStreak(await store.get(STREAKS_KEY, userId));
}

/** The user's streak as it stands on the date of `now` (a skipped day already reads 0). */
export async function currentStreak(
  store: HashStore,
  userId: string | undefined,
  now: Date
): Promise<Streak | null> {
  if (userId === undefined) return null;
  const streak = await readStreak(store, userId);
  return streak === null ? null : liveStreak(streak, utcDate(now));
}

// ---- Recording ----

/**
 * Counts a FIRST scored attempt: the heatmap, the stats, the score table and the streak.
 * Call it only when the result was just created; it has no guard of its own against repeats.
 */
export async function recordFirstAttempt(
  store: CommunityStore,
  userId: string,
  result: StoredResult,
  now: Date
): Promise<Streak> {
  const dayId = result.dayId;
  for (const placement of result.placements) {
    const field = heatField(placement);
    if (field !== null) await store.increment(heatKey(dayId), field, 1);
  }
  await store.increment(statsKey(dayId), 'players', 1);
  if (result.stats.mission.passed) {
    await store.increment(statsKey(dayId), 'passed', 1);
  }
  await store.increment(scoresKey(dayId), String(result.stats.score), 1);

  const next = nextStreak(
    await readStreak(store, userId),
    result.stats.mission.passed,
    utcDate(now)
  );
  await store.set(STREAKS_KEY, userId, JSON.stringify(next));
  return next;
}

export type SubmitWithCommunity =
  | (Extract<SubmitOutcome, { ok: true }> & { readonly streak: Streak | null })
  | Extract<SubmitOutcome, { ok: false }>;

/**
 * submitAttempt, plus the community counters when (and only when) the attempt is the user's
 * first scored one for the day. A repeat returns the stored result and the current streak.
 */
export async function submitAndRecord(
  store: CommunityStore,
  day: Day,
  userId: string | undefined,
  placements: unknown,
  now: Date
): Promise<SubmitWithCommunity> {
  const outcome = await submitAttempt(store, day, userId, placements);
  if (!outcome.ok || userId === undefined)
    return outcome as SubmitWithCommunity;
  if (outcome.fresh) {
    const streak = await recordFirstAttempt(store, userId, outcome.result, now);
    return { ...outcome, streak };
  }
  return { ...outcome, streak: await currentStreak(store, userId, now) };
}

// ---- Reading ----

function toCount(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/**
 * The aggregates for a day, for a user who already played it. Null when the user has no scored
 * result (or is logged out): the community view is a reward, not a spoiler. The answer holds
 * counts only: no user ids, no one's placements.
 */
export async function loadCommunity(
  store: CommunityStore,
  day: Day,
  userId: string | undefined
): Promise<CommunityResponse | null> {
  if (userId === undefined) return null;
  const mine = await readResult(store, day.id, userId);
  if (mine === null) return null;

  const [heatRaw, stats, scores] = await Promise.all([
    store.getAll(heatKey(day.id)),
    store.getAll(statsKey(day.id)),
    store.getAll(scoresKey(day.id)),
  ]);

  const heat = Object.fromEntries(
    HEAT_TOOLS.map((tool) => [tool, new Array<number>(CELLS).fill(0)])
  ) as Record<HeatTool, number[]>;
  for (const [field, value] of Object.entries(heatRaw)) {
    const [tool, cellText] = field.split(':');
    const cell = Number(cellText);
    if (
      tool !== undefined &&
      isHeatTool(tool) &&
      Number.isInteger(cell) &&
      cell >= 0 &&
      cell < CELLS
    ) {
      heat[tool][cell] = toCount(value);
    }
  }

  const players = toCount(stats['players']);
  const yourScore = mine.stats.score;
  let lower = 0;
  for (const [score, count] of Object.entries(scores)) {
    if (Number(score) < yourScore) lower += toCount(count);
  }
  const others = players - 1;
  return {
    type: 'community',
    dayId: day.id,
    players,
    passed: toCount(stats['passed']),
    yourScore,
    beatPercent:
      others > 0 ? Math.min(100, Math.floor((100 * lower) / others)) : null,
    heat,
  };
}
