import { Activity, GraduationCap, School, Users } from "lucide-react";
import type { Overview } from "@/helpers/orgApi";
import Stat from "./Stat";

export default function OverviewPanel({ data, onGo }: { data: Overview; onGo: (tab: string) => void }) {
  const t = data.totals;
  const rate = t.students ? Math.round((t.active7 / t.students) * 100) : 0;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat icon={GraduationCap} value={t.students} label="Élèves" tone="bg-brand-50 text-brand-700" />
        <Stat icon={Users} value={t.teachers} label="Enseignants" tone="bg-navy-50 text-navy-700" />
        <Stat icon={School} value={t.classes} label="Classes" tone="bg-leaf-50 text-leaf-700" />
        <Stat icon={Activity} value={`${rate}%`} label="Élèves actifs (7 jours)" tone="bg-amber-50 text-amber-700" />
      </div>

      {t.students === 0 && (
        <div className="rounded-2xl border border-dashed border-brand-300 bg-brand-50/50 p-6">
          <h2 className="font-bold text-navy-800">Pour démarrer</h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
            <li><button className="font-semibold text-brand-700 underline" onClick={() => onGo("classes")}>Créez vos classes</button></li>
            <li><button className="font-semibold text-brand-700 underline" onClick={() => onGo("import")}>Importez la liste de vos élèves</button> (fichier CSV) ou <button className="font-semibold text-brand-700 underline" onClick={() => onGo("invitations")}>générez des codes d&apos;invitation</button></li>
            <li>Invitez vos enseignants avec un code « Enseignant »</li>
          </ol>
        </div>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-slate-400">Activité par classe</h2>
        {data.classes.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Aucune classe pour l&apos;instant.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-4 py-3">Classe</th><th className="px-4 py-3">Élèves</th><th className="px-4 py-3">Actifs 7 j</th><th className="px-4 py-3">Vidéos terminées</th><th className="px-4 py-3">Exercices terminés</th><th className="px-4 py-3">Score moyen</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.classes.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-semibold text-navy-800">{c.name}</td>
                    <td className="px-4 py-3">{c.students}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2">
                        {c.active7}
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                          <span className="block h-full bg-brand-600" style={{ width: `${c.students ? (c.active7 / c.students) * 100 : 0}%` }} />
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3">{c.videos}</td>
                    <td className="px-4 py-3">{c.exos}</td>
                    <td className="px-4 py-3">{c.avgScore == null ? "—" : `${c.avgScore} %`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
