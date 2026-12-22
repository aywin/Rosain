"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FaArrowLeft } from "react-icons/fa";
import { ApiError, getExo } from "@/helpers/contentApi";
import ExoPlayer from "@/components/tuto/ExoPlayer";

// Même lecteur d'exercice que dans un cours : corrections, formules et progression identiques.
export default function ExoDetail() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const router = useRouter();
  const [courseId, setCourseId] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "missing" | "locked">("loading");

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    getExo(id)
      .then((exo) => {
        if (cancelled) return;
        setCourseId((exo.courseId as string) ?? "");
        setStatus("ok");
      })
      .catch((e) => !cancelled && setStatus(e instanceof ApiError && e.status === 403 ? "locked" : "missing"));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const markCompleted = () => {
    if (!id) return;
    try {
      const done: string[] = JSON.parse(localStorage.getItem("completedExos") || "[]");
      if (!done.includes(id)) localStorage.setItem("completedExos", JSON.stringify([...done, id]));
    } catch {
      /* stockage indisponible : sans conséquence */
    }
  };

  return (
    <div className="bg-slate-50">
      <div className="container-page max-w-3xl py-8">
        <Link href="/app-exo" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-brand-700">
          <FaArrowLeft size={11} /> Tous les exercices
        </Link>

        {status === "loading" && (
          <div className="grid min-h-[40vh] place-items-center" role="status">
            <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand-100 border-t-brand-700" />
          </div>
        )}

        {status === "locked" && (
          <div className="card p-8 text-center">
            <h1 className="text-xl font-bold text-navy-800">Exercice réservé aux inscrits</h1>
            <p className="mt-2 text-slate-600">Inscrivez-vous au cours correspondant pour accéder à cet exercice.</p>
            <Link href="/courses" className="btn btn-primary mt-5">Voir les cours</Link>
          </div>
        )}

        {status === "missing" && (
          <div className="card p-8 text-center">
            <h1 className="text-xl font-bold text-navy-800">Exercice introuvable</h1>
            <p className="mt-2 text-slate-600">Cet exercice n'existe pas ou n'est plus disponible.</p>
            <Link href="/app-exo" className="btn btn-primary mt-5">Retour à la liste</Link>
          </div>
        )}

        {status === "ok" && id && (
          <ExoPlayer exoId={id} courseId={courseId ?? ""} onSubmitted={markCompleted} onNext={() => router.push("/app-exo")} />
        )}
      </div>
    </div>
  );
}
