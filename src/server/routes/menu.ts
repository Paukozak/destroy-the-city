import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { dayIdForTarget, resetResult } from '../core/attempts';
import { createDailyPost } from '../core/daily';
import { createPost } from '../core/post';
import { resetCommunityDay } from '../core/community';
import { DAY_IDS, DEMO_DAY_ID, getDay } from '../../shared/days';
import { redisStore } from '../core/redis-store';

export const menu = new Hono();

const postUrl = (postId: string): string =>
  `https://reddit.com/r/${context.subredditName}/comments/${postId}`;

/** "Create demo post": always the FIXED demo day (DEMO_DAY_ID), never today's. */
menu.post('/post-create', async (c) => {
  try {
    const post = await createPost(DEMO_DAY_ID);
    return c.json<UiResponse>({ navigateTo: postUrl(post.id) }, 200);
  } catch (error) {
    console.error(`Error creating demo post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create demo post' }, 200);
  }
});

/**
 * "Create today's post": the same thing the daily scheduler does, by hand. It shares the
 * once-per-date guard, so pressing it when today's post exists only opens that post.
 */
menu.post('/post-create-today', async (c) => {
  try {
    const outcome = await createDailyPost(redisStore, new Date(), (dayId) =>
      createPost(dayId)
    );
    if (outcome.postId === null) {
      return c.json<UiResponse>(
        { showToast: "Today's post is being created. Try again in a moment." },
        200
      );
    }
    return c.json<UiResponse>({ navigateTo: postUrl(outcome.postId) }, 200);
  } catch (error) {
    console.error(`Error creating today's post: ${error}`);
    return c.json<UiResponse>(
      { showToast: "Failed to create today's post" },
      200
    );
  }
});

/**
 * "Create post for day...": asks for a day id in a form. The form's own endpoint
 * (routes/forms.ts) validates it against the catalog and creates the post.
 */
menu.post('/post-create-day', (c) => {
  const list = DAY_IDS.map((id) => `${id} ${getDay(id)?.title ?? ''}`.trim());
  return c.json<UiResponse>(
    {
      showForm: {
        name: 'createDayPost',
        form: {
          title: 'Create post for day',
          description: 'Makes a real post tied to this catalog day.',
          acceptLabel: 'Create post',
          fields: [
            {
              type: 'string',
              name: 'dayId',
              label: 'Day id',
              helpText: list.join(' | '),
              required: true,
            },
          ],
        },
      },
    },
    200
  );
});

menu.post('/example-form', async (c) => {
  return c.json<UiResponse>(
    {
      showForm: {
        name: 'exampleForm',
        form: {
          title: 'Example form',
          fields: [{ name: 'message', label: 'Message', type: 'string' }],
        },
      },
    },
    200
  );
});

/**
 * Testing aid, moderators only (devvit.json: forUserType "moderator"). Deletes the caller's
 * OWN scored result for the day of the post the menu was pressed on, or for the demo day if
 * pressed anywhere else. The user is the one in the Devvit context: nothing in the request
 * picks whose result is deleted.
 */
menu.post('/reset-score', async (c) => {
  const { userId } = context;
  if (userId === undefined) {
    return c.json<UiResponse>({ showToast: 'Log in to reset your score' }, 200);
  }
  try {
    const body: unknown = await c.req.json().catch(() => null);
    const targetId = (body as { targetId?: unknown } | null)?.targetId;
    const dayId = await dayIdForTarget(redisStore, targetId);
    if (dayId === null) {
      return c.json<UiResponse>(
        { showToast: 'This post has no playable day' },
        200
      );
    }
    const existed = await resetResult(redisStore, dayId, userId);
    return c.json<UiResponse>(
      {
        showToast: existed
          ? 'Your score was reset. You can play again.'
          : 'You had no score to reset.',
      },
      200
    );
  } catch (error) {
    console.error('Error resetting score:', error);
    return c.json<UiResponse>({ showToast: 'Failed to reset score' }, 200);
  }
});

/**
 * DESTRUCTIVE testing aid, moderators only (devvit.json: forUserType "moderator"). Wipes the
 * community data and every user's result for the DEMO day, so the demo starts clean. The day is
 * fixed on the server: nothing in the request picks what is deleted.
 */
menu.post('/reset-community', async (c) => {
  try {
    await resetCommunityDay(redisStore, DEMO_DAY_ID);
    return c.json<UiResponse>(
      {
        showToast:
          'Community data and all results for the demo day were deleted.',
      },
      200
    );
  } catch (error) {
    console.error('Error resetting community data:', error);
    return c.json<UiResponse>(
      { showToast: 'Failed to reset community data' },
      200
    );
  }
});
