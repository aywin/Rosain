"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { notify } from "@/lib/notify";
import { auth, db } from "@/firebase";
import { doc, getDoc } from "firebase/firestore";

// Usage : <ProtectSuperAdminRoute>{children}</ProtectSuperAdminRoute>
export default function ProtectSuperAdminRoute({ children }: { children: React.ReactNode }) {
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async user => {
      if (!user) {
        router.replace(`/login?next=${encodeURIComponent(pathname || "/")}`);
        return;
      }
      const snap = await getDoc(doc(db, "users", user.uid));
      if (snap.exists() && snap.data().role?.trim() === "superadmin") {
        setAllowed(true);
      } else {
        notify("Cet espace est réservé à un autre type de compte.", "error");
        router.replace("/");
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [router, pathname]);

  if (loading) return (
    <div className="grid min-h-[50vh] place-items-center" role="status">
      <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-brand-100 border-t-brand-700" />
    </div>
  );
  if (!allowed) return null;
  return <>{children}</>;
}
