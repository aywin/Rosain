import type { Metadata } from "next";
import ProtectSuperAdminRoute from "@/components/auth/ProtectSuperAdminRoute";

export const metadata: Metadata = {
  title: "Comptes",
  robots: { index: false, follow: false },
};

export default function UsersLayout({ children }: { children: React.ReactNode }) {
  return <ProtectSuperAdminRoute>{children}</ProtectSuperAdminRoute>;
}
