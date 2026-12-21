// front/src/components/tuto/VideoControls.tsx
import { FaPlay, FaPause, FaBackward, FaForward, FaStepForward } from "react-icons/fa";

interface VideoControlsProps {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onPlayPause: () => void;
  onSeekForward: () => void;
  onSeekBackward: () => void;
  onNext: () => void;
}

const formatTime = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
};

export default function VideoControls({
  isPlaying,
  currentTime,
  duration,
  onPlayPause,
  onSeekForward,
  onSeekBackward,
  onNext,
}: VideoControlsProps) {
  return (
    <div className="mt-3 flex w-full items-center justify-between gap-2 rounded-xl bg-navy-900 px-3 py-2.5 text-white shadow-md md:px-4 md:py-3">

      {/* Groupe gauche : contrôles de lecture */}
      <div className="flex items-center gap-1.5 md:gap-3">
        <button
          onClick={onSeekBackward}
          className="flex items-center gap-1 rounded-lg border border-white/15 px-2 py-2 transition hover:bg-white/10 md:gap-2 md:px-3"
          title="Reculer de 10 secondes (←)"
          aria-label="Reculer de 10 secondes"
        >
          <FaBackward className="text-base md:text-lg" />
          <span className="text-xs md:text-sm">10s</span>
        </button>

        <button
          onClick={onPlayPause}
          className="flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-2 font-semibold transition hover:bg-brand-500 md:gap-2 md:px-4"
          title={isPlaying ? "Pause (espace)" : "Lecture (espace)"}
          aria-label={isPlaying ? "Pause" : "Lecture"}
        >
          {isPlaying ? (
            <>
              <FaPause className="text-base md:text-lg" />
              {/* Label masqué sur très petits écrans */}
              <span className="hidden sm:inline text-sm">Pause</span>
            </>
          ) : (
            <>
              <FaPlay className="text-base md:text-lg" />
              <span className="hidden sm:inline text-sm">Lecture</span>
            </>
          )}
        </button>

        <button
          onClick={onSeekForward}
          className="flex items-center gap-1 rounded-lg border border-white/15 px-2 py-2 transition hover:bg-white/10 md:gap-2 md:px-3"
          title="Avancer de 10 secondes (→)"
          aria-label="Avancer de 10 secondes"
        >
          <span className="text-xs md:text-sm">10s</span>
          <FaForward className="text-base md:text-lg" />
        </button>
      </div>

      {/* Centre : timer */}
      <div className="font-mono text-xs md:text-sm flex-shrink-0">
        <span className="text-brand-300">{formatTime(currentTime)}</span>
        <span className="text-slate-500 mx-1">/</span>
        <span className="text-slate-400">{formatTime(duration)}</span>
      </div>

      {/* Bouton suivant */}
      <button
        onClick={onNext}
        className="flex flex-shrink-0 items-center gap-1 rounded-lg border border-white/15 px-2.5 py-2 font-semibold transition hover:bg-white/10 md:gap-2 md:px-4"
        title="Élément suivant"
        aria-label="Élément suivant"
      >
        <span className="hidden sm:inline text-sm">Suivant</span>
        <FaStepForward className="text-base md:text-lg" />
      </button>
    </div>
  );
}