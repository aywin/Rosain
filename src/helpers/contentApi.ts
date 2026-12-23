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
