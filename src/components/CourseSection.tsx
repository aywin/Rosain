// front/src/components/CourseSection.tsx
"use client";

import { useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, query, where, limit, getCountFromServer } from "firebase/firestore";
import { freeCourseIds } from "@/utils/freeCourses";
import { db, auth } from "@/firebase";
import CourseCard from "@/components/course/CourseCard";
import { loadLevelsAndSubjects, mapCourseWithNamesSync } from "@/utils/mapCourse";
import Link from "next/link";
import { FaArrowRight } from "react-icons/fa";

interface CourseWithStatus {
  id: string;
  titre: string;
  description: string;
  niveau: string;
  matiere: string;
  img?: string;
  enrolled: boolean;
  progressStatus: "not_started" | "in_progress" | "done";
}

const FEATURED = 3;

export default function CourseSection() {
  const [courses, setCourses] = useState<CourseWithStatus[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);


  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (user) setUserId(user.uid);
      else setUserId(null);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    async function fetchCourses() {
      try {
        // ⚡ OPTIMISATION 1 : Charger levels et subjects UNE FOIS (2 requêtes)
        const { levelsCache, subjectsCache } = await loadLevelsAndSubjects();

        // Total + cours à la une : les cours gratuits d'abord, complétés au besoin
        const countSnapshot = await getCountFromServer(collection(db, "courses"));
        setTotalCount(countSnapshot.data().count);

        const freeDocs = await Promise.all(freeCourseIds.slice(0, FEATURED).map((id) => getDoc(doc(db, "courses", id))));
        const baseCourses: { id: string; [key: string]: any }[] = freeDocs
          .filter((d) => d.exists())
          .map((d) => ({ id: d.id, ...d.data() }));

        if (baseCourses.length < FEATURED) {
          const extra = await getDocs(query(collection(db, "courses"), limit(FEATURED + 3)));
          for (const d of extra.docs) {
            if (baseCourses.length >= FEATURED) break;
            if (!baseCourses.some((c) => c.id === d.id)) baseCourses.push({ id: d.id, ...d.data() });
          }
        }

        // ⚡ OPTIMISATION 3 : Batch loading enrollments et progress (2 requêtes si connecté)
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

        // ⚡ OPTIMISATION 4 : Mapping SANS requêtes supplémentaires (0 requêtes)
        const enriched: CourseWithStatus[] = baseCourses.map(c => {
          const mapped = mapCourseWithNamesSync(c.id, c, levelsCache, subjectsCache);

          return {
            ...mapped,
            enrolled: enrollmentsMap.has(c.id),
            progressStatus: progressMap.get(c.id) || "not_started",
          };
        });

        setCourses(enriched);
      } catch (err) {
        console.error("Erreur lors du chargement des cours :", err);
      } finally {
        setLoading(false);
      }
    }

    fetchCourses();
  }, [userId]);

  if (!loading && courses.length === 0) return null;

  return (
    <section className="section bg-white">
      <div className="container-page">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <span className="eyebrow">Catalogue</span>
            <h2 className="section-title">Pour bien démarrer</h2>
            <p className="section-lead">
              Quelques cours du catalogue{totalCount > 0 ? ` (${totalCount} au total)` : ""}. Les cours gratuits sont accessibles sans abonnement.
            </p>
          </div>
          <Link href="/courses" className="btn btn-secondary shrink-0 self-start sm:self-auto">
            Voir tout le catalogue <FaArrowRight size={13} />
          </Link>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {loading
            ? [0, 1, 2].map((i) => (
                <div key={i} className="card overflow-hidden">
                  <div className="aspect-[16/9] animate-pulse bg-slate-100" />
                  <div className="space-y-3 p-5">
                    <div className="h-4 w-4/5 animate-pulse rounded bg-slate-100" />
                    <div className="h-4 w-3/5 animate-pulse rounded bg-slate-100" />
                    <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
                  </div>
                </div>
              ))
            : courses.map((course) => <CourseCard key={course.id} course={course} />)}
        </div>
      </div>
    </section>
  );
}
