"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { auth, db } from "@/firebase";
import { doc, getDoc, collection, getDocs, query, where } from "firebase/firestore";
import { FaChevronRight, FaPlay, FaPen, FaLock, FaUnlock, FaCheck, FaGraduationCap, FaBook, FaRobot, FaChartLine, FaVideo, FaListUl } from "react-icons/fa";
import { notify } from "@/lib/notify";
import { enrollInCourse } from "@/lib/enroll";
import { isFreeCourse } from "@/utils/freeCourses";
import { getChapterContext, getOutline, type ChapterContext } from "@/helpers/contentApi";
import { buildCourseContent, type ContentItem, type CourseExo, type CourseVideo } from "@/lib/courseContent";

interface Course {
  id: string;
  titre: string;
  description: string;
  niveau: string;
  matiere: string;
}

async function nameOf(col: string, id?: string, fallback = "—") {
  if (!id) return fallback;
  try {
    const s = await getDoc(doc(db, col, id));
    return s.exists() ? (s.data().name as string) : fallback;
  } catch {
    return fallback;
  }
}

const FEATURES = [
  { icon: <FaVideo />, title: "Vidéos de cours", text: "Des explications claires, avec quiz intégrés pour vérifier que c'est compris." },
  { icon: <FaListUl />, title: "Exercices corrigés", text: "Des QCM corrigés tout de suite, à refaire autant de fois que nécessaire." },
  { icon: <FaRobot />, title: "Assistant IA", text: "Une question, un blocage ? L'assistant vous guide pas à pas." },
  { icon: <FaChartLine />, title: "Suivi de progression", text: "Reprenez exactement là où vous vous êtes arrêté, parents et enseignants peuvent suivre." },
];

