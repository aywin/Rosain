// front/src/components/tuto/VideoPlayer.tsx
"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import { FaRobot, FaClock } from "react-icons/fa";
import VideoControls from "./VideoControls";
import ProgressBar from "./ProgressBar";
import QuizOverlay, { Quiz } from "./QuizOverlay";
import { logQuizResponse, logVideoProgress } from "@/helpers/activityTracker";
import { auth } from "@/firebase";
import VideoTranscript from "./VideoTranscript";

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

interface TranscriptSegment {
  start: number;
  duration: number;
  text: string;
}

interface VideoPlayerProps {
  url: string;
  title: string;
  courseId: string;
  videoIdFirestore: string;
  onAssistantClick: () => void;
  onNext: () => void;
  onVideoEnded?: () => void;
  /** Appelé une seule fois quand 90% de la vidéo est atteint */
  onNinetyPercent?: () => void;
  quizzes?: Quiz[];
  transcript?: TranscriptSegment[];
  language?: string;
  isGenerated?: boolean;
  isMathJaxFormatted?: boolean;
  onTimeUpdate?: (time: number) => void;
  initialPosition?: number;
  subject?: string;
}

export default function VideoPlayer({
  url,
  title,
  courseId,
  videoIdFirestore,
  onAssistantClick,
  onNext,
  onVideoEnded,
  onNinetyPercent,
  quizzes = [],
  transcript = [],
  language,
  isGenerated,
  isMathJaxFormatted,
  onTimeUpdate,
  initialPosition = 0,
  subject = "Math",
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const rafRef = useRef<number | null>(null);
  const onNextRef = useRef(onNext);
  const onVideoEndedRef = useRef(onVideoEnded);
  const maxPositionRef = useRef<number>(initialPosition);
  const ninetyPercentFiredRef = useRef<boolean>(false);
  const lastLoggedRef = useRef<number>(0);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isPlayingRef = useRef(false);
  const quizOpenRef = useRef(false);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPlayerReady, setIsPlayerReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentQuiz, setCurrentQuiz] = useState<Quiz | null>(null);
  const [answeredQuizzes, setAnsweredQuizzes] = useState<string[]>([]);
  const [displayedQuizzes, setDisplayedQuizzes] = useState<string[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [savedQuizAnswers, setSavedQuizAnswers] = useState<Record<string, Record<number, number>>>({});
  const [countdown, setCountdown] = useState<number | null>(null);

  const displayedRef = useRef<string[]>([]);
  const savedAnswersRef = useRef<Record<string, Record<number, number>>>({});

  useEffect(() => { onNextRef.current = onNext; }, [onNext]);
  useEffect(() => { onVideoEndedRef.current = onVideoEnded; }, [onVideoEnded]);
  useEffect(() => { displayedRef.current = displayedQuizzes; }, [displayedQuizzes]);
  useEffect(() => { savedAnswersRef.current = savedQuizAnswers; }, [savedQuizAnswers]);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { quizOpenRef.current = currentQuiz !== null; }, [currentQuiz]);

  const getVideoId = (url: string) => {
    const match = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]+)/);
    return match ? match[1] : null;
  };
  const videoId = getVideoId(url);

  useEffect(() => {
    setAnsweredQuizzes([]);
    setDisplayedQuizzes([]);
    setSelectedAnswers({});
    setSavedQuizAnswers({});
    setCurrentQuiz(null);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    cancelCountdown();
    maxPositionRef.current = initialPosition;
    lastLoggedRef.current = 0;
    ninetyPercentFiredRef.current = false;
  }, [videoId, initialPosition]);

  useEffect(() => {
    if (!videoId || !containerRef.current) {
      setError("URL de la vidéo invalide.");
      setIsPlayerReady(false);
      return;
    }

    const onPlayerReady = (event: any) => {
      playerRef.current = event.target;
      const dur = playerRef.current.getDuration();
      setDuration(dur);
      setIsPlayerReady(true);
      setError(null);

      if (initialPosition > 0 && initialPosition < dur - 5) {
        playerRef.current.seekTo(initialPosition, true);
        setCurrentTime(initialPosition);
      }
    };

    const onPlayerStateChange = (event: any) => {
      const state = event.data;
      if (state === window.YT.PlayerState.PLAYING) {
        setIsPlaying(true);
        startProgressLoop();
      } else {
        setIsPlaying(false);
        stopProgressLoop();
      }

      if (state === window.YT.PlayerState.ENDED) {
        stopProgressLoop();
        onVideoEndedRef.current?.();
        startCountdown(3);
      }
    };

    const initPlayer = () => {
      if (!playerRef.current) {
        const mount = document.createElement("div");
        mount.style.width = "100%";
        mount.style.height = "100%";
        containerRef.current!.innerHTML = "";
        containerRef.current!.appendChild(mount);
        new window.YT.Player(mount, {
          videoId,
          playerVars: {
            modestbranding: 1,
            rel: 0,
            iv_load_policy: 3,
            controls: 0,
            disablekb: 1,
            fs: 0,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: { onReady: onPlayerReady, onStateChange: onPlayerStateChange },
        });
      } else {
        playerRef.current.loadVideoById(videoId);
        setCurrentTime(0);
        setDuration(0);
        setIsPlaying(false);
      }
    };

    if (window.YT && window.YT.Player) initPlayer();
    else {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      document.getElementsByTagName("script")[0].parentNode?.insertBefore(
        tag,
        document.getElementsByTagName("script")[0]
      );
      window.onYouTubeIframeAPIReady = initPlayer;
    }

    return () => {
      stopProgressLoop();
      if (playerRef.current?.destroy) playerRef.current.destroy();
      playerRef.current = null;
      cancelCountdown();
      if (containerRef.current) containerRef.current.innerHTML = "";
      setIsPlayerReady(false);
      window.onYouTubeIframeAPIReady = () => { };
    };
  }, [videoId]);

  useEffect(() => {
    if (!duration) return;

    const loop = () => {
      if (playerRef.current?.getCurrentTime) {
        const t = Math.round(playerRef.current.getCurrentTime() * 100) / 100;

        setCurrentTime(t);

        if (onTimeUpdate && Math.abs(t - lastLoggedRef.current) >= 0.5) {
          onTimeUpdate(t);
        }

        checkQuiz(t);

        const user = auth.currentUser;
        if (user && videoIdFirestore) {
          if (t - lastLoggedRef.current >= 15 || t >= duration - 1) {
            if (t > maxPositionRef.current) {
              maxPositionRef.current = t;

              // ⚡ Déclencher onNinetyPercent une seule fois
              if (
                !ninetyPercentFiredRef.current &&
                duration > 0 &&
                t >= duration * 0.9
              ) {
                ninetyPercentFiredRef.current = true;
                onNinetyPercent?.();
              }
              lastLoggedRef.current = t;
              logVideoProgress({
                userId: user.uid,
                videoId: videoIdFirestore,
                courseId,
                minutesWatched: t / 60,
                minutesRemaining: duration / 60 - t / 60,
                lastPosition: t,
                completed: t >= duration - 1,
                updatedAt: new Date(),
              });
            } else {
              lastLoggedRef.current = t;
            }
          }
        }
      }

      if (isPlaying) rafRef.current = requestAnimationFrame(loop);
    };

    if (isPlaying) rafRef.current = requestAnimationFrame(loop);
    return () => stopProgressLoop();
  }, [isPlaying, duration, videoIdFirestore, courseId, onTimeUpdate]);

  const startProgressLoop = () => {
    stopProgressLoop();
    if (isPlaying) rafRef.current = requestAnimationFrame(() => { });
  };

  const stopProgressLoop = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const sortedQuizzes = useMemo(
    () => [...quizzes].sort((a, b) => a.timestamp - b.timestamp),
    [quizzes]
  );

  const checkQuiz = (current: number) => {
    const nextQuiz = sortedQuizzes.find(
      (q) => Math.abs(current - q.timestamp) < 0.5 && !displayedRef.current.includes(q.id)
    );
    if (nextQuiz) {
      setCurrentQuiz(nextQuiz);
      setDisplayedQuizzes((prev) => [...prev, nextQuiz.id]);
      setSelectedAnswers(savedAnswersRef.current[nextQuiz.id] || {});
      playerRef.current.pauseVideo();
      stopProgressLoop();
    }
  };

  const handleAnswerChange = (qIndex: number, aIndex: number) => {
    setSelectedAnswers((prev) => {
      const copy = { ...prev };
      if (aIndex === -1) delete copy[qIndex];
      else copy[qIndex] = aIndex;
      return copy;
    });
  };

  const handleQuizSubmit = (timestamp: number) => {
    if (!currentQuiz) return;
    const user = auth.currentUser;

    const correctAnswers: Record<number, number> = {};
    currentQuiz.questions.forEach((q, i) => {
      correctAnswers[i] = q.answers.findIndex((a) => a.correct);
    });

    const userAnswers = { ...selectedAnswers };
    const total = currentQuiz.questions.length;
    const correctCount = currentQuiz.questions.filter(
      (q, i) => userAnswers[i] === correctAnswers[i]
    ).length;
    const score = Math.round((correctCount / total) * 100);

    if (user && videoIdFirestore) {
      logQuizResponse({
        quizId: currentQuiz.id,
        userId: user.uid,
        videoId: videoIdFirestore,
        courseId,
        userAnswers,
        correctAnswers,
        isCorrect: score,
        submittedAt: new Date(),
      });
    }

    setSavedQuizAnswers((prev) => ({ ...prev, [currentQuiz.id]: selectedAnswers }));
    setAnsweredQuizzes((prev) => [...prev, currentQuiz.id]);
    setSelectedAnswers({});
    setCurrentQuiz(null);

    if (playerRef.current) {
      const newTime = Math.min(timestamp, duration);
      playerRef.current.seekTo(newTime, true);
      setCurrentTime(newTime);
      playerRef.current.playVideo();
      startProgressLoop();
    }
  };

  const handlePlayPause = () => {
    if (!playerRef.current) return;
    const state = playerRef.current.getPlayerState();
    state === window.YT.PlayerState.PLAYING
      ? playerRef.current.pauseVideo()
      : playerRef.current.playVideo();
    state === window.YT.PlayerState.PLAYING ? stopProgressLoop() : startProgressLoop();
  };

  const handleSeek = (newTime: number) => {
    if (!playerRef.current?.seekTo) return;
    newTime = Math.max(0, Math.min(newTime, duration));

    const nextQuiz = sortedQuizzes.find(
      (q) =>
        currentTime < q.timestamp &&
        q.timestamp <= newTime &&
        !answeredQuizzes.includes(q.id)
    );
    if (nextQuiz) {
      setCurrentQuiz(nextQuiz);
      setDisplayedQuizzes((prev) => [...prev, nextQuiz.id]);
      setSelectedAnswers(savedAnswersRef.current[nextQuiz.id] || {});
      playerRef.current.pauseVideo();
      stopProgressLoop();
      playerRef.current.seekTo(nextQuiz.timestamp, true);
      setCurrentTime(nextQuiz.timestamp);
      return;
    }

    setDisplayedQuizzes((prev) =>
      prev.filter((id) => {
        const quiz = sortedQuizzes.find((q) => q.id === id);
        return quiz && newTime < quiz.timestamp;
      })
    );

    playerRef.current.seekTo(newTime, true);
    setCurrentTime(newTime);
  };

  const cancelCountdown = () => {
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setCountdown(null);
  };

  // Un seul décompte à la fois, annulable : « Passer » et « Rester ici » l'arrêtent proprement.
  const startCountdown = (seconds: number) => {
    cancelCountdown();
    let timeLeft = seconds;
    setCountdown(timeLeft);
    countdownRef.current = setInterval(() => {
      timeLeft -= 1;
      if (timeLeft > 0) {
        setCountdown(timeLeft);
      } else {
        cancelCountdown();
        onNextRef.current?.();
      }
    }, 1000);
  };

  // Raccourcis clavier (le clavier natif de YouTube est désactivé) : espace, ← → et K.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName) || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey || quizOpenRef.current || !playerRef.current) return;
      if (e.code === "Space" || e.key === "k") {
        e.preventDefault();
        handlePlayPause();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleSeek((playerRef.current.getCurrentTime?.() ?? 0) + 10);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleSeek((playerRef.current.getCurrentTime?.() ?? 0) - 10);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="relative mx-auto flex w-full max-w-5xl flex-col">
      {error ? (
        <p className="text-red-600 bg-red-50 px-4 py-3 rounded-lg border border-red-200">
          {error}
        </p>
      ) : (
        <>
          {/* ── Vidéo : plein écran sur mobile, 70% sur desktop ── */}
          <div className="overflow-hidden rounded-2xl bg-navy-900 shadow-xl ring-1 ring-navy-900/10">
          <div className="relative aspect-video w-full bg-black">
            <div ref={containerRef} className="pointer-events-none h-full w-full [&_iframe]:h-full [&_iframe]:w-full" />
            {!isPlayerReady && (
              <div className="absolute inset-0 z-[5] grid place-items-center bg-navy-900" role="status" aria-label="Chargement de la vidéo">
                <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-white/20 border-t-brand-400" />
              </div>
            )}
            <div
              className="absolute inset-0 z-10 cursor-pointer"
              onClick={handlePlayPause}
              aria-hidden="true"
            />
          </div>

          <ProgressBar currentTime={currentTime} duration={duration} onSeek={handleSeek} />

          {/* ── Contrôles ── */}
          <VideoControls
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            onPlayPause={handlePlayPause}
            onSeekForward={() => handleSeek(currentTime + 10)}
            onSeekBackward={() => handleSeek(currentTime - 10)}
            onNext={() => onNextRef.current?.()}
          />
          </div>

          {/* ── Décompte avant l'élément suivant ── */}
          {countdown !== null && (
            <div
              className="mt-4 flex w-full flex-col gap-3 rounded-xl border border-brand-200 bg-brand-50 p-3 sm:flex-row sm:items-center sm:justify-between md:p-4"
              role="status"
            >
              <div className="flex items-center gap-3">
                <FaClock className="flex-shrink-0 animate-pulse text-xl text-brand-600" />
                <p className="text-sm font-medium text-navy-800 md:text-base">
                  Élément suivant dans <span className="font-bold text-brand-700">{countdown}</span> s
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={cancelCountdown} className="btn btn-secondary flex-1 sm:flex-none">
                  Rester ici
                </button>
                <button
                  onClick={() => {
                    cancelCountdown();
                    onNextRef.current?.();
                  }}
                  className="btn btn-primary flex-1 sm:flex-none"
                >
                  Passer maintenant
                </button>
              </div>
            </div>
          )}

          {/* ── Titre et actions, sous la vidéo ── */}
          <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <span className="badge bg-brand-100 text-brand-800">Vidéo</span>
              <h2 className="mt-2 text-xl font-extrabold leading-tight text-navy-800 md:text-2xl">{title}</h2>
            </div>
            <button onClick={onAssistantClick} className="btn btn-primary flex-shrink-0">
              <FaRobot className="text-base" />
              Poser une question à l'IA
            </button>
          </div>

          <VideoTranscript
            transcript={transcript}
            currentTime={currentTime}
            onSeek={handleSeek}
            language={language}
            isGenerated={isGenerated}
            isMathJaxFormatted={isMathJaxFormatted}
          />

          {currentQuiz && (
            <QuizOverlay
              quiz={currentQuiz}
              selectedAnswers={selectedAnswers}
              onAnswerChange={handleAnswerChange}
              onSubmit={handleQuizSubmit}
            />
          )}
        </>
      )}
    </div>
  );
}