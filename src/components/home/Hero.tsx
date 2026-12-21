import Link from "next/link";
import { ArrowRight, BookOpenCheck, Bot, CheckCircle2, PlayCircle, Users } from "lucide-react";

export default function Hero({ loggedIn, dashHref }: { loggedIn: boolean; dashHref: string }) {
  return (
    <section className="relative overflow-hidden bg-navy-900 text-white">
      {/* Décor discret */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="absolute -bottom-32 right-0 h-[28rem] w-[28rem] rounded-full bg-leaf-500/15 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "24px 24px" }}
        />
      </div>

      <div className="container-page relative grid items-center gap-12 py-14 md:py-20 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-brand-200">
            <span className="h-1.5 w-1.5 rounded-full bg-leaf-500" />
            Plateforme d&apos;apprentissage en ligne
          </span>

          <h1 className="text-4xl font-extrabold leading-[1.1] sm:text-5xl lg:text-[3.4rem]">
            Apprenez à votre rythme,{" "}
            <span className="text-brand-300">progressez avec un vrai suivi.</span>
          </h1>

          <p className="mt-5 max-w-xl text-lg leading-relaxed text-navy-100">
            Cours vidéo, quiz interactifs, exercices corrigés et un assistant IA qui vous aide quand vous
            bloquez. Les parents et les enseignants suivent la progression en temps réel.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {loggedIn ? (
              <Link id="hero-explore-btn" href={dashHref} className="btn btn-light btn-lg">
                Continuer mon parcours <ArrowRight size={18} />
              </Link>
            ) : (
              <Link id="hero-explore-btn" href="/signup" className="btn btn-light btn-lg">
                Commencer gratuitement <ArrowRight size={18} />
              </Link>
            )}
            <Link href="/courses" className="btn btn-outline-light btn-lg">
              <PlayCircle size={18} /> Explorer les cours
            </Link>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-navy-200">
            {["Cours gratuits disponibles", "Sans carte bancaire", "Pour élèves, parents et enseignants"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-leaf-500" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        {/* Aperçu de l'application */}
        <div className="relative mx-auto w-full max-w-md lg:max-w-none" aria-hidden>
          <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-4 shadow-2xl backdrop-blur">
            <div className="rounded-2xl bg-white p-5 text-navy-800 shadow-lg">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
                    <BookOpenCheck size={20} />
                  </span>
                  <div>
                    <p className="text-sm font-bold">Produit scalaire</p>
                    <p className="text-xs text-slate-500">Chapitre 4 · Mathématiques</p>
                  </div>
                </div>
                <span className="badge bg-leaf-100 text-leaf-700">En cours</span>
              </div>
              <div className="mb-1 flex justify-between text-xs font-medium text-slate-500">
                <span>Progression</span>
                <span>68 %</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full w-[68%] rounded-full bg-brand-600" />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[
                  ["12", "vidéos"],
                  ["8/10", "au quiz"],
                  ["5", "exercices"],
                ].map(([v, l]) => (
                  <div key={l} className="rounded-xl bg-slate-50 py-2.5">
                    <p className="text-base font-bold text-navy-800">{v}</p>
                    <p className="text-[11px] text-slate-500">{l}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-3 flex items-start gap-3 rounded-2xl bg-white/10 p-4 text-sm text-white">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-600">
                <Bot size={18} />
              </span>
              <p className="leading-snug">
                <span className="font-semibold">Assistant IA</span>
                <br />
                <span className="text-navy-100">Un blocage sur cet exercice ? Posez votre question, je vous guide pas à pas.</span>
              </p>
            </div>
          </div>

          <div className="absolute -bottom-5 -left-3 hidden items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-navy-800 shadow-xl sm:flex">
            <Users size={16} className="text-brand-700" /> Suivi parents &amp; enseignants
          </div>
        </div>
      </div>
    </section>
  );
}
