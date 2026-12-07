import type { Placement, SimStats } from './sim';
import type { Streak } from './streak';

export type InitResponse = {
  type: 'init';
  postId: string;
  count: number;
  username: string;
};

export type IncrementResponse = {
  type: 'increment';
  postId: string;
  count: number;
};

export type DecrementResponse = {
  type: 'decrement';
  postId: string;
  count: number;
};

// ---- Destroy the City API ----

/** Largest request body the server reads for a submission, in characters. */
export const MAX_SUBMIT_BODY = 2048;

/** A scored attempt, as stored by the server. The score comes from the server's own run. */
export type StoredResult = {
  readonly dayId: string;
  /** What the server's simulation reported. Never a number sent by the client. */
  readonly stats: SimStats;
  /** The validated, canonical placements that produced it. */
  readonly placements: readonly Placement[];
};

/** GET /api/day */
export type DayResponse = {
  type: 'day';
  /** The catalog day this post is tied to. The client looks it up in the shared catalog. */
  dayId: string;
  /** False for logged-out users: they can only practice. */
  canScore: boolean;
  /** The user's scored result for this day, if they already played. */
  result: StoredResult | null;
  /** The user's own streak (as of today), if they have one. */
  streak?: Streak | null;
};

/** POST /api/submit. The body carries nothing but the placements. */
export type SubmitRequest = {
  placements: readonly Placement[];
};

export type SubmitResponse = {
  type: 'submit';
  /** True if this call created the result. False if the user had already played. */
  fresh: boolean;
  result: StoredResult;
  /** The user's streak after this attempt. */
  streak?: Streak | null;
};

/** The tools that go on a cell and so show up on the heatmap (Wind has no cell). */
export const HEAT_TOOLS = ['spark', 'meteor', 'rain', 'bulldozer'] as const;
export type HeatTool = (typeof HEAT_TOOLS)[number];

/**
 * GET /api/community: aggregates for the post's day. Only sent to a user who already has a
 * scored result (no spoilers). It holds no usernames and no one's placements, only counts.
 */
export type CommunityResponse = {
  type: 'community';
  dayId: string;
  /** Players with a scored result. */
  players: number;
  /** Players who passed the mission. */
  passed: number;
  /** The caller's own score. */
  yourScore: number;
  /**
   * Percent of the OTHER players this score beat (strictly lower scores), 0 to 100.
   * Null when the caller is the only player so far.
   */
  beatPercent: number | null;
  /** Per tool, how many players put it on each cell: 144 counts, row-major. */
  heat: Record<HeatTool, number[]>;
};

export type ApiError = {
  status: 'error';
  message: string;
};
