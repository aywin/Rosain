"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { auth, db } from "@/firebase";
import { doc, getDoc } from "firebase/firestore";
import LogoutButton from "@/components/auth/LogoutButton";
import { isTeacher, isSuperAdmin, isStudent, isParent } from "@/utils/roles";

export default function Header() {
  const [user, setUser] = useState<any>(null);
  const [role, setRole] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (u) => {
      setUser(u);
      if (u) {
        const snap = await getDoc(doc(db, "users", u.uid));
        if (snap.exists()) setRole(snap.data().role?.trim() || null);
      } else {
        setRole(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const navItems = (
    <>
      {!user ? (
        <>
          <button
            className="bg-brand-600 hover:bg-brand-700 text-white px-3 py-2 rounded text-sm"
            onClick={() => router.push("/login")}
          >
            Connexion
          </button>
          <button
            className="bg-leaf-600 hover:bg-leaf-700 text-white px-3 py-2 rounded text-sm"
            onClick={() => router.push("/signup")}
          >
            Inscription
          </button>
        </>
      ) : (
        <>
          {(isTeacher(role) || isSuperAdmin(role)) && (
            <button
              className="hover:bg-slate-100 px-3 py-2 rounded text-sm font-medium text-brand-700"
              onClick={() => router.push("/teacher")}
            >
              Espace enseignant
            </button>
          )}
          {isStudent(role) && (
            <button
              className="hover:bg-slate-100 px-3 py-2 rounded text-sm font-medium text-brand-700"
              onClick={() => router.push("/eleve")}
            >
              Mes devoirs
            </button>
          )}
          {isParent(role) && (
            <button
              className="hover:bg-slate-100 px-3 py-2 rounded text-sm"
              onClick={() => router.push("/parent")}
            >
              Espace parent
            </button>
          )}
          <button
            className="hover:bg-slate-100 px-3 py-2 rounded text-sm"
            onClick={() => router.push("/mycourses")}
          >
            📚 Mes cours
          </button>
          <button
            className="hover:bg-slate-100 px-3 py-2 rounded text-sm"
            onClick={() => router.push("/profile")}
          >
            👤 Mon profil
          </button>
          <LogoutButton />
        </>
      )}
    </>
  );

  return (
    <header className="bg-white border-b border-slate-200 px-4 py-3 mb-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span
            className="font-bold text-xl text-brand-700 cursor-pointer"
            onClick={() => router.push("/")}
          >
            📘 TutosHub
          </span>
          <button
            className="hidden sm:inline text-brand-700 hover:underline text-sm"
            onClick={() => router.push("/courses")}
          >
            Tous les cours
          </button>
        </div>

        {/* Desktop nav */}
        <nav className="hidden sm:flex items-center gap-3">
          {navItems}
        </nav>

        {/* Hamburger button */}
        <button
          className="sm:hidden text-2xl"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          ☰
        </button>
      </div>

      {/* Mobile menu dropdown */}
      {menuOpen && (
        <div className="sm:hidden mt-3 flex flex-col gap-2">
          <button
            className="text-brand-700 hover:underline text-sm text-left"
            onClick={() => {
              router.push("/courses");
              setMenuOpen(false);
            }}
          >
            Tous les cours
          </button>
          {navItems}
        </div>
      )}
    </header>
  );
}
