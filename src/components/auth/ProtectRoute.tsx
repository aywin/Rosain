"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { auth } from "@/firebase";

// Usage : <ProtectRoute>{children}</ProtectRoute> — réservé aux utilisateurs connectés.
// Redirige vers /login?next=<page> pour revenir sur la page demandée après connexion.
export default function ProtectRoute({ children }: { children: React.ReactNode }) {
  const [allowed, setAllowed] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (!user) {
        router.replace(`/login?next=${encodeURIComponent(pathname || "/")}`);
        return;
      }
      setAllowed(true);
    });
    return () => unsubscribe();
  }, [router, pathname]);

  if (!allowed) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="text-slate-500 text-sm">Chargement...</div>
      </div>
    );
  }
  return <>{children}</>;
}
