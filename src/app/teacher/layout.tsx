import type { Metadata } from "next";
import ProtectTeacherRoute from "@/components/auth/ProtectTeacherRoute";

export const metadata: Metadata = {
  title: "Espace enseignant",
  robots: { index: false, follow: false },
};

// Toutes les pages /teacher/* sont réservées aux enseignants (et admins).
export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return <ProtectTeacherRoute>{children}</ProtectTeacherRoute>;
}
