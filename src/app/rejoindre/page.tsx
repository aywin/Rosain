"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { KeyRound, Loader2 } from "lucide-react";
import { auth } from "@/firebase";
import { answerInvitation, joinOrg, myOrgState, type PendingInvitation } from "@/helpers/orgApi";
import { notify } from "@/lib/notify";

function JoinForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState((params.get("code") || "").toUpperCase());
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [invitations, setInvitations] = useState<PendingInvitation[]>([]);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (!u) {
        const c = params.get("code");
        router.replace(`/login?next=${encodeURIComponent("/rejoindre" + (c ? `?code=${c}` : ""))}`);
      } else {
        setReady(true);
        myOrgState().then((s) => setInvitations(s.pending)).catch(() => { /* sans invitation affichée */ });
      }
    });
  }, [router, params]);

  const answer = async (inv: PendingInvitation, accept: boolean) => {
    try {
      await answerInvitation(inv.orgId, accept);
      setInvitations((l) => l.filter((x) => x.orgId !== inv.orgId));
      notify(accept ? `Vous avez rejoint ${inv.name}.` : "Invitation refusée.", accept ? "success" : "info");
      if (accept) window.location.href = "/eleve";
    } catch (err) { notify(err instanceof Error ? err.message : "Erreur", "error"); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await joinOrg(code);
      notify(r.alreadyMember ? `Vous faites déjà partie de ${r.name}.` : `Bienvenue dans ${r.name} !`, "success");
      // Le rôle global a pu changer (enseignant) : on recharge pour que la navigation le reflète.
      window.location.href = r.role === "admin" ? "/ecole" : r.role === "teacher" ? "/teacher" : "/eleve";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de rejoindre");
      setBusy(false);
    }
  };

  if (!ready) return <div className="grid min-h-[60vh] place-items-center"><Loader2 className="animate-spin text-brand-700" /></div>;

  return (
    <div className="container-page grid min-h-[calc(100dvh-4rem)] place-items-center py-12">
      <div className="w-full max-w-md">
      {invitations.length > 0 && (
        <div className="mb-5 space-y-3">
          {invitations.map((inv) => (
            <div key={inv.orgId} className="rounded-2xl border border-brand-200 bg-brand-50 p-5">
              <p className="font-semibold text-navy-800">{inv.name} vous invite à rejoindre l&apos;établissement</p>
              <p className="mt-1 text-sm text-slate-600">En acceptant, l&apos;établissement pourra voir votre nom, votre classe et votre progression. Vous pourrez refuser.</p>
              <div className="mt-3 flex gap-2">
                <button className="btn btn-primary !py-2 text-sm" onClick={() => answer(inv, true)}>Accepter</button>
                <button className="btn btn-secondary !py-2 text-sm" onClick={() => answer(inv, false)}>Refuser</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <form onSubmit={submit} className="card w-full p-8">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-50 text-brand-700"><KeyRound size={24} /></span>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-navy-800">Rejoindre un établissement</h1>
        <p className="mt-1 text-sm text-slate-600">Saisissez le code remis par votre école ou votre enseignant.</p>
        <label htmlFor="code" className="mt-6 block text-sm font-semibold text-navy-800">Code d&apos;invitation</label>
        <input
          id="code" className="input mt-1.5 text-center font-mono text-lg uppercase tracking-[0.3em]" maxLength={12} autoComplete="off"
          placeholder="ABCD2345" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        {error && <p role="alert" className="mt-3 text-sm font-medium text-red-600">{error}</p>}
        <button className="btn btn-primary mt-6 w-full" disabled={busy || code.trim().length < 4}>
          {busy ? "Vérification…" : "Rejoindre"}
        </button>
      </form>
      </div>
    </div>
  );
}

export default function JoinPage() {
  return <Suspense><JoinForm /></Suspense>;
}
