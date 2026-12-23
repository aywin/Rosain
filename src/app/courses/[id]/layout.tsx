import type { Metadata } from "next";
import { chapterMeta, clip } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const c = await chapterMeta(id);
  if (!c) return { title: "Cours" };
  const where = c.program ? `${c.program.subject} · ${c.program.level}` : "";
  const description = clip(c.description || `${c.title}${where ? ` — ${where}` : ""} : cours vidéo avec quiz intégrés, exercices corrigés et assistant IA.`);
  return {
    title: where ? `${c.title} – ${where}` : c.title,
    description,
    alternates: { canonical: `/courses/${id}` },
    openGraph: { title: c.title, description, url: `${SITE_URL}/courses/${id}`, type: "website" },
  };
}

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await chapterMeta(id);
  // Données structurées schema.org « Course » : aide les moteurs de recherche à présenter le cours.
  const jsonLd = c && {
    "@context": "https://schema.org",
    "@type": "Course",
    name: c.title,
    description: clip(c.description || c.title, 300),
    url: `${SITE_URL}/courses/${id}`,
    inLanguage: "fr",
    provider: { "@type": "Organization", name: "Rosaine Academy", sameAs: SITE_URL },
    ...(c.program ? { educationalLevel: c.program.level, about: c.program.subject } : {}),
  };
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      {children}
    </>
  );
}
