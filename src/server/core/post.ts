import { reddit } from '@devvit/web/server';
import { DEMO_DAY_ID } from '../../shared/days';
import { postTitle } from '../../shared/daily';
import { registerPostDay } from './attempts';
import { redisStore } from './redis-store';

/**
 * Creates a post and ties it to a catalog day. The demo post always gets the FIXED demo day,
 * never "today": judging runs Dec 9-16. The daily post passes the day for its date.
 * The title carries the day's own title ("Destroy the City - Day 003: ACROSS THE ROAD").
 */
export const createPost = async (dayId: string = DEMO_DAY_ID) => {
  const post = await reddit.submitCustomPost({ title: postTitle(dayId) });
  await registerPostDay(redisStore, post.id, dayId);
  return post;
};
