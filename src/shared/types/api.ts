import type { TimelineEntry } from './timeline';

export type InitResponse = {
  type: 'init';
  postId: string;
  count: number;
  username: string;
};

export type IncrementResponse = {
  type: 'increment';
  postId: string;
  count: number;
};

export type DecrementResponse = {
  type: 'decrement';
  postId: string;
  count: number;
};

export interface ApiErrorResponse {
  status: 'error';
  message: string;
}

export interface GameState {
  postId: string;
  timeline: TimelineEntry[];
  nextAction: 'prompt' | 'draw';
  participants: string[];
  revealAvailableAtISO: string | null;
  revealExpiresAtISO: string | null;
  lastUpdatedISO: string;
}

export interface GameStateResponse {
  type: 'state';
  state: GameState;
  username: string | null;
  devRevealEnabled: boolean;
}

export interface SubmissionResponse {
  type: 'update';
  state: GameState;
}

export interface PromptSubmissionPayload {
  text: string;
  entryId?: string | null;
}

export interface DrawingSubmissionPayload {
  image: string;
  promptId?: string | null;
}
