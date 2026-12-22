"use client";

import { useState } from "react";
import { Download, FileUp, Loader2 } from "lucide-react";
import { importStudents, type ImportResult } from "@/helpers/orgApi";
import { notify } from "@/lib/notify";

const TEMPLATE = "nom;prenom;email;classe\nOuedraogo;Awa;awa.ouedraogo@exemple.com;3e B\nKone;Ali;ali.kone@exemple.com;3e B\n";

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob(["\ufeff" + content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

const LABEL = { cree: "Créé", invite: "Invitation envoyée", ignore: "Ignoré", erreur: "Erreur" } as const;
const COLOR = { cree: "bg-leaf-100 text-leaf-800", invite: "bg-brand-100 text-brand-800", ignore: "bg-slate-100 text-slate-600", erreur: "bg-red-100 text-red-700" } as const;

export default function ImportPanel({ orgId, onDone }: { orgId: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await importStudents(orgId, await file.text());
      setResult(r);
      onDone();
    } catch (e) { notify(e instanceof Error ? e.message : "Import impossible", "error"); }
    finally { setBusy(false); }
  };

  const credentials = () => {
    const lines = result!.rows.filter((r) => r.statut === "cree")
      .map((r) => [r.nom, r.prenom, r.classe, r.email, r.motdepasse].join(";"));
    download("identifiants-eleves.csv", ["nom;prenom;classe;email;mot_de_passe_provisoire", ...lines].join("\n") + "\n");
  };

  return (
    <div className="space-y-5">
      <div className="card p-6">
        <h2 className="font-bold text-navy-800">Importer des élèves depuis un fichier CSV</h2>
        <p className="mt-1 text-sm text-slate-600">
          Colonnes : <b>nom</b>, <b>prenom</b>, <b>email</b>, <b>classe</b> (facultatif). Séparateur « ; » ou « , ». 300 lignes maximum par import.
          Un compte est créé pour chaque nouvel email, avec un mot de passe provisoire ; un compte déjà existant reçoit une invitation qu'il doit accepter (rien n'est rattaché sans son accord).
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <label className="btn btn-primary cursor-pointer">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />} Choisir un fichier
            <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" disabled={busy} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <button onClick={() => download("modele-eleves.csv", TEMPLATE)} className="btn btn-secondary"><Download size={16} /> Télécharger le modèle</button>
        </div>
      </div>

      {result && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-700">
              <b>{result.summary.cree}</b> créé{result.summary.cree > 1 ? "s" : ""} · <b>{result.summary.invite}</b> invitation{result.summary.invite > 1 ? "s" : ""} · <b>{result.summary.ignore}</b> ignoré{result.summary.ignore > 1 ? "s" : ""} · <b>{result.summary.erreur}</b> erreur{result.summary.erreur > 1 ? "s" : ""}
            </p>
            {result.summary.cree > 0 && <button onClick={credentials} className="btn btn-primary"><Download size={16} /> Télécharger les identifiants</button>}
          </div>
          {result.summary.cree > 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Les mots de passe provisoires ne sont affichés qu&apos;ici et ne pourront plus être récupérés : téléchargez le fichier et remettez-les aux élèves.</p>}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Ligne</th><th className="px-4 py-3">Élève</th><th className="px-4 py-3">Classe</th><th className="px-4 py-3">Résultat</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {result.rows.map((r) => (
                  <tr key={r.ligne}>
                    <td className="px-4 py-2.5 text-slate-500">{r.ligne}</td>
                    <td className="px-4 py-2.5"><p className="font-semibold text-navy-800">{r.prenom} {r.nom}</p><p className="text-xs text-slate-500">{r.email}</p></td>
                    <td className="px-4 py-2.5">{r.classe || "—"}</td>
                    <td className="px-4 py-2.5"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${COLOR[r.statut]}`}>{LABEL[r.statut]}</span>{r.detail && <span className="ml-2 text-xs text-slate-500">{r.detail}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
