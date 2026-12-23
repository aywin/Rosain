import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "À propos",
  description: "Notre mission : rendre l'apprentissage accessible avec des cours vidéo, des exercices corrigés et un assistant IA.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
