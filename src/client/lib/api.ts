import type {
  ApiErrorResponse,
  DrawingSubmissionPayload,
  GameStateResponse,
  PromptSubmissionPayload,
  SubmissionResponse,
} from '../../shared/types/api';

const JSON_HEADERS = {
  'Content-Type': 'application/json',
};

const parseJson = async <T>(response: Response): Promise<T> => {
  const text = await response.text();
  return text.length ? (JSON.parse(text) as T) : ({} as T);
};

const handleResponse = async <T>(response: Response): Promise<T> => {
  if (response.ok) {
    return parseJson<T>(response);
  }

  let message = `Request failed with status ${response.status}`;
  try {
    const errorBody = await parseJson<ApiErrorResponse>(response);
    if (errorBody?.message) {
      message = errorBody.message;
    }
  } catch (error) {
    console.error('Failed to parse API error response', error);
  }
  throw new Error(message);
};

export const fetchGameState = async (): Promise<GameStateResponse> => {
  const response = await fetch('/api/state', {
    method: 'GET',
    cache: 'no-store',
  });
  return handleResponse<GameStateResponse>(response);
};

export const submitPrompt = async (
  payload: PromptSubmissionPayload
): Promise<SubmissionResponse> => {
  const response = await fetch('/api/prompt', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(payload),
  });
  return handleResponse<SubmissionResponse>(response);
};

export const submitDrawing = async (
  payload: DrawingSubmissionPayload
): Promise<SubmissionResponse> => {
  const response = await fetch('/api/drawing', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(payload),
  });
  return handleResponse<SubmissionResponse>(response);
};
