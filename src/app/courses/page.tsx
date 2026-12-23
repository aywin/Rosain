// front/src/app/courses/page.tsx
"use client";

import { useEffect, useState } from "react";
import {
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { enrollInCourse } from "@/lib/enroll";
import { notify } from "@/lib/notify";
import { db, auth } from "@/firebase";
import { loadLevelsAndSubjects, mapCourseWithNamesSync } from "@/utils/mapCourse";
import CourseCard from "@/components/course/CourseCard";
import { listPrograms, type ProgramSummary } from "@/helpers/contentApi";
import {
  FaChevronDown,
  FaChevronRight,
  FaChevronUp,
  FaGraduationCap,
  FaBook,
  FaSpinner,
  FaSearch,
  FaUnlock,
} from "react-icons/fa";

interface CourseWithStatus {
  id: string;
  titre: string;
  description: string;
  niveau: string;
  matiere: string;
  img?: string;
  free: boolean;
  comingSoon?: boolean;
  enrolled: boolean;
  progressStatus: "not_started" | "in_progress" | "done";
  order: number;
}

export default function CoursesPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<CourseWithStatus[]>([]);
  // Programmes et disponibilité des chapitres (null tant que non chargés : rien n'est marqué « Bientôt »).
  const [programs, setPrograms] = useState<ProgramSummary[]>([]);
  const [availability, setAvailability] = useState<Record<string, boolean> | null>(null);
  useEffect(() => {
    listPrograms()
      .then((r) => {
        setPrograms(r.programs);
        setAvailability(Object.fromEntries(Object.entries(r.chapters).map(([id, c]) => [id, c.available])));
      })
      .catch(() => { /* catalogue affiché sans ces informations */ });
  }, []);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [showMore, setShowMore] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [freeOnly, setFreeOnly] = useState(false);

  const colors = {
    green: "#0F766E",
    greenLight: "#E8F5E9",
    navy: "#25364C",
    navyLight: "#E3EAF3",
  };

  // Filtres pré-remplis depuis l'URL (?matiere=…&niveau=…&gratuits=1)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setSubjectFilter(q.get("matiere") || "");
    setLevelFilter(q.get("niveau") || "");
    setFreeOnly(q.get("gratuits") === "1");
  }, []);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (user) setUserId(user.uid);
      else setUserId(null);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const fetchCourses = async () => {
      try {
        // ⚡ OPTIMISATION 1 : Charger levels et subjects UNE FOIS (2 requêtes)
        const { levelsCache, subjectsCache } = await loadLevelsAndSubjects();

        // ⚡ OPTIMISATION 2 : Charger TOUS les cours en une fois (1 requête)
        const coursesSnap = await getDocs(collection(db, "courses"));
        const coursesData: any[] = coursesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

        // ⚡ OPTIMISATION 3 : Charger TOUS les enrollments et progress de l'utilisateur (2 requêtes)
        let enrollmentsMap = new Map<string, boolean>();
        let progressMap = new Map<string, "not_started" | "in_progress" | "done">();

        if (userId) {
          const [enrollSnap, progressSnap] = await Promise.all([
            getDocs(query(collection(db, "enrollments"), where("id_user", "==", userId))),
            getDocs(query(collection(db, "progress"), where("id_user", "==", userId)))
          ]);

          enrollSnap.docs.forEach(doc => {
            enrollmentsMap.set(doc.data().id_course, true);
          });

          progressSnap.docs.forEach(doc => {
            const data = doc.data();
            progressMap.set(data.id_course, data.status || "not_started");
          });
        }

        // ⚡ OPTIMISATION 4 : Mapper les cours SANS requêtes supplémentaires (0 requêtes)
        const enriched: CourseWithStatus[] = coursesData.map(c => {
          const mapped = mapCourseWithNamesSync(c.id, c, levelsCache, subjectsCache);

          return {
            ...mapped,
            order: c.order || 0,
            enrolled: enrollmentsMap.has(c.id),
            progressStatus: progressMap.get(c.id) || "not_started",
          };
        });

        enriched.sort((a, b) => {
          if (a.niveau !== b.niveau) return a.niveau.localeCompare(b.niveau);
          if (a.matiere !== b.matiere) return a.matiere.localeCompare(b.matiere);
          return a.order - b.order;
        });

        setCourses(enriched);
      } catch (err) {
        console.error("Erreur récupération cours :", err);
      } finally {
        setLoading(false);
      }
    };

    fetchCourses();
  }, [userId]);

  const handleEnroll = async (courseId: string) => {
    if (!userId) {
      router.push(`/login?next=${encodeURIComponent(`/courses/${courseId}`)}`);
      return;
    }
    try {
      await enrollInCourse(userId, courseId);
      setCourses((prev) =>
        prev.map((c) =>
          c.id === courseId ? { ...c, enrolled: true, progressStatus: "not_started" } : c
        )
      );
      notify("Inscription réussie : le cours est dans « Mes cours ».");
    } catch (err) {
      console.error(err);
      notify("Impossible de vous inscrire pour le moment. Réessayez.");
    }
  };

  const toggleShowMore = (matiere: string) => {
    setShowMore((prev) => ({
      ...prev,
      [matiere]: !prev[matiere],
    }));
  };

  if (loading) {
    return (
      <div className="flex flex-col justify-center items-center min-h-[calc(100dvh-4rem)] bg-slate-50">
        <FaSpinner className="animate-spin text-5xl mb-4" style={{ color: colors.navy }} />
        <p className="text-xl font-semibold text-slate-700">Chargement des cours...</p>
      </div>
    );
  }

  if (courses.length === 0) {
    return (
      <div className="flex justify-center items-center min-h-[calc(100dvh-4rem)] bg-slate-50">
        <div className="text-center p-8 bg-white rounded-xl shadow-lg">
          <FaBook className="text-6xl text-slate-400 mx-auto mb-4" />
          <p className="text-xl font-semibold text-slate-700">Aucun cours disponible.</p>
        </div>
      </div>
    );
  }

  const levels = Array.from(new Set(courses.map((c) => c.niveau)));
  const subjects = Array.from(new Set(courses.filter((c) => !levelFilter || c.niveau === levelFilter).map((c) => c.matiere)));
  const q = search.trim().toLowerCase();

  const filtered = courses.filter(
    (c) =>
      (!levelFilter || c.niveau === levelFilter) &&
      (!subjectFilter || c.matiere === subjectFilter) &&
      (!freeOnly || c.free) &&
      (!q || c.titre.toLowerCase().includes(q) || c.matiere.toLowerCase().includes(q))
  );

  const grouped: Record<string, Record<string, CourseWithStatus[]>> = {};
  // Chapitres disponibles d'abord (dans leur ordre), ceux à venir ensuite.
  [...filtered].map((c) => ({ ...c, comingSoon: availability ? availability[c.id] === false : false }))
    .sort((a, b) => Number(!!a.comingSoon) - Number(!!b.comingSoon)).forEach((c) => {
    if (!grouped[c.niveau]) grouped[c.niveau] = {};
    if (!grouped[c.niveau][c.matiere]) grouped[c.niveau][c.matiere] = [];
    grouped[c.niveau][c.matiere].push(c);
  });

  const freeCount = courses.filter((c) => c.free).length;
  const availableCount = availability ? courses.filter((c) => availability[c.id] !== false).length : courses.length;
  const programFor = (niveau: string, matiere: string) =>
    programs.find((p) => p.level === niveau.trim() && p.subject === matiere.trim());
  const filtersActive = !!(levelFilter || subjectFilter || freeOnly || q);
  const resetFilters = () => { setSearch(""); setLevelFilter(""); setSubjectFilter(""); setFreeOnly(false); };

  const pill = (active: boolean) =>
    `inline-flex flex-shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
      active ? "border-brand-700 bg-brand-700 text-white shadow-sm" : "border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50"
    }`;

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-slate-50">
      {/* ── Bandeau ── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-800 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: "radial-gradient(circle at 85% 20%, rgba(45,212,191,.25), transparent 45%), radial-gradient(rgba(255,255,255,.07) 1px, transparent 1px)", backgroundSize: "auto, 22px 22px" }} />
        <div className="container-page relative py-12 md:py-16">
          <p className="eyebrow !text-brand-300">Catalogue</p>
          <h1 className="mt-2 text-3xl font-extrabold md:text-5xl">Trouvez le cours qu'il vous faut</h1>
          <p className="mt-3 max-w-2xl text-lg text-white/80">
            {availableCount} chapitre{availableCount > 1 ? "s" : ""} disponible{availableCount > 1 ? "s" : ""}{availableCount < courses.length ? ` (${courses.length - availableCount} en préparation)` : ""}, organisés en programmes par niveau et par matière, dont {freeCount} gratuit{freeCount > 1 ? "s" : ""}.
          </p>
          <div className="relative mt-7 max-w-xl">
            <FaSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un cours ou une matière…"
              aria-label="Rechercher un cours"
              className="w-full rounded-xl border-0 bg-white py-3.5 pl-11 pr-4 text-slate-900 shadow-lg outline-none ring-2 ring-transparent placeholder:text-slate-400 focus:ring-brand-400"
            />
          </div>
        </div>
      </section>

      {/* ── Filtres : restent visibles pendant le défilement ── */}
      <div className="sticky top-16 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="container-page space-y-3 py-3">
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filtrer par niveau">
            <button onClick={() => { setLevelFilter(""); setSubjectFilter(""); }} className={pill(!levelFilter)}>Tous les niveaux</button>
            {levels.map((l) => (
              <button key={l} onClick={() => { setLevelFilter(l); setSubjectFilter(""); }} className={pill(levelFilter === l)}>
                <FaGraduationCap /> {l}
              </button>
            ))}
          </div>
          <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filtrer par matière">
            <button onClick={() => setFreeOnly((v) => !v)} aria-pressed={freeOnly} className={pill(freeOnly)}>
              <FaUnlock size={11} /> Gratuits
            </button>
            <span className="mx-1 h-5 w-px flex-shrink-0 bg-slate-200" aria-hidden="true" />
            <button onClick={() => setSubjectFilter("")} className={pill(!subjectFilter)}>Toutes les matières</button>
            {subjects.map((m) => (
              <button key={m} onClick={() => setSubjectFilter(m)} className={pill(subjectFilter === m)}>
                <FaBook size={11} /> {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="container-page py-8 md:py-10">
        <div className="mb-6 flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-slate-600" aria-live="polite">
            {filtered.length} cours{filtersActive ? " correspondent à votre recherche" : ""}
          </p>
          {filtersActive && (
            <button onClick={resetFilters} className="text-sm font-semibold text-brand-700 hover:underline">Réinitialiser les filtres</button>
          )}
        </div>

        {filtered.length === 0 && (
          <div className="card mx-auto max-w-md p-10 text-center">
            <FaSearch className="mx-auto mb-4 text-3xl text-slate-300" />
            <h2 className="text-lg font-bold text-navy-800">Aucun cours trouvé</h2>
            <p className="mt-2 text-slate-600">Essayez d'autres mots-clés ou retirez un filtre.</p>
            <button onClick={resetFilters} className="btn btn-primary mt-5">Réinitialiser les filtres</button>
          </div>
        )}

        {Object.entries(grouped).map(([niveau, matieres]) => (
          <section key={niveau} className="mb-12">
            <h2 className="mb-6 flex items-center gap-3 text-2xl font-extrabold text-navy-800">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-800 text-white"><FaGraduationCap /></span>
              {niveau}
            </h2>

            {Object.entries(matieres).map(([matiere, coursList]) => (
              <div key={matiere} className="mb-10">
                <div className="mb-4 flex items-center gap-3">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-700"><FaBook size={14} /></span>
                  <h3 className="text-lg font-bold text-navy-800">{matiere}</h3>
                  <span className="badge bg-slate-100 text-slate-600">{coursList.length} chapitre{coursList.length > 1 ? "s" : ""}</span>
                  <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
                  {programFor(niveau, matiere) && (
                    <Link
                      href={`/programmes/${programFor(niveau, matiere)!.level_id}/${programFor(niveau, matiere)!.subject_id}`}
                      className="inline-flex flex-shrink-0 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800"
                    >
                      Voir le programme <FaChevronRight size={10} />
                    </Link>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {(showMore[matiere] ? coursList : coursList.slice(0, 8)).map((course) => (
                    <CourseCard key={course.id} course={course} onEnroll={() => handleEnroll(course.id)} />
                  ))}
                </div>

                {coursList.length > 8 && (
                  <div className="mt-6 flex justify-center">
                    <button onClick={() => toggleShowMore(matiere)} className="btn btn-secondary">
                      {showMore[matiere] ? "Voir moins" : `Voir ${coursList.length - 8} cours de plus`}
                      {showMore[matiere] ? <FaChevronUp size={12} /> : <FaChevronDown size={12} />}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
