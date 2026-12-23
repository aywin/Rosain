import type { MetadataRoute } from "next";
import { programList } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

// Pages publiques + programmes + chapitres ayant du contenu (régénéré toutes les heures).
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const fixed = ["", "/courses", "/pricing", "/about", "/signup", "/login", "/privacy", "/terms"].map((path, i) => ({
    url: `${SITE_URL}${path}`,
    lastModified: now,
    priority: i === 0 ? 1 : path === "/courses" ? 0.9 : 0.5,
  }));
  const data = await programList();
  if (!data) return fixed;
  const programs = data.programs.map((p) => ({
    url: `${SITE_URL}/programmes/${p.level_id}/${p.subject_id}`, lastModified: now, priority: 0.8,
  }));
  const chapters = Object.entries(data.chapters).filter(([, c]) => c.available).map(([id]) => ({
    url: `${SITE_URL}/courses/${id}`, lastModified: now, priority: 0.7,
  }));
  return [...fixed, ...programs, ...chapters];
}
