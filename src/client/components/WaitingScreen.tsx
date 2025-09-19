import React from 'react';
import { Card } from './retroui/Card';
import { Button } from './retroui/Button';
import { Loader2, Users, Sparkles } from 'lucide-react';
import type { TimelineEntry } from '../../shared/types/timeline';
import { cn, normalizeImageSrc, parseIsoDate } from '../lib/utils';

interface WaitingScreenProps {
  latestPrompt?: TimelineEntry | undefined;
  latestDrawing?: TimelineEntry | undefined;
  nextAction: 'prompt' | 'draw';
  onContinue?: (() => void) | undefined;
  onEditPrompt?: (() => void) | undefined;
  onRevealNow?: (() => void) | undefined;
  participants?: string[] | undefined;
  viewerName?: string | null | undefined;
  errorMessage?: string | null | undefined;
  viewerHasPlayed?: boolean | undefined;
  revealAvailableAtISO?: string | null | undefined;
  revealExpiresAtISO?: string | null | undefined;
  continueLoading?: boolean | undefined;
  revealLoading?: boolean | undefined;
}

export const WaitingScreen: React.FC<WaitingScreenProps> = ({
  latestPrompt,
  latestDrawing,
  nextAction,
  onContinue,
  onEditPrompt,
  onRevealNow,
  participants,
  viewerName,
  errorMessage,
  viewerHasPlayed,
  revealAvailableAtISO,
  revealExpiresAtISO,
  continueLoading,
  revealLoading,
}) => {
  const promptText = latestPrompt?.text?.trim() || 'A prompt will drop in shortly.';
  const promptAuthor = latestPrompt?.author;
  const drawingImage = normalizeImageSrc(latestDrawing?.image);
  const drawingAuthor = latestDrawing?.author;

  const alreadyPlayed = viewerHasPlayed ?? false;
  const nextActionLabel =
    nextAction === 'draw' ? 'Draw the prompt for the next reveal.' : 'Describe the latest drawing.';
  const continueButtonLabel = alreadyPlayed
    ? 'You already played'
    : nextAction === 'draw'
      ? "I'm ready to draw"
      : "I'll write the next prompt";
  const revealIsLoading = Boolean(revealLoading);
  const continueIsLoading = Boolean(continueLoading);

  const [now, setNow] = React.useState(() => Date.now());

  React.useEffect(() => {
    if (!revealAvailableAtISO && !revealExpiresAtISO) {
      return;
    }

    if (typeof window === 'undefined') {
      return;
    }

    const intervalId = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(intervalId);
  }, [revealAvailableAtISO, revealExpiresAtISO]);

  const revealAvailableAtMs = React.useMemo(
    () => parseIsoDate(revealAvailableAtISO ?? null),
    [revealAvailableAtISO]
  );
  const revealExpiresAtMs = React.useMemo(
    () => parseIsoDate(revealExpiresAtISO ?? null),
    [revealExpiresAtISO]
  );

  const revealUnlocked = revealAvailableAtMs !== null && now >= revealAvailableAtMs;
  const revealClosed = revealExpiresAtMs !== null && now >= revealExpiresAtMs;
  const revealPending = revealAvailableAtMs !== null && now < revealAvailableAtMs;
  const revealStatusCard = React.useMemo(() => {
    if (revealClosed) {
      return {
        tone: 'closed' as const,
        title: 'Reveal window closed',
        message: 'This chain has wrapped. Keep an eye out for the next relay.',
      };
    }
    if (revealUnlocked) {
      return {
        tone: 'open' as const,
        title: 'Final reveal is live',
        message: 'Dive into the gallery now—once the day ends, this chain retires.',
      };
    }
    if (revealPending) {
      return {
        tone: 'pending' as const,
        title: 'Final reveal queued',
        message: 'We’ll unlock the gallery as soon as the first prompt hits 24 hours.',
      };
    }
    return null;
  }, [revealClosed, revealUnlocked, revealPending]);

  return (
    <div className="min-h-screen bg-orange-300 grid place-items-center p-5">
      <Card className="w-full max-w-2xl bg-orange-200 border border-black/10">
        <Card.Header className="px-6 pt-6 pb-4 space-y-5 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-black/20 bg-white text-orange-500 shadow-inner">
            <Loader2 className="h-9 w-9 animate-spin" />
          </div>

          <Card.Title className="text-2xl font-semibold text-zinc-900">
            Waiting for the next player…
          </Card.Title>
          <Card.Description className="mx-auto max-w-md text-sm text-zinc-600">
            Sit tight while we line up the next collaborator. We&apos;ll ping you as soon as the
            baton is back in your hands.
          </Card.Description>
          {viewerName && (
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              You&apos;re signed in as {viewerName}
            </p>
          )}
        </Card.Header>

        <Card.Content className="px-6 pb-6 space-y-6">
          {errorMessage && (
            <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700">
              {errorMessage}
            </div>
          )}

          {revealStatusCard && (
            <div
              className={cn(
                'rounded-xl border p-5 text-center shadow-sm',
                revealStatusCard.tone === 'closed'
                  ? 'border-black/10 bg-zinc-200'
                  : 'border-black/10 bg-white/80'
              )}
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                {revealStatusCard.title}
              </p>
              <p className="mt-3 text-sm font-medium text-zinc-700">{revealStatusCard.message}</p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-black/10 bg-white/80 p-4 text-left">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                <Sparkles className="h-4 w-4" /> Prompt in play
              </p>
              <p className="mt-3 text-base font-medium text-zinc-900">{promptText}</p>
              {promptAuthor && (
                <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  submitted by {promptAuthor}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-dashed border-black/20 bg-white/70 p-4 text-left">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                <Users className="h-4 w-4" /> Lobby status
              </p>
              <p className="mt-3 text-sm text-zinc-700">
                We&apos;re syncing with the Devvit lobby. Stay nearby—we&apos;ll call on you the
                moment it&apos;s time to keep the tale rolling.
              </p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Next up: {nextAction === 'draw' ? 'Drawing' : 'Prompt'}
              </p>
            </div>
          </div>

          {drawingImage && (
            <div className="rounded-lg border border-black/10 bg-white/80 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Last drawing snapshot
              </p>
              <img
                src={drawingImage}
                alt="Last drawing snapshot"
                className="mt-3 w-full rounded border border-black/10 bg-white"
              />
              {drawingAuthor && (
                <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  drawn by {drawingAuthor}
                </p>
              )}
            </div>
          )}

          {participants && participants.length > 0 && (
            <div className="rounded-lg border border-black/10 bg-white/70 p-4 text-left">
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Players in this chain
              </p>
              <p className="mt-2 text-sm text-zinc-700">{participants.join(', ')}</p>
            </div>
          )}

          {alreadyPlayed && (
            <div className="rounded-lg border border-amber-300 bg-amber-100/80 p-4 text-left">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                You&apos;re on standby
              </p>
              <p className="mt-2 text-sm text-amber-900">
                Thanks for contributing! We&apos;ll nudge you as soon as a fresh round opens.
              </p>
            </div>
          )}

          <div className="rounded-lg border border-black/10 bg-white/80 p-4 text-left">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Coming up next
            </p>
            <p className="mt-3 text-sm text-zinc-700">{nextActionLabel}</p>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            {onRevealNow && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRevealNow}
                loading={revealIsLoading}
                loadingText="Revealing…"
              >
                Reveal Now (dev)
              </Button>
            )}
            {onEditPrompt && nextAction === 'draw' && (
              <Button variant="secondary" size="sm" onClick={onEditPrompt}>
                Edit Prompt
              </Button>
            )}
            {onContinue && (
              <Button
                size="sm"
                onClick={onContinue}
                className="min-w-[160px]"
                disabled={alreadyPlayed}
                loading={continueIsLoading}
                loadingText="Loading…"
              >
                {continueButtonLabel}
              </Button>
            )}
          </div>
        </Card.Content>
      </Card>
    </div>
  );
};
