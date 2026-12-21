import React from "react";
import { BookOpen, FileText, ClipboardList } from "lucide-react";

export type ContentType = "cours" | "devoir" | "exercise";

export const TYPE_LABELS: Record<string, string> = { course: "Cours", exercise: "Exercice", devoir: "Devoir" };
export const TYPE_ICONS: Record<string, React.ReactNode> = {
  course: <BookOpen className="w-4 h-4" />,
  exercise: <FileText className="w-4 h-4" />,
  devoir: <ClipboardList className="w-4 h-4" />,
};
export const LIB_LABELS: Record<ContentType, string> = { cours: "Cours", devoir: "Devoir", exercise: "Exercice" };
export const LIB_ICONS: Record<ContentType, React.ReactNode> = {
  cours: <BookOpen className="w-4 h-4" />,
  devoir: <ClipboardList className="w-4 h-4" />,
  exercise: <FileText className="w-4 h-4" />,
};
export const STATUS_LABELS: Record<string, string> = {
  not_started: "Non commencé", in_progress: "En cours",
  submitted: "Soumis", corrected: "Corrigé",
};
export const STATUS_COLORS: Record<string, string> = {
  not_started: "bg-slate-100 text-slate-500", in_progress: "bg-brand-100 text-brand-700",
  submitted: "bg-amber-100 text-amber-700", corrected: "bg-leaf-100 text-leaf-700",
};
