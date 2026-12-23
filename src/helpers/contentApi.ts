// Contenu pédagogique servi par le backend (accès, correction, progression).
import { buildApiUrl } from "@/config/api";
import { bearerHeader } from "@/helpers/directoryApi";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers = { ...(await bearerHeader()), "Content-Type": "application/json" };
  const res = await fetch(buildApiUrl(`/content${path}`), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) {
    let msg = `Erreur ${res.status}`;
    try { const d = await res.json(); if (typeof d.detail === "string") msg = d.detail; } catch { /* corps vide */ }
    throw new ApiError(res.status, msg);
  }
  return res.json();
}

export interface OutlineVideo { type: "video"; id: string; title: string; order: number }
export interface OutlineExo { type: "exo"; id: string; title: string; videoAfter?: string }
export interface CourseOutline { access: "free" | "premium"; entitled: boolean; enrolled: boolean; videos: OutlineVideo[]; exos: OutlineExo[] }
export interface PlayData { videos: any[]; exos: any[]; transcripts: Record<string, any[]> }
export interface QuizCheck { allCorrect: boolean; perQuestion: boolean[]; score: number }
export interface ExoResult { results: boolean[]; score: number; total: number; scorePercent: number; correct: number[][] }

export const getOutline = (courseId: string) => call<CourseOutline>("GET", `/courses/${courseId}/outline`);
export const getPlayData = (courseId: string) => call<PlayData>("GET", `/courses/${courseId}/play`);
export const getExo = (exoId: string) => call<any>("GET", `/exos/${exoId}`);
export const listExos = (courseId: string) => call<{ exos: { id: string; title: string; courseId: string; videoAfter?: string }[] }>("GET", `/exos?course_id=${encodeURIComponent(courseId)}`).then((r) => r.exos);
export const listVideoTitles = () => call<{ videos: { id: string; title: string; courseId: string }[] }>("GET", "/videos").then((r) => r.videos);
export const checkQuiz = (quizId: string, answers: Record<number, number>) => call<QuizCheck>("POST", `/quizzes/${quizId}/check`, { answers });
export const getQuizCorrection = (quizId: string) => call<{ correct: number[] }>("POST", `/quizzes/${quizId}/correction`).then((r) => r.correct);
export const submitExo = (exoId: string, answers: Record<string, number[]>) => call<ExoResult>("POST", `/exos/${exoId}/submit`, { answers });
export const reportVideoProgress = (videoId: string, position: number, duration: number) =>
  call<{ completed: boolean; lastPosition: number }>("POST", `/videos/${videoId}/progress`, { position, duration });
export const enrollInCourseApi = (courseId: string) => call<{ ok: boolean; already: boolean }>("POST", "/enroll", { courseId });
export const getExerciseSolution = (exoId: string) => call<{ solution_text: string; solution_files: string[] }>("GET", `/exercises/${exoId}/solution`);

// ── Programmes (niveau + matière → modules → chapitres) ─────────────────────
export interface ProgramChapter {
  id: string; title: string; description: string; order: number; img: string;
  access: "free" | "premium"; videos: number; exos: number; available: boolean;
  done?: { videos: number; exos: number }; enrolled?: boolean;
}
export interface ProgramModule { id: string; title: string; description: string; order: number; chapters: ProgramChapter[] }
export interface Program {
  level: { id: string; name: string }; subject: { id: string; name: string };
  modules: ProgramModule[]; others: ProgramChapter[];
  totals: { chapters: number; available: number; videos: number; exos: number; done_videos?: number; done_exos?: number };
}
export interface ProgramSummary { level_id: string; subject_id: string; level: string; subject: string; chapters: number; available: number; videos: number; modules: number }
export interface ChapterContext {
  program: { level_id: string; subject_id: string; level: string; subject: string } | null;
  module: { id: string; title: string } | null;
  position?: number; count?: number;
  title?: string;
  prev: ChapterLink | null; next: ChapterLink | null;
}
export interface ChapterLink { id: string; title: string; access?: "free" | "premium"; module?: string | null }

// Lecture publique : le jeton n'est joint que si quelqu'un est connecté (progression).
async function publicCall<T>(path: string): Promise<T> {
  let headers: Record<string, string> = {};
  try { headers = await bearerHeader(); } catch { /* visiteur anonyme */ }
  const res = await fetch(buildApiUrl(`/content${path}`), { headers });
  if (!res.ok) throw new ApiError(res.status, `Erreur ${res.status}`);
  return res.json();
}

export const listPrograms = () => publicCall<{ programs: ProgramSummary[]; chapters: Record<string, { videos: number; exos: number; available: boolean }> }>("/programs");
export const getProgram = (levelId: string, subjectId: string) => publicCall<Program>(`/programs/${levelId}/${subjectId}`);
export const getChapterContext = (courseId: string) => publicCall<ChapterContext>(`/programs/chapter/${courseId}`);
