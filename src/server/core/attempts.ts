// Scoring and the "one scored attempt per user per day" rule, as plain functions.
//
// Nothing here imports Devvit: every function takes a small store (see HashStore), so the
// rules can be tested with an in-memory fake. The real Redis adapter is in redis-store.ts.
//
// REDIS KEYS (Devvit Redis is separate for each installation, so no subreddit prefix):
//
//   dtc:post-day          hash    field = post id (t3_...)   value = catalog day id
//                                 Written once when a post is created (core/post.ts).
//
//   dtc:results:<dayId>   hash    field = user id (t2_...)   value = JSON of StoredResult
//                                 Written once per user per day, with an atomic
//                                 set-if-absent (HSETNX). The first write wins.
//
// The client never sends a score. The server re-runs the shared simulation on the
// placements and stores what its own run says.

import { DEMO_DAY_ID, getDay } from '../../shared/days';
import { MAX_SUBMIT_BODY } from '../../shared/api';
import type { DayResponse, StoredResult } from '../../shared/api';
import {
  FIRE_SOURCES,
  LOADOUT_SIZE,
  simulate,
  validatePlacements,
} from '../../shared/sim';
import type { Day, Placement } from '../../shared/sim';

/** What the rules need from Redis. HSETNX is the atomic one. */
export interface HashStore {
  get(key: string, field: string): Promise<string | undefined>;
  /** Sets the field only if it does not exist yet. True if this call wrote it. */
  setIfAbsent(key: string, field: string, value: string): Promise<boolean>;
  /** Removes one field. True if it existed. */
  delete(key: string, field: string): Promise<boolean>;
}

export const POST_DAY_KEY = 'dtc:post-day';
export const resultsKey = (dayId: string): string => `dtc:results:${dayId}`;

// ---- Which day is a post? ----

/** Ties a post to a catalog day. The first write wins, so a post never changes day. */
export async function registerPostDay(
  store: HashStore,
  postId: string,
  dayId: string
): Promise<void> {
  if (getDay(dayId) === undefined) {
    throw new Error(`Unknown day "${dayId}": it is not in the catalog`);
  }
  await store.setIfAbsent(POST_DAY_KEY, postId, dayId);
}

/**
 * The day a post plays. A post that has no record (created before this existed) plays the
 * demo day, and `legacy` says so. Null means the record names a day the catalog lacks.
 */
export async function dayForPost(
  store: HashStore,
  postId: string
): Promise<{ readonly day: Day; readonly legacy: boolean } | null> {
  const stored = await store.get(POST_DAY_KEY, postId);
  const id = stored ?? DEMO_DAY_ID;
  const day = getDay(id);
  return day === undefined ? null : { day, legacy: stored === undefined };
}

// ---- Stored results ----

function parseStored(raw: string): StoredResult {
  const value: unknown = JSON.parse(raw);
  if (
    typeof value !== 'object' ||
    value === null ||
    typeof (value as { dayId?: unknown }).dayId !== 'string' ||
    typeof (value as { stats?: unknown }).stats !== 'object' ||
    !Array.isArray((value as { placements?: unknown }).placements)
  ) {
    throw new Error('Stored result is corrupt');
  }
  return value as StoredResult;
}

/** The user's scored result for a day, or null. A corrupt record throws, never "no result". */
export async function readResult(
  store: HashStore,
  dayId: string,
  userId: string
): Promise<StoredResult | null> {
  const raw = await store.get(resultsKey(dayId), userId);
  return raw === undefined ? null : parseStored(raw);
}

/** What GET /api/day answers. A logged-out user (no id) can only practice. */
export async function loadDay(
  store: HashStore,
  day: Day,
  userId: string | undefined
): Promise<DayResponse> {
  return {
    type: 'day',
    dayId: day.id,
    canScore: userId !== undefined,
    result:
      userId === undefined ? null : await readResult(store, day.id, userId),
  };
}

/**
 * The day a menu item press refers to. On a post (a t3_ id) it is that post's day. Anywhere
 * else (the subreddit menu, a missing or odd id) it is the demo day.
 */
