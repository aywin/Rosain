"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { collection, getDocs } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "@/firebase";
import { Check, ChevronDown, Loader2, ShieldCheck } from "lucide-react";
import { formatXof, startCheckout } from "@/helpers/paymentsApi";

interface PlanLimits {
  id: string;
  exo_assistant?: number;
  video_assistant?: number;
  image_upload?: number;
  price_xof?: number;
  duration_days?: number;
}

const PLAN_LABELS: Record<string, string> = { gratuit: "Gratuit", eleve: "Élève", famille: "Famille" };
const PLAN_ORDER = ["gratuit", "eleve", "famille"];

const FAQ: [string, string][] = [
  ["Les cours sont-ils vraiment gratuits ?", "Les cours, quiz et exercices sont accessibles après création d'un compte. Les formules ne concernent que le nombre de questions posées à l'assistant IA chaque jour."],
  ["Que se passe-t-il quand j'atteins ma limite quotidienne ?", "L'assistant IA se remet à votre disposition le lendemain : les limites se renouvellent chaque jour à minuit (UTC)."],
  ["Comment payer ?", "Par mobile money ou par carte, sur la page de paiement sécurisée de notre partenaire SasPay. Rosaine Academy ne voit jamais vos informations de paiement."],
  ["Mon abonnement se renouvelle-t-il tout seul ?", "Non. Une formule dure le nombre de jours indiqué, puis vous repassez à la formule gratuite. Si vous payez de nouveau avant l'échéance, les jours s'ajoutent à ceux qui restent."],
];

export default function PricingPage() {
  const [plans, setPlans] = useState<PlanLimits[]>([]);
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [buying, setBuying] = useState<string | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => onAuthStateChanged(auth, (u) => setSignedIn(!!u)), []);

  const buy = async (plan: string) => {
    if (!signedIn) {
      router.push(`/login?next=${encodeURIComponent("/pricing")}`);
      return;
    }
    setError("");
    setBuying(plan);
    try {
      const { checkout_url } = await startCheckout(plan);
      window.location.href = checkout_url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Le paiement n'a pas pu démarrer.");
      setBuying(null);
    }
  };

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
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-800 py-14 text-white md:py-16">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/5" />
        <div className="container-page relative text-center">
          <span className="eyebrow !text-brand-300">Formules</span>
          <h1 className="mt-2 font-display text-3xl font-extrabold md:text-4xl">Apprenez gratuitement, allez plus loin quand vous voulez</h1>
          <p className="mx-auto mt-3 max-w-2xl text-white/75">
            Les cours, quiz et exercices sont accessibles à tous. Les formules déterminent le nombre de questions quotidiennes à l&apos;assistant IA.
          </p>
          <p className="mt-4 inline-flex items-center gap-2 text-sm text-white/70">
            <ShieldCheck size={16} /> Paiement par mobile money ou carte, sans renouvellement automatique
          </p>
        </div>
      </section>

      <section className="section bg-slate-50">
        <div className="container-page">
          {loading ? (
            <div className="grid gap-6 md:grid-cols-3">
              {[0, 1, 2].map((i) => <div key={i} className="h-80 animate-pulse rounded-2xl bg-slate-100" />)}
            </div>
          ) : plans.length === 0 ? (
            <p className="text-center text-slate-500">Les formules seront bientôt affichées ici.</p>
          ) : (
            <>
            {error && <p role="alert" className="mx-auto mb-6 max-w-2xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm text-red-700">{error}</p>}
            <div className="grid items-stretch gap-6 md:grid-cols-3">
              {plans.map((p) => {
                const free = p.id === "gratuit";
                const price = Number(p.price_xof || 0);
                const days = Number(p.duration_days || 30);
                const forSale = !free && price > 0;
                return (
                  <div key={p.id} className={`card relative flex flex-col p-7 ${free ? "border-2 border-brand-600 shadow-lg" : ""}`}>
                    {free && <span className="absolute -top-3 left-7 rounded-full bg-brand-700 px-3 py-1 text-xs font-bold text-white">Disponible maintenant</span>}
                    <h2 className="font-display text-2xl font-extrabold text-navy-800">{PLAN_LABELS[p.id] || p.id}</h2>
                    {free ? (
                      <p className="mt-1 text-sm text-slate-500">Pour découvrir la plateforme</p>
                    ) : forSale ? (
                      <p className="mt-2">
                        <span className="font-display text-3xl font-extrabold text-navy-800">{formatXof(price)}</span>
                        <span className="text-sm text-slate-500"> / {days} jours</span>
                      </p>
                    ) : (
                      <p className="mt-1 text-sm text-slate-500">Bientôt disponible</p>
                    )}
                    <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-700">
                      <li className="flex gap-2.5"><Check size={18} className="mt-0.5 shrink-0 text-leaf-600" /><span><b>{p.video_assistant ?? 0}</b> questions vidéo par jour</span></li>
                      <li className="flex gap-2.5"><Check size={18} className="mt-0.5 shrink-0 text-leaf-600" /><span><b>{p.exo_assistant ?? 0}</b> questions d&apos;exercices par jour</span></li>
                      <li className="flex gap-2.5"><Check size={18} className="mt-0.5 shrink-0 text-leaf-600" /><span><b>{p.image_upload ?? 0}</b> images analysées par jour</span></li>
                    </ul>
                    {free ? (
                      <Link href="/signup" className="btn btn-primary mt-7">Commencer gratuitement</Link>
                    ) : forSale ? (
                      <button onClick={() => buy(p.id)} disabled={buying !== null} className="btn btn-primary mt-7">
                        {buying === p.id ? <><Loader2 size={16} className="animate-spin" /> Redirection vers le paiement…</> : `Choisir la formule ${PLAN_LABELS[p.id] || p.id}`}
                      </button>
                    ) : (
                      <span className="btn mt-7 cursor-not-allowed bg-slate-100 text-slate-500">Bientôt disponible</span>
                    )}
                  </div>
                );
              })}
            </div>
            </>
          )}

          <div className="mx-auto mt-14 max-w-3xl">
            <h2 className="mb-4 text-center font-display text-2xl font-extrabold text-navy-800">Questions fréquentes</h2>
            <div className="space-y-3">
              {FAQ.map(([q, a]) => (
                <details key={q} className="card group p-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-navy-800">
                    {q}
                    <ChevronDown size={18} className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
