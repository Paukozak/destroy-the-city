// Decisions about scoring on the client, as plain functions so they can be tested.
// The server is the judge: the client only decides WHEN to ask it, and notices when the
// local animation and the server's answer disagree.

import type { StoredResult, SubmitResponse } from '../../shared/api';
import type { Placement, SimStats } from '../../shared/sim';

export interface ScoringState {
  /** The server said this user can have a scored attempt (logged in). */
  readonly canScore: boolean;
  /** The user's stored result for this day, if any. */
  readonly result: StoredResult | null;
  /** A submission is on its way right now. */
  readonly inFlight: boolean;
}

/**
 * Should this GO also be sent to the server? Only the first run of a logged-in user who has
 * no result yet. Dev runs, practice runs and runs while another submit is pending never are.
 */
export function shouldSubmit(s: ScoringState, dev: boolean): boolean {
  return !dev && s.canScore && s.result === null && !s.inFlight;
}

/** The two things a player sees: the points and whether the mission was completed. */
export function statsDisagree(local: SimStats, server: SimStats): boolean {
  return (
    local.score !== server.score ||
    local.mission.passed !== server.mission.passed
  );
}

function samePlacements(
  a: readonly Placement[],
  b: readonly Placement[]
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * True if the server's answer to a submission contradicts the local run of the same
 * placements. If the server kept an OLDER attempt (fresh is false) with other placements,
 * the numbers differ for a good reason and that is not a mismatch.
 */
export function isMismatch(
  local: SimStats,
  sent: readonly Placement[],
  response: SubmitResponse
): boolean {
  const comparable =
    response.fresh || samePlacements(sent, response.result.placements);
  return comparable && statsDisagree(local, response.result.stats);
}

/** What the result card is telling the player. */
export type CardMode =
  | 'dev' // dev mode run: never scored
  | 'practice' // a local run that does not count
  | 'saving' // waiting for the server
  | 'failed' // the server could not be reached or refused
  | 'scored' // the server just scored this run
  | 'already'; // the server's stored result from an earlier run

/** How the current run relates to the server. */
export type Save =
  | { readonly status: 'none' }
  | { readonly status: 'sending'; readonly placements: readonly Placement[] }
  | {
      readonly status: 'failed';
      readonly message: string;
      readonly placements: readonly Placement[];
    }
  | { readonly status: 'saved'; readonly fresh: boolean };

export function cardMode(dev: boolean, save: Save): CardMode {
  if (dev) return 'dev';
  switch (save.status) {
    case 'none':
      return 'practice';
    case 'sending':
      return 'saving';
    case 'failed':
      return 'failed';
    case 'saved':
      return save.fresh ? 'scored' : 'already';
  }
}

/** The banner under the title bar, or null when there is nothing to say. */
export function modeBanner(
  dev: boolean,
  canScore: boolean,
  hasResult: boolean
): string | null {
  if (dev) return null; // the dev bar speaks for itself
  if (!canScore) return 'LOG IN TO SCORE. PRACTICE ONLY.';
  if (hasResult) return 'PRACTICE: NOT SCORED.';
  return null;
}
