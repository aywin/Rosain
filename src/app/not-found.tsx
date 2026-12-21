import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="container-page grid min-h-[60vh] place-items-center py-16">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700">
          <Compass size={28} />
        </div>
        <p className="eyebrow">Erreur 404</p>
        <h1 className="mt-2 text-3xl font-extrabold text-navy-800">Cette page n'existe pas</h1>
        <p className="mt-3 text-slate-600">
          Le lien est peut-être incorrect ou la page a été déplacée. Reprenez depuis un endroit sûr.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/" className="btn btn-primary">Retour à l'accueil</Link>
          <Link href="/courses" className="btn btn-secondary">Parcourir les cours</Link>
        </div>
      </div>
    </div>
  );
}