export async function dayIdForTarget(
  store: HashStore,
  targetId: unknown
): Promise<string | null> {
  if (typeof targetId === 'string' && targetId.startsWith('t3_')) {
    return (await dayForPost(store, targetId))?.day.id ?? null;
  }
  return DEMO_DAY_ID;
}

/**
 * Testing aid: deletes the user's OWN scored result for a day, so they can play it again.
 * It touches one field, `dtc:results:<dayId>` / the given user id, and nothing else. The
 * caller passes the id of the logged-in user from the Devvit context, never one from a body.
 * Returns true if there was a result to delete.
 */
export async function resetResult(
  store: HashStore,
  dayId: string,
  userId: string | undefined
): Promise<boolean> {
  if (userId === undefined) return false;
  return store.delete(resultsKey(dayId), userId);
}

// ---- Submitting ----

export type BodyCheck =
  | { readonly ok: true; readonly placements: unknown }
  | { readonly ok: false; readonly error: string };

/** Checks the raw text of a request body before anything is trusted. */
export function parseSubmitBody(text: string): BodyCheck {
  if (text.length > MAX_SUBMIT_BODY) {
    return { ok: false, error: 'The request body is too large' };
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The request body is not valid JSON' };
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, error: 'The request body must be an object' };
  }
  const placements = (body as { placements?: unknown }).placements;
  if (!Array.isArray(placements)) {
    return { ok: false, error: 'placements must be an array' };
  }
  // A day has 3 tools, so a longer list can never be valid. Say no before looking inside.
  if (placements.length > LOADOUT_SIZE) {
    return { ok: false, error: `At most ${LOADOUT_SIZE} placements` };
  }
  return { ok: true, placements };
}

/** Rebuilds a validated placement with only its own fields, so nothing extra is stored. */
function canonical(p: Placement): Placement {
  switch (p.tool) {
    case 'wind':
      return { tool: 'wind', dir: p.dir };
    case 'bulldozer':
      return {
        tool: 'bulldozer',
        row: p.row,
        col: p.col,
        orientation: p.orientation,
      };
    default:
      return { tool: p.tool, row: p.row, col: p.col };
  }
}

export type SubmitOutcome =
  | {
      readonly ok: true;
      /** True if this call created the result. */
      readonly fresh: boolean;
      readonly result: StoredResult;
    }
  | {
      readonly ok: false;
      /** `login`: no user. `invalid`: the placements cannot be played. */
      readonly reason: 'login' | 'invalid';
      readonly errors: readonly string[];
    };

/**
 * Scores an attempt. One per user per day: the first valid submission is stored, and every
 * later one (a double tap, a retry, two parallel requests) gets that stored result back.
 *
 * `placements` is untrusted: it is whatever the client sent.
 */
export async function submitAttempt(
  store: HashStore,
  day: Day,
  userId: string | undefined,
  placements: unknown
): Promise<SubmitOutcome> {
  if (userId === undefined) {
    return {
      ok: false,
      reason: 'login',
      errors: ['Log in to Reddit to get a scored attempt'],
    };
  }

  const errors = validatePlacements(day, placements);
  if (errors.length > 0) return { ok: false, reason: 'invalid', errors };
  const clean = (placements as Placement[]).map(canonical);
  // Same rule as the GO button: a run needs a fire source.
  if (!clean.some((p) => FIRE_SOURCES.includes(p.tool))) {
    return {
      ok: false,
      reason: 'invalid',
      errors: ['Place a Spark or a Meteor to start the fire'],
    };
  }

  const existing = await readResult(store, day.id, userId);
  if (existing !== null) return { ok: true, fresh: false, result: existing };

  const run = simulate(day, clean);
  if (!run.ok) return { ok: false, reason: 'invalid', errors: run.errors };

  const result: StoredResult = {
    dayId: day.id,
    stats: run.stats,
    placements: clean,
  };
  const wrote = await store.setIfAbsent(
    resultsKey(day.id),
    userId,
    JSON.stringify(result)
  );
  if (wrote) return { ok: true, fresh: true, result };

  // Another request got there between our read and our write. Its result is the one.
  const winner = await readResult(store, day.id, userId);
  if (winner === null) throw new Error('Result vanished after a lost write');
  return { ok: true, fresh: false, result: winner };
}
