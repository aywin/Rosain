import type { Metadata } from "next";
import ProtectRoute from "@/components/auth/ProtectRoute";

export const metadata: Metadata = {
  title: "Ma progression",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ProtectRoute>{children}</ProtectRoute>;
}
