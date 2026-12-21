import ProtectRoute from "@/components/auth/ProtectRoute";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ProtectRoute>{children}</ProtectRoute>;
}
