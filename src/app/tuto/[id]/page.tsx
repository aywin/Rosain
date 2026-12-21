// app/tuto/[id]/page.tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Lock, LogIn, SearchX, Inbox } from "lucide-react";
import { notify } from "@/lib/notify";
import { auth, db } from "@/firebase";
import {
  collection,
  getDocs,
  query,
  where,
  doc,
  getDoc,
  setDoc,
} from "firebase/firestore";
import { mapCourseWithNamesAuto } from "@/utils/mapCourse";
import { freeCourseIds } from "@/utils/freeCourses";
import { buildCourseContent, type ContentItem, type CourseVideo, type CourseExo } from "@/lib/courseContent";

import Sidebar from "@/components/tuto/Sidebar";
import CourseHeader from "@/components/tuto/CourseHeader";
import VideoPlayer from "@/components/tuto/VideoPlayer";
import AssistantPanel from "@/components/AssistantPanel";
import ExoPlayer from "@/components/tuto/ExoPlayer";
import { getVideoProgress, getExoProgress } from "@/helpers/activityFetchers";

interface TranscriptSegment {
  start: number;
  duration: number;
  text: string;
}

type Video = CourseVideo;
type AppExo = CourseExo;

// ⚡ Seuil de complétion : 90% de la vidéo regardée
const COMPLETION_THRESHOLD = 0.9;

