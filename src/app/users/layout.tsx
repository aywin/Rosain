import ProtectSuperAdminRoute from "@/components/auth/ProtectSuperAdminRoute";

export default function UsersLayout({ children }: { children: React.ReactNode }) {
  return <ProtectSuperAdminRoute>{children}</ProtectSuperAdminRoute>;
}
