"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, LayoutList, RotateCcw } from "lucide-react";
import { getChapterContext, type ChapterContext } from "@/helpers/contentApi";

// Écran de fin de chapitre : propose le chapitre suivant (disponible) et le retour au programme.
export default function ChapterComplete({
  courseId, title, done, total, onReview,
}: {
  courseId: string;
  title: string;
  done: number;
  total: number;
  onReview: () => void;
}) {
  const [ctx, setCtx] = useState<ChapterContext | null>(null);
  useEffect(() => {
    getChapterContext(courseId).then(setCtx).catch(() => setCtx(null));
  }, [courseId]);

  const programHref = ctx?.program ? `/programmes/${ctx.program.level_id}/${ctx.program.subject_id}` : "/courses";
  const allDone = total > 0 && done >= total;

  return (
    <div className="card mx-auto mt-6 max-w-2xl p-8 text-center">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-leaf-100 text-leaf-700">
        <CheckCircle2 size={34} />
      </span>
      <p className="eyebrow mt-5">Fin du chapitre</p>
      <h2 className="mt-1 text-2xl font-extrabold text-navy-800">{title}</h2>
      <p className="mt-2 text-slate-600">
        {allDone
          ? "Bravo, vous avez tout terminé dans ce chapitre !"
          : `Vous avez terminé ${done} élément${done > 1 ? "s" : ""} sur ${total}. Les éléments restants sont marqués dans le plan à gauche.`}
      </p>

      {ctx?.next && (
        <div className="mt-7 rounded-2xl border border-brand-100 bg-brand-50/60 p-5 text-left">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
            Chapitre suivant{ctx.next.module ? ` · ${ctx.next.module}` : ""}
          </p>
          <p className="mt-1 font-bold text-navy-800">{ctx.next.title}</p>
          <Link href={`/courses/${ctx.next.id}`} className="btn btn-primary mt-4">
            Continuer <ArrowRight size={16} />
          </Link>
        </div>
      )}

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href={programHref} className="btn btn-secondary">
          <LayoutList size={16} /> {ctx?.program ? "Voir le programme" : "Catalogue"}
        </Link>
        <button onClick={onReview} className="btn btn-secondary">
          <RotateCcw size={16} /> Revoir le chapitre
        </button>
      </div>
    </div>
  );
}