export default function TutoPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const courseId = params?.id ?? "";

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showAssistant, setShowAssistant] = useState(false);
  const [current, setCurrent] = useState<number | null>(0);
  const [videos, setVideos] = useState<Video[]>([]);
  const [exoIds, setExoIds] = useState<string[]>([]);
  // ⚡ IDs stables pour les dépendances useEffect — évite les re-renders sur référence array
  const [videoIds, setVideoIds] = useState<string[]>([]);
  const [content, setContent] = useState<ContentItem[]>([]);
  const [course, setCourse] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  // Vrai quand la progression (reprise, étapes terminées) est connue : le lecteur démarre à la bonne position.
  const [progressReady, setProgressReady] = useState(false);
  const [courseLoaded, setCourseLoaded] = useState(false);
  const [contentLoaded, setContentLoaded] = useState(false);

  const [transcripts, setTranscripts] = useState<Record<string, TranscriptSegment[]>>({});
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);
  const [resumePositions, setResumePositions] = useState<Record<string, number>>({});
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());

  // ⚡ userId résolu via onAuthStateChanged — jamais null au mauvais moment
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((user) => {
      setUserId(user?.uid ?? null);
      setAuthChecked(true);
    });
    return () => unsub();
  }, []);

  const markCompleted = useCallback((itemId: string) => {
    setCompletedIds((prev) => {
      if (prev.has(itemId)) return prev;
      return new Set([...prev, itemId]);
    });
  }, []);

  // ── Accès ──
  useEffect(() => {
    if (!courseId) return;
    const isFree = freeCourseIds.includes(courseId);
    const unsub = auth.onAuthStateChanged(async (user) => {
      setSignedIn(!!user);
      // Même un cours gratuit exige un compte (les contenus ne sont lisibles que connecté).
      if (!user) { setAllowed(false); setLoading(false); return; }
      if (isFree) { setAllowed(true); setLoading(false); return; }
      try {
        const snap = await getDocs(query(
          collection(db, "enrollments"),
          where("id_user", "==", user.uid),
          where("id_course", "==", courseId)
        ));
        setAllowed(!snap.empty);
      } catch { setAllowed(false); }
      finally { setLoading(false); }
    });
    return () => unsub();
  }, [courseId]);

  // ── Cours ──
  useEffect(() => {
    if (!courseId) return;
    setCourseLoaded(false);
    getDoc(doc(db, "courses", courseId))
      .then(async (snap) => {
        if (snap.exists()) setCourse(await mapCourseWithNamesAuto(snap.id, snap.data()));
        else setCourse(null);
      })
      .catch(() => setCourse(null))
      .finally(() => setCourseLoaded(true));
  }, [courseId]);

  // ── Contenu ──
  useEffect(() => {
    // Le contenu n'est chargé qu'une fois l'accès confirmé (pas de requêtes inutiles pour un refus).
    if (!courseId || !allowed) return;
    const loadContent = async () => {
      setContentLoaded(false);
      try {
        const [videoSnap, exoSnap] = await Promise.all([
          getDocs(query(collection(db, "videos"), where("courseId", "==", courseId))),
          getDocs(query(collection(db, "app_exercises"), where("courseId", "==", courseId))),
        ]);

        const localVideoIds = videoSnap.docs.map((d) => d.id);
        const loadedExoIds = exoSnap.docs.map((d) => d.id);
        const quizzesMap = new Map<string, any[]>();
        const newTranscripts: Record<string, TranscriptSegment[]> = {};
        const batchSize = 30;

        if (localVideoIds.length > 0) {
          const [quizResults, transcriptResults] = await Promise.all([
            Promise.all(
              Array.from({ length: Math.ceil(localVideoIds.length / batchSize) }, (_, i) =>
                getDocs(query(collection(db, "quizzes"), where("videoId", "in", localVideoIds.slice(i * batchSize, (i + 1) * batchSize))))
              )
            ),
            Promise.all(
              Array.from({ length: Math.ceil(localVideoIds.length / batchSize) }, (_, i) =>
                getDocs(query(collection(db, "transcripts"), where("__name__", "in", localVideoIds.slice(i * batchSize, (i + 1) * batchSize))))
              )
            ),
          ]);

          quizResults.forEach((snap) =>
            snap.docs.forEach((d: any) => {
              const vid = d.data().videoId;
              if (!quizzesMap.has(vid)) quizzesMap.set(vid, []);
              quizzesMap.get(vid)!.push({ id: d.id, ...d.data() });
            })
          );
          transcriptResults.forEach((snap) =>
            snap.docs.forEach((d: any) => { newTranscripts[d.id] = d.data().segments || []; })
          );
          if (Object.keys(newTranscripts).length > 0) setTranscripts(newTranscripts);
        }

        const vids: Video[] = videoSnap.docs.map((d) => ({
          id: d.id,
          title: d.data().title,
          url: d.data().url,
          order: d.data().order ?? 0,
          quizzes: quizzesMap.get(d.id) || [],
        }));
        const exos: AppExo[] = exoSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
        const merged: ContentItem[] = buildCourseContent(vids, exos);
        const sortedVids = merged.filter((c) => c.type === "video") as Video[];

        setVideos(sortedVids);
        setVideoIds(sortedVids.map((v) => v.id));
        setExoIds(loadedExoIds);

        setContent(merged);
        // Reprend à l'élément indiqué dans l'URL (?v=...) pour survivre à un rafraîchissement.
        const wanted = new URLSearchParams(window.location.search).get("v");
        const idx = wanted ? merged.findIndex((c) => c.id === wanted) : -1;
        setCurrent(idx >= 0 ? idx : 0);
      } catch (error) {
        console.error("Erreur chargement contenu:", error);
        setContent([]);
      } finally {
        setContentLoaded(true);
      }
    };
    loadContent();
  }, [courseId, allowed]);

  // Garde la position dans l'URL sans recharger la page ni polluer l'historique.
  useEffect(() => {
    if (current === null || !content[current]) return;
    const url = new URL(window.location.href);
    url.searchParams.set("v", content[current].id);
    window.history.replaceState(window.history.state, "", url);
  }, [current, content]);

  // Fin du cours : le bouton « Suivant » du dernier élément ne doit pas rester sans effet.
  const goNext = useCallback(() => {
    if (current !== null && current + 1 < content.length) {
      setCurrent(current + 1);
      return;
    }
    notify("Bravo, vous avez terminé ce cours !");
    router.push(signedIn ? "/mycourses" : "/courses");
  }, [current, content.length, router, signedIn]);

  // ── Progressions — se déclenche quand userId ET IDs sont prêts ──
  // ⚡ Dépendances sur videoIds/exoIds (strings) pas sur videos (array d'objets)
  //    pour éviter les re-renders infinis sur changement de référence
  useEffect(() => {
    if (!authChecked || !contentLoaded) return;
    if (!userId || (videoIds.length === 0 && exoIds.length === 0)) {
      setProgressReady(true);
      return;
    }

    const loadProgress = async () => {
      const alreadyCompleted = new Set<string>();
      const positions: Record<string, number> = {};

      const [videoDocs, exoDocs] = await Promise.all([
        getVideoProgress(userId, videoIds.map((id) => ({ id }))),
        getExoProgress(userId, exoIds),
      ]);

      videoDocs.forEach((data: any) => {
        if (!data.videoId) return;
        if (data.lastPosition) positions[data.videoId] = data.lastPosition;

        // Complétion : completed === true OU au moins 90 % de la vidéo regardée
        const total = (data.minutesWatched ?? 0) + (data.minutesRemaining ?? 0);
        const watchedRatio = total > 0 ? (data.minutesWatched ?? 0) / total : 0;
        if (data.completed === true || watchedRatio >= COMPLETION_THRESHOLD) {
          alreadyCompleted.add(data.videoId);
        }
      });
      exoDocs.forEach((data: any) => {
        if (data.exoId) alreadyCompleted.add(data.exoId);
      });

      setResumePositions(positions);
      if (alreadyCompleted.size > 0) setCompletedIds(alreadyCompleted);
    };

    // Une erreur de lecture de la progression ne doit jamais bloquer le cours.
    loadProgress()
      .catch((e) => console.error("Progression non chargée :", e))
      .finally(() => setProgressReady(true));
  }, [userId, authChecked, contentLoaded, videoIds.join(","), exoIds.join(",")]);
  // .join(",") sérialise les arrays en string stable — React compare par valeur

  // ── Statut cours ──
  const updateCourseProgress = async (uid: string, status: "not_started" | "in_progress" | "done") => {
    await setDoc(
      doc(db, "progress", `${uid}_${courseId}`),
      { id_user: uid, id_course: courseId, status, updatedAt: new Date() },
      { merge: true }
    );
  };

  // ── Vidéo terminée (onVideoEnded ou 90% atteint) ──
  const handleVideoCompleted = useCallback(
    (videoId: string) => {
      if (!userId) return;
      setCompletedIds((prev) => {
        if (prev.has(videoId)) return prev;
        const next = new Set([...prev, videoId]);
        const allVideosDone = videoIds.every((id) => next.has(id));
        updateCourseProgress(userId, allVideosDone ? "done" : "in_progress");
        return next;
      });
    },
    [userId, videoIds, courseId]
  );

  // ── Exo soumis ──
  const handleExoSubmitted = useCallback(
    (exoId: string) => markCompleted(exoId),
    [markCompleted]
  );

  if (!courseId)
    return <Gate icon={<SearchX size={28} />} title="Cours introuvable" text="L'adresse de ce cours est incorrecte." actions={[{ href: "/courses", label: "Voir le catalogue" }]} />;
  if (loading || !courseLoaded || (allowed && (!contentLoaded || !progressReady)))
    return (
      <div className="grid min-h-[60vh] place-items-center" role="status">
        <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand-100 border-t-brand-700" />
      </div>
    );
  if (!course)
    return <Gate icon={<SearchX size={28} />} title="Cours introuvable" text="Ce cours n'existe pas ou n'est plus disponible." actions={[{ href: "/courses", label: "Voir le catalogue" }]} />;
  if (!allowed)
    return signedIn ? (
      <Gate
        icon={<Lock size={28} />}
        title="Ce cours est réservé aux inscrits"
        text={`Inscrivez-vous à « ${course.titre} » depuis sa fiche pour y accéder.`}
        actions={[{ href: `/courses/${courseId}`, label: "Voir la fiche du cours" }, { href: "/courses", label: "Catalogue", secondary: true }]}
      />
    ) : (
      <Gate
        icon={<LogIn size={28} />}
        title="Connectez-vous pour accéder à ce cours"
        text="Créez un compte gratuit ou connectez-vous pour suivre ce cours."
        actions={[
          { href: `/login?next=${encodeURIComponent(`/courses/${courseId}`)}`, label: "Se connecter" },
          { href: "/signup", label: "Créer un compte", secondary: true },
        ]}
      />
    );
  if (content.length === 0)
    return (
      <Gate
        icon={<Inbox size={28} />}
        title="Ce cours n'a pas encore de contenu"
        text="Les vidéos et exercices arrivent bientôt."
        actions={[{ href: "/courses", label: "Voir d'autres cours" }]}
      />
    );

  const currentItem = current !== null ? content[current] : null;
  const progressPct = content.length > 0 ? Math.round((content.filter((c) => completedIds.has(c.id)).length / content.length) * 100) : 0;

  return (
    <div className="relative flex h-[calc(100dvh-4rem)] w-full overflow-hidden">
      <Sidebar
        content={content.map(({ id, title, type }) => ({ id, title, type }))}
        current={current}
        completedIds={completedIds}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        setCurrent={(i) => {
          setCurrent(i);
          setSidebarOpen(false);
          if (userId) updateCourseProgress(userId, "in_progress");
        }}
      />

      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/30 z-20 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <CourseHeader
          courseId={courseId}
          titre={course.titre}
          niveau={course.niveau}
          matiere={course.matiere}
          progressPct={progressPct}
          step={(current ?? 0) + 1}
          total={content.length}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
          onPrev={current !== null && current > 0 ? () => setCurrent(current - 1) : undefined}
          onNext={current !== null && current + 1 < content.length ? () => setCurrent(current + 1) : undefined}
        />

        <div className="flex-1 overflow-y-auto bg-slate-50">

        <div className="mx-auto w-full max-w-5xl px-4 py-6 md:px-8 md:py-8">
          {currentItem ? (
            currentItem.type === "video" ? (
              <VideoPlayer
                key={currentItem.id}
                url={currentItem.url}
                title={currentItem.title}
                courseId={courseId}
                videoIdFirestore={currentItem.id}
                onAssistantClick={() => setShowAssistant(true)}
                onNext={goNext}
                // ⚡ Les deux chemins de complétion appellent le même handler
                onVideoEnded={() => handleVideoCompleted(currentItem.id)}
                onNinetyPercent={() => handleVideoCompleted(currentItem.id)}
                quizzes={(currentItem as Video).quizzes}
                transcript={transcripts[currentItem.id] || []}
                onTimeUpdate={setVideoCurrentTime}
                initialPosition={resumePositions[currentItem.id] ?? 0}
                subject={course.matiere}
              />
            ) : (
              <ExoPlayer
                key={currentItem.id}
                exoId={currentItem.id}
                courseId={courseId}
                onNext={goNext}
                onSubmitted={() => handleExoSubmitted(currentItem.id)}
              />
            )
          ) : (
            <div className="mt-12 text-lg text-slate-800">Veuillez sélectionner un élément.</div>
          )}
        </div>
        </div>
      </div>

      {showAssistant && (
        <div className="fixed right-0 top-0 z-50 h-[100dvh] shadow-2xl">
          <AssistantPanel
            onClose={() => setShowAssistant(false)}
            courseContext={
              currentItem && course
                ? {
                  courseTitle: course.titre,
                  courseLevel: course.niveau,
                  subject: course.matiere,
                  currentVideoTitle: currentItem.title,
                  currentVideoUrl: currentItem.type === "video" ? (currentItem as Video).url : "",
                  currentTime: videoCurrentTime,
                  transcript: currentItem.type === "video" ? transcripts[currentItem.id] || [] : [],
                }
                : undefined
            }
          />
        </div>
      )}
    </div>
  );
}

function Gate({
  icon, title, text, actions,
}: {
  icon: React.ReactNode; title: string; text: string;
  actions: { href: string; label: string; secondary?: boolean }[];
}) {
  return (
    <div className="container-page grid min-h-[60vh] place-items-center py-16">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700">{icon}</div>
        <h1 className="text-2xl font-extrabold text-navy-800">{title}</h1>
        <p className="mt-3 text-slate-600">{text}</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          {actions.map((a) => (
            <Link key={a.href} href={a.href} className={`btn ${a.secondary ? "btn-secondary" : "btn-primary"}`}>{a.label}</Link>
          ))}
        </div>
      </div>
    </div>
  );
}
