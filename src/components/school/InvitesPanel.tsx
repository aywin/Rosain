"use client";

import { useState } from "react";
import { Copy, Link2, Plus, Ban } from "lucide-react";
import { createInvite, revokeInvite, ROLE_LABELS, type ClassRow, type Invite, type OrgRole } from "@/helpers/orgApi";
import { notify } from "@/lib/notify";

export default function InvitesPanel({ orgId, invites, classes, onChange }: { orgId: string; invites: Invite[]; classes: ClassRow[]; onChange: () => void }) {
  const [role, setRole] = useState<OrgRole>("student");
  const [classId, setClassId] = useState("");
  const [maxUses, setMaxUses] = useState(30);
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);

  const link = (code: string) => `${window.location.origin}/rejoindre?code=${code}`;
  const copy = async (text: string) => { await navigator.clipboard.writeText(text); notify("Copié dans le presse-papiers", "success"); };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await createInvite(orgId, role, role === "student" ? classId || null : null, maxUses, days); onChange(); }
    catch (err) { notify(err instanceof Error ? err.message : "Erreur", "error"); }
    finally { setBusy(false); }
  };
  const revoke = async (code: string) => {
    try { await revokeInvite(orgId, code); onChange(); } catch (err) { notify(err instanceof Error ? err.message : "Erreur", "error"); }
  };

  const live = (i: Invite) => i.active && i.uses < i.maxUses && (!i.expiresAt || new Date(i.expiresAt) > new Date());

  return (
    <div className="space-y-5">
      <form onSubmit={create} className="card grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="ir">Pour</label>
          <select id="ir" className="input" value={role} onChange={(e) => setRole(e.target.value as OrgRole)}>
            <option value="student">Des élèves</option><option value="teacher">Des enseignants</option><option value="admin">Un administrateur</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="ic">Classe</label>
          <select id="ic" className="input" value={classId} onChange={(e) => setClassId(e.target.value)} disabled={role !== "student"}>
            <option value="">Aucune</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="iu">Utilisations max.</label>
          <input id="iu" type="number" min={1} max={1000} className="input" value={maxUses} onChange={(e) => setMaxUses(Math.max(1, Number(e.target.value) || 1))} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="id">Valable (jours)</label>
          <input id="id" type="number" min={1} max={365} className="input" value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))} />
        </div>
        <button className="btn btn-primary" disabled={busy}><Plus size={16} /> Générer</button>
      </form>

      <ul className="space-y-2">
        {invites.map((i) => (
          <li key={i.code} className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4 ${live(i) ? "border-slate-200" : "border-slate-100 opacity-60"}`}>
            <div>
              <p className="font-mono text-lg font-bold tracking-widest text-navy-800">{i.code}</p>
              <p className="text-xs text-slate-500">
                {ROLE_LABELS[i.role]}{i.className ? ` · ${i.className}` : ""} · {i.uses}/{i.maxUses} utilisé{i.uses > 1 ? "s" : ""}
                {i.expiresAt ? ` · expire le ${new Date(i.expiresAt).toLocaleDateString("fr-FR")}` : ""}{!live(i) ? " · inactif" : ""}
              </p>
            </div>
            {live(i) && (
              <div className="flex gap-2">
                <button onClick={() => copy(i.code)} className="btn btn-secondary !px-3 !py-2 text-sm"><Copy size={15} /> Code</button>
                <button onClick={() => copy(link(i.code))} className="btn btn-secondary !px-3 !py-2 text-sm"><Link2 size={15} /> Lien</button>
                <button onClick={() => revoke(i.code)} title="Désactiver" className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Ban size={16} /></button>
              </div>
            )}
          </li>
        ))}
        {invites.length === 0 && <li className="text-sm text-slate-500">Aucun code. Générez-en un ci-dessus et partagez-le (code ou lien).</li>}
      </ul>
    </div>
  );
}
