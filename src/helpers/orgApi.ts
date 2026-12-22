import { apiConfig, buildApiUrl } from "@/config/api";
import { bearerHeader } from "@/helpers/directoryApi";

export type OrgRole = "admin" | "teacher" | "student";

export interface MyOrg { orgId: string; name: string; city: string; role: OrgRole; className: string | null }
export interface PendingInvitation { orgId: string; name: string; role: OrgRole }
export interface PendingMember { uid: string; email: string; className: string | null; createdAt: string | null }
export interface Invite { code: string; role: OrgRole; classId: string | null; className?: string | null; maxUses: number; uses: number; active: boolean; expiresAt: string | null }
export interface ClassRow { id: string; name: string; level: string; teacherIds: string[]; students: number; videos: number; exos: number; avgScore: number | null; active7: number }
export interface Person {
  uid: string; role: OrgRole; classId: string | null; className: string | null;
  nom: string; prenom: string; email: string; videos: number | null; exos: number | null; avgScore: number | null; lastActivity: string | null;
}
export interface Overview {
  org: { id: string; name: string; city: string };
  totals: { students: number; teachers: number; admins: number; classes: number; active7: number; videos: number; exos: number; avgScore: number | null };
  classes: ClassRow[]; people: Person[]; invites: Invite[]; pending: PendingMember[];
}
export interface ImportRow { ligne: string; nom: string; prenom: string; email: string; classe: string; motdepasse: string; statut: "cree" | "invite" | "ignore" | "erreur"; detail: string }
export interface ImportResult { summary: Record<"cree" | "invite" | "ignore" | "erreur", number>; rows: ImportRow[] }

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers = { ...(await bearerHeader()), "Content-Type": "application/json" };
  const res = await fetch(buildApiUrl(`${apiConfig.endpoints.org}${path}`), {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let msg = `Erreur ${res.status}`;
    try { const d = await res.json(); if (typeof d.detail === "string") msg = d.detail; } catch { /* ignore */ }
    throw new Error(msg);
  }
  return res.json();
}

export const myOrgState = () =>
  call<{ orgs: MyOrg[]; pending?: PendingInvitation[] }>("GET", "/mine").then((r) => ({ orgs: r.orgs, pending: r.pending ?? [] }));
export const myOrgs = () => myOrgState().then((r) => r.orgs);
export const answerInvitation = (orgId: string, accept: boolean) => call("POST", `/invitations/${orgId}/${accept ? "accept" : "decline"}`);
export const cancelPending = (orgId: string, uid: string) => call("DELETE", `/${orgId}/pending/${uid}`);
export const joinOrg = (code: string) => call<{ orgId: string; name: string; role: OrgRole; alreadyMember: boolean }>("POST", "/join", { code });
export const getOverview = (orgId: string) => call<Overview>("GET", `/${orgId}/overview`);
export const createOrg = (name: string, city: string) => call<{ id: string; name: string; adminInvite: Invite }>("POST", "", { name, city });
export const addClass = (orgId: string, name: string, level = "") => call<{ id: string }>("POST", `/${orgId}/classes`, { name, level });
export const deleteClass = (orgId: string, classId: string) => call("DELETE", `/${orgId}/classes/${classId}`);
export const assignTeacher = (orgId: string, classId: string, uid: string, assign: boolean) =>
  call("POST", `/${orgId}/classes/${classId}/teachers`, { uid, assign });
export const moveMember = (orgId: string, uid: string, classId: string | null) => call("POST", `/${orgId}/members/${uid}/class`, { classId });
export const removeMember = (orgId: string, uid: string) => call("DELETE", `/${orgId}/members/${uid}`);
export const createInvite = (orgId: string, role: OrgRole, classId: string | null, maxUses: number, days: number) =>
  call<Invite>("POST", `/${orgId}/invites`, { role, classId, maxUses, days });
export const revokeInvite = (orgId: string, code: string) => call("DELETE", `/${orgId}/invites/${code}`);
export const importStudents = (orgId: string, csv: string) => call<ImportResult>("POST", `/${orgId}/import`, { csv });

export const ROLE_LABELS: Record<OrgRole, string> = { admin: "Administrateur", teacher: "Enseignant", student: "Élève" };
