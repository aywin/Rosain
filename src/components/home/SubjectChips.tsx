"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/firebase";

const TONES = [
  "bg-brand-50 text-brand-800 ring-brand-200 hover:bg-brand-100",
  "bg-navy-50 text-navy-800 ring-navy-200 hover:bg-navy-100",
  "bg-leaf-50 text-leaf-800 ring-leaf-200 hover:bg-leaf-100",
  "bg-amber-50 text-amber-800 ring-amber-200 hover:bg-amber-100",
  "bg-rose-50 text-rose-800 ring-rose-200 hover:bg-rose-100",
];

// Matières réelles (Firestore) → catalogue pré-filtré
export default function SubjectChips() {
  const [subjects, setSubjects] = useState<string[] | null>(null);

  useEffect(() => {
    getDocs(collection(db, "subjects"))
      .then((s) => setSubjects(s.docs.map((d) => String(d.data().name || "")).filter(Boolean)))
      .catch(() => setSubjects([]));
  }, []);

  if (subjects && subjects.length === 0) return null;

  return (
    <section className="bg-white py-14">
      <div className="container-page text-center">
        <span className="eyebrow">Explorer</span>
        <h2 className="section-title">Explorez nos matières</h2>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {subjects === null
            ? [0, 1, 2, 3].map((i) => <span key={i} className="h-11 w-32 animate-pulse rounded-full bg-slate-100" />)
            : subjects.map((name, i) => (
                <Link
                  key={name}
                  href={`/courses?matiere=${encodeURIComponent(name)}`}
                  className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold ring-1 transition ${TONES[i % TONES.length]}`}
                >
                  <BookOpen size={16} /> {name}
                </Link>
              ))}
        </div>
      </div>
    </section>
  );
}
