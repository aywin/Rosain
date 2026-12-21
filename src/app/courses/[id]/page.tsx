"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { auth, db } from "@/firebase";
import { doc, getDoc, collection, getDocs, query, where } from "firebase/firestore";
import { FaChevronLeft, FaPlay, FaLock, FaUnlock, FaGraduationCap, FaBook } from "react-icons/fa";
import { notify } from "@/lib/notify";
import { enrollInCourse } from "@/lib/enroll";
import { freeCourseIds } from "@/utils/freeCourses";

interface Course {
  id: string;
  titre: string;
  description: string;
  niveau: string;
  matiere: string;
}
interface Video {
  id: string;
  title: string;
  order?: number;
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

export default function CoursePage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const courseId = params?.id;

  const [course, setCourse] = useState<Course | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [videos, setVideos] = useState<Video[]>([]);
  const [videosLoading, setVideosLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [enrolled, setEnrolled] = useState(false);
  const [busy, setBusy] = useState(false);

  const isFree = !!courseId && freeCourseIds.includes(courseId);

  // Session
  useEffect(() => {
    return auth.onAuthStateChanged((u) => {
      setUserId(u?.uid ?? null);
      setAuthReady(true);
    });
  }, []);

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
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  // Programme + inscription (nécessitent une session)
  useEffect(() => {
    if (!courseId || !authReady) return;
    if (!userId) {
      setVideos([]);
      setEnrolled(false);
      setVideosLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setVideosLoading(true);
      try {
        const [vSnap, eSnap] = await Promise.all([
          getDocs(query(collection(db, "videos"), where("courseId", "==", courseId))),
          getDocs(query(collection(db, "enrollments"), where("id_user", "==", userId), where("id_course", "==", courseId))),
        ]);
        if (cancelled) return;
        setVideos(
          vSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as any) } as Video))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        );
        setEnrolled(!eSnap.empty);
      } catch (e) {
        console.error(e);
      } finally {
        if (!cancelled) setVideosLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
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
      <div className="container-page max-w-3xl py-10" role="status" aria-label="Chargement du cours">
        <div className="card animate-pulse space-y-4 p-8">
          <div className="h-4 w-24 rounded bg-slate-200" />
          <div className="h-8 w-3/4 rounded bg-slate-200" />
          <div className="h-4 w-1/2 rounded bg-slate-200" />
          <div className="h-24 rounded bg-slate-100" />
        </div>
      </div>
    );

  // Action principale selon la situation de la personne
  const primary = !authReady ? (
    <button className="btn btn-primary" disabled>Chargement…</button>
  ) : !userId ? (
    <Link href={loginHref} className="btn btn-primary btn-lg">
      <FaLock size={14} /> Se connecter pour commencer
    </Link>
  ) : enrolled || isFree ? (
    <Link href={`/tuto/${courseId}`} className="btn btn-primary btn-lg">
      <FaPlay size={13} /> {enrolled ? "Accéder au cours" : "Commencer gratuitement"}
    </Link>
  ) : (
    <button onClick={enroll} disabled={busy} className="btn btn-primary btn-lg">
      <FaLock size={14} /> {busy ? "Inscription…" : "S'inscrire à ce cours"}
    </button>
  );

  return (
    <div className="bg-slate-50">
      <div className="container-page max-w-3xl py-8">
        <Link href="/courses" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-brand-700">
          <FaChevronLeft size={11} /> Catalogue des cours
        </Link>

        <article className="card overflow-hidden">
          <div className="bg-gradient-to-br from-navy-800 to-brand-700 p-8 text-white">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1"><FaGraduationCap /> {course.niveau}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1"><FaBook /> {course.matiere}</span>
              <span className={`badge ${isFree ? "bg-leaf-100 text-leaf-700" : "bg-white/90 text-navy-800"}`}>
                {isFree ? <FaUnlock size={10} /> : <FaLock size={10} />} {isFree ? "Gratuit" : "Premium"}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold leading-tight md:text-3xl">{course.titre}</h1>
          </div>

          <div className="p-8">
            {course.description && <p className="mb-8 whitespace-pre-line text-slate-600">{course.description}</p>}

            <h2 className="mb-3 text-lg font-bold text-navy-800">Programme du cours</h2>
            {!authReady || videosLoading ? (
              <div className="space-y-2" role="status">
                {[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100" />)}
              </div>
            ) : !userId ? (
              <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                Connectez-vous (c'est gratuit) pour consulter le programme complet et suivre ce cours.
              </p>
            ) : videos.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Le contenu de ce cours arrive bientôt.</p>
            ) : (
              <ol className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {videos.map((v, i) => (
                  <li key={v.id} className="flex items-center gap-3 px-4 py-3 text-sm text-slate-700">
                    <span className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{i + 1}</span>
                    {v.title}
                  </li>
                ))}
              </ol>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-6">
              {primary}
              {userId && <Link href="/mycourses" className="btn btn-secondary">Mes cours</Link>}
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
