"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="container-page grid min-h-[60vh] place-items-center py-16">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <TriangleAlert size={28} />
        </div>
        <h1 className="text-2xl font-extrabold text-navy-800">Un problème est survenu</h1>
        <p className="mt-3 text-slate-600">
          Cette page n'a pas pu s'afficher. Vous pouvez réessayer ou revenir à l'accueil ; vos données ne sont pas perdues.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <button onClick={reset} className="btn btn-primary">Réessayer</button>
          <Link href="/" className="btn btn-secondary">Retour à l'accueil</Link>
        </div>
      </div>
    </div>
  );
}
