import React from 'react';
import { Music2, VolumeX } from 'lucide-react';

const TRACK_SRC = '/music/awesomeness.mp3';
const SAFE_VOLUME = 0.35;

export const MusicToggle: React.FC = () => {
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [enabled, setEnabled] = React.useState(true);
  const [attemptedAutoplay, setAttemptedAutoplay] = React.useState(false);

  React.useEffect(() => {
    const audio = new Audio(TRACK_SRC);
    audio.loop = true;
    audio.volume = SAFE_VOLUME;
    audio.preload = 'auto';
    audioRef.current = audio;

    const tryPlay = () => {
      if (!audioRef.current) return;
      void audioRef.current
        .play()
        .then(() => setAttemptedAutoplay(true))
        .catch(() => {
          setEnabled(false);
          setAttemptedAutoplay(true);
        });
    };

    tryPlay();

    const resumeOnInteraction = () => {
      const element = audioRef.current;
      if (!element) return;
      if (!element.paused) return;
      void element.play().catch(() => {
        setEnabled(false);
      });
      window.removeEventListener('pointerdown', resumeOnInteraction);
      window.removeEventListener('keydown', resumeOnInteraction);
    };

    window.addEventListener('pointerdown', resumeOnInteraction, { once: true });
    window.addEventListener('keydown', resumeOnInteraction, { once: true });

    return () => {
      window.removeEventListener('pointerdown', resumeOnInteraction);
      window.removeEventListener('keydown', resumeOnInteraction);
      audio.pause();
      audioRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (enabled) {
      audio.muted = false;
      if (audio.paused) {
        void audio.play().catch(() => {
          setEnabled(false);
        });
      }
    } else {
      audio.pause();
    }
  }, [enabled]);

  const toggle = () => {
    setEnabled((prev) => !prev);
  };

  const Icon = enabled ? Music2 : VolumeX;
  const label = enabled ? 'Music playing' : 'Music muted';

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      {!attemptedAutoplay && (
        <span className="rounded-full bg-black/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-yellow-200 shadow">
          Loading soundtrack…
        </span>
      )}
      <button
        type="button"
        onClick={toggle}
        className="inline-flex items-center gap-2 rounded-full border-2 border-black bg-white/90 px-3 py-1.5 text-sm font-semibold text-zinc-800 shadow transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
        aria-pressed={enabled}
        aria-label={label}
        title={enabled ? 'Mute background music' : 'Unmute background music'}
      >
        <Icon className="h-4 w-4" />
        {enabled ? 'Music On' : 'Music Off'}
      </button>
    </div>
  );
};
