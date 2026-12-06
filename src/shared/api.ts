import type { Placement, SimStats } from './sim';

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
};

export type ApiError = {
  status: 'error';
  message: string;
};
