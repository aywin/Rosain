"use client";

import { useState } from "react";
import { MathJax } from "better-react-mathjax";
import { FaCheckCircle, FaTimesCircle } from "react-icons/fa";

interface Answer {
  text: string;
  correct: boolean;
}

interface Question {
  text: string;
  answers: Answer[];
}

export interface Quiz {
  id: string;
  videoId: string;
  timestamp: number; // en secondes
  questions: Question[];
}

interface QuizOverlayProps {
  quiz: Quiz;
  selectedAnswers: Record<number, number>;
  onAnswerChange: (qIndex: number, aIndex: number) => void;
  onSubmit: (timestamp: number) => void;
}

export default function QuizOverlay({
  quiz,
  selectedAnswers,
  onAnswerChange,
  onSubmit,
}: QuizOverlayProps) {
  const [quizState, setQuizState] = useState<"answering" | "success" | "failed" | "correction">("answering");

  const allAnswered = quiz.questions.every((_, i) => selectedAnswers[i] !== undefined);

  const allCorrect = quiz.questions.every(
    (q, i) => q.answers[selectedAnswers[i]]?.correct
  );

  const handleValidation = () => {
    if (!allAnswered) return;
    setQuizState(allCorrect ? "success" : "failed");
  };

  const handleRetry = () => {
    setQuizState("answering");
    quiz.questions.forEach((_, i) => onAnswerChange(i, -1));
  };

  const handleShowCorrection = () => setQuizState("correction");
  const handleContinue = () => {
    setQuizState("answering");
    onSubmit(quiz.timestamp + 1);
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-navy-950/80 p-4" role="dialog" aria-modal="true" aria-label="Quiz">
      <div className="w-full max-w-3xl max-h-[80vh] overflow-auto flex flex-col items-center
                      rounded-2xl bg-navy-900 p-6 text-white shadow-2xl ring-1 ring-white/10">
        
        <h3 className="mb-6 text-center text-2xl font-bold">Quiz</h3>

        {quiz.questions.map((q, qIndex) => (
          <div key={qIndex} className="mb-6 w-full">
            <p className="mb-3 font-semibold text-lg">{q.text}</p>
            <div className="flex flex-col gap-3">
              {q.answers.map((a, aIndex) => {
                const isSelected = selectedAnswers[qIndex] === aIndex;
                const isCorrect = a.correct;
                let optionClass = "flex items-center gap-3 p-4 rounded-xl cursor-pointer transition-all border-2";

                if (quizState === "answering") {
                  optionClass += isSelected ? " bg-brand-600 border-brand-400" : " border-white/20 hover:bg-white/10";
                } else if (quizState === "correction") {
                  if (isCorrect) optionClass += " bg-leaf-700 border-leaf-400";
                  else if (isSelected && !isCorrect) optionClass += " bg-red-700 border-red-400";
                  else optionClass += " bg-white/5 border-white/10";
                }

                return (
                  <label key={aIndex} className={optionClass}>
                    {quizState === "answering" && (
                      <input
                        type="radio"
                        name={`q-${qIndex}`}
                        checked={isSelected}
                        onChange={() => onAnswerChange(qIndex, aIndex)}
                        className="mr-3 w-5 h-5 accent-brand-400"
                        disabled={quizState !== "answering"}
                      />
                    )}
                    {quizState !== "answering" && (
                      <span className="mr-2 text-lg">
                        {isCorrect ? <FaCheckCircle className="text-leaf-300"/> :
                         isSelected ? <FaTimesCircle className="text-red-300"/> : null}
                      </span>
                    )}
                    <span>{a.text}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}

        {/* Boutons */}
        {quizState === "answering" && (
          <button
            className={`mt-4 px-6 py-3 rounded-xl font-bold text-white transition
                        ${allAnswered ? "bg-brand-600 hover:bg-brand-500 transition" 
                                     : "bg-white/20 cursor-not-allowed"}`}
            onClick={handleValidation}
            disabled={!allAnswered}
          >
            Valider
          </button>
        )}

        {quizState === "success" && (
          <div className="text-center mt-4">
            <p className="text-leaf-300 font-bold mb-3 text-xl">Bravo, toutes vos réponses sont correctes !</p>
            <button
              className="bg-brand-600 hover:bg-brand-500 px-6 py-3 rounded-xl font-semibold transition"
              onClick={handleContinue}
            >
              Continuer la vidéo →
            </button>
          </div>
        )}

        {quizState === "failed" && (
          <div className="text-center mt-4 flex flex-col items-center gap-3">
            <p className="text-amber-300 font-semibold text-lg">Certaines réponses sont incorrectes.</p>
            <div className="flex gap-4 flex-wrap justify-center">
              <button
                className="border border-white/30 px-5 py-2 rounded-xl font-semibold hover:bg-white/10"
                onClick={handleRetry}
              >
                Recommencer
              </button>
              <button
                className="bg-brand-600 hover:bg-brand-500 px-5 py-2 rounded-xl font-semibold transition"
                onClick={handleShowCorrection}
              >
                Voir le corrigé
              </button>
            </div>
          </div>
        )}

        {quizState === "correction" && (
          <div className="text-center mt-4">
            <p className="mb-4 font-medium">Voici le corrigé :</p>
            <button
              className="bg-brand-600 hover:bg-brand-500 px-6 py-2 rounded-xl font-semibold transition"
              onClick={handleContinue}
            >
              Continuer la vidéo →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
