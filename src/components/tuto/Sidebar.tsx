// src/components/tuto/Sidebar.tsx
"use client";

import React, { useEffect, useRef } from "react";
import { FaTimes, FaCheck, FaPlay, FaPen } from "react-icons/fa";

interface ContentItem {
  id: string;
  title: string;
  type: "video" | "exo";
}

interface SidebarProps {
  content: ContentItem[];
  current: number | null;
  setCurrent: (index: number) => void;
  completedIds?: Set<string>;
  isOpen?: boolean;
  onClose?: () => void;
}

export default function Sidebar({
  content,
  current,
  setCurrent,
  completedIds = new Set(),
  isOpen = true,
  onClose,
}: SidebarProps) {
  const activeRef = useRef<HTMLLIElement | null>(null);
  // Garde l'étape en cours visible dans la liste (long cours, passage via « Suivant »).
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [current]);

  const completedCount = content.filter((item) => completedIds.has(item.id)).length;
  const progressPct = content.length > 0 ? Math.round((completedCount / content.length) * 100) : 0;
  const videos = content.filter((c) => c.type === "video").length;
  const exos = content.length - videos;

  return (
    <aside
      aria-label="Contenu du cours"
      className={`
        fixed left-0 top-16 z-30 flex h-[calc(100dvh-4rem)] w-[19.5rem] flex-col
        border-r border-slate-200 bg-white shadow-xl transition-transform duration-300 ease-in-out
        lg:static lg:top-auto lg:z-auto lg:h-full lg:translate-x-0 lg:shadow-none
        ${isOpen ? "translate-x-0" : "-translate-x-full"}
      `}
    >
      {/* En-tête : où j'en suis */}
      <div className="flex-shrink-0 border-b border-slate-200 bg-gradient-to-b from-brand-50 to-white px-5 pb-3 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Contenu du cours</p>
            <p className="mt-1 text-sm text-slate-600">
              {videos} vidéo{videos > 1 ? "s" : ""}
              {exos > 0 && <> · {exos} exercice{exos > 1 ? "s" : ""}</>}
            </p>
          </div>
          <button
            onClick={onClose}
            className="-mr-1 -mt-1 rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 lg:hidden"
            aria-label="Fermer le sommaire"
          >
            <FaTimes className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex items-baseline justify-between">
          <span className="text-xs font-semibold text-slate-500">Votre progression</span>
          <span className="text-sm font-extrabold text-brand-700">{progressPct}%</span>
        </div>
        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-700 transition-all duration-500" style={{ width: `${progressPct}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-slate-500">
          {completedCount} sur {content.length} étape{content.length > 1 ? "s" : ""} terminée{completedCount > 1 ? "s" : ""}
        </p>
      </div>

      {/* Étapes : une ligne verticale relie les pastilles */}
      <ul className="flex-1 overflow-y-auto py-3">
        {content.map((item, index) => {
          const isActive = current === index;
          const isCompleted = completedIds.has(item.id);
          const isLast = index === content.length - 1;

          return (
            <li key={item.id} ref={isActive ? activeRef : undefined} className="relative">
              {!isLast && <span className="absolute left-[2.0625rem] top-[2.6rem] bottom-[-0.5rem] w-px bg-slate-200" aria-hidden="true" />}
              <button
                onClick={() => setCurrent(index)}
                aria-current={isActive ? "step" : undefined}
                className={`group relative flex w-full items-start gap-3 px-5 py-3 text-left transition-colors ${
                  isActive ? "bg-brand-50" : "hover:bg-slate-50"
                }`}
              >
                {isActive && <span className="absolute inset-y-0 left-0 w-1 rounded-r bg-brand-700" aria-hidden="true" />}

                <span
                  className={`relative z-10 mt-0.5 grid h-7 w-7 flex-shrink-0 place-items-center rounded-full text-xs font-bold transition ${
                    isCompleted
                      ? "bg-brand-700 text-white"
                      : isActive
                        ? "bg-white text-brand-700 ring-2 ring-brand-700"
                        : "bg-white text-slate-500 ring-1 ring-slate-300 group-hover:ring-brand-400"
                  }`}
                >
                  {isCompleted ? <FaCheck className="h-3 w-3" /> : isActive ? (item.type === "video" ? <FaPlay className="ml-0.5 h-2.5 w-2.5" /> : <FaPen className="h-2.5 w-2.5" />) : index + 1}
                </span>

                <span className="min-w-0 flex-1">
                  <span
                    className={`line-clamp-2 text-sm leading-snug ${
                      isActive ? "font-bold text-navy-800" : isCompleted ? "text-slate-500" : "font-medium text-slate-700 group-hover:text-navy-800"
                    }`}
                  >
                    {item.title}
                  </span>
                  <span className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide">
                    {item.type === "video" ? (
                      <span className="inline-flex items-center gap-1 text-brand-700"><FaPlay className="h-2 w-2" /> Vidéo</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700"><FaPen className="h-2 w-2" /> Exercice</span>
                    )}
                    {isCompleted && <span className="font-medium normal-case tracking-normal text-slate-400">· terminé</span>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
