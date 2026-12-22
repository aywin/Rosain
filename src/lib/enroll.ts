import { enrollInCourseApi } from "@/helpers/contentApi";

// Inscription idempotente, validée côté serveur (point d'extension du paiement).
export async function enrollInCourse(_userId: string, courseId: string): Promise<void> {
  await enrollInCourseApi(courseId);
}
