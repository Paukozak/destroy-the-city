import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import { MAX_SUBMIT_BODY } from '../../shared/api';
import type {
  ApiError,
  CommunityResponse,
  DayResponse,
  DecrementResponse,
  IncrementResponse,
  InitResponse,
  SubmitResponse,
} from '../../shared/api';
import { dayForPost, loadDay, parseSubmitBody } from '../core/attempts';
import {
  currentStreak,
  loadCommunity,
  submitAndRecord,
} from '../core/community';
import { redisStore } from '../core/redis-store';

type ErrorResponse = ApiError;

export const api = new Hono();

api.get('/init', async (c) => {
  const { postId } = context;

  if (!postId) {
    console.error('API Init Error: postId not found in devvit context');
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required but missing from context',
      },
      400
    );
  }

  try {
    const [count, username] = await Promise.all([
      redis.get('count'),
      reddit.getCurrentUsername(),
    ]);

    return c.json<InitResponse>({
      type: 'init',
      postId: postId,
      count: count ? parseInt(count) : 0,
      username: username ?? 'anonymous',
    });
  } catch (error) {
    console.error(`API Init Error for post ${postId}:`, error);
    let errorMessage = 'Unknown error during initialization';
    if (error instanceof Error) {
      errorMessage = `Initialization failed: ${error.message}`;
    }
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage },
      400
    );
  }
});

api.post('/increment', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required',
      },
      400
    );
  }

  const count = await redis.incrBy('count', 1);
  return c.json<IncrementResponse>({
    count,
    postId,
    type: 'increment',
  });
});

api.post('/decrement', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required',
      },
      400
    );
  }

  const count = await redis.incrBy('count', -1);
  return c.json<DecrementResponse>({
    count,
    postId,
    type: 'decrement',
  });
});

// ---- Destroy the City ----
// The rules live in core/attempts.ts (tested with an in-memory store). These two handlers
// only read the Devvit context, call those functions and turn the outcome into HTTP.

const SERVER_ERROR: ErrorResponse = {
  status: 'error',
  message: 'Something went wrong on the server. Try again.',
};

/** The day this post plays, whether the user already has a scored result, and that result. */
api.get('/day', async (c) => {
  const { postId, userId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'This only works inside a post' },
      400
    );
  }
  try {
    const found = await dayForPost(redisStore, postId);
    if (found === null) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'This post has no playable day' },
        404
      );
    }
    if (found.legacy) {
      console.warn(`Post ${postId} has no day record: playing the demo day`);
    }
    const day = await loadDay(redisStore, found.day, userId);
    return c.json<DayResponse>({
      ...day,
      streak: await currentStreak(redisStore, userId, new Date()),
    });
  } catch (error) {
    console.error(`GET /api/day failed for post ${postId}:`, error);
    return c.json<ErrorResponse>(SERVER_ERROR, 500);
  }
});

/**
 * Scores an attempt. The body is only the placements: the score is computed here, by the
 * shared simulation. A user gets one scored attempt per day; repeats return the stored one.
 */
api.post('/submit', async (c) => {
  const { postId, userId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'This only works inside a post' },
      400
    );
  }
  const declared = Number(c.req.header('content-length') ?? 0);
  if (declared > MAX_SUBMIT_BODY) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'The request body is too large' },
      413
    );
  }
  try {
    const body = parseSubmitBody(await c.req.text());
    if (!body.ok) {
      return c.json<ErrorResponse>(
        { status: 'error', message: body.error },
        400
      );
    }
    const found = await dayForPost(redisStore, postId);
    if (found === null) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'This post has no playable day' },
        404
      );
    }
    // The community counters and the streak are written inside, only for a first attempt.
    const outcome = await submitAndRecord(
      redisStore,
      found.day,
      userId,
      body.placements,
      new Date()
    );
    if (!outcome.ok) {
      return c.json<ErrorResponse>(
        { status: 'error', message: outcome.errors.join(' ') },
        outcome.reason === 'login' ? 401 : 400
      );
    }
    return c.json<SubmitResponse>({
      type: 'submit',
      fresh: outcome.fresh,
      result: outcome.result,
      streak: outcome.streak,
    });
  } catch (error) {
    console.error(`POST /api/submit failed for post ${postId}:`, error);
    return c.json<ErrorResponse>(SERVER_ERROR, 500);
  }
});

/**
 * The day's community aggregates (heatmap, players, pass rate, your rank). Only for a user who
 * already has a scored result for this post's day: before that it answers 403, so nothing
 * about other players' choices leaks before someone has played. Counts only, never names.
 */
api.get('/community', async (c) => {
  const { postId, userId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'This only works inside a post' },
      400
    );
  }
  try {
    const found = await dayForPost(redisStore, postId);
    if (found === null) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'This post has no playable day' },
        404
      );
    }
    const community = await loadCommunity(redisStore, found.day, userId);
    if (community === null) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Play today first to see the community' },
        403
      );
    }
    return c.json<CommunityResponse>(community);
  } catch (error) {
    console.error(`GET /api/community failed for post ${postId}:`, error);
    return c.json<ErrorResponse>(SERVER_ERROR, 500);
  }
});
