import { Hono } from 'hono';
import { createDailyPost } from '../core/daily';
import { createPost } from '../core/post';
import { redisStore } from '../core/redis-store';

export const scheduler = new Hono();

/** Fired by the cron task in devvit.json. A second run on the same date creates nothing. */
scheduler.post('/daily-post', async (c) => {
  try {
    const outcome = await createDailyPost(redisStore, new Date(), (dayId) =>
      createPost(dayId)
    );
    console.log(
      outcome.created
        ? `Daily post created for day ${outcome.dayId}: ${outcome.postId}`
        : `Daily post already exists for day ${outcome.dayId}: ${outcome.postId ?? 'being created'}`
    );
    return c.json({ status: 'ok', created: outcome.created }, 200);
  } catch (error) {
    console.error('Daily post failed:', error);
    return c.json({ status: 'error' }, 500);
  }
});
