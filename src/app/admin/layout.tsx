import ProtectSuperAdminRoute from "@/components/auth/ProtectSuperAdminRoute";

// Toutes les pages /admin/* sont réservées aux super-administrateurs.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <ProtectSuperAdminRoute>{children}</ProtectSuperAdminRoute>;
}
