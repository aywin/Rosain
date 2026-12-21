"use client";

import { AlertTriangle, Briefcase, ClipboardCheck, Library, Plus, Users } from "lucide-react";
import type { Assignment, Submission } from "@/type/teacher";
import { TYPE_LABELS } from "./constants";

interface Props {
  teacherName?: string;
  groupsCount: number;
  totalStudents: number;
  assignments: Assignment[];
  pendingSubmissions: Submission[];
  onOpenCopies: (groupId: string, assignmentId: string) => void;
  onCreateGroup: () => void;
  onAssign: () => void;
  onLibrary: () => void;
}

export default function TeacherDashboard({
  teacherName, groupsCount, totalStudents, assignments, pendingSubmissions,
  onOpenCopies, onCreateGroup, onAssign, onLibrary,
}: Props) {
  const pending = pendingSubmissions.length;
  const stats = [
    { icon: Users, val: groupsCount, label: "Groupes", tone: "text-brand-700 bg-brand-50", border: "border-brand-100" },
    { icon: Users, val: totalStudents, label: "Élèves", tone: "text-navy-700 bg-navy-50", border: "border-navy-100" },
    { icon: Briefcase, val: assignments.length, label: "Travaux assignés", tone: "text-leaf-700 bg-leaf-50", border: "border-leaf-100" },
    {
      icon: ClipboardCheck, val: pending, label: "À corriger",
      tone: pending > 0 ? "text-amber-700 bg-amber-50" : "text-slate-500 bg-slate-100",
      border: pending > 0 ? "border-amber-200" : "border-slate-200",
    },
  ];
  const actions = [
    { label: "Créer un groupe", desc: "Ajouter une classe ou une section", icon: Users, action: onCreateGroup },
    { label: "Assigner un travail", desc: "Exercice, devoir ou cours", icon: Plus, action: onAssign },
    { label: "Ma bibliothèque", desc: "Créer ou modifier du contenu", icon: Library, action: onLibrary },
  ];
  const firstPerAssignment = [...new Map(pendingSubmissions.map((s) => [s.assignmentId, s])).values()].slice(0, 5);

  return (
    <div className="space-y-7">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy-800 to-brand-800 px-6 py-7 text-white shadow-sm md:px-8">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-12 right-24 h-28 w-28 rounded-full bg-white/10" />
        <p className="relative text-xs font-bold uppercase tracking-widest text-brand-200">Espace enseignant</p>
        <h1 className="relative mt-1 font-display text-2xl font-extrabold md:text-3xl">Bonjour{teacherName ? `, ${teacherName}` : ""}</h1>
        <p className="relative mt-1 text-sm text-white/75">
          {pending > 0
            ? `${pending} copie${pending > 1 ? "s" : ""} en attente de correction.`
            : "Aucune copie en attente. Tout est à jour."}
        </p>
        <button type="button" onClick={onAssign} className="relative mt-4 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-navy-800 transition hover:bg-brand-50">
          <Plus size={16} /> Assigner un travail
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(({ icon: Icon, val, label, tone, border }) => (
          <div key={label} className={`rounded-2xl border bg-white p-5 shadow-sm ${border}`}>
            <span className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span>
            <p className="mt-3 text-3xl font-extrabold text-slate-800">{val}</p>
            <p className="text-xs text-slate-500">{label}</p>
          </div>
        ))}
      </div>

      {pending > 0 && (
        <section>
          <div className="mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-semibold uppercase tracking-widest text-amber-700">Copies en attente de correction</h2>
          </div>
          <div className="space-y-2">
            {firstPerAssignment.map((s) => {
              const a = assignments.find((x) => x.id === s.assignmentId);
              if (!a) return null;
              const count = pendingSubmissions.filter((x) => x.assignmentId === s.assignmentId).length;
              const gId = a.groupIds?.[0] || a.groupId || "";
              return (
                <button key={s.assignmentId} type="button" onClick={() => onOpenCopies(gId, s.assignmentId)}
                  className="flex w-full items-center justify-between rounded-2xl border border-amber-100 bg-white px-5 py-3 text-left transition hover:shadow-sm">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50"><ClipboardCheck className="h-4 w-4 text-amber-600" /></span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">{a.title}</p>
                      <p className="text-xs text-slate-500">{TYPE_LABELS[a.type]}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700">{count} copie{count > 1 ? "s" : ""}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-slate-400">Actions rapides</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {actions.map(({ label, desc, icon: Icon, action }) => (
            <button key={label} type="button" onClick={action}
              className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-brand-300 hover:shadow-md">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" /></span>
              <span>
                <span className="block text-sm font-bold text-slate-800">{label}</span>
                <span className="block text-xs text-slate-500">{desc}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
