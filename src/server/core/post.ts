import { context, reddit } from '@devvit/web/server';
import { resetGameState } from './state';

export const createPost = async () => {
  const { subredditName } = context;
  if (!subredditName) {
    throw new Error('subredditName is required');
  }

  const post = await reddit.submitCustomPost({
    splash: {
      appDisplayName: 'heavensdrawing',
    },
    subredditName: subredditName,
    title: 'heavensdrawing',
  });

  try {
    await resetGameState(post.id);
  } catch (error) {
    console.error(`Failed to initialize game state for post ${post.id}`, error);
  }

  return post;
};
