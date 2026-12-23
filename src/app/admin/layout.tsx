import type { Metadata } from "next";
import ProtectSuperAdminRoute from "@/components/auth/ProtectSuperAdminRoute";

export const metadata: Metadata = {
  title: "Administration",
  robots: { index: false, follow: false },
};

// Toutes les pages /admin/* sont réservées aux super-administrateurs.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <ProtectSuperAdminRoute>{children}</ProtectSuperAdminRoute>;
}
