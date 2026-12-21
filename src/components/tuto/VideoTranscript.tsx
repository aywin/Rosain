"use client";

import { useEffect, useState, useMemo, memo, useRef } from "react";
import { MathJax } from "better-react-mathjax";
import { preprocessLatex } from "@/components/admin/utils/latexUtils";

interface TranscriptSegment {
  start: number;
  duration: number;
  text: string;
}

interface VideoTranscriptProps {
  transcript: TranscriptSegment[];
  currentTime: number;
  onSeek?: (time: number) => void;
  language?: string;
  isGenerated?: boolean;
  isMathJaxFormatted?: boolean;
}

// ✅ Composant mémoïsé pour un segment
const TranscriptSegmentItem = memo(({
  segment,
  index,
  isActive,
  onSeek,
  isMathJaxFormatted
}: {
  segment: TranscriptSegment;
  index: number;
  isActive: boolean;
  onSeek?: (time: number) => void;
  isMathJaxFormatted?: boolean;
}) => {
  const renderSegmentText = (text: string) => {
    const hasLatex = /\$|\\\(|\\\[|\\begin\{/.test(text);

    if (!hasLatex && isMathJaxFormatted === false) {
      return <span>{text}</span>;
    }

    const processedText = preprocessLatex(text);

    return (
      <MathJax dynamic inline hideUntilTypeset="first">
        {processedText}
      </MathJax>
    );
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSeek?.(segment.start)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSeek?.(segment.start);
        }
      }}
      className={`flex cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
        isActive ? "bg-brand-50 ring-1 ring-brand-200" : "hover:bg-slate-50"
      }`}
    >
      <span
        className={`mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 font-mono text-xs tabular-nums ${
          isActive ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-500"
        }`}
      >
        {formatTime(segment.start)}
      </span>

      <div className={`flex-1 text-sm leading-relaxed ${isActive ? "font-medium text-navy-800" : "text-slate-700"}`}>
        {renderSegmentText(segment.text)}
      </div>
    </div>
  );
});

TranscriptSegmentItem.displayName = 'TranscriptSegmentItem';

export default function VideoTranscript({
  transcript,
  currentTime,
  onSeek,
  language,
  isGenerated,
  isMathJaxFormatted
}: VideoTranscriptProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const lastIndexRef = useRef<number | null>(null);

  // ✅ Synchronisation parfaite - pas d'arrondi artificiel !
  useEffect(() => {
    if (transcript.length === 0) {
      if (lastIndexRef.current !== null) {
        setActiveIndex(null);
        lastIndexRef.current = null;
      }
      return;
    }

    let newIndex: number;

    // Si on est avant le premier segment, activer le premier segment
    if (currentTime < transcript[0].start) {
      newIndex = 0;
    } else {
      // Chercher le segment correspondant
      const foundIndex = transcript.findIndex((seg) => {
        const segmentEnd = seg.start + seg.duration;
        return currentTime >= seg.start && currentTime < segmentEnd;
      });

      // Si aucun segment trouvé, garder le dernier segment actif
      newIndex = foundIndex === -1 ? transcript.length - 1 : foundIndex;
    }

    // ✅ Ne mettre à jour QUE si l'index a vraiment changé
    if (newIndex !== lastIndexRef.current) {
      setActiveIndex(newIndex);
      lastIndexRef.current = newIndex;
    }
  }, [currentTime, transcript]);

  const getLanguageFlag = (lang?: string) => {
    const flags: Record<string, string> = {
      fr: '🇫🇷',
      en: '🇬🇧',
      es: '🇪🇸',
      de: '🇩🇪',
      it: '🇮🇹',
      pt: '🇵🇹',
      ar: '🇸🇦',
    };
    return flags[lang || ''] || '🌐';
  };

  if (!transcript || transcript.length === 0) {
    return (
      <div className="card mb-8 mt-6 w-full p-6 text-center text-slate-500">
        <p>Aucune transcription disponible pour cette vidéo</p>
      </div>
    );
  }

  return (
    <div className="card mb-4 mt-5 w-full overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5">
        <div role="tablist" className="flex gap-6">
          <span role="tab" aria-selected="true" className="-mb-px border-b-2 border-brand-700 py-3 text-sm font-bold text-brand-800">
            Transcription
          </span>
        </div>
        <p className="py-3 text-xs text-slate-500">Cliquez sur un passage pour y aller dans la vidéo</p>
      </div>

      <div className="max-h-72 space-y-1 overflow-y-auto p-3 md:p-4">
        {transcript.map((segment, index) => (
          <TranscriptSegmentItem
            key={index}
            segment={segment}
            index={index}
            isActive={index === activeIndex}
            onSeek={onSeek}
            isMathJaxFormatted={isMathJaxFormatted}
          />
        ))}
      </div>
    </div>
  );
}