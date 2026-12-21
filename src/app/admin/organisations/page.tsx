"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Copy, Loader2, Plus } from "lucide-react";
import { createOrg, myOrgs, type Invite, type MyOrg } from "@/helpers/orgApi";
import { notify } from "@/lib/notify";

export default function AdminOrganisationsPage() {
  const [orgs, setOrgs] = useState<MyOrg[] | null>(null);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ name: string; invite: Invite } | null>(null);

  const load = useCallback(() => myOrgs().then(setOrgs).catch(() => { setOrgs([]); notify("Serveur indisponible", "error"); }), []);
  useEffect(() => { void load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await createOrg(name.trim(), city.trim());
      setCreated({ name: r.name, invite: r.adminInvite });
      setName(""); setCity("");
      await load();
    } catch (err) { notify(err instanceof Error ? err.message : "Création impossible", "error"); }
    finally { setBusy(false); }
  };
  const copy = async (t: string) => { await navigator.clipboard.writeText(t); notify("Copié", "success"); };

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="font-display text-3xl font-extrabold text-navy-800">Établissements</h1>
      <p className="mt-1 text-slate-600">Créez un établissement, puis transmettez le code d&apos;administrateur à son responsable.</p>

      <form onSubmit={submit} className="card mt-6 flex flex-wrap items-end gap-3 p-5">
        <div className="min-w-[12rem] flex-1"><label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="on">Nom</label>
          <input id="on" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Lycée …" required minLength={2} maxLength={120} /></div>
        <div className="min-w-[10rem]"><label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="oc">Ville</label>
          <input id="oc" className="input" value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} /></div>
        <button className="btn btn-primary" disabled={busy || name.trim().length < 2}><Plus size={16} /> Créer</button>
      </form>

      {created && (
        <div className="mt-4 rounded-2xl border border-leaf-200 bg-leaf-50 p-5">
          <p className="font-semibold text-leaf-900">« {created.name} » est créé.</p>
          <p className="mt-1 text-sm text-leaf-800">Code administrateur à usage unique (valable 30 jours) :</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="font-mono text-2xl font-bold tracking-widest text-navy-800">{created.invite.code}</span>
            <button onClick={() => copy(created.invite.code)} className="btn btn-secondary !px-3 !py-2 text-sm"><Copy size={15} /> Code</button>
            <button onClick={() => copy(`${window.location.origin}/rejoindre?code=${created.invite.code}`)} className="btn btn-secondary !px-3 !py-2 text-sm"><Copy size={15} /> Lien</button>
          </div>
        </div>
      )}

      <h2 className="mb-3 mt-10 text-sm font-semibold uppercase tracking-widest text-slate-400">Établissements existants</h2>
      {!orgs ? <Loader2 className="animate-spin text-brand-700" /> : orgs.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun établissement pour l&apos;instant.</p>
      ) : (
        <ul className="space-y-2">
          {orgs.map((o) => (
            <li key={o.orgId} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
              <span className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700"><Building2 size={20} /></span>
                <span><span className="block font-bold text-navy-800">{o.name}</span><span className="text-xs text-slate-500">{o.city}</span></span></span>
              <Link href="/ecole" className="text-sm font-semibold text-brand-700 hover:text-brand-900">Ouvrir</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
