import React from 'react';
import { Button } from './components/retroui/Button';
import { Card } from './components/retroui/Card';
import { Play, CheckLine, Undo2, Loader2 } from 'lucide-react';
import { Input } from './components/retroui/Input';
import { DrawingCanvas } from './components/DrawingCanvas';
import { WaitingScreen } from './components/WaitingScreen';
import { FinalRevealScreen } from './components/FinalRevealScreen';
import { MusicToggle } from './components/MusicToggle';
import type { TimelineEntry } from '../shared/types/timeline';
import type { GameState } from '../shared/types/api';
import { fetchGameState, submitDrawing, submitPrompt } from './lib/api';
import { parseIsoDate } from './lib/utils';

type Screen = 'welcome' | 'prompt' | 'waiting' | 'draw' | 'reveal';
type ActionKey = 'join' | 'next' | 'reveal' | 'playAgain';

const getLatestEntryOfType = (
  timeline: TimelineEntry[],
  type: TimelineEntry['type']
): TimelineEntry | undefined => {
  for (let index = timeline.length - 1; index >= 0; index -= 1) {
    if (timeline[index]?.type === type) {
      return timeline[index];
    }
  }
  return undefined;
};

// DEV_MODE_START: Hackathon helper toggle. Remove after event.
interface DevModeToggleProps {
  enabled: boolean;
  onToggle: () => void;
}

const DevModeToggle: React.FC<DevModeToggleProps> = ({ enabled, onToggle }) => {
  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={onToggle}
        className={`rounded-full border-2 border-black px-4 py-1.5 text-sm font-semibold shadow-sm transition hover:-translate-y-0.5 ${enabled ? 'bg-yellow-400 text-black' : 'bg-white text-zinc-700'}`}
      >
        {enabled ? 'Dev Mode • ON' : 'Dev Mode • OFF'}
      </button>
      <span className="rounded-full bg-black/80 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-yellow-200 shadow">
        Hackathon Toggle
      </span>
    </div>
  );
};
// DEV_MODE_END

