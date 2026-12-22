"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { Building2, KeyRound, Loader2, School, Upload, Users, LayoutDashboard } from "lucide-react";
import { auth } from "@/firebase";
import { getOverview, myOrgs, type MyOrg, type Overview } from "@/helpers/orgApi";
import OverviewPanel from "@/components/school/OverviewPanel";
import ClassesPanel from "@/components/school/ClassesPanel";
import PeoplePanel from "@/components/school/PeoplePanel";
import InvitesPanel from "@/components/school/InvitesPanel";
import ImportPanel from "@/components/school/ImportPanel";

const TABS = [
  { id: "apercu", label: "Vue d'ensemble", icon: LayoutDashboard },
  { id: "classes", label: "Classes", icon: School },
  { id: "membres", label: "Membres", icon: Users },
  { id: "invitations", label: "Invitations", icon: KeyRound },
  { id: "import", label: "Import CSV", icon: Upload },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function SchoolPage() {
  const [state, setState] = useState<"loading" | "guest" | "none" | "ready">("loading");
  const [orgs, setOrgs] = useState<MyOrg[]>([]);
  const [orgId, setOrgId] = useState("");
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<Tab>("apercu");
  const [error, setError] = useState("");

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    if (!u) return setState("guest");
    try {
      const admin = (await myOrgs()).filter((o) => o.role === "admin");
      setOrgs(admin);
      if (admin.length === 0) return setState("none");
      setOrgId((cur) => cur || admin[0].orgId);
      setState("ready");
    } catch { setError("Le serveur ne répond pas. Réessayez dans un instant."); setState("none"); }
  }), []);

  const load = useCallback(async () => {
    if (!orgId) return;
    try { setData(await getOverview(orgId)); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Chargement impossible"); }
  }, [orgId]);
  useEffect(() => { setData(null); void load(); }, [load]);

  if (state === "loading") return <div className="grid min-h-[60vh] place-items-center"><Loader2 className="animate-spin text-brand-700" /></div>;
  if (state === "guest" || state === "none") {
    return (
      <div className="container-page grid min-h-[60vh] place-items-center py-16 text-center">
        <div className="max-w-md">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Building2 size={28} /></span>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-navy-800">{state === "guest" ? "Connectez-vous" : "Aucun établissement à gérer"}</h1>
          <p className="mt-2 text-slate-600">{error || (state === "guest" ? "Cet espace est réservé aux administrateurs d'établissement." : "Si votre école vous a remis un code d'administrateur, utilisez-le ci-dessous.")}</p>
          <Link href={state === "guest" ? "/login?next=/ecole" : "/rejoindre"} className="btn btn-primary mt-6 inline-flex">{state === "guest" ? "Se connecter" : "Saisir un code"}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-slate-50">
      <section className="bg-gradient-to-br from-navy-900 via-navy-800 to-brand-800 text-white">
        <div className="container-page py-8">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-200">Espace établissement</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-extrabold md:text-3xl">{data?.org.name ?? orgs.find((o) => o.orgId === orgId)?.name}</h1>
            {orgs.length > 1 && (
              <select className="rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-sm" value={orgId} onChange={(e) => setOrgId(e.target.value)} aria-label="Changer d'établissement">
                {orgs.map((o) => <option key={o.orgId} value={o.orgId} className="text-slate-900">{o.name}</option>)}
              </select>
            )}
          </div>
          {data?.org.city && <p className="mt-1 text-sm text-white/70">{data.org.city}</p>}
          <nav className="-mb-px mt-6 flex gap-1 overflow-x-auto" aria-label="Sections">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2 rounded-t-lg px-4 py-2.5 text-sm font-semibold transition ${tab === id ? "bg-slate-50 text-navy-800" : "text-white/75 hover:bg-white/10 hover:text-white"}`}>
                <Icon size={16} /> {label}
              </button>
            ))}
          </nav>
        </div>
      </section>

      <div className="container-page py-8">
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {!data ? (
          <div className="grid place-items-center py-16"><Loader2 className="animate-spin text-brand-700" /></div>
        ) : tab === "apercu" ? <OverviewPanel data={data} onGo={(t) => setTab(t as Tab)} />
        : tab === "classes" ? <ClassesPanel orgId={orgId} classes={data.classes} people={data.people} onChange={load} />
        : tab === "membres" ? <PeoplePanel orgId={orgId} people={data.people} pending={data.pending} classes={data.classes} onChange={load} />
        : tab === "invitations" ? <InvitesPanel orgId={orgId} invites={data.invites} classes={data.classes} onChange={load} />
        : <ImportPanel orgId={orgId} onDone={load} />}
      </div>
    </div>
  );
}
