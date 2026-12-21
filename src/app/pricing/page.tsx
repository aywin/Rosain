"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/firebase";
import { Check } from "lucide-react";

interface PlanLimits {
  id: string;
  exo_assistant?: number;
  video_assistant?: number;
  image_upload?: number;
}

const PLAN_LABELS: Record<string, string> = { gratuit: "Gratuit", eleve: "Élève", famille: "Famille" };
const PLAN_ORDER = ["gratuit", "eleve", "famille"];

export default function PricingPage() {
  const [plans, setPlans] = useState<PlanLimits[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDocs(collection(db, "plan_configs"))
      .then((snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlanLimits, "id">) }));
        list.sort((a, b) => PLAN_ORDER.indexOf(a.id) - PLAN_ORDER.indexOf(b.id));
        setPlans(list);
      })
      .catch(() => setPlans([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-5xl mx-auto px-5 py-12">
      <h1 className="section-title text-center mb-2" >
        Nos formules
      </h1>
      <p className="text-center text-slate-600 mb-10">
        Les cours, quiz et exercices sont accessibles à tous. Les formules déterminent le nombre de
        questions quotidiennes à l&apos;assistant IA.
      </p>

      {loading ? (
        <p className="text-center text-slate-500">Chargement...</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {plans.map((p) => {
            const free = p.id === "gratuit";
            return (
              <div key={p.id} className="card flex flex-col p-6">
                <h2 className="mb-1 text-xl font-bold text-navy-800" >
                  {PLAN_LABELS[p.id] || p.id}
                </h2>
                <p className="text-sm text-slate-500 mb-4">{free ? "Disponible maintenant" : "Bientôt disponible"}</p>
                <ul className="space-y-2 text-slate-700 flex-1">
                  <li className="flex gap-2"><Check size={18} className="text-leaf-700 shrink-0 mt-0.5" />{p.video_assistant ?? 0} questions vidéo par jour</li>
                  <li className="flex gap-2"><Check size={18} className="text-leaf-700 shrink-0 mt-0.5" />{p.exo_assistant ?? 0} questions d&apos;exercices par jour</li>
                  <li className="flex gap-2"><Check size={18} className="text-leaf-700 shrink-0 mt-0.5" />{p.image_upload ?? 0} images analysées par jour</li>
                </ul>
                {free ? (
                  <Link href="/signup" className="btn btn-primary mt-6">
                    Commencer gratuitement
                  </Link>
                ) : (
                  <span className="btn mt-6 cursor-not-allowed bg-slate-100 text-slate-500">
                    Bientôt disponible
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
      <p className="text-center text-sm text-slate-500 mt-8">
        Les limites se renouvellent chaque jour à minuit (UTC).
      </p>
    </div>
  );
}
