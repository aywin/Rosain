// front/src/components/tuto/ProgressBar.tsx
interface ProgressBarProps {
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
}

export default function ProgressBar({ currentTime, duration, onSeek }: ProgressBarProps) {
  const percentage = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="mt-4 w-full">
      <input
        type="range"
        min={0}
        max={duration}
        value={Math.min(currentTime, duration || 0)}
        step="any"
        aria-label="Position dans la vidéo"
        onChange={(e) => onSeek(Number(e.target.value))}
        className="w-full h-2 bg-slate-300 rounded-lg appearance-none cursor-pointer
                   [&::-webkit-slider-thumb]:appearance-none
                   [&::-webkit-slider-thumb]:w-4
                   [&::-webkit-slider-thumb]:h-4
                   [&::-webkit-slider-thumb]:rounded-full
                   [&::-webkit-slider-thumb]:bg-brand-600
                   [&::-webkit-slider-thumb]:cursor-pointer
                   [&::-webkit-slider-thumb]:shadow-md
                   [&::-webkit-slider-thumb]:hover:bg-brand-700
                   [&::-moz-range-thumb]:w-4
                   [&::-moz-range-thumb]:h-4
                   [&::-moz-range-thumb]:rounded-full
                   [&::-moz-range-thumb]:bg-brand-600
                   [&::-moz-range-thumb]:border-0
                   [&::-moz-range-thumb]:cursor-pointer
                   "
        style={{
          background: `linear-gradient(to right, #0F766E 0%, #0F766E ${percentage}%, #E2E8F0 ${percentage}%, #E2E8F0 100%)`,
        }}
      />
    </div>
  );
}