"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { addClass, assignTeacher, deleteClass, type ClassRow, type Person } from "@/helpers/orgApi";
import { notify } from "@/lib/notify";

export default function ClassesPanel({ orgId, classes, people, onChange }: { orgId: string; classes: ClassRow[]; people: Person[]; onChange: () => void }) {
  const [name, setName] = useState("");
  const [level, setLevel] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try { await addClass(orgId, name.trim(), level.trim()); setName(""); setLevel(""); onChange(); }
    catch (err) { notify(err instanceof Error ? err.message : "Erreur", "error"); }
    finally { setBusy(false); }
  };
  const remove = async (c: ClassRow) => {
    if (!confirm(`Supprimer la classe « ${c.name} » ? Les élèves restent dans l'établissement, sans classe.`)) return;
    try { await deleteClass(orgId, c.id); onChange(); } catch (err) { notify(err instanceof Error ? err.message : "Erreur", "error"); }
  };

  const teachers = people.filter((p) => p.role === "teacher");
  const toggleTeacher = async (c: ClassRow, uid: string, assign: boolean) => {
    try { await assignTeacher(orgId, c.id, uid, assign); onChange(); } catch (err) { notify(err instanceof Error ? err.message : "Erreur", "error"); }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={add} className="card flex flex-wrap items-end gap-3 p-5">
        <div className="min-w-[10rem] flex-1">
          <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="cn">Nom de la classe</label>
          <input id="cn" className="input" placeholder="Ex. 3e B" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </div>
        <div className="min-w-[10rem] flex-1">
          <label className="mb-1 block text-xs font-semibold text-slate-600" htmlFor="cl">Niveau (facultatif)</label>
          <input id="cl" className="input" placeholder="Ex. Troisième" value={level} onChange={(e) => setLevel(e.target.value)} maxLength={60} />
        </div>
        <button className="btn btn-primary" disabled={busy || !name.trim()}><Plus size={16} /> Ajouter</button>
      </form>

      <ul className="grid gap-3 sm:grid-cols-2">
        {classes.map((c) => (
          <li key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold text-navy-800">{c.name}</p>
                <p className="text-xs text-slate-500">{c.level ? `${c.level} · ` : ""}{c.students} élève{c.students > 1 ? "s" : ""}</p>
              </div>
              <button onClick={() => remove(c)} title="Supprimer la classe" className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
            </div>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Enseignants</p>
              {teachers.length === 0 ? (
                <p className="text-xs text-slate-500">Aucun enseignant dans l&apos;établissement. Invitez-en depuis l&apos;onglet Invitations.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {teachers.map((t) => {
                    const on = c.teacherIds.includes(t.uid);
                    return (
                      <button key={t.uid} onClick={() => toggleTeacher(c, t.uid, !on)} aria-pressed={on}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${on ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                        {on ? "✓ " : ""}{t.prenom} {t.nom}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </li>
        ))}
        {classes.length === 0 && <li className="text-sm text-slate-500">Aucune classe. Ajoutez la première ci-dessus.</li>}
      </ul>
    </div>
  );
}
