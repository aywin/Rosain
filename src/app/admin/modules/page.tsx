"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/firebase";
import { notify } from "@/lib/notify";
import {
  AdminModule, createModule, deleteModule, listModules, setChapterModule, updateModule,
} from "@/helpers/adminApi";

interface Named { id: string; name: string }
interface Chapter { id: string; title: string; order: number; module_id?: string }

// Programme = niveau + matière. Les modules regroupent les chapitres (cours) dans l'ordre voulu.
export default function AdminModulesPage() {
  const [levels, setLevels] = useState<Named[]>([]);
  const [subjects, setSubjects] = useState<Named[]>([]);
  const [levelId, setLevelId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [modules, setModules] = useState<AdminModule[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([getDocs(collection(db, "levels")), getDocs(collection(db, "subjects"))]).then(([l, s]) => {
      setLevels(l.docs.map((d) => ({ id: d.id, name: String(d.data().name || "").trim() })));
      setSubjects(s.docs.map((d) => ({ id: d.id, name: String(d.data().name || "").trim() })));
    });
  }, []);

  const reload = useCallback(async () => {
    if (!levelId || !subjectId) { setModules([]); setChapters([]); return; }
    const [mods, snap] = await Promise.all([
      listModules(levelId, subjectId),
      getDocs(query(collection(db, "courses"), where("level_id", "==", levelId), where("subject_id", "==", subjectId))),
    ]);
    setModules(mods);
    setChapters(snap.docs.map((d) => ({ id: d.id, title: d.data().title, order: d.data().order ?? 0, module_id: d.data().module_id }))
      .sort((a, b) => a.order - b.order));
  }, [levelId, subjectId]);

  useEffect(() => { void reload(); }, [reload]);

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try { await fn(); if (ok) notify(ok); await reload(); }
    catch (e) { notify(e instanceof Error ? e.message : "Action impossible"); }
    finally { setBusy(false); }
  };

  const addModule = () => {
    const title = newTitle.trim();
    if (!title) return;
    void run(async () => {
      await createModule({ level_id: levelId, subject_id: subjectId, title, description: "", order: modules.length + 1 });
      setNewTitle("");
    }, "Module créé");
  };

  const move = (index: number, dir: -1 | 1) => {
    const other = modules[index + dir];
    const cur = modules[index];
    if (!other) return;
    // Réattribue 1..n puis échange les deux positions (ordre propre même si les anciens ordres étaient égaux).
    const orders = modules.map((_, i) => i + 1);
    void run(async () => {
      await Promise.all(modules.map((m, i) => {
        const target = m.id === cur.id ? orders[index + dir] : m.id === other.id ? orders[index] : orders[i];
        return target !== m.order ? updateModule(m.id, { order: target }) : null;
      }));
    });
  };

  const programHref = levelId && subjectId ? `/programmes/${levelId}/${subjectId}` : null;

  return (
    <div className="container-page max-w-5xl py-8">
      <h1 className="text-2xl font-bold text-navy-800">Programmes et modules</h1>
      <p className="mt-1 text-sm text-slate-600">
        Un programme correspond à un niveau et une matière. Rangez ses chapitres dans des modules : c'est la structure affichée aux élèves.
        L'ordre des chapitres dans un module suit leur ordre dans « Cours ».
      </p>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium text-slate-700">Niveau
          <select className="input mt-1 block" value={levelId} onChange={(e) => setLevelId(e.target.value)}>
            <option value="">Choisir…</option>
            {levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">Matière
          <select className="input mt-1 block" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Choisir…</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {programHref && chapters.length > 0 && (
          <Link href={programHref} target="_blank" className="btn btn-secondary">Voir la page élève</Link>
        )}
      </div>

      {levelId && subjectId && (
        chapters.length === 0 ? (
          <p className="card mt-6 p-6 text-slate-600">Aucun chapitre pour ce niveau et cette matière.</p>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <section className="card p-5">
              <h2 className="font-bold text-navy-800">Modules</h2>
              <ol className="mt-3 space-y-2">
                {modules.map((m, i) => (
                  <li key={m.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2">
                    <span className="w-6 text-center text-sm font-bold text-slate-400">{i + 1}</span>
                    <input
                      className="input flex-1 py-1.5"
                      defaultValue={m.title}
                      aria-label={`Titre du module ${i + 1}`}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v && v !== m.title) void run(() => updateModule(m.id, { title: v }), "Module renommé");
                      }}
                    />
                    <button className="px-2 text-slate-500 hover:text-navy-800 disabled:opacity-30" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="Monter">↑</button>
                    <button className="px-2 text-slate-500 hover:text-navy-800 disabled:opacity-30" disabled={busy || i === modules.length - 1} onClick={() => move(i, 1)} aria-label="Descendre">↓</button>
                    <button
                      className="px-2 text-sm text-red-600 hover:underline disabled:opacity-40"
                      disabled={busy}
                      onClick={() => confirm(`Supprimer le module « ${m.title} » ? Ses chapitres sont conservés.`) && void run(() => deleteModule(m.id), "Module supprimé")}
                    >
                      Supprimer
                    </button>
                  </li>
                ))}
              </ol>
              <div className="mt-3 flex gap-2">
                <input
                  className="input flex-1"
                  placeholder="Nouveau module (ex. Géométrie dans l'espace)"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addModule()}
                />
                <button className="btn btn-primary" disabled={busy || !newTitle.trim()} onClick={addModule}>Ajouter</button>
              </div>
            </section>

            <section className="card p-5">
              <h2 className="font-bold text-navy-800">Chapitres</h2>
              <ul className="mt-3 divide-y divide-slate-100">
                {chapters.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1 text-sm text-navy-800">{c.title}</span>
                    <select
                      className="input w-48 py-1.5 text-sm"
                      value={c.module_id && modules.some((m) => m.id === c.module_id) ? c.module_id : ""}
                      disabled={busy}
                      aria-label={`Module de ${c.title}`}
                      onChange={(e) => void run(() => setChapterModule(c.id, e.target.value || null))}
                    >
                      <option value="">Sans module</option>
                      {modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                    </select>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )
      )}
    </div>
  );
}
