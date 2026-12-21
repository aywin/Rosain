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
      <h1 className="text-3xl font-bold text-center mb-2" style={{ color: "#25364C" }}>
        Nos formules
      </h1>
      <p className="text-center text-gray-600 mb-10">
        Les cours, quiz et exercices sont accessibles à tous. Les formules déterminent le nombre de
        questions quotidiennes à l&apos;assistant IA.
      </p>

      {loading ? (
        <p className="text-center text-gray-500">Chargement...</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {plans.map((p) => {
            const free = p.id === "gratuit";
            return (
              <div key={p.id} className="bg-white rounded-2xl shadow border border-gray-100 p-6 flex flex-col">
                <h2 className="text-xl font-semibold mb-1" style={{ color: "#25364C" }}>
                  {PLAN_LABELS[p.id] || p.id}
                </h2>
                <p className="text-sm text-gray-500 mb-4">{free ? "Disponible maintenant" : "Bientôt disponible"}</p>
                <ul className="space-y-2 text-gray-700 flex-1">
                  <li className="flex gap-2"><Check size={18} className="text-green-600 shrink-0 mt-0.5" />{p.video_assistant ?? 0} questions vidéo par jour</li>
                  <li className="flex gap-2"><Check size={18} className="text-green-600 shrink-0 mt-0.5" />{p.exo_assistant ?? 0} questions d&apos;exercices par jour</li>
                  <li className="flex gap-2"><Check size={18} className="text-green-600 shrink-0 mt-0.5" />{p.image_upload ?? 0} images analysées par jour</li>
                </ul>
                {free ? (
                  <Link href="/signup" className="mt-6 text-center rounded-lg px-4 py-2.5 font-semibold text-white" style={{ backgroundColor: "#1F77B0" }}>
                    Commencer gratuitement
                  </Link>
                ) : (
                  <span className="mt-6 text-center rounded-lg px-4 py-2.5 font-semibold bg-gray-100 text-gray-500 cursor-not-allowed">
                    Bientôt disponible
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
      <p className="text-center text-sm text-gray-500 mt-8">
        Les limites se renouvellent chaque jour à minuit (UTC).
      </p>
    </div>
  );
}
