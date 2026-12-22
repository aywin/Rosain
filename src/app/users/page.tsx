"use client";
import { useCallback, useEffect, useState } from "react";
import { notify } from "@/lib/notify";
import { auth } from "@/firebase";
import { AdminUser, deleteUserAccount, listUsers, setUserRole } from "@/helpers/adminApi";

// Rôles reconnus par le site et les règles Firestore (le serveur refuse les autres).
const ROLES = ["eleve", "parent", "tuteur", "superadmin"] as const;
const ROLE_LABELS: Record<string, string> = {
  eleve: "Élève",
  parent: "Parent",
  tuteur: "Enseignant",
  superadmin: "Administrateur",
};

export default function UsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const me = auth.currentUser?.uid;

  const load = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const page = await listUsers({ q: q.trim() || undefined });
      setUsers(page.users);
      setCursor(page.next_cursor);
      setTotal(page.total);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Chargement impossible");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(search), search ? 300 : 0);
    return () => clearTimeout(t);
  }, [search, load]);

  const loadMore = async () => {
    if (!cursor) return;
    setMore(true);
    try {
      const page = await listUsers({ cursor });
      setUsers((prev) => [...prev, ...page.users]);
      setCursor(page.next_cursor);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Chargement impossible");
    } finally {
      setMore(false);
    }
  };

  const changeRole = async (u: AdminUser, role: string) => {
    if (role === u.role) return;
    setBusy(u.uid);
    try {
      const r = await setUserRole(u.uid, role);
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, role: r.role } : x)));
      notify("Rôle mis à jour");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Modification impossible");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (u: AdminUser) => {
    const who = [u.prenom, u.nom].filter(Boolean).join(" ") || u.email || u.uid;
    if (!confirm(`Supprimer définitivement le compte de ${who} ?\n\nSa connexion, sa progression, ses inscriptions, son historique d'assistant et ses rendus seront effacés. S'il enseigne, ses groupes, devoirs et contenus aussi.`)) return;
    setBusy(u.uid);
    try {
      await deleteUserAccount(u.uid);
      setUsers((prev) => prev.filter((x) => x.uid !== u.uid));
      setTotal((n) => n - 1);
      notify("Compte supprimé");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Suppression impossible");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="container-page py-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-800">Comptes</h1>
          <p className="text-sm text-slate-500">{total} compte{total > 1 ? "s" : ""} au total</p>
        </div>
        <input
          type="search"
          className="input max-w-xs"
          placeholder="Rechercher par e-mail…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Rechercher par adresse e-mail"
        />
      </div>

      {loading ? (
        <p className="text-slate-500">Chargement…</p>
      ) : users.length === 0 ? (
        <p className="text-slate-500">Aucun compte trouvé.</p>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Nom</th>
                <th className="px-4 py-3 font-medium">E-mail</th>
                <th className="px-4 py-3 font-medium">Rôle</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.uid} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-navy-800">{[u.prenom, u.nom].filter(Boolean).join(" ") || "—"}</td>
                  <td className="px-4 py-2.5 text-slate-500">{u.email || "—"}</td>
                  <td className="px-4 py-2.5">
                    <select
                      aria-label={`Rôle de ${u.email ?? u.uid}`}
                      value={ROLES.includes(u.role as (typeof ROLES)[number]) ? u.role : ""}
                      onChange={(e) => changeRole(u, e.target.value)}
                      disabled={busy === u.uid || u.uid === me}
                      className="rounded-md border border-slate-300 px-2 py-1 text-sm disabled:opacity-60"
                    >
                      {!ROLES.includes(u.role as (typeof ROLES)[number]) && <option value="">{u.role || "Aucun"} (à corriger)</option>}
                      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {u.uid !== me && (
                      <button
                        onClick={() => remove(u)}
                        disabled={busy === u.uid}
                        className="rounded-md bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        Supprimer
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {cursor && !search && (
        <div className="mt-4 text-center">
          <button onClick={loadMore} disabled={more} className="btn btn-secondary">
            {more ? "Chargement…" : "Afficher plus"}
          </button>
        </div>
      )}
    </div>
  );
}
