// src/components/tuto/CourseHeader.tsx
import Link from "next/link";
import { FaBars, FaChevronLeft, FaChevronRight } from "react-icons/fa";

interface CourseHeaderProps {
  courseId: string;
  titre: string;
  niveau: string;
  matiere?: string;
  progressPct: number;
  step: number; // numéro de l'étape en cours (1-based)
  total: number;
  onToggleSidebar: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}

// Anneau de progression
function Ring({ pct }: { pct: number }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-10 w-10 flex-shrink-0" role="img" aria-label={`Progression : ${pct}%`}>
      <svg viewBox="0 0 36 36" className="h-10 w-10 -rotate-90">
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3.5" className="stroke-slate-200" />
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3.5" strokeLinecap="round" className="stroke-brand-600 transition-all duration-500" strokeDasharray={c} strokeDashoffset={c - (pct / 100) * c} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[10px] font-extrabold text-navy-800">{pct}%</span>
    </div>
  );
}

export default function CourseHeader({ courseId, titre, niveau, matiere, progressPct, step, total, onToggleSidebar, onPrev, onNext }: CourseHeaderProps) {
  const nav = "grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:bg-transparent disabled:hover:text-slate-600";

  return (
    <header className="flex-shrink-0 border-b border-slate-200 bg-white">
      <div className="flex items-center gap-3 px-4 py-3 md:px-8">
        <button onClick={onToggleSidebar} className="rounded-lg border border-slate-200 p-2.5 text-slate-600 transition hover:bg-slate-50 lg:hidden" aria-label="Afficher le contenu du cours">
          <FaBars className="h-4 w-4" />
        </button>

        <div className="min-w-0 flex-1">
          <nav aria-label="Fil d'Ariane" className="flex items-center gap-1.5 text-xs text-slate-500">
            <Link href="/courses" className="hover:text-brand-700">Cours</Link>
            <FaChevronRight className="h-2 w-2 flex-shrink-0 text-slate-300" />
            <span className="truncate">{[niveau, matiere].filter(Boolean).join(" · ")}</span>
          </nav>
          <h1 className="truncate text-base font-extrabold leading-tight text-navy-800 md:text-lg">{titre}</h1>
        </div>

        <Link href={`/courses/${courseId}`} className="btn btn-secondary hidden !py-2 text-sm md:inline-flex">
          Fiche du cours
        </Link>

        <div className="flex items-center gap-2">
          <button onClick={onPrev} disabled={!onPrev} className={nav} aria-label="Étape précédente" title="Étape précédente">
            <FaChevronLeft className="h-3 w-3" />
          </button>
          <span className="hidden min-w-[3.25rem] text-center text-xs font-semibold tabular-nums text-slate-500 sm:block">{step} / {total}</span>
          <button onClick={onNext} disabled={!onNext} className={nav} aria-label="Étape suivante" title="Étape suivante">
            <FaChevronRight className="h-3 w-3" />
          </button>
        </div>

        <div className="hidden sm:block"><Ring pct={progressPct} /></div>
      </div>
    </header>
  );
}
