import React from 'react';
import { Card } from './retroui/Card';
import { Button } from './retroui/Button';
import { Clock, Image as ImageIcon, PencilLine, Trophy } from 'lucide-react';
import type { TimelineEntry } from '../../shared/types/timeline';
import { normalizeImageSrc } from '../lib/utils';

interface FinalRevealScreenProps {
  entries: TimelineEntry[];
  onPlayAgain?: () => void;
  onReturnHome?: () => void;
  playAgainLoading?: boolean;
}

const typeConfig: Record<TimelineEntry['type'], { label: string; icon: React.ElementType }> = {
  prompt: {
    label: 'Prompt',
    icon: PencilLine,
  },
  drawing: {
    label: 'Drawing',
    icon: ImageIcon,
  },
};

export const FinalRevealScreen: React.FC<FinalRevealScreenProps> = ({
  entries,
  onPlayAgain,
  onReturnHome,
  playAgainLoading,
}) => {
  return (
    <div className="min-h-screen bg-orange-300 grid place-items-center p-5">
      <Card className="w-full max-w-4xl bg-orange-200 border border-black/10">
        <Card.Header className="px-6 pt-6 pb-4 space-y-5 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-black/20 bg-white text-yellow-500 shadow-inner">
            <Trophy className="h-9 w-9" />
          </div>

          <Card.Title className="text-3xl font-semibold text-zinc-900">The Tale Unfolds</Card.Title>
          <Card.Description className="mx-auto max-w-2xl text-base text-zinc-700">
            Twenty-four hours of prompts and sketches, woven into a single Devvit story. Scroll the
            timeline to relive every unexpected turn.
          </Card.Description>
        </Card.Header>

        <Card.Content className="px-6 pb-6">
          <div className="relative">
            <ul className="space-y-6">
              {entries.map((entry, index) => {
                const config = typeConfig[entry.type];
                const StepIcon = config.icon;
                const isLast = index === entries.length - 1;
                const imageSrc = entry.type === 'drawing' ? normalizeImageSrc(entry.image) : null;

                return (
                  <li key={`${entry.type}-${index}`} className="relative flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-black bg-white font-semibold text-zinc-900">
                        {index + 1}
                      </div>
                      {!isLast && <div className="mt-1 h-full w-px flex-1 bg-black/20" />}
                    </div>

                    <div className="flex-1 rounded-2xl border border-black/10 bg-white/90 p-5 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">
                          <StepIcon className="h-4 w-4" />
                          {config.label} · {entry.author}
                        </div>
                        {entry.timestampLabel && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500">
                            <Clock className="h-3.5 w-3.5" />
                            {entry.timestampLabel}
                          </span>
                        )}
                      </div>

                      {entry.type === 'prompt' && (
                        <p className="mt-3 text-lg font-medium text-zinc-900">
                          {entry.text || 'Prompt pending…'}
                        </p>
                      )}

                      {entry.type === 'drawing' && (
                        <div className="mt-4">
                          {imageSrc ? (
                            <img
                              key={entry.id}
                              src={imageSrc}
                              alt={`Drawing from ${entry.author}`}
                              className="w-full rounded-lg border border-black/10 bg-white shadow-sm"
                            />
                          ) : (
                            <div className="grid h-56 place-items-center rounded-lg border border-dashed border-black/20 bg-white/70 text-center text-sm text-zinc-500">
                              {entry.text || 'Artwork will appear here once submitted.'}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {onReturnHome && (
              <Button variant="secondary" size="sm" onClick={onReturnHome}>
                Back to Lobby
              </Button>
            )}
            {onPlayAgain && (
              <Button
                size="sm"
                onClick={onPlayAgain}
                className="min-w-[160px]"
                loading={Boolean(playAgainLoading)}
                loadingText="Loading…"
              >
                Start a New Chain
              </Button>
            )}
          </div>
        </Card.Content>
      </Card>
    </div>
  );
};
