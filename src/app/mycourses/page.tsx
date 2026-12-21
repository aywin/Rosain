"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { auth, db } from "@/firebase";
import {
  collection, getDocs, query, where,
  doc, deleteDoc,
} from "firebase/firestore";
import { loadLevelsAndSubjects, mapCourseWithNamesSync, Course } from "@/utils/mapCourse";
import CourseCard from "@/components/course/CourseCard";
import AlertModal from "@/components/ui/AlertModal";
import { FaSpinner, FaGraduationCap, FaBookOpen, FaSignInAlt, FaSearch } from "react-icons/fa";

interface CourseWithStatus extends Course {
  enrolled: boolean;
  progressStatus: "not_started" | "in_progress" | "done";
}

export default function MyCoursesPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<CourseWithStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [notLogged, setNotLogged] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [alertCourseId, setAlertCourseId] = useState<string | null>(null);
  const [activeNiveau, setActiveNiveau] = useState<string>("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) { setNotLogged(true); setLoading(false); return; }
      setUserId(user.uid);

      try {
        // ⚡ TOUT en parallèle : levels/subjects + enrollments + progress = 3 requêtes simultanées
        const [{ levelsCache, subjectsCache }, enrollSnap, progressSnap] = await Promise.all([
          loadLevelsAndSubjects(),
          getDocs(query(collection(db, "enrollments"), where("id_user", "==", user.uid))),
          getDocs(query(collection(db, "progress"), where("id_user", "==", user.uid))),
        ]);

        const enrollments = enrollSnap.docs.map(d => ({ id: d.id, ...d.data() } as { id: string; id_course: string }));
        if (enrollments.length === 0) { setCourses([]); setLoading(false); return; }

        const progressMap = new Map<string, "not_started" | "in_progress" | "done">();
        progressSnap.docs.forEach(d => {
          const data = d.data();
          progressMap.set(data.id_course, data.status || "not_started");
        });

        // ⚡ Batch Firestore : max 30 IDs par requête "in" (limite Firestore)
        const courseIds = [...new Set(enrollments.map(e => e.id_course))];
        const BATCH = 30;
        const batches: string[][] = [];
        for (let i = 0; i < courseIds.length; i += BATCH) {
          batches.push(courseIds.slice(i, i + BATCH));
        }

        const courseSnaps = await Promise.all(
          batches.map(batch =>
            getDocs(query(collection(db, "courses"), where("__name__", "in", batch)))
          )
        );

        const courseList: CourseWithStatus[] = [];
        courseSnaps.forEach(snap => {
          snap.docs.forEach(docSnap => {
            const mapped = mapCourseWithNamesSync(docSnap.id, docSnap.data(), levelsCache, subjectsCache);
            courseList.push({ ...mapped, enrolled: true, progressStatus: progressMap.get(docSnap.id) || "not_started" });
          });
        });

        const unique = Array.from(new Map(courseList.map(c => [c.id, c])).values());
        unique.sort((a, b) => {
          if (a.niveau !== b.niveau) return a.niveau.localeCompare(b.niveau);
          if (a.matiere !== b.matiere) return a.matiere.localeCompare(b.matiere);
          return a.titre.localeCompare(b.titre);
        });

        setCourses(unique);
        if (unique.length > 0) setActiveNiveau(unique[0].niveau);
      } catch (err) {
        console.error("Erreur récupération mes cours :", err);
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleConfirmUnenroll = async () => {
    if (!alertCourseId || !userId) return;
    try {
      const qE = query(collection(db, "enrollments"), where("id_user", "==", userId), where("id_course", "==", alertCourseId));
      for (const d of (await getDocs(qE)).docs) await deleteDoc(doc(db, "enrollments", d.id));
      const qP = query(collection(db, "progress"), where("id_user", "==", userId), where("id_course", "==", alertCourseId));
      for (const d of (await getDocs(qP)).docs) await deleteDoc(doc(db, "progress", d.id));
      setCourses(prev => prev.filter(c => c.id !== alertCourseId));
    } catch (err) {
      console.error("Erreur désinscription :", err);
    } finally {
      setAlertCourseId(null);
    }
  };

  if (loading) return <LoadingScreen />;
  if (notLogged) return <NotLoggedScreen router={router} />;
  if (courses.length === 0) return <EmptyScreen router={router} />;

  // Niveaux uniques dans l'ordre
  const niveaux = Array.from(new Set(courses.map(c => c.niveau)));

  // Filtrage
  const filtered = courses.filter(c => {
    const matchNiveau = !activeNiveau || c.niveau === activeNiveau;
    const matchSearch = !search || c.titre.toLowerCase().includes(search.toLowerCase()) || c.matiere.toLowerCase().includes(search.toLowerCase());
    return matchNiveau && matchSearch;
  });

  // Groupement par matière dans le niveau actif
  const grouped: Record<string, CourseWithStatus[]> = {};
  filtered.forEach(c => {
    if (!grouped[c.matiere]) grouped[c.matiere] = [];
    grouped[c.matiere].push(c);
  });

  // Stats
  const done = courses.filter(c => c.progressStatus === "done").length;
  const inProgress = courses.filter(c => c.progressStatus === "in_progress").length;

  return (
    <div className="bg-slate-50 min-h-[calc(100dvh-4rem)]">

      {/* ══ HEADER ══ */}
      <div className="bg-brand-700 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <FaGraduationCap size={16} className="text-brand-200" />
                <p className="text-brand-200 text-xs font-medium uppercase tracking-widest">Mon espace</p>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold">Mes cours</h1>
            </div>

            {/* Stats — 3 blocs côte à côte, compacts sur mobile */}
            <div className="flex items-center gap-3 sm:gap-4">
              <div className="text-center">
                <p className="text-xl sm:text-2xl font-bold">{courses.length}</p>
                <p className="text-brand-200 text-[11px]">inscrits</p>
              </div>
              <div className="w-px h-8 sm:h-10 bg-brand-600" />
              <div className="text-center">
                <p className="text-xl sm:text-2xl font-bold text-amber-300">{inProgress}</p>
                <p className="text-brand-200 text-[11px]">en cours</p>
              </div>
              <div className="w-px h-8 sm:h-10 bg-brand-600" />
              <div className="text-center">
                <p className="text-xl sm:text-2xl font-bold text-leaf-300">{done}</p>
                <p className="text-brand-200 text-[11px]">terminés</p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Tabs niveaux ── */}
        <div className="max-w-7xl mx-auto px-2 sm:px-6 flex items-end gap-0 border-b border-brand-600 overflow-x-auto scrollbar-none">
          {niveaux.map(niveau => {
            const count = courses.filter(c => c.niveau === niveau).length;
            const isActive = activeNiveau === niveau;
            return (
              <button
                key={niveau}
                onClick={() => setActiveNiveau(niveau)}
                className={`flex items-center gap-2 px-5 py-3 text-sm font-semibold transition-all whitespace-nowrap flex-shrink-0 border-b-2 -mb-px ${isActive
                  ? "border-white text-white bg-brand-800/40"
                  : "border-transparent text-brand-300 hover:text-white hover:bg-brand-800/20"
                  }`}
              >
                {niveau}
                <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${isActive ? "bg-white text-brand-700" : "bg-brand-600 text-brand-100"}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ══ CONTENU ══ */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">

        {/* Barre de recherche — pleine largeur mobile */}
        <div className="mb-6 sm:mb-8 flex items-center gap-3 w-full sm:max-w-sm">
          <div className="relative flex-1">
            <FaSearch size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Rechercher un cours..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 sm:py-2 text-sm border border-slate-200 bg-white focus:outline-none focus:border-brand-500 transition rounded-lg"
            />
          </div>
          {search && (
            <button onClick={() => setSearch("")} className="text-xs text-slate-400 hover:text-slate-600 transition flex-shrink-0">
              Effacer
            </button>
          )}
        </div>

        {Object.keys(grouped).length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <FaSearch size={32} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm">Aucun cours trouvé pour "{search}"</p>
          </div>
        ) : (
          <div className="space-y-10">
            {Object.entries(grouped).map(([matiere, coursList]) => (
              <div key={matiere}>

                {/* Label matière */}
                <div className="flex items-center gap-3 mb-4 sm:mb-5">
                  <div className="h-6 w-1 flex-shrink-0 rounded-full bg-brand-700" />
                  <h2 className="text-sm sm:text-base font-bold text-slate-800">{matiere}</h2>
                  <span className="text-xs text-slate-400">{coursList.length} cours</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                  {coursList.map((course, idx) => {
                    return (
                      <div key={`${course.id}-${idx}`} className="flex flex-col">
                        <div className="flex-1">
                          <CourseCard course={course} onEnroll={() => router.push(`/tuto/${course.id}`)} />
                        </div>
                        <button
                          onClick={() => setAlertCourseId(course.id)}
                          className="mt-2 self-center text-xs text-slate-400 transition hover:text-red-600"
                        >
                          Se désinscrire
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {alertCourseId && (
        <AlertModal
          message="Une fois désinscrit, l'état de progression sera perdu. Si vous revenez, vous recommencerez à 0. Voulez-vous vraiment vous désinscrire ?"
          onConfirm={handleConfirmUnenroll}
          onCancel={() => setAlertCourseId(null)}
        />
      )}
    </div>
  );
}

function LoadingScreen() {
  return (
    <div className="bg-brand-700 min-h-[calc(100dvh-4rem)] flex flex-col justify-center items-center text-white gap-4">
      <FaSpinner className="animate-spin text-4xl text-brand-200" />
      <p className="text-lg font-medium">Chargement de vos cours...</p>
    </div>
  );
}

function NotLoggedScreen({ router }: { router: any }) {
  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-slate-50 flex flex-col items-center justify-center px-6 text-center">
      <div className="w-16 h-16 bg-brand-700 flex items-center justify-center mb-5 rounded-lg">
        <FaGraduationCap size={28} className="text-white" />
      </div>
      <h1 className="text-2xl font-bold text-slate-800 mb-2">Mes cours</h1>
      <p className="text-slate-500 text-sm mb-6">Connectez-vous pour accéder à vos cours.</p>
      <button
        onClick={() => router.push("/login")}
        className="flex items-center gap-2 bg-brand-700 hover:bg-brand-800 text-white px-6 py-2.5 text-sm font-semibold transition rounded-lg"
      >
        <FaSignInAlt size={14} />
        Se connecter
      </button>
    </div>
  );
}

function EmptyScreen({ router }: { router: any }) {
  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-slate-50 flex flex-col items-center justify-center px-6 text-center">
      <div className="w-16 h-16 bg-brand-50 border-2 border-brand-700 flex items-center justify-center mb-5 rounded-lg">
        <FaBookOpen size={24} className="text-brand-700" />
      </div>
      <h1 className="text-2xl font-bold text-slate-800 mb-2">Aucun cours inscrit</h1>
      <p className="text-slate-500 text-sm mb-6 max-w-xs">
        Vous n'êtes inscrit à aucun cours pour l'instant. Explorez le catalogue pour commencer.
      </p>
      <button
        onClick={() => router.push("/courses")}
        className="bg-brand-700 hover:bg-brand-800 text-white px-6 py-2.5 text-sm font-semibold transition rounded-lg"
      >
        Explorer les cours
      </button>
    </div>
  );
}