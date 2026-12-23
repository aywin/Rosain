// Données publiques pour les métadonnées des pages (rendu serveur, mises en cache 5 min).
import { API_URL } from "@/lib/site";

async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate: 300 } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export interface ChapterMeta {
  title: string;
  description: string;
  program: { level_id: string; subject_id: string; level: string; subject: string } | null;
  module: { id: string; title: string } | null;
}
export interface ProgramMeta {
  level: { id: string; name: string };
  subject: { id: string; name: string };
  modules: { title: string }[];
  totals: { chapters: number; available: number; videos: number; exos: number };
}
export interface ProgramList {
  programs: { level_id: string; subject_id: string }[];
  chapters: Record<string, { available: boolean }>;
}

export const chapterMeta = (id: string) => get<ChapterMeta>(`/content/programs/chapter/${encodeURIComponent(id)}`);
export const programMeta = (level: string, subject: string) =>
  get<ProgramMeta>(`/content/programs/${encodeURIComponent(level)}/${encodeURIComponent(subject)}`);
export const programList = () => get<ProgramList>("/content/programs");

export function clip(text: string, max = 160): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}
