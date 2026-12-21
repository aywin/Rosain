"use client";

import { useEffect, useState } from "react";
import { BookOpen, Layers, Library, Sparkles } from "lucide-react";
import { collection, getCountFromServer } from "firebase/firestore";
import { db } from "@/firebase";

// Chiffres réels, lus dans Firestore (collections publiques).
export default function StatsStrip() {
  const [counts, setCounts] = useState<{ courses: number; levels: number; subjects: number } | null>(null);

  useEffect(() => {
    Promise.all(
      ["courses", "levels", "subjects"].map((c) => getCountFromServer(collection(db, c)).then((s) => s.data().count))
    )
      .then(([courses, levels, subjects]) => setCounts({ courses, levels, subjects }))
      .catch(() => setCounts(null));
  }, []);

  const items = [
    { icon: Library, value: counts?.courses, label: "cours disponibles" },
    { icon: Layers, value: counts?.levels, label: "niveaux" },
    { icon: BookOpen, value: counts?.subjects, label: "matières" },
    { icon: Sparkles, value: "24h/24", label: "assistant IA" },
  ];

  return (
    <section className="border-b border-slate-200 bg-white">
      <div className="container-page grid grid-cols-2 gap-y-6 py-8 md:grid-cols-4">
        {items.map((it) => (
          <div key={it.label} className="flex flex-col items-center text-center md:border-r md:border-slate-200 md:last:border-r-0">
            <it.icon size={22} className="mb-2 text-brand-600" />
            <p className="font-display text-3xl font-extrabold text-navy-800">
              {it.value === undefined ? <span className="inline-block h-8 w-12 animate-pulse rounded bg-slate-100" /> : it.value}
            </p>
            <p className="mt-1 text-sm text-slate-500">{it.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
