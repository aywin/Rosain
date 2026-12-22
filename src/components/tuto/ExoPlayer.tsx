"use client";

import { useState, useEffect, useCallback } from "react";
import { FaSpinner, FaCheckCircle, FaTimesCircle } from "react-icons/fa";
import { MathJax } from "better-react-mathjax";
import { ApiError, getExo, submitExo } from "@/helpers/contentApi";

// Les bonnes réponses ne sont renvoyées par le serveur qu'après une tentative (`correct`).
interface Option {
  text: string;
}
interface Question {
  question: string;
  options: Option[];
}
interface Exo {
  id: string;
  title: string;
  questions: Question[];
  courseId: string;
}
interface ExoPlayerProps {
  exoId: string;
  /** courseId requis pour le tracking Firestore */
  courseId: string;
  onNext?: () => void;
  /** Appelé après la soumission réussie — pour marquer l'exo comme complété dans la Sidebar */
  onSubmitted?: () => void;
}

function ensureMathDelimiters(v: string): string {
  const hasInlineMath =
    /\$.*\$/.test(v) || v.includes("\\(") || v.includes("\\[") || v.startsWith("$$");
  return hasInlineMath ? v : `$${v}$`;
}

export default function ExoPlayer({ exoId, courseId, onNext, onSubmitted }: ExoPlayerProps) {
  const [exo, setExo] = useState<Exo | null>(null);
  const [answers, setAnswers] = useState<{ [key: string]: number[] }>({});
  const [results, setResults] = useState<boolean[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [currentQ, setCurrentQ] = useState(0);
  const [correct, setCorrect] = useState<number[][]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const fetchExo = async () => {
      if (!exoId) return;
      setIsLoading(true);
      setLoadError(null);
      try {
        setExo(await getExo(exoId));
      } catch (err) {
        console.error("Erreur ExoPlayer:", err);
        setExo(null);
        setLoadError(err instanceof ApiError && err.status === 403 ? err.message : null);
      } finally {
        setIsLoading(false);
      }
    };
    fetchExo();
  }, [exoId]);

  // ⚡ Restaurer les réponses depuis localStorage (cache rapide)
  useEffect(() => {
    if (!exoId) return;
    const savedAnswers = localStorage.getItem(`exoAnswers-${exoId}`);
    if (savedAnswers) setAnswers(JSON.parse(savedAnswers));
    const savedResults = localStorage.getItem(`exoResults-${exoId}`);
    if (savedResults) setResults(JSON.parse(savedResults));
    const savedCorrect = localStorage.getItem(`exoCorrect-${exoId}`);
    if (savedCorrect) setCorrect(JSON.parse(savedCorrect));
  }, [exoId]);

  // ⚡ Synchroniser localStorage à chaque changement
  useEffect(() => {
    if (!exoId) return;
    localStorage.setItem(`exoAnswers-${exoId}`, JSON.stringify(answers));
    localStorage.setItem(`exoResults-${exoId}`, JSON.stringify(results));
    localStorage.setItem(`exoCorrect-${exoId}`, JSON.stringify(correct));
  }, [answers, results, correct, exoId]);

  const handleAnswer = useCallback(
    (qIdx: number, optIdx: number) => {
      setAnswers((prev) => {
        const key = `${exoId}-${qIdx}`;
        const current = prev[key] || [];
        if (current.includes(optIdx)) {
          return { ...prev, [key]: current.filter((idx) => idx !== optIdx) };
        } else return { ...prev, [key]: [...current, optIdx] };
      });
    },
    [exoId]
  );

  const handleSubmit = useCallback(async () => {
    if (!exo) return;
    // Les réponses sont corrigées et enregistrées par le serveur (pas de score écrit par le navigateur).
    const byQuestion: Record<string, number[]> = {};
    exo.questions.forEach((_, qIdx) => { byQuestion[String(qIdx)] = answers[`${exoId}-${qIdx}`] || []; });
    try {
      const r = await submitExo(exoId, byQuestion);
      setResults(r.results);
      setCorrect(r.correct);
      setSaved(true);
      onSubmitted?.();
    } catch (err) {
      console.error("Erreur correction exercice:", err);
      setLoadError("La correction n'a pas pu être obtenue. Vérifiez votre connexion et réessayez.");
    }
  }, [exo, answers, exoId, onSubmitted]);

  const handleReset = () => {
    setAnswers({});
    setResults([]);
    setCorrect([]);
    setSaved(false);
    setLoadError(null);
    setCurrentQ(0);
    localStorage.removeItem(`exoAnswers-${exoId}`);
    localStorage.removeItem(`exoResults-${exoId}`);
    localStorage.removeItem(`exoCorrect-${exoId}`);
  };

  if (isLoading)
    return (
      <div className="flex justify-center py-16">
        <FaSpinner className="animate-spin text-4xl text-brand-600" />
      </div>
    );
  if (!exo)
    return <div className="p-6 text-red-500">{loadError || "Exercice introuvable."}</div>;

  const currentQuestion = exo.questions[currentQ];
  const answered = answers[`${exoId}-${currentQ}`] || [];
  const submitted = results.length > 0;
  // Le score se déduit des résultats : il reste affiché (avec « Continuer ») même après un rechargement.
  const score = submitted ? results.filter(Boolean).length : null;
  const total = submitted ? results.length : null;

  return (
    <>
      {/* ⚡ Suppression du transform: scale(0.85) hardcodé — rendu responsive natif */}
      <div className="p-6 w-full max-w-3xl mx-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <h1 className="text-2xl font-bold mb-6 text-center text-navy-800">
          {exo.title}
        </h1>

        {/* Barre de progression */}
        <div className="w-full bg-slate-200 rounded-full h-2 mb-6">
          <div
            className="h-2 rounded-full bg-brand-600 transition-all"
            style={{ width: `${((currentQ + 1) / exo.questions.length) * 100}%` }}
          />
        </div>
        <p className="text-sm text-slate-600 mb-6 text-center">
          Question {currentQ + 1} sur {exo.questions.length}
        </p>

        {/* Question */}
        <div className="bg-white shadow-md p-6 rounded-xl mb-6 border border-slate-100">
          <div className="mb-4 flex gap-2 text-lg font-medium text-navy-800">
            <span className="flex-shrink-0 text-brand-700">{currentQ + 1}.</span>
            <div className="min-w-0">
              <MathJax dynamic>{ensureMathDelimiters(currentQuestion.question)}</MathJax>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {currentQuestion.options.map((opt, optIdx) => {
              const isChecked = answered.includes(optIdx);
              const isCorrect = !!correct[currentQ]?.includes(optIdx);
              const showResult = submitted;
              return (
                <label
                  key={optIdx}
                  className={`flex items-center gap-3 p-4 rounded-lg cursor-pointer transition-all border
                    ${showResult
                      ? isChecked && isCorrect
                        ? "bg-brand-50 border-brand-500"
                        : isChecked && !isCorrect
                          ? "bg-red-50 border-red-400"
                          : isCorrect
                            ? "bg-brand-50/40 border-brand-300"
                            : "border-slate-300"
                      : "hover:bg-brand-50 border-slate-300"
                    }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleAnswer(currentQ, optIdx)}
                    disabled={showResult}
                    className="accent-brand-600"
                  />
                  <span className="flex items-center gap-2 text-navy-800">
                    <MathJax dynamic>{ensureMathDelimiters(opt.text)}</MathJax>
                    {showResult && isChecked && isCorrect && (
                      <FaCheckCircle className="text-brand-500 flex-shrink-0" />
                    )}
                    {showResult && isChecked && !isCorrect && (
                      <FaTimesCircle className="text-red-400 flex-shrink-0" />
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Navigation */}
        <div className="flex justify-between items-center mt-4">
          <button
            onClick={() => setCurrentQ((q) => Math.max(0, q - 1))}
            className="btn btn-secondary disabled:opacity-50"
            disabled={currentQ === 0}
          >
            ← Précédent
          </button>
          {currentQ < exo.questions.length - 1 ? (
            <button
              onClick={() => setCurrentQ((q) => Math.min(exo.questions.length - 1, q + 1))}
              className="btn btn-primary"
            >
              Suivant →
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              className="btn btn-primary disabled:opacity-50"
              disabled={submitted}
            >
              Soumettre
            </button>
          )}
        </div>

        {loadError && <p role="alert" className="mt-3 text-sm font-medium text-red-600">{loadError}</p>}

        {/* Résultats */}
        {score !== null && total !== null && (
          <div
            className="mt-8 rounded-xl border border-brand-200 bg-brand-50 p-6 text-center"
          >
            <p className="font-bold text-lg text-navy-800">
              Score : {score}/{total} ({Math.round((score / total) * 100)}%)
            </p>
            <p className="mt-2 text-sm text-navy-800">
              {score / total >= 0.8
                ? "Excellent !"
                : score / total >= 0.5
                  ? "Bien joué !"
                  : "Continuez à vous entraîner."}
            </p>
            {saved && <p className="mt-1 text-xs text-slate-500">Résultats enregistrés dans votre progression</p>}
            <div className="flex justify-center gap-3 mt-6">
              <button
                onClick={handleReset}
                className="btn btn-secondary"
              >
                Recommencer
              </button>
              {onNext && (
                <button
                  onClick={onNext}
                  className="btn btn-primary"
                >
                  Continuer →
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}