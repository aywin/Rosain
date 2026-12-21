import { addDoc, collection, getDocs, query, serverTimestamp, where } from "firebase/firestore";
import { db } from "@/firebase";

// Inscription idempotente : cliquer deux fois (ou depuis deux pages) ne crée pas de doublon.
export async function enrollInCourse(userId: string, courseId: string): Promise<void> {
  const existing = await getDocs(
    query(collection(db, "enrollments"), where("id_user", "==", userId), where("id_course", "==", courseId))
  );
  if (!existing.empty) return;
  await addDoc(collection(db, "enrollments"), {
    id_user: userId,
    id_course: courseId,
    date_inscription: serverTimestamp(),
  });
}
