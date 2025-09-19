import express from 'express';
import { reddit, createServer, context, getServerPort } from '@devvit/web/server';
import { createPost } from './core/post';
import { GameStateError, loadGameState, submitPromptEntry, submitDrawingEntry } from './core/state';
import type { DrawingSubmissionPayload, PromptSubmissionPayload } from '../shared/types/api';

const app = express();

// Middleware for JSON body parsing
app.use(express.json());
// Middleware for URL-encoded body parsing
app.use(express.urlencoded({ extended: true }));
// Middleware for plain text body parsing
app.use(express.text());

const router = express.Router();

const respondWithError = (res: express.Response, error: unknown) => {
  const status = error instanceof GameStateError ? error.status : 400;
  const message = error instanceof Error ? error.message : 'Unknown error';
  if (!(error instanceof GameStateError)) {
    console.error('Unhandled game state error', error);
  }
  res.status(status).json({ status: 'error', message });
};

router.get('/api/state', async (_req, res): Promise<void> => {
  const { postId } = context;
  if (!postId) {
    res.status(400).json({ status: 'error', message: 'postId is required' });
    return;
  }

  try {
    const [state, username] = await Promise.all([
      loadGameState(postId),
      reddit.getCurrentUsername(),
    ]);

    res.json({
      type: 'state',
      state,
      username: username ?? null,
      devRevealEnabled: process.env.NODE_ENV !== 'production',
    });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.post('/api/prompt', async (req, res): Promise<void> => {
  const { postId } = context;
  if (!postId) {
    res.status(400).json({ status: 'error', message: 'postId is required' });
    return;
  }

  const body = req.body as PromptSubmissionPayload;
  if (!body || typeof body.text !== 'string') {
    res.status(400).json({ status: 'error', message: 'Prompt text is required' });
    return;
  }

  try {
    const username = (await reddit.getCurrentUsername()) ?? null;
    const state = await submitPromptEntry(postId, username, body);
    res.json({
      type: 'update',
      state,
    });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.post('/api/drawing', async (req, res): Promise<void> => {
  const { postId } = context;
  if (!postId) {
    res.status(400).json({ status: 'error', message: 'postId is required' });
    return;
  }

  const body = req.body as DrawingSubmissionPayload;

  try {
    const username = (await reddit.getCurrentUsername()) ?? null;
    const state = await submitDrawingEntry(postId, username, body);
    res.json({
      type: 'update',
      state,
    });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.post('/internal/on-app-install', async (_req, res): Promise<void> => {
  try {
    const post = await createPost();

    res.json({
      status: 'success',
      message: `Post created in subreddit ${context.subredditName} with id ${post.id}`,
    });
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    res.status(400).json({
      status: 'error',
      message: 'Failed to create post',
    });
  }
});

router.post('/internal/menu/post-create', async (_req, res): Promise<void> => {
  try {
    const post = await createPost();

    res.json({
      navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
    });
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    res.status(400).json({
      status: 'error',
      message: 'Failed to create post',
    });
  }
});

// Use router middleware
app.use(router);

// Get port from environment variable with fallback
const port = getServerPort();

const server = createServer(app);
server.on('error', (err) => console.error(`server error; ${err.stack}`));
server.listen(port);
