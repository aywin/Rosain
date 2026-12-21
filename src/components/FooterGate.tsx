"use client";

import { usePathname } from "next/navigation";

// Pas de pied de page dans les écrans « application » qui occupent toute la hauteur
// (lecteur de cours) : il ne ferait que créer un second défilement.
const IMMERSIVE = ["/tuto/", "/eleve", "/teacher", "/exercices", "/pdf", "/admin"];

export default function FooterGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "";
  if (IMMERSIVE.some((p) => pathname.startsWith(p))) return null;
  return <>{children}</>;
}
