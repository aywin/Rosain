"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { notify } from "@/lib/notify";
import { auth, db } from "@/firebase";
import { doc, getDoc } from "firebase/firestore";
import { isTeacher, isSuperAdmin } from "@/utils/roles";

export default function ProtectTeacherRoute({ children }: { children: React.ReactNode }) {
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        router.replace(`/login?next=${encodeURIComponent(pathname || "/")}`);
        return;
      }
      const snap = await getDoc(doc(db, "users", user.uid));
      const role = snap.exists() ? snap.data().role : null;
      if (isTeacher(role) || isSuperAdmin(role)) {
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
