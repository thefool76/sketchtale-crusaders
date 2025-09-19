import { redis } from '@devvit/web/server';
import { randomUUID } from 'crypto';
import type {
  GameState,
  PromptSubmissionPayload,
  DrawingSubmissionPayload,
} from '../../shared/types/api';
import type { TimelineEntry } from '../../shared/types/timeline';

const GAME_KEY_PREFIX = 'heavensdrawing:game:';

const formatTimestampLabel = (date: Date) =>
  new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);

const addHours = (iso: string, hours: number) => {
  const current = new Date(iso);
  current.setHours(current.getHours() + hours);
  return current.toISOString();
};

const ensureUniqueParticipant = (participants: string[], username: string) => {
  if (!participants.includes(username)) {
    return [...participants, username];
  }
  return participants;
};

const gameKey = (postId: string) => `${GAME_KEY_PREFIX}${postId}`;

interface PersistedGameState {
  timeline: TimelineEntry[];
  nextAction: 'prompt' | 'draw';
  participants: string[];
  revealAvailableAtISO: string | null;
  revealExpiresAtISO: string | null;
  lastUpdatedISO: string;
}

const createDefaultState = (): PersistedGameState => {
  const nowIso = new Date().toISOString();
  return {
    timeline: [],
    nextAction: 'prompt',
    participants: [],
    revealAvailableAtISO: null,
    revealExpiresAtISO: null,
    lastUpdatedISO: nowIso,
  };
};

const persistState = async (postId: string, state: PersistedGameState) => {
  await redis.set(gameKey(postId), JSON.stringify(state));
};

const parseState = (raw: string | null | undefined): PersistedGameState => {
  if (!raw) return createDefaultState();
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedGameState>;
    return {
      ...createDefaultState(),
      ...parsed,
      timeline: Array.isArray(parsed.timeline) ? (parsed.timeline as TimelineEntry[]) : [],
      participants: Array.isArray(parsed.participants) ? (parsed.participants as string[]) : [],
      nextAction: parsed.nextAction === 'draw' ? 'draw' : 'prompt',
      revealExpiresAtISO:
        typeof parsed.revealExpiresAtISO === 'string'
          ? parsed.revealExpiresAtISO
          : parsed.revealAvailableAtISO
            ? addHours(parsed.revealAvailableAtISO, 24)
            : null,
    };
  } catch (error) {
    console.error('Failed to parse stored game state, resetting.', error);
    return createDefaultState();
  }
};

export class GameStateError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export const loadGameState = async (postId: string): Promise<GameState> => {
  const persisted = parseState(await redis.get(gameKey(postId)));
  return {
    postId,
    ...persisted,
  };
};

const persistAndReturn = async (postId: string, state: PersistedGameState): Promise<GameState> => {
  await persistState(postId, state);
  return {
    postId,
    ...state,
  };
};

const MAX_TIMELINE_ENTRIES = 200;

const pruneTimeline = (timeline: TimelineEntry[]): TimelineEntry[] => {
  if (timeline.length <= MAX_TIMELINE_ENTRIES) return timeline;
  return timeline.slice(timeline.length - MAX_TIMELINE_ENTRIES);
};

export const submitPromptEntry = async (
  postId: string,
  username: string | null,
  payload: PromptSubmissionPayload
): Promise<GameState> => {
  const state = parseState(await redis.get(gameKey(postId)));
  const author = username ?? 'anonymous';
  const trimmed = payload.text.trim();
  if (!trimmed) {
    throw new GameStateError('Prompt text is required.', 400);
  }

  const now = new Date();
  const baseUpdate = {
    timestampLabel: formatTimestampLabel(now),
    createdAtISO: now.toISOString(),
  };

  if (payload.entryId) {
    const index = state.timeline.findIndex((entry) => entry.id === payload.entryId);
    if (index === -1 || state.timeline[index]?.type !== 'prompt') {
      throw new GameStateError('Prompt entry not found for editing.', 404);
    }

    state.timeline[index] = {
      ...state.timeline[index],
      text: trimmed,
      author,
      ...baseUpdate,
    };
  } else {
    if (state.participants.includes(author)) {
      throw new GameStateError(
        'You already submitted this round. Please wait for the next one.',
        403
      );
    }

    if (state.nextAction !== 'prompt') {
      throw new GameStateError('Not accepting prompts right now. Wait for the next turn.', 409);
    }

    const entry: TimelineEntry = {
      id: randomUUID(),
      type: 'prompt',
      author,
      text: trimmed,
      promptId: null,
      createdAtISO: baseUpdate.createdAtISO,
      timestampLabel: baseUpdate.timestampLabel,
    };

    state.timeline = pruneTimeline([...state.timeline, entry]);
    state.nextAction = 'draw';

    if (!state.revealAvailableAtISO) {
      const revealUnlockISO = addHours(baseUpdate.createdAtISO, 24);
      state.revealAvailableAtISO = revealUnlockISO;
      state.revealExpiresAtISO = addHours(revealUnlockISO, 24);
    } else if (!state.revealExpiresAtISO) {
      state.revealExpiresAtISO = addHours(state.revealAvailableAtISO, 24);
    }
  }

  state.participants = ensureUniqueParticipant(state.participants, author);
  state.lastUpdatedISO = baseUpdate.createdAtISO;

  return persistAndReturn(postId, state);
};

export const submitDrawingEntry = async (
  postId: string,
  username: string | null,
  payload: DrawingSubmissionPayload
): Promise<GameState> => {
  const state = parseState(await redis.get(gameKey(postId)));
  if (state.nextAction !== 'draw') {
    throw new GameStateError('Not accepting drawings right now. Wait for the next turn.', 409);
  }

  const image = payload.image?.trim();
  if (!image) {
    throw new GameStateError('Drawing payload is missing.', 400);
  }

  const author = username ?? 'anonymous';
  if (state.participants.includes(author)) {
    throw new GameStateError(
      'You already submitted this round. Please wait for the next one.',
      403
    );
  }

  const now = new Date();
  const entry: TimelineEntry = {
    id: randomUUID(),
    type: 'drawing',
    author,
    image,
    promptId: payload.promptId ?? null,
    createdAtISO: now.toISOString(),
    timestampLabel: formatTimestampLabel(now),
  };

  state.timeline = pruneTimeline([...state.timeline, entry]);
  state.nextAction = 'prompt';
  state.participants = ensureUniqueParticipant(state.participants, author);
  state.lastUpdatedISO = entry.createdAtISO;

  return persistAndReturn(postId, state);
};

export const resetGameState = async (postId: string): Promise<GameState> => {
  const state = createDefaultState();
  return persistAndReturn(postId, state);
};
