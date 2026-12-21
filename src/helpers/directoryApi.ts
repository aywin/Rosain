import { auth } from "@/firebase";
import { apiConfig, buildApiUrl } from "@/config/api";

export interface DirectoryUser {
  uid: string;
  nom: string;
  prenom: string;
  email: string;
  lastLogin?: string | null;
}

export async function bearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error("Utilisateur non connecté");
  return { Authorization: `Bearer ${await user.getIdToken()}` };
}

async function authHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error("Utilisateur non connecté");
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

/**
 * Récupère les profils de personnes liées à l'utilisateur (enfants, élèves,
 * enseignants…). Le backend vérifie les droits : les profils non autorisés
 * sont simplement absents de la réponse.
 */
export async function lookupUsers(params: { ids?: string[]; emails?: string[] }): Promise<DirectoryUser[]> {
  const ids = [...new Set(params.ids ?? [])];
  const emails = [...new Set((params.emails ?? []).map((e) => e.trim().toLowerCase()))];
  if (ids.length === 0 && emails.length === 0) return [];

  const res = await fetch(buildApiUrl(apiConfig.endpoints.directory.users), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ ids, emails }),
  });
  if (!res.ok) throw new Error(`Annuaire indisponible (${res.status})`);
  const data = await res.json();
  return data.users as DirectoryUser[];
}

/** À l'inscription d'un élève : crée les demandes de liaison des parents qui l'attendaient. */
export async function ensureLinkRequests(): Promise<void> {
  const res = await fetch(buildApiUrl(apiConfig.endpoints.directory.ensureLinks), {
    method: "POST",
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Liaison indisponible (${res.status})`);
}

/** Devoirs de l'élève connecté (via ses groupes ou assignés individuellement). */
export async function fetchMyAssignments(): Promise<any[]> {
  const res = await fetch(buildApiUrl(apiConfig.endpoints.directory.myAssignments), {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Devoirs indisponibles (${res.status})`);
  const data = await res.json();
  return data.assignments as any[];
}
