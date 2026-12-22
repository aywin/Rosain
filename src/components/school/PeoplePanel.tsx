"use client";

import { useMemo, useState } from "react";
import { Search, UserMinus } from "lucide-react";
import { cancelPending, moveMember, removeMember, ROLE_LABELS, type ClassRow, type Person, type PendingMember } from "@/helpers/orgApi";
import { notify } from "@/lib/notify";

const ago = (iso: string | null) => {
  if (!iso) return "—";
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? "Aujourd'hui" : d === 1 ? "Hier" : `Il y a ${d} j`;
};

export default function PeoplePanel({ orgId, people, pending, classes, onChange }: { orgId: string; people: Person[]; pending: PendingMember[]; classes: ClassRow[]; onChange: () => void }) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState<"" | Person["role"]>("");
  const [cls, setCls] = useState("");

  const rows = useMemo(() => people.filter((p) =>
    (!role || p.role === role) && (!cls || p.classId === cls) &&
    `${p.nom} ${p.prenom} ${p.email}`.toLowerCase().includes(q.toLowerCase())), [people, q, role, cls]);

  const move = async (p: Person, classId: string) => {
    try { await moveMember(orgId, p.uid, classId || null); onChange(); } catch (e) { notify(e instanceof Error ? e.message : "Erreur", "error"); }
  };
  const remove = async (p: Person) => {
    if (!confirm(`Retirer ${p.prenom} ${p.nom} de l'établissement ?`)) return;
    try { await removeMember(orgId, p.uid); onChange(); } catch (e) { notify(e instanceof Error ? e.message : "Erreur", "error"); }
  };

  const cancel = async (p: PendingMember) => {
    try { await cancelPending(orgId, p.uid); onChange(); } catch (e) { notify(e instanceof Error ? e.message : "Erreur", "error"); }
  };

  return (
    <div className="space-y-4">
      {pending.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-900">Invitations en attente de réponse ({pending.length})</p>
          <ul className="mt-2 space-y-1.5">
            {pending.map((p) => (
              <li key={p.uid} className="flex items-center justify-between gap-3 text-sm text-amber-900">
                <span>{p.email}{p.className ? ` · ${p.className}` : ""}</span>
                <button onClick={() => cancel(p)} className="text-xs font-semibold underline">Annuler</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Rechercher un nom ou un email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher" />
        </div>
        <select className="input w-auto" value={role} onChange={(e) => setRole(e.target.value as typeof role)} aria-label="Filtrer par rôle">
          <option value="">Tous les rôles</option><option value="student">Élèves</option><option value="teacher">Enseignants</option><option value="admin">Administrateurs</option>
        </select>
        <select className="input w-auto" value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Filtrer par classe">
          <option value="">Toutes les classes</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr><th className="px-4 py-3">Nom</th><th className="px-4 py-3">Rôle</th><th className="px-4 py-3">Classe</th><th className="px-4 py-3">Vidéos terminées</th><th className="px-4 py-3">Exercices terminés</th><th className="px-4 py-3">Score moyen</th><th className="px-4 py-3">Dernière activité</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((p) => (
              <tr key={p.uid}>
                <td className="px-4 py-3"><p className="font-semibold text-navy-800">{p.prenom} {p.nom}</p><p className="text-xs text-slate-500">{p.email}</p></td>
                <td className="px-4 py-3">{ROLE_LABELS[p.role]}</td>
                <td className="px-4 py-3">
                  {p.role === "student" ? (
                    <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm" value={p.classId || ""} onChange={(e) => move(p, e.target.value)} aria-label={`Classe de ${p.prenom} ${p.nom}`}>
                      <option value="">—</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  ) : "—"}
                </td>
                <td className="px-4 py-3">{p.videos ?? "—"}</td>
                <td className="px-4 py-3">{p.exos ?? "—"}</td>
                <td className="px-4 py-3">{p.avgScore === null || p.avgScore === undefined ? "—" : `${p.avgScore} %`}</td>
                <td className="px-4 py-3 text-slate-600">{p.role === "student" ? ago(p.lastActivity) : "—"}</td>
                <td className="px-4 py-3 text-right"><button onClick={() => remove(p)} title="Retirer" className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><UserMinus size={16} /></button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-500">Aucun résultat.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
