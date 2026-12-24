// Opérations d'administration exécutées par le backend (réservées au superadmin).
import { buildApiUrl } from "@/config/api";
import { bearerHeader } from "@/helpers/directoryApi";
import { ApiError } from "@/helpers/contentApi";

export async function adminCall<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers = { ...(await bearerHeader()), "Content-Type": "application/json" };
  const res = await fetch(buildApiUrl(`/admin${path}`), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) {
    let msg = `Erreur ${res.status}`;
    try { const d = await res.json(); if (typeof d.detail === "string") msg = d.detail; } catch { /* corps vide */ }
    throw new ApiError(res.status, msg);
  }
  return res.json();
}

export interface AdminUser { uid: string; nom?: string; prenom?: string; email?: string; role: string; plan?: string; createdAt?: string }
export interface UserPage { users: AdminUser[]; next_cursor: string | null; total: number }

export const listUsers = (opts: { cursor?: string | null; q?: string; limit?: number } = {}) => {
  const p = new URLSearchParams({ limit: String(opts.limit ?? 50) });
  if (opts.cursor) p.set("cursor", opts.cursor);
  if (opts.q) p.set("q", opts.q);
  return adminCall<UserPage>("GET", `/users?${p}`);
};
export const setUserRole = (uid: string, role: string) => adminCall<{ ok: boolean; role: string }>("POST", `/users/${uid}/role`, { role });
export const deleteUserAccount = (uid: string) => adminCall<{ ok: boolean; deleted: Record<string, number> }>("DELETE", `/users/${uid}`);
export const deleteCourseCascade = (courseId: string) => adminCall<{ ok: boolean; deleted: Record<string, number> }>("DELETE", `/courses/${courseId}`);
export const deleteVideoCascade = (id: string) => adminCall<{ ok: boolean }>("DELETE", `/videos/${id}`);
export const deleteQuizCascade = (id: string) => adminCall<{ ok: boolean }>("DELETE", `/quizzes/${id}`);
export const deleteAppExerciseCascade = (id: string) => adminCall<{ ok: boolean }>("DELETE", `/app-exercises/${id}`);

// ── Modules d'un programme (niveau + matière) ──
export interface AdminModule { id: string; level_id: string; subject_id: string; title: string; description?: string; order: number }
export const listModules = (levelId: string, subjectId: string) =>
  adminCall<{ modules: AdminModule[] }>("GET", `/modules?level_id=${encodeURIComponent(levelId)}&subject_id=${encodeURIComponent(subjectId)}`).then((r) => r.modules);
export const createModule = (m: Omit<AdminModule, "id">) => adminCall<{ id: string }>("POST", "/modules", m);
export const updateModule = (id: string, patch: Partial<Pick<AdminModule, "title" | "description" | "order">>) => adminCall("PUT", `/modules/${id}`, patch);
export const deleteModule = (id: string) => adminCall("DELETE", `/modules/${id}`);
export const setChapterModule = (courseId: string, moduleId: string | null) => adminCall("POST", `/courses/${courseId}/module`, { module_id: moduleId });
