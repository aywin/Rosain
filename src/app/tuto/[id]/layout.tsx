import type { Metadata } from "next";
import { chapterMeta } from "@/lib/seo";

// Lecteur de cours : réservé aux inscrits, donc non indexé ; le titre aide à retrouver l'onglet.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const c = await chapterMeta(id);
  return { title: c ? c.title : "Cours", robots: { index: false, follow: false } };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
