"use client";

// Page de retour après le paiement SasPay : on redemande l'état au backend (qui le vérifie
// lui-même auprès de SasPay) jusqu'à ce que le paiement soit confirmé ou clos.
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/firebase";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { getPayment, PLAN_LABELS, formatXof, type Payment } from "@/helpers/paymentsApi";

const POLL_MS = 3000;
const MAX_POLLS = 40; // ~2 minutes, ensuite on laisse la main à l'utilisateur

function PaymentResult() {
  const ref = useSearchParams().get("ref") || "";
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState("");
  const [gaveUp, setGaveUp] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const polls = useRef(0);

  useEffect(() => onAuthStateChanged(auth, (u) => setSignedIn(!!u)), []);

  useEffect(() => {
    if (!ref || !signedIn) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const tick = async () => {
      try {
        const p = await getPayment(ref);
        if (stopped) return;
        setPayment(p);
        setError("");
        if (p.status === "PENDING" || p.status === "CREATED") {
          polls.current += 1;
          if (polls.current < MAX_POLLS) timer = setTimeout(tick, POLL_MS);
          else setGaveUp(true);
        }
      } catch (e) {
        if (!stopped) setError(e instanceof Error ? e.message : "Paiement introuvable");
      }
    };
    tick();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [ref, signedIn]);

  const retry = () => window.location.reload();

  if (!ref) return <Card icon={<XCircle className="text-red-600" size={40} />} title="Lien de paiement incomplet" text="Aucune référence de paiement dans l'adresse." />;
  if (signedIn === false) {
    return (
      <Card icon={<Clock className="text-slate-500" size={40} />} title="Connectez-vous pour voir votre paiement" text="Le paiement est rattaché à votre compte.">
        <Link href={`/login?next=${encodeURIComponent(`/paiement?ref=${ref}`)}`} className="btn btn-primary">Se connecter</Link>
      </Card>
    );
  }
  if (error) return <Card icon={<XCircle className="text-red-600" size={40} />} title="Paiement introuvable" text={error}><Link href="/pricing" className="btn btn-secondary">Retour aux formules</Link></Card>;
  if (!payment) return <Card icon={<Loader2 className="animate-spin text-brand-700" size={40} />} title="Vérification du paiement…" text="Un instant, nous interrogeons le service de paiement." />;

  const plan = PLAN_LABELS[payment.plan] || payment.plan;
  if (payment.status === "PAID") {
    const until = payment.plan_until ? new Date(payment.plan_until).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null;
    return (
      <Card icon={<CheckCircle2 className="text-leaf-600" size={44} />} title={`Formule ${plan} activée`}
        text={`Paiement de ${formatXof(payment.amount)} confirmé.${until ? ` Votre formule est active jusqu'au ${until}.` : ""}`}>
        <Link href="/courses" className="btn btn-primary">Reprendre mes cours</Link>
        <Link href="/quota-ai" className="btn btn-secondary">Voir mes limites</Link>
      </Card>
    );
  }
  if (payment.status === "FAILED" || payment.status === "INIT_FAILED") {
    return (
      <Card icon={<XCircle className="text-red-600" size={44} />} title="Le paiement n'a pas abouti" text="Aucun montant n'a été validé pour cette tentative. Vous pouvez réessayer.">
        <Link href="/pricing" className="btn btn-primary">Réessayer</Link>
      </Card>
    );
  }
  if (payment.status === "REVIEW") {
    return <Card icon={<Clock className="text-amber-600" size={44} />} title="Paiement en cours de vérification" text="Nous vérifions ce paiement manuellement. Votre formule sera activée dès que ce sera fait ; contactez-nous si cela tarde." />;
  }
  return (
    <Card icon={gaveUp ? <Clock className="text-amber-600" size={44} /> : <Loader2 className="animate-spin text-brand-700" size={44} />}
      title={gaveUp ? "Paiement toujours en attente" : "En attente de confirmation…"}
      text={gaveUp
        ? "Le service de paiement n'a pas encore confirmé. Si vous avez validé sur votre téléphone, la formule s'activera automatiquement d'ici quelques minutes."
        : `Validez le paiement de ${formatXof(payment.amount)} (formule ${plan}) sur votre téléphone ou la page de paiement.`}>
      {payment.checkout_url && <a href={payment.checkout_url} className="btn btn-primary">Revenir à la page de paiement</a>}
      {gaveUp && <button onClick={retry} className="btn btn-secondary">Vérifier à nouveau</button>}
    </Card>
  );
}

function Card({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="card mx-auto max-w-lg p-8 text-center">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-50">{icon}</div>
      <h1 className="font-display text-2xl font-extrabold text-navy-800">{title}</h1>
      <p className="mt-2 text-slate-600">{text}</p>
      {children && <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  );
}

export default function PaiementPage() {
  return (
    <section className="section bg-slate-50">
      <div className="container-page">
        <Suspense fallback={<div className="card mx-auto h-64 max-w-lg animate-pulse" />}>
          <PaymentResult />
        </Suspense>
      </div>
    </section>
  );
}
