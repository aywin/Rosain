import type { Metadata } from "next";
import { programMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export async function generateMetadata({ params }: { params: Promise<{ level: string; subject: string }> }): Promise<Metadata> {
  const { level, subject } = await params;
  const p = await programMeta(level, subject);
  if (!p) return { title: "Programme" };
  const name = `${p.subject.name} · ${p.level.name}`;
  const parts = [
    p.modules.length ? `${p.modules.length} modules` : "",
    `${p.totals.available} chapitres disponibles`,
    `${p.totals.videos} vidéos`,
    p.totals.exos ? `${p.totals.exos} exercices` : "",
  ].filter(Boolean).join(", ");
  const description = `Programme complet de ${name} : ${parts}. Quiz intégrés, exercices corrigés et assistant IA.`;
  const path = `/programmes/${level}/${subject}`;
  return {
    title: `Programme ${name}`,
    description,
    alternates: { canonical: path },
    openGraph: { title: `Programme ${name}`, description, url: `${SITE_URL}${path}`, type: "website" },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
