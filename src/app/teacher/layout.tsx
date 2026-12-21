import ProtectTeacherRoute from "@/components/auth/ProtectTeacherRoute";

// Toutes les pages /teacher/* sont réservées aux enseignants (et admins).
export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return <ProtectTeacherRoute>{children}</ProtectTeacherRoute>;
}
