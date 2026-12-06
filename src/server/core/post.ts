import { reddit } from '@devvit/web/server';
import { DEMO_DAY_ID } from '../../shared/days';
import { registerPostDay } from './attempts';
import { redisStore } from './redis-store';

/**
 * Creates a post and ties it to a catalog day. The demo post always gets the FIXED demo day,
 * never "today": judging runs Dec 9-16. A real scheduler would pass the day for that date.
 */
export const createPost = async (dayId: string = DEMO_DAY_ID) => {
  const post = await reddit.submitCustomPost({
    title: 'destroy-the-city',
  });
  await registerPostDay(redisStore, post.id, dayId);
  return post;
};
