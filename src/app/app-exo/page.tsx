"use client";

import { useState, useEffect } from "react";
import { db } from "@/firebase";
import { collection, getDocs, query, where } from "firebase/firestore";
import Link from "next/link";
import { FaCheckCircle, FaSpinner } from "react-icons/fa";

interface Level { id: string; name: string; }
interface Subject { id: string; name: string; }
interface Course { id: string; title: string; level_id: string; subject_id: string; }
interface Exo { id: string; title: string; questions: Question[]; courseId: string; }
interface Question { question: string; options: Option[]; }
interface Option { text: string; isCorrect: boolean; }

export default function AppExoPlayerPage() {
  const [levels, setLevels] = useState<Level[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [exos, setExos] = useState<Exo[]>([]);
  const [selectedLevel, setSelectedLevel] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("");
  const [completedExos, setCompletedExos] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const levelsSnap = await getDocs(collection(db, "levels"));
        setLevels(levelsSnap.docs.map(d => ({ id: d.id, name: d.data().name })));
        const subjectsSnap = await getDocs(collection(db, "subjects"));
        setSubjects(subjectsSnap.docs.map(d => ({ id: d.id, name: d.data().name })));
      } catch (error) {
        console.error("Erreur lors du chargement des niveaux/matières :", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  useEffect(() => {
    const fetchCourses = async () => {
      setIsLoading(true);
      try {
        const snap = await getDocs(collection(db, "courses"));
        const allCourses = snap.docs.map(d => ({ id: d.id, ...d.data() } as Course));
        const filtered = allCourses.filter(
          c => (selectedLevel ? c.level_id === selectedLevel : true) &&
               (selectedSubject ? c.subject_id === selectedSubject : true)
        );
        setCourses(filtered);
      } catch (error) {
        console.error("Erreur lors du chargement des cours :", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchCourses();
  }, [selectedLevel, selectedSubject]);

  useEffect(() => {
    const fetchExos = async () => {
      if (!selectedCourse) return setExos([]);
      setIsLoading(true);
      try {
        const snap = await getDocs(query(collection(db, "app_exercises"), where("courseId", "==", selectedCourse)));
        setExos(snap.docs.map(d => ({ id: d.id, ...d.data() } as Exo)));
      } catch (error) {
        console.error("Erreur lors du chargement des exercices :", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchExos();
  }, [selectedCourse]);

  useEffect(() => {
    // Charger les exercices complétés depuis localStorage
    const savedCompleted = localStorage.getItem("completedExos");
    if (savedCompleted) {
      setCompletedExos(JSON.parse(savedCompleted));
    }
  }, []);

  useEffect(() => {
    // Sauvegarder les exercices complétés dans localStorage
    localStorage.setItem("completedExos", JSON.stringify(completedExos));
  }, [completedExos]);

  const selects = [
    { label: "Niveau", value: selectedLevel, set: setSelectedLevel, empty: "Tous les niveaux", opts: levels.map((l) => ({ id: l.id, name: l.name })) },
    { label: "Matière", value: selectedSubject, set: setSelectedSubject, empty: "Toutes les matières", opts: subjects.map((x) => ({ id: x.id, name: x.name })) },
    { label: "Cours", value: selectedCourse, set: setSelectedCourse, empty: "Choisir un cours", opts: courses.map((c) => ({ id: c.id, name: c.title })) },
  ];

  return (
    <div className="bg-slate-50">
      <div className="container-page max-w-3xl py-10">
        <p className="eyebrow">Entraînement</p>
        <h1 className="section-title mt-1">Exercices interactifs</h1>
        <p className="section-lead mb-8">QCM corrigés instantanément, classés par cours. Choisissez un cours pour commencer.</p>

        <div className="card mb-6 grid gap-4 p-5 sm:grid-cols-3">
          {selects.map((f) => (
            <label key={f.label} className="block text-sm font-medium text-slate-700">
              {f.label}
              <select value={f.value} onChange={(e) => f.set(e.target.value)} className="input mt-1">
                <option value="">{f.empty}</option>
                {f.opts.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            </label>
          ))}
        </div>

        {isLoading && (
          <div className="flex justify-center py-6" role="status" aria-label="Chargement">
            <FaSpinner className="animate-spin text-2xl text-brand-600" />
          </div>
        )}

        {!isLoading && !selectedCourse && (
          <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
            Sélectionnez un cours pour afficher ses exercices.
          </p>
        )}

        {!isLoading && selectedCourse && exos.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
            Aucun exercice interactif pour ce cours pour l'instant.
          </p>
        )}

        <ul className="space-y-3">
          {!isLoading &&
            exos.map((exo) => (
              <li key={exo.id}>
                <Link
                  href={`/app-exo/${exo.id}`}
                  className="card card-hover flex items-center justify-between gap-3 p-4 font-semibold text-navy-800"
                  aria-label={`Ouvrir l'exercice ${exo.title}`}
                >
                  <span>{exo.title}</span>
                  {completedExos.includes(exo.id) && <FaCheckCircle className="flex-shrink-0 text-leaf-700" aria-label="Terminé" />}
                </Link>
              </li>
            ))}
        </ul>
      </div>
    </div>
  );
}