export const App = () => {
  const [screen, setScreen] = React.useState<Screen>('welcome');
  const [promptInput, setPromptInput] = React.useState('');
  const [editingEntryId, setEditingEntryId] = React.useState<string | null>(null);
  const [gameState, setGameState] = React.useState<GameState | null>(null);
  const [viewer, setViewer] = React.useState<string | null>(null);
  const [devRevealEnabled, setDevRevealEnabled] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [actionLoading, setActionLoading] = React.useState<ActionKey | null>(null);
  const [now, setNow] = React.useState(() => Date.now());
  // DEV_MODE_START: Hackathon helper state. Remove after event.
  const [devMode, setDevMode] = React.useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('heavensdrawing.devMode') === '1';
  });

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (devMode) {
      window.localStorage.setItem('heavensdrawing.devMode', '1');
    } else {
      window.localStorage.removeItem('heavensdrawing.devMode');
    }
  }, [devMode]);
  // DEV_MODE_END

  const timeline = React.useMemo(() => gameState?.timeline ?? [], [gameState?.timeline]);
  const nextAction = gameState?.nextAction ?? 'prompt';

  const latestPromptEntry = React.useMemo(
    () => getLatestEntryOfType(timeline, 'prompt'),
    [timeline]
  );
  const latestDrawingEntry = React.useMemo(
    () => getLatestEntryOfType(timeline, 'drawing'),
    [timeline]
  );

  const viewerHasPlayed = !!(viewer && gameState?.participants.includes(viewer));

  const participationLocked = viewerHasPlayed && !devMode;
  const devFeaturesActive = devMode && devRevealEnabled;
  const showContinueButton = !participationLocked || devMode;

  React.useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const intervalId = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const revealAvailableAtMs = React.useMemo(
    () => parseIsoDate(gameState?.revealAvailableAtISO ?? null),
    [gameState?.revealAvailableAtISO]
  );
  const revealExpiresAtMs = React.useMemo(
    () => parseIsoDate(gameState?.revealExpiresAtISO ?? null),
    [gameState?.revealExpiresAtISO]
  );

  const revealUnlocked = revealAvailableAtMs !== null && now >= revealAvailableAtMs;
  const revealClosed = revealExpiresAtMs !== null && now >= revealExpiresAtMs;
  const revealWindowActive = revealUnlocked && !revealClosed;
  const devRevealAccess = devFeaturesActive && !revealClosed;

  const applyState = React.useCallback((state: GameState) => {
    setGameState(state);
  }, []);

  const refreshState = React.useCallback(async (): Promise<GameState | null> => {
    try {
      const response = await fetchGameState();
      applyState(response.state);
      setViewer(response.username);
      setDevRevealEnabled(response.devRevealEnabled);
      setError(null);
      return response.state;
    } catch (err) {
      console.error('Failed to load game state', err);
      const message = err instanceof Error ? err.message : 'Failed to load game state';
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyState]);

  React.useEffect(() => {
    void refreshState();
  }, [refreshState]);

  const routeToCurrentTurn = React.useCallback(
    (state?: GameState | null) => {
      const target = state ?? gameState;
      if (!target) {
        return;
      }

      if (participationLocked) {
        setScreen('waiting');
        return;
      }

      if (target.timeline.length === 0 && target.nextAction === 'prompt') {
        setScreen('prompt');
        return;
      }

      setScreen(target.nextAction === 'prompt' ? 'prompt' : 'draw');
    },
    [gameState, participationLocked]
  );

  const clearActionLoading = React.useCallback((key: ActionKey) => {
    setActionLoading((current) => (current === key ? null : current));
  }, []);

  const handleJoinGame = React.useCallback(async () => {
    setActionLoading('join');
    try {
      const state = await refreshState();
      setPromptInput('');
      setEditingEntryId(null);
      if (!state) return;
      routeToCurrentTurn(state);
    } finally {
      clearActionLoading('join');
    }
  }, [refreshState, routeToCurrentTurn, clearActionLoading]);

  const handleSubmitPrompt = React.useCallback(
    async (event?: React.FormEvent<HTMLFormElement>) => {
      event?.preventDefault();
      const trimmed = promptInput.trim();
      if (!trimmed || submitting) return;

      if (participationLocked) {
        setError('You already played this round. Hang tight for the next one!');
        setScreen('waiting');
        return;
      }

      setSubmitting(true);
      try {
        const response = await submitPrompt({
          text: trimmed,
          entryId: editingEntryId,
        });
        applyState(response.state);
        setPromptInput('');
        setEditingEntryId(null);
        setScreen('waiting');
        setError(null);
      } catch (err) {
        console.error('Failed to submit prompt', err);
        const message = err instanceof Error ? err.message : 'Failed to submit prompt';
        setError(message);
      } finally {
        setSubmitting(false);
      }
    },
    [promptInput, editingEntryId, submitting, participationLocked, applyState]
  );

  const handleSaveDrawing = React.useCallback(
    async (dataUrl: string) => {
      if (submitting) return;

      if (participationLocked) {
        setError('You already played this round. Hang tight for the next one!');
        setScreen('waiting');
        return;
      }

      setSubmitting(true);
      try {
        const response = await submitDrawing({
          image: dataUrl,
          promptId: latestPromptEntry?.id ?? null,
        });
        applyState(response.state);
        setPromptInput('');
        setEditingEntryId(null);
        setScreen('waiting');
        setError(null);
      } catch (err) {
        console.error('Failed to submit drawing', err);
        const message = err instanceof Error ? err.message : 'Failed to submit drawing';
        setError(message);
      } finally {
        setSubmitting(false);
      }
    },
    [submitting, participationLocked, latestPromptEntry, applyState]
  );

  const handleNextPlayer = React.useCallback(async () => {
    if (participationLocked) {
      setError('You already played this round. Hang tight for the next one!');
      return;
    }
    setActionLoading('next');
    try {
      const state = await refreshState();
      setPromptInput('');
      setEditingEntryId(null);
      if (!state) return;
      routeToCurrentTurn(state);
    } finally {
      clearActionLoading('next');
    }
  }, [participationLocked, refreshState, routeToCurrentTurn, clearActionLoading]);

  const handleEditPrompt = React.useCallback(() => {
    if (!latestPromptEntry) return;
    setPromptInput(latestPromptEntry.text ?? '');
    setEditingEntryId(latestPromptEntry.id);
    setScreen('prompt');
  }, [latestPromptEntry]);

  const handleRevealNow = React.useCallback(async () => {
    if (revealClosed) {
      setError('The reveal window has closed. Watch for the next chain.');
      setScreen('waiting');
      return;
    }

    if (!devRevealAccess && !revealWindowActive) {
      setError('Final reveal is still warming up. Check back once the 24-hour window ends.');
      setScreen('waiting');
      return;
    }

    setActionLoading('reveal');
    try {
      const state = await refreshState();
      if (!state) return;
      setScreen('reveal');
    } finally {
      clearActionLoading('reveal');
    }
  }, [revealClosed, devRevealAccess, revealWindowActive, refreshState, clearActionLoading]);

  const handlePlayAgain = React.useCallback(async () => {
    setActionLoading('playAgain');
    try {
      const state = await refreshState();
      if (!state) return;
      routeToCurrentTurn(state);
    } finally {
      clearActionLoading('playAgain');
    }
  }, [refreshState, routeToCurrentTurn, clearActionLoading]);

  const handleReturnToWaiting = React.useCallback(() => {
    setScreen('waiting');
  }, []);

  React.useEffect(() => {
    if (participationLocked && (screen === 'prompt' || screen === 'draw')) {
      setScreen('waiting');
    }
  }, [participationLocked, screen]);

  React.useEffect(() => {
    if (screen === 'reveal' && revealClosed) {
      setError('The reveal window has closed. Watch for the next chain.');
      setScreen('waiting');
    }
  }, [screen, revealClosed]);

  const errorBanner = error ? (
    <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700">
      {error}
    </div>
  ) : null;

  const attachDevToggle = (content: React.ReactNode) => (
    <>
      {/* DEV_MODE_START: Hackathon helper toggle. Remove after event. */}
      <DevModeToggle enabled={devMode} onToggle={() => setDevMode((prev) => !prev)} />
      {/* DEV_MODE_END */}
      <MusicToggle />
      {content}
    </>
  );

  if (loading && !gameState) {
    return attachDevToggle(
      <div className="min-h-screen bg-orange-300 grid place-items-center p-5">
        <Card className="w-full max-w-sm bg-orange-200 border border-black/10">
          <Card.Content className="space-y-4 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-black/30 bg-white text-orange-500 shadow-inner">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
            <p className="text-lg font-semibold text-zinc-900">Booting the chain…</p>
            <p className="text-sm text-zinc-600">Fetching the latest prompts from Devvit.</p>
          </Card.Content>
        </Card>
      </div>
    );
  }

  if (screen === 'welcome') {
    return attachDevToggle(
      <div className="min-h-screen bg-orange-300 flex items-center justify-center p-6">
        <Card className="w-full max-w-4xl bg-orange-200 border border-black/10 shadow-xl">
          <div className="grid gap-8 p-8 lg:grid-cols-[1.4fr_1fr] lg:items-center">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-black bg-white/80 px-4 py-1 text-xs font-semibold uppercase tracking-wide text-zinc-800 shadow">
                Collaborative sketch relay
              </div>
              <h1 className="font-head text-4xl font-extrabold text-yellow-400 [-webkit-text-stroke:1px_black]">
                SketchTale Crusaders
              </h1>
              <p className="text-lg font-medium text-zinc-800">
                Trade prompts and doodles with fellow Redditors to build the weirdest story a
                24-hour timer will allow.
              </p>
              <ul className="space-y-2 text-sm text-zinc-700">
                <li className="flex items-start gap-2">
                  <span className="mt-1 inline-flex h-2 w-2 shrink-0 rounded-full bg-zinc-900" />
                  1. Add a prompt or sketch as soon as the baton lands on you.
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1 inline-flex h-2 w-2 shrink-0 rounded-full bg-zinc-900" />
                  2. Pass the canvas along—no one knows what the next player will add.
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-1 inline-flex h-2 w-2 shrink-0 rounded-full bg-zinc-900" />
                  3. Return after 24 hours to watch the full chain unfold.
                </li>
              </ul>

              <Button
                className="mt-4 w-full max-w-xs justify-center"
                onClick={handleJoinGame}
                loading={actionLoading === 'join'}
                loadingText="Loading…"
              >
                <Play strokeWidth={2.5} className="mr-2 h-5 w-5" />
                Enter the chain
              </Button>
            </div>

            <div className="space-y-4 rounded-2xl border border-black/10 bg-white/80 p-6 text-left shadow-inner">
              <h2 className="text-lg font-semibold text-zinc-900">What you&apos;ll need</h2>
              <p className="text-sm text-zinc-600">
                Your Reddit handle keeps your spot in line. Once you contribute, you&apos;re locked
                in until the next chain begins.
              </p>
              <div className="rounded-xl border border-black/10 bg-orange-100/80 p-4 text-sm text-zinc-800">
                <p className="font-semibold">Heads-up</p>
                <p className="mt-1">
                  Check back for the reveal or jump into the next chain when it launches.
                </p>
              </div>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (screen === 'prompt') {
    return attachDevToggle(
      <div className="min-h-screen bg-orange-300 flex items-center justify-center p-6">
        <Card className="w-full max-w-3xl bg-orange-200 border border-black/10 shadow-lg">
          <Card.Header className="space-y-4 border-b border-black/10 px-8 pt-8 pb-6 text-left">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Prompt stage
                </p>
                <Card.Title className="text-3xl font-semibold text-zinc-900">
                  Drop your wild idea
                </Card.Title>
              </div>
              <div className="rounded-full border border-black/20 bg-white/70 px-4 py-1 text-sm font-medium text-zinc-700">
                Next up: Drawing handoff
              </div>
            </div>

            <p className="text-sm text-zinc-700">
              Write something vivid enough to guide the next artist, but keep space for their own
              twist.
            </p>
          </Card.Header>

          <Card.Content className="space-y-6 px-8 py-6">
            {errorBanner}

            <form className="space-y-4" onSubmit={(event) => void handleSubmitPrompt(event)}>
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wide text-zinc-600">
                  Prompt
                </label>
                <Input
                  type="text"
                  placeholder="A raccoon doing karaoke"
                  className="w-full text-base text-left"
                  value={promptInput}
                  onChange={(event) => setPromptInput(event.target.value)}
                />
              </div>

              <Button
                type="submit"
                className="w-full flex items-center justify-center gap-2 px-4 py-2 text-base font-medium"
                disabled={!promptInput.trim() || submitting}
                loading={submitting}
                loadingText="Saving…"
              >
                <CheckLine strokeWidth={2.5} className="h-5 w-5" />
                Lock in prompt
              </Button>
            </form>

            {latestDrawingEntry?.image && (
              <div className="rounded-md border border-dashed border-black/10 bg-white/85 p-4 text-left">
                <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Preview the next artist will follow
                </p>
                <img
                  src={latestDrawingEntry.image}
                  alt="Latest saved drawing preview"
                  className="mt-3 w-full rounded border border-black/10"
                />
                {latestDrawingEntry.author && (
                  <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    drawn by {latestDrawingEntry.author}
                  </p>
                )}
              </div>
            )}
          </Card.Content>
        </Card>
      </div>
    );
  }

  if (screen === 'waiting') {
    return attachDevToggle(
      <WaitingScreen
        nextAction={nextAction}
        onContinue={showContinueButton ? handleNextPlayer : undefined}
        onEditPrompt={nextAction === 'draw' ? handleEditPrompt : undefined}
        onRevealNow={devRevealAccess && timeline.length > 0 ? handleRevealNow : undefined}
        participants={gameState?.participants}
        viewerName={viewer}
        errorMessage={error}
        viewerHasPlayed={participationLocked}
        revealAvailableAtISO={gameState?.revealAvailableAtISO ?? null}
        revealExpiresAtISO={gameState?.revealExpiresAtISO ?? null}
        continueLoading={actionLoading === 'next'}
        revealLoading={actionLoading === 'reveal'}
        {...(latestPromptEntry ? { latestPrompt: latestPromptEntry } : {})}
        {...(latestDrawingEntry ? { latestDrawing: latestDrawingEntry } : {})}
      />
    );
  }

  if (screen === 'reveal') {
    const revealAccessible = devRevealAccess || revealWindowActive;

    if (!revealAccessible) {
      return attachDevToggle(
        <div className="min-h-screen bg-orange-300 grid place-items-center p-5">
          <Card className="w-full max-w-md bg-orange-200 border border-black/10">
            <Card.Content className="space-y-4 text-center py-8">
              <p className="text-lg font-semibold text-zinc-900">Final reveal unavailable</p>
              <p className="text-sm text-zinc-600">
                This gallery is either warming up or has already closed. Check the lobby for the
                next chain.
              </p>
              <Button size="sm" onClick={() => setScreen('waiting')}>
                Back to Waiting Room
              </Button>
            </Card.Content>
          </Card>
        </div>
      );
    }

    return attachDevToggle(
      <FinalRevealScreen
        entries={timeline}
        onPlayAgain={handlePlayAgain}
        onReturnHome={() => setScreen('welcome')}
        playAgainLoading={actionLoading === 'playAgain'}
      />
    );
  }

  return attachDevToggle(
    <div className="min-h-screen bg-orange-300 grid place-items-center p-5">
      <Card className="w-full max-w-3xl bg-orange-200 border border-black/10">
        <Card.Header className="px-6 pt-6 pb-4 space-y-1">
          <Card.Title className="text-2xl font-semibold text-zinc-900">Draw the Prompt</Card.Title>
          <Card.Description className="text-sm text-zinc-600">
            Use the tools below to bring the prompt to life, then save when you&apos;re ready.
          </Card.Description>
        </Card.Header>

        <Card.Content className="px-6 pb-6 space-y-6">
          {errorBanner}

          <DrawingCanvas prompt={latestPromptEntry?.text ?? ''} onSave={handleSaveDrawing} />

          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={handleReturnToWaiting} className="gap-2">
              <Undo2 className="h-4 w-4" />
              Return to Waiting
            </Button>
          </div>
        </Card.Content>
      </Card>
    </div>
  );
};
