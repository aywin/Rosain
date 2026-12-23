// Enregistrement des exercices de la banque (admin), via le backend.
// L'énoncé va dans `exercises` (lisible par les élèves), le corrigé dans
// `exercise_solutions/{id}` (jamais lisible directement) : il est servi par l'API,
// qui le masque pendant un devoir non rendu.
import { adminCall } from "@/helpers/adminApi";

type ExoData = Record<string, unknown>;

/** Crée (id absent) ou met à jour un exercice. Renvoie son identifiant. */
export async function saveExercise(id: string | null, data: ExoData): Promise<string> {
  const r = id
    ? await adminCall<{ id: string }>("PUT", `/exercises/${id}`, { data })
    : await adminCall<{ id: string }>("POST", "/exercises", { data });
  return r.id;
}

/** Corrigé d'un exercice pour le formulaire d'édition (au moins un champ fichier vide). */
export async function loadSolution(id: string): Promise<{ solution_text: string; solution_files: string[] }> {
  const s = await adminCall<{ solution_text: string; solution_files: string[] }>("GET", `/exercises/${id}/solution`);
  return { solution_text: s.solution_text, solution_files: s.solution_files.length ? s.solution_files : [""] };
}

export async function deleteExercise(id: string): Promise<void> {
  await adminCall("DELETE", `/exercises/${id}`);
}
