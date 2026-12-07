import { Hono } from 'hono';
import { createScheduledPost } from '../core/daily';
import { createPost } from '../core/post';
import { redisStore } from '../core/redis-store';

export const scheduler = new Hono();

/** Run by the cron task (currently removed from devvit.json, see the README). A second run on the same date creates nothing. */
scheduler.post('/daily-post', async (c) => {
  try {
    const outcome = await createScheduledPost(redisStore, new Date(), (dayId) =>
      createPost(dayId)
    );
    if ('skipped' in outcome) {
      console.log(
        `Daily post skipped: ${outcome.date} is before the start date.`
      );
      return c.json({ status: 'ok', created: false, skipped: true }, 200);
    }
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
