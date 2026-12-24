"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  User,
  Menu,
  X,
  Home,
  BookOpen,
  FileEdit,
  ClipboardList,
  Info,
  Settings,
  Building2,
  KeyRound,
  LogOut,
  UserCircle,
  ChevronDown,
  TrendingUp,
  Library,
  ListChecks,
  FileText,
  Sparkles,
  Tag,
} from "lucide-react";
import { auth, db } from "@/firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { myOrgState } from "@/helpers/orgApi";
import { isTeacher, isSuperAdmin, isStudent, isParent } from "@/utils/roles";

type NavLeaf = { label: string; href: string; icon: React.ReactNode; desc?: string };
type NavGroup = { id: string; label: string; icon: React.ReactNode; items: NavLeaf[] };
type NavEntry = ({ kind: "link" } & NavLeaf) | ({ kind: "group" } & NavGroup);

// Un lien est actif si l'URL courante est la sienne ou l'une de ses sous-pages.
function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export default function Header() {
  const [user, setUser] = useState<{ nom?: string; prenom?: string; email?: string } | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileDropdown, setMobileDropdown] = useState<string | null>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();
  const pathname = usePathname() || "/";

  // ── Session ──
  useEffect(() => {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setRole(null);
        return;
      }
      // La session est connue tout de suite ; le profil complète ensuite.
      setUser({ email: firebaseUser.email ?? undefined });
      try {
        const snap = await getDoc(doc(db, "users", firebaseUser.uid));
        if (snap.exists()) {
          const d = snap.data();
          setUser({ nom: d.nom, prenom: d.prenom, email: d.email ?? firebaseUser.email });
          setRole(d.role?.trim() || null);
        }
      } catch {
        /* le menu reste utilisable sans le profil */
      }
    });
  }, []);

  // ── Établissement : lien vers l'espace école pour les administrateurs ──
  const [isOrgAdmin, setIsOrgAdmin] = useState(false);
  const [pendingInvites, setPendingInvites] = useState(0);
  const uidEmail = user?.email;
  useEffect(() => {
    if (!uidEmail) { setIsOrgAdmin(false); setPendingInvites(0); return; }
    let cancelled = false;
    myOrgState()
      .then((s) => { if (!cancelled) { setIsOrgAdmin(s.orgs.some((x) => x.role === "admin")); setPendingInvites(s.pending.length); } })
      .catch(() => { /* backend indisponible : on n'affiche simplement pas le lien */ });
    return () => { cancelled = true; };
  }, [uidEmail]);

  // ── Fermer les menus à chaque changement de page ──
  useEffect(() => {
    setMobileOpen(false);
    setMobileDropdown(null);
    setUserMenuOpen(false);
    setOpenDropdown(null);
  }, [pathname]);

  // ── Fermer le menu utilisateur au clic extérieur ou sur Échap ──
  useEffect(() => {
    if (!userMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setUserMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [userMenuOpen]);

  // ── Empêche le défilement de la page derrière le menu mobile ──
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const logout = async () => {
    await signOut(auth);
    setUser(null);
    setRole(null);
    router.push("/login");
  };

  // ── Navigation : une seule définition pour desktop et mobile ──
  const nav: NavEntry[] = useMemo(
    () => [
      { kind: "link", label: "Accueil", href: "/", icon: <Home size={18} /> },
      {
        kind: "group",
        id: "explorer",
        label: "Explorer",
        icon: <Library size={18} />,
        items: [
          { label: "Tous les cours", href: "/courses", icon: <BookOpen size={16} />, desc: "Le catalogue par niveau et matière" },
          { label: "Exercices corrigés", href: "/exercices", icon: <FileEdit size={16} />, desc: "S'entraîner avec les corrections" },
          { label: "Exercices interactifs", href: "/app-exo", icon: <ListChecks size={16} />, desc: "Quiz notés instantanément" },
          { label: "Lecteur PDF", href: "/pdf", icon: <FileText size={16} />, desc: "Lire et annoter vos documents" },
        ],
      },
      ...(user
        ? ([
            {
              kind: "group",
              id: "mon-travail",
              label: "Mon travail",
              icon: <ClipboardList size={18} />,
              items: [
                { label: "Mes cours", href: "/mycourses", icon: <BookOpen size={16} /> },
                { label: "Ma progression", href: "/mark", icon: <TrendingUp size={16} /> },
                { label: "Mon assistant IA", href: "/quota-ai", icon: <Sparkles size={16} /> },
              ],
            },
          ] as NavEntry[])
        : []),
      { kind: "link", label: "Tarifs", href: "/pricing", icon: <Tag size={18} /> },
      { kind: "link", label: "À propos", href: "/about", icon: <Info size={18} /> },
    ],
    [user]
  );

  // Espace dédié au rôle de la personne connectée
  const spaces: (NavLeaf & { tone: "navy" | "brand" })[] = [];
  if (isOrgAdmin) spaces.push({ label: "Mon établissement", href: "/ecole", icon: <Building2 size={18} />, tone: "brand" });
  if (isSuperAdmin(role)) spaces.push({ label: "Admin", href: "/admin", icon: <Settings size={18} />, tone: "navy" });
  if (isTeacher(role) || isSuperAdmin(role))
    spaces.push({ label: "Espace enseignant", href: "/teacher", icon: <BookOpen size={18} />, tone: "brand" });
  if (isStudent(role)) spaces.push({ label: "Espace élève", href: "/eleve", icon: <ClipboardList size={18} />, tone: "brand" });
  if (isParent(role)) spaces.push({ label: "Espace parent", href: "/parent", icon: <User size={18} />, tone: "brand" });

  const groupActive = (g: NavGroup) => g.items.some((i) => isActive(pathname, i.href));
  const toneClass = (t: "navy" | "brand") =>
    t === "navy" ? "bg-navy-800 hover:bg-navy-900" : "bg-brand-700 hover:bg-brand-800";
  const linkBase = "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors";
  const linkState = (active: boolean) =>
    active ? "bg-brand-50 text-brand-800" : "text-slate-700 hover:bg-slate-100 hover:text-slate-900";

  const displayName = user?.prenom || user?.email?.split("@")[0] || "Compte";

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white shadow-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <Link href="/" className="flex flex-shrink-0 items-center gap-3" aria-label="Rosaine Academy – accueil">
            <Image src="/logo-mark.png" alt="" width={40} height={40} className="rounded-full" priority />
            <span className={`text-lg font-bold leading-tight text-navy-800 lg:hidden xl:block`}>
              Rosaine <span className="text-brand-600">Academy</span>
            </span>
          </Link>

          {/* ── Desktop ── */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigation principale">
            {nav.map((entry) =>
              entry.kind === "link" ? (
                <Link
                  key={entry.href}
                  href={entry.href}
                  aria-current={isActive(pathname, entry.href) ? "page" : undefined}
                  className={`${linkBase} ${linkState(isActive(pathname, entry.href))}`}
                >
                  {entry.icon}
                  {entry.label}
                </Link>
              ) : (
                <div
                  key={entry.id}
                  className="relative"
                  onMouseEnter={() => {
                    if (closeTimer.current) clearTimeout(closeTimer.current);
                    setOpenDropdown(entry.id);
                  }}
                  onMouseLeave={() => {
                    closeTimer.current = setTimeout(() => setOpenDropdown(null), 150);
                  }}
                  onKeyDown={(e) => e.key === "Escape" && setOpenDropdown(null)}
                >
                  <button
                    id={`nav-${entry.id}`}
                    aria-haspopup="menu"
                    aria-expanded={openDropdown === entry.id}
                    onClick={() => setOpenDropdown(openDropdown === entry.id ? null : entry.id)}
                    className={`${linkBase} ${linkState(groupActive(entry))}`}
                  >
                    {entry.icon}
                    {entry.label}
                    <ChevronDown size={15} className={`transition-transform ${openDropdown === entry.id ? "rotate-180" : ""}`} />
                  </button>

                  {openDropdown === entry.id && (
                    <div role="menu" className="absolute left-0 top-full w-72 pt-1">
                      <div className="rounded-xl border border-slate-200 bg-white py-2 shadow-lg">
                        {entry.items.map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            role="menuitem"
                            aria-current={isActive(pathname, item.href) ? "page" : undefined}
                            className={`mx-1.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                              isActive(pathname, item.href)
                                ? "bg-brand-50 font-semibold text-brand-800"
                                : "text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">{item.icon}</span>
                            <span className="min-w-0">
                              <span className="block font-semibold">{item.label}</span>
                              {item.desc && <span className="block truncate text-xs font-normal text-slate-500">{item.desc}</span>}
                            </span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            )}
          </nav>

          {/* ── Actions desktop ── */}
          <div className="hidden items-center gap-2 lg:flex">
            {spaces.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                title={s.label}
                aria-label={s.label}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors ${toneClass(s.tone)}`}
              >
                {s.icon}
                <span className="hidden 2xl:inline">{s.label}</span>
              </Link>
            ))}

            {user ? (
              <div className="relative" ref={userMenuRef}>
                <button
                  onClick={() => setUserMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={userMenuOpen}
                  className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-200"
                >
                  <User size={18} />
                  {displayName}{pendingInvites > 0 && <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-label="Invitation en attente" />}
                  <ChevronDown size={15} className={`transition-transform ${userMenuOpen ? "rotate-180" : ""}`} />
                </button>

                {userMenuOpen && (
                  <div role="menu" className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-slate-200 bg-white py-2 shadow-lg">
                    <div className="border-b border-slate-100 px-4 py-3">
                      <p className="truncate font-semibold text-slate-900">{[user.prenom, user.nom].filter(Boolean).join(" ") || displayName}</p>
                      <p className="truncate text-sm text-slate-500">{user.email}</p>
                    </div>
                    <Link href="/profile" role="menuitem" className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
                      <UserCircle size={18} /> Mon profil
                    </Link>
                    <Link href="/rejoindre" role="menuitem" className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
                      <KeyRound size={18} /> Rejoindre un établissement{pendingInvites > 0 && <span className="ml-auto rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-amber-900">{pendingInvites}</span>}
                    </Link>
                    <button onClick={logout} role="menuitem" className="flex w-full items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50">
                      <LogOut size={18} /> Se déconnecter
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link href="/login" className="btn btn-primary">
                Connexion
              </Link>
            )}
          </div>

          {/* ── Bouton menu mobile ── */}
          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded-lg p-2 text-slate-700 transition-colors hover:bg-slate-100 lg:hidden"
            aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* ── Menu mobile ── */}
      {mobileOpen && (
        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-slate-200 bg-white lg:hidden">
          <div className="space-y-1 px-4 py-4">
            {user && (
              <div className="mb-3 rounded-lg bg-slate-50 p-3">
                <p className="truncate font-semibold text-slate-900">{[user.prenom, user.nom].filter(Boolean).join(" ") || displayName}</p>
                <p className="truncate text-sm text-slate-500">{user.email}</p>
              </div>
            )}

            {nav.map((entry) =>
              entry.kind === "link" ? (
                <Link
                  key={entry.href}
                  href={entry.href}
                  aria-current={isActive(pathname, entry.href) ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-lg px-4 py-3 font-medium ${linkState(isActive(pathname, entry.href))}`}
                >
                  {entry.icon}
                  {entry.label}
                </Link>
              ) : (
                <div key={entry.id}>
                  <button
                    onClick={() => setMobileDropdown(mobileDropdown === entry.id ? null : entry.id)}
                    aria-expanded={mobileDropdown === entry.id}
                    className={`flex w-full items-center justify-between rounded-lg px-4 py-3 font-medium ${linkState(groupActive(entry))}`}
                  >
                    <span className="flex items-center gap-3">
                      {entry.icon}
                      {entry.label}
                    </span>
                    <ChevronDown size={20} className={`transition-transform ${mobileDropdown === entry.id ? "rotate-180" : ""}`} />
                  </button>
                  {mobileDropdown === entry.id && (
                    <div className="ml-4 mt-1 space-y-1 border-l border-slate-200 pl-2">
                      {entry.items.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={`flex items-center gap-3 rounded-lg px-4 py-2.5 text-sm ${
                            isActive(pathname, item.href) ? "bg-brand-50 font-semibold text-brand-800" : "text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {item.icon}
                          {item.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}

            {spaces.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className={`mt-2 flex items-center gap-3 rounded-lg px-4 py-3 font-semibold text-white ${toneClass(s.tone)}`}
              >
                {s.icon}
                {s.label}
              </Link>
            ))}

            {user ? (
              <div className="mt-4 space-y-1 border-t border-slate-200 pt-4">
                <Link href="/profile" className="flex items-center gap-3 rounded-lg px-4 py-3 font-medium text-slate-700 hover:bg-slate-100">
                  <UserCircle size={20} /> Mon profil
                </Link>
                <Link href="/rejoindre" className="flex items-center gap-3 rounded-lg px-4 py-3 font-medium text-slate-700 hover:bg-slate-100">
                  <KeyRound size={20} /> Rejoindre un établissement{pendingInvites > 0 && <span className="ml-auto rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-amber-900">{pendingInvites}</span>}
                </Link>
                <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-4 py-3 font-medium text-red-600 hover:bg-red-50">
                  <LogOut size={20} /> Se déconnecter
                </button>
              </div>
            ) : (
              <Link href="/login" className="btn btn-primary mt-4 w-full">
                Connexion
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
