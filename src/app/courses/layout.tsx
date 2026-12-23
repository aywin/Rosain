import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Catalogue des cours",
  description: "Cours vidéo de mathématiques organisés en programmes par niveau, avec quiz intégrés et exercices corrigés.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
