// The two calls the game makes to the server. Failures become Errors with a short message
// the player can read; the details go to the console.

import type {
  ApiError,
  CommunityResponse,
  DayResponse,
  SubmitRequest,
  SubmitResponse,
} from '../shared/api';
import type { Placement } from '../shared/sim';

const TIMEOUT_MS = 15000;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    console.error(`${path} failed`, error);
    throw new Error('Could not reach the server.', { cause: error });
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const message = (body as Partial<ApiError> | null)?.message;
    console.error(`${path} answered ${res.status}`, body);
    throw new Error(
      typeof message === 'string' ? message : `Server error ${res.status}.`
    );
  }
  return body as T;
}

export function fetchDay(): Promise<DayResponse> {
  return call<DayResponse>('/api/day');
}

/** Sends ONLY the placements. The server computes the score. */
export function submitPlacements(
  placements: readonly Placement[]
): Promise<SubmitResponse> {
  const body: SubmitRequest = { placements };
  return call<SubmitResponse>('/api/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** The day's aggregates. The server only answers once this user has a scored result. */
export function fetchCommunity(): Promise<CommunityResponse> {
  return call<CommunityResponse>('/api/community');
}
