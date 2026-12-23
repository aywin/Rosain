"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { FaBook, FaCheck, FaChevronRight, FaClock, FaGraduationCap, FaLayerGroup, FaLock, FaPen, FaPlay, FaUnlock } from "react-icons/fa";
import { auth } from "@/firebase";
import { ApiError, getProgram, type Program, type ProgramChapter } from "@/helpers/contentApi";

// Page programme (niveau + matière) : modules, chapitres disponibles ou à venir, progression.
export default function ProgramPage() {
  const params = useParams<{ level: string; subject: string }>();
  const [program, setProgram] = useState<Program | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    if (!params?.level || !params?.subject) return;
    // Recharge à la connexion / déconnexion pour afficher (ou retirer) la progression.
    return auth.onAuthStateChanged((u) => {
      setSignedIn(!!u);
      getProgram(params.level, params.subject)
        .then((p) => { setProgram(p); setError(null); })
        .catch((e) => setError(e instanceof ApiError && e.status === 404 ? "Ce programme n'existe pas." : "Le programme n'a pas pu être chargé."));
    });
  }, [params?.level, params?.subject]);

  const sections = useMemo(() => {
    if (!program) return [];
    const list = program.modules.map((m, i) => ({ key: m.id, index: i + 1, title: m.title, description: m.description, chapters: m.chapters }));
    if (program.others.length) list.push({ key: "others", index: list.length + 1, title: program.modules.length ? "Autres chapitres" : "Chapitres", description: "", chapters: program.others });
    return list;
  }, [program]);

  // Prochain chapitre à travailler : le premier disponible et pas terminé, en priorité parmi ceux commencés.
  const next = useMemo(() => {
    const all = sections.flatMap((s) => s.chapters).filter((c) => c.available);
    const unfinished = all.filter((c) => !isDone(c));
    return unfinished.find((c) => started(c)) ?? unfinished[0] ?? null;
  }, [sections]);

  if (error) {
    return (
      <div className="container-page py-20 text-center">
        <h1 className="text-2xl font-bold text-navy-800">{error}</h1>
        <Link href="/courses" className="btn btn-primary mt-6">Voir le catalogue</Link>
      </div>
    );
  }
  if (!program) {
    return (
      <div className="container-page py-16" role="status" aria-label="Chargement du programme">
        <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
        <div className="mt-8 space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100" />)}</div>
      </div>
    );
  }

  const t = program.totals;
  const totalItems = t.videos + t.exos;
  const doneItems = (t.done_videos ?? 0) + (t.done_exos ?? 0);
  const pct = totalItems ? Math.round((doneItems / totalItems) * 100) : 0;

  return (
    <div className="bg-slate-50">
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-800 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: "radial-gradient(circle at 85% 20%, rgba(45,212,191,.25), transparent 45%), radial-gradient(rgba(255,255,255,.07) 1px, transparent 1px)", backgroundSize: "auto, 22px 22px" }} />
        <div className="container-page relative pb-12 pt-8">
          <nav aria-label="Fil d'Ariane" className="mb-6 flex flex-wrap items-center gap-2 text-sm text-white/70">
            <Link href="/courses" className="hover:text-white">Catalogue</Link>
            <FaChevronRight className="h-2.5 w-2.5 text-white/40" />
            <span>Programme</span>
          </nav>
          <p className="eyebrow !text-brand-200">Programme complet</p>
          <h1 className="mt-2 text-3xl font-extrabold leading-tight md:text-4xl">{program.subject.name} · {program.level.name}</h1>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-white/85">
            {program.modules.length > 0 && <span className="inline-flex items-center gap-2"><FaLayerGroup className="text-brand-300" /> {program.modules.length} module{program.modules.length > 1 ? "s" : ""}</span>}
            <span className="inline-flex items-center gap-2"><FaBook className="text-brand-300" /> {t.available} chapitre{t.available > 1 ? "s" : ""} disponible{t.available > 1 ? "s" : ""}{t.chapters > t.available ? ` sur ${t.chapters}` : ""}</span>
            <span className="inline-flex items-center gap-2"><FaPlay className="text-brand-300" /> {t.videos} vidéo{t.videos > 1 ? "s" : ""}</span>
            {t.exos > 0 && <span className="inline-flex items-center gap-2"><FaPen className="text-brand-300" /> {t.exos} exercice{t.exos > 1 ? "s" : ""}</span>}
          </div>

          {signedIn && totalItems > 0 ? (
            <div className="mt-7 max-w-xl rounded-2xl bg-white/10 p-5 backdrop-blur">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>Votre progression</span>
                <span className="tabular-nums">{pct} %</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progression dans le programme">
                <div className="h-full rounded-full bg-leaf-400 transition-all" style={{ width: `${pct}%` }} />
              </div>
              {next && (
                <Link href={chapterHref(next)} className="btn mt-4 bg-white text-navy-800 hover:bg-brand-50">
                  {started(next) ? "Reprendre" : "Commencer"} : {next.title} <FaChevronRight size={11} />
                </Link>
              )}
            </div>
          ) : !signedIn ? (
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href={`/signup`} className="btn bg-white text-navy-800 hover:bg-brand-50">Créer un compte gratuit</Link>
              <Link href={`/login?next=${encodeURIComponent(`/programmes/${program.level.id}/${program.subject.id}`)}`} className="btn border border-white/40 text-white hover:bg-white/10">Se connecter pour suivre sa progression</Link>
            </div>
          ) : null}
        </div>
      </section>

      <div className="container-page space-y-6 py-10">
        {sections.map((s) => (
          <section key={s.key} className="card overflow-hidden p-0" aria-labelledby={`mod-${s.key}`}>
            <header className="flex items-start gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
              <span className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-xl bg-brand-50 text-sm font-extrabold text-brand-700">{s.index}</span>
              <div className="min-w-0 flex-1">
                <h2 id={`mod-${s.key}`} className="text-lg font-extrabold text-navy-800">{s.title}</h2>
                {s.description && <p className="mt-0.5 text-sm text-slate-600">{s.description}</p>}
                <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {s.chapters.filter((c) => c.available).length} / {s.chapters.length} chapitres disponibles
                </p>
              </div>
            </header>
            <ol className="divide-y divide-slate-100">
              {s.chapters.map((c) => <ChapterRow key={c.id} chapter={c} signedIn={signedIn} />)}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}

function isDone(c: ProgramChapter) {
  return !!c.done && c.videos + c.exos > 0 && c.done.videos + c.done.exos >= c.videos + c.exos;
}
function started(c: ProgramChapter) {
  return !!c.done && c.done.videos + c.done.exos > 0;
}
function chapterHref(c: ProgramChapter) {
  return c.enrolled || c.access === "free" ? `/tuto/${c.id}` : `/courses/${c.id}`;
}

function ChapterRow({ chapter: c, signedIn }: { chapter: ProgramChapter; signedIn: boolean }) {
  const total = c.videos + c.exos;
  const done = c.done ? c.done.videos + c.done.exos : 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const finished = isDone(c);

  const icon = !c.available ? (
    <span className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-400"><FaClock size={13} /></span>
  ) : finished ? (
    <span className="grid h-9 w-9 place-items-center rounded-full bg-leaf-500 text-white"><FaCheck size={13} /></span>
  ) : (
    <span className="relative grid h-9 w-9 place-items-center rounded-full bg-brand-50 text-brand-700">
      {signedIn && pct > 0 && (
        <svg className="absolute inset-0 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray={`${pct} 100`} pathLength={100} />
        </svg>
      )}
      <FaPlay size={11} className="ml-0.5" />
    </span>
  );

  const body = (
    <>
      <span className="flex-shrink-0">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold ${c.available ? "text-navy-800 group-hover:text-brand-800" : "text-slate-500"}`}>{c.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          {c.available ? (
            <>
              {c.videos > 0 && <span>{c.videos} vidéo{c.videos > 1 ? "s" : ""}</span>}
              {c.exos > 0 && <span>{c.exos} exercice{c.exos > 1 ? "s" : ""}</span>}
              {signedIn && total > 0 && <span className="font-semibold text-brand-700">{finished ? "Terminé" : pct > 0 ? `${pct} % fait` : ""}</span>}
            </>
          ) : (
            <span className="badge bg-slate-100 text-slate-600">Bientôt disponible</span>
          )}
        </span>
      </span>
      {c.available && (
        <span className="hidden flex-shrink-0 sm:block">
          {c.access === "free" ? (
            <span className="badge bg-leaf-100 text-leaf-800"><FaUnlock size={9} /> Gratuit</span>
          ) : c.enrolled ? (
            <span className="badge bg-brand-100 text-brand-800"><FaGraduationCap size={10} /> Inscrit</span>
          ) : (
            <span className="badge bg-navy-50 text-navy-700"><FaLock size={9} /> Premium</span>
          )}
        </span>
      )}
      {c.available && <FaChevronRight className="h-3 w-3 flex-shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />}
    </>
  );

  return (
    <li>
      {c.available ? (
        <Link href={chapterHref(c)} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-slate-50 sm:px-6">{body}</Link>
      ) : (
        <div className="flex items-center gap-4 px-5 py-4 sm:px-6" aria-disabled="true">{body}</div>
      )}
    </li>
  );
}
