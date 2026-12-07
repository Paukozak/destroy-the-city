import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { parseDayInput } from '../core/day-input';
import { createPost } from '../core/post';

type ExampleFormValues = {
  message?: string;
};

export const forms = new Hono();

forms.post('/example-submit', async (c) => {
  const { message } = await c.req.json<ExampleFormValues>();
  const trimmedMessage = typeof message === 'string' ? message.trim() : '';

  return c.json<UiResponse>(
    {
      showToast: trimmedMessage
        ? `Form says: ${trimmedMessage}`
        : 'Form submitted with no message',
    },
    200
  );
});

/**
 * The form of "Create post for day...". The day id is checked against the catalog here, on
 * the server: whatever the form sends, only a catalog day gets a post.
 */
forms.post('/create-day-post', async (c) => {
  const body: unknown = await c.req.json().catch(() => null);
  const raw = (body as { dayId?: unknown } | null)?.dayId;
  const parsed = parseDayInput(raw);
  if (!parsed.ok) {
    return c.json<UiResponse>({ showToast: parsed.message }, 200);
  }
  try {
    const post = await createPost(parsed.dayId);
    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post for day ${parsed.dayId}:`, error);
    return c.json<UiResponse>({ showToast: 'Failed to create the post' }, 200);
  }
});