export default function CoursePage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const courseId = params?.id;

  const [course, setCourse] = useState<Course | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [programLoading, setProgramLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [enrolled, setEnrolled] = useState(false);
  const [busy, setBusy] = useState(false);

  const [access, setAccess] = useState<string | undefined>(undefined);
  const isFree = !!courseId && isFreeCourse(courseId, access);
  const [ctx, setCtx] = useState<ChapterContext | null>(null);
  useEffect(() => {
    if (!courseId) return;
    getChapterContext(courseId).then(setCtx).catch(() => setCtx(null));
  }, [courseId]);
  const programHref = ctx?.program ? `/programmes/${ctx.program.level_id}/${ctx.program.subject_id}` : null;
  const videosCount = useMemo(() => items.filter((i) => i.type === "video").length, [items]);
  const exosCount = items.length - videosCount;

  useEffect(() => auth.onAuthStateChanged((u) => { setUserId(u?.uid ?? null); setAuthReady(true); }), []);

  // Fiche du cours (lisible par tous)
  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    (async () => {
      try {
        const snap = await getDoc(doc(db, "courses", courseId));
        if (!snap.exists()) return !cancelled && setNotFound(true);
        const d = snap.data();
        const [niveau, matiere] = await Promise.all([nameOf("levels", d.level_id, "Niveau"), nameOf("subjects", d.subject_id, "Matière")]);
        if (!cancelled) setCourse({ id: snap.id, titre: d.title, description: d.description, niveau, matiere });
      } catch {
        if (!cancelled) setNotFound(true);
      }
    })();
    return () => { cancelled = true; };
  }, [courseId]);

  // Programme + inscription (nécessitent une session)
  useEffect(() => {
    if (!courseId || !authReady) return;
    if (!userId) { setItems([]); setEnrolled(false); setProgramLoading(false); return; }
    let cancelled = false;
    (async () => {
      setProgramLoading(true);
      try {
        // Le programme (titres uniquement) vient du serveur : les liens vidéo ne sont livrés qu'aux inscrits.
        const outline = await getOutline(courseId);
        if (cancelled) return;
        const videos: CourseVideo[] = outline.videos.map((v) => ({ id: v.id, title: v.title, url: "", order: v.order ?? 0 }));
        const exos: CourseExo[] = outline.exos.map((x) => ({ id: x.id, title: x.title, videoAfter: x.videoAfter }));
        setItems(buildCourseContent(videos, exos));
        setAccess(outline.access);
        setEnrolled(outline.enrolled);
      } catch (e) {
        console.error(e);
      } finally {
        if (!cancelled) setProgramLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [courseId, userId, authReady]);

  const loginHref = `/login?next=${encodeURIComponent(`/courses/${courseId}`)}`;

  const enroll = async () => {
    if (!userId || !courseId) return router.push(loginHref);
    setBusy(true);
    try {
      await enrollInCourse(userId, courseId);
      setEnrolled(true);
      notify("Inscription réussie !");
      router.push(`/tuto/${courseId}`);
    } catch (e) {
      console.error(e);
      notify("Impossible de vous inscrire pour le moment. Réessayez.");
      setBusy(false);
    }
  };

  if (notFound || !courseId)
    return (
      <div className="container-page grid min-h-[60vh] place-items-center py-16">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-extrabold text-navy-800">Cours introuvable</h1>
          <p className="mt-3 text-slate-600">Ce cours n'existe pas ou n'est plus disponible.</p>
          <Link href="/courses" className="btn btn-primary mt-6">Voir le catalogue</Link>
        </div>
      </div>
    );

  if (!course)
    return (
      <div role="status" aria-label="Chargement du cours">
        <div className="h-56 animate-pulse bg-navy-900" />
        <div className="container-page grid gap-8 py-10 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-4"><div className="h-6 w-1/3 animate-pulse rounded bg-slate-200" /><div className="h-40 animate-pulse rounded-2xl bg-slate-100" /></div>
        </div>
      </div>
    );

  const cta = !authReady ? (
    <button className="btn btn-primary btn-lg w-full" disabled>Chargement…</button>
  ) : !userId ? (
    <Link href={loginHref} className="btn btn-primary btn-lg w-full"><FaLock size={14} /> Se connecter pour commencer</Link>
  ) : enrolled || isFree ? (
    <Link href={`/tuto/${courseId}`} className="btn btn-primary btn-lg w-full"><FaPlay size={13} /> {enrolled ? "Reprendre le cours" : "Commencer gratuitement"}</Link>
  ) : (
    <button onClick={enroll} disabled={busy} className="btn btn-primary btn-lg w-full"><FaLock size={14} /> {busy ? "Inscription…" : "S'inscrire à ce cours"}</button>
  );

  return (
    <div className="bg-slate-50">
      {/* ── Bandeau ── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-800 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: "radial-gradient(circle at 85% 20%, rgba(45,212,191,.25), transparent 45%), radial-gradient(rgba(255,255,255,.07) 1px, transparent 1px)", backgroundSize: "auto, 22px 22px" }} />
        <div className="container-page relative pb-12 pt-8 lg:pb-28">
          <nav aria-label="Fil d'Ariane" className="mb-6 flex flex-wrap items-center gap-2 text-sm text-white/70">
            <Link href="/courses" className="hover:text-white">Catalogue</Link>
            <FaChevronRight className="h-2.5 w-2.5 text-white/40" />
            {programHref ? (
              <Link href={programHref} className="hover:text-white">{course.matiere} · {course.niveau}</Link>
            ) : (
              <span>{course.matiere} · {course.niveau}</span>
            )}
            {ctx?.module && (
              <>
                <FaChevronRight className="h-2.5 w-2.5 text-white/40" />
                <span>{ctx.module.title}</span>
              </>
            )}
            {ctx?.position && ctx.count && (
              <span className="ml-1 rounded-full bg-white/10 px-2 py-0.5 text-xs">Chapitre {ctx.position} / {ctx.count}</span>
            )}
          </nav>
          <div className="lg:max-w-[calc(100%-25rem)]">
            <div className="mb-4 flex flex-wrap gap-2 text-xs font-semibold">
              <span className={`badge ${isFree ? "bg-leaf-100 text-leaf-800" : "bg-white/90 text-navy-800"}`}>
                {isFree ? <FaUnlock size={10} /> : <FaLock size={10} />} {isFree ? "Gratuit" : "Premium"}
              </span>
              <span className="badge bg-white/15 text-white"><FaGraduationCap /> {course.niveau}</span>
              <span className="badge bg-white/15 text-white"><FaBook /> {course.matiere}</span>
            </div>
            <h1 className="text-3xl font-extrabold leading-tight md:text-4xl">{course.titre}</h1>
            {course.description && <p className="mt-4 max-w-2xl whitespace-pre-line text-lg text-white/80">{course.description}</p>}
            {userId && !programLoading && items.length > 0 && (
              <p className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium text-white/80">
                <span className="inline-flex items-center gap-2"><FaVideo className="text-brand-300" /> {videosCount} vidéo{videosCount > 1 ? "s" : ""}</span>
                {exosCount > 0 && <span className="inline-flex items-center gap-2"><FaListUl className="text-brand-300" /> {exosCount} exercice{exosCount > 1 ? "s" : ""}</span>}
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="container-page grid gap-8 pb-16 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {/* ── Carte d'inscription (au-dessus du contenu sur mobile, flottante sur grand écran) ── */}
        <aside className="relative z-10 -mt-6 lg:order-2 lg:-mt-24">
          <div className="card sticky top-24 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <span className={`badge ${isFree ? "bg-leaf-100 text-leaf-800" : "bg-navy-100 text-navy-800"}`}>
                {isFree ? <FaUnlock size={10} /> : <FaLock size={10} />} {isFree ? "Gratuit" : "Premium"}
              </span>
              {enrolled && <span className="badge bg-brand-100 text-brand-800"><FaCheck size={9} /> Inscrit</span>}
            </div>
            <p className="mb-5 text-sm text-slate-600">
              {isFree ? "Accès libre après création d'un compte gratuit, sans carte bancaire." : "Inscrivez-vous pour accéder à tout le contenu de ce cours."}
            </p>
            {cta}
            <ul className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-sm text-slate-700">
              {["Vidéos avec quiz intégrés", "Exercices corrigés instantanément", "Assistant IA disponible", "Progression sauvegardée"].map((t) => (
                <li key={t} className="flex items-center gap-3"><span className="grid h-5 w-5 place-items-center rounded-full bg-leaf-100 text-leaf-700"><FaCheck size={9} /></span>{t}</li>
              ))}
            </ul>
            {userId && <Link href="/mycourses" className="mt-5 block text-center text-sm font-medium text-slate-500 hover:text-brand-700">Voir mes cours</Link>}
          </div>
        </aside>

        {/* ── Contenu ── */}
        <div className="min-w-0 space-y-10 pt-8 lg:order-1 lg:pt-12">
          <section>
            <h2 className="text-xl font-extrabold text-navy-800">Ce que vous allez trouver</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {FEATURES.map((f) => (
                <div key={f.title} className="card flex gap-4 p-5">
                  <span className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">{f.icon}</span>
                  <div>
                    <h3 className="font-bold text-navy-800">{f.title}</h3>
                    <p className="mt-1 text-sm text-slate-600">{f.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className="flex items-end justify-between gap-3">
              <h2 className="text-xl font-extrabold text-navy-800">Programme du cours</h2>
              {userId && items.length > 0 && <span className="text-sm text-slate-500">{items.length} étape{items.length > 1 ? "s" : ""}</span>}
            </div>

            <div className="mt-4">
              {!authReady || programLoading ? (
                <div className="space-y-2" role="status">{[0, 1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />)}</div>
              ) : !userId ? (
                <div className="card flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-slate-600">Connectez-vous (c'est gratuit) pour consulter le programme détaillé et suivre ce cours.</p>
                  <Link href={loginHref} className="btn btn-secondary flex-shrink-0">Se connecter</Link>
                </div>
              ) : items.length === 0 ? (
                <div className="card p-6 text-slate-600">Le contenu de ce cours arrive bientôt.</div>
              ) : (
                <ol className="card divide-y divide-slate-100 overflow-hidden">
                  {items.map((it, i) => (
                    <li key={it.id}>
                      <Link
                        href={enrolled || isFree ? `/tuto/${courseId}?v=${it.id}` : "#program"}
                        onClick={(e) => { if (!(enrolled || isFree)) { e.preventDefault(); notify("Inscrivez-vous pour accéder à ce contenu.", "info"); } }}
                        className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-slate-50"
                      >
                        <span className="w-6 flex-shrink-0 text-center text-sm font-bold tabular-nums text-slate-400">{i + 1}</span>
                        <span className={`grid h-9 w-9 flex-shrink-0 place-items-center rounded-lg ${it.type === "video" ? "bg-brand-50 text-brand-700" : "bg-amber-50 text-amber-700"}`}>
                          {it.type === "video" ? <FaPlay size={12} className="ml-0.5" /> : <FaPen size={12} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-navy-800 group-hover:text-brand-800">{it.title}</span>
                          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{it.type === "video" ? "Vidéo" : "Exercice"}</span>
                        </span>
                        <FaChevronRight className="h-3 w-3 flex-shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

          {(ctx?.prev || ctx?.next) && (
            <nav aria-label="Chapitres voisins" className="grid gap-3 sm:grid-cols-2">
              {ctx.prev ? (
                <Link href={`/courses/${ctx.prev.id}`} className="card card-hover p-4">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">← Chapitre précédent</span>
                  <span className="mt-1 block font-semibold text-navy-800">{ctx.prev.title}</span>
                </Link>
              ) : <span />}
              {ctx.next && (
                <Link href={`/courses/${ctx.next.id}`} className="card card-hover p-4 sm:text-right">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Chapitre suivant →</span>
                  <span className="mt-1 block font-semibold text-navy-800">{ctx.next.title}</span>
                </Link>
              )}
            </nav>
          )}
          {programHref && (
            <Link href={programHref} className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800">
              Voir tout le programme {course.matiere} · {course.niveau} <FaChevronRight size={10} />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
