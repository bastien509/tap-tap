import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, reddit } from '@devvit/web/server';
import { ensureDailyPost } from '../core/devvit';

export const menu = new Hono();

const urlFor = (postId: string) => `https://www.reddit.com/r/${context.subredditName}/comments/${postId.replace('t3_', '')}`;

menu.post('/daily-post', async (c) => {
  try {
    const { postId, created } = await ensureDailyPost();
    return c.json<UiResponse>({ showToast: created ? 'Today’s route is posted.' : 'Today’s route was already posted.', navigateTo: urlFor(postId) });
  } catch (error) {
    console.error(`daily post failed: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not post today’s route.' }, 400);
  }
});

menu.post('/editor-post', async (c) => {
  try {
    const post = await reddit.submitCustomPost({
      subredditName: context.subredditName!,
      title: '🛠️ Build a route for the city · the most upvoted one becomes Sunday’s puzzle',
      entry: 'default',
      postData: { mode: 'editor' },
    });
    return c.json<UiResponse>({ navigateTo: urlFor(post.id) });
  } catch (error) {
    console.error(`editor post failed: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not create the builder post.' }, 400);
  }
});
