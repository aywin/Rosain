// src/helpers/activityFetchers.ts
import { db } from "@/firebase";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  getDoc,
} from "firebase/firestore";

const BATCH_SIZE = 30;

// ── Progression des cours ──
export async function getCourseProgress(userId: string) {
  if (!userId) return [];
  const q = query(collection(db, "progress"), where("id_user", "==", userId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// ── Progression des vidéos ──
// Les règles Firestore n'autorisent la lecture que si la requête prouve que les documents
// appartiennent à l'utilisateur : on filtre donc sur `userId` (et non sur l'id du document).
export async function getVideoProgress(
  userId: string,
  courseVideos: { id: string }[]
) {
  if (!userId || courseVideos.length === 0) return [];

  const ids = courseVideos.map((v) => v.id);
  const results: any[] = [];

  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    const batch = ids.slice(i, i + BATCH_SIZE);
    const snap = await getDocs(
      query(collection(db, "videoProgress"), where("userId", "==", userId), where("videoId", "in", batch))
    );
    snap.docs.forEach((d) => results.push({ id: d.id, ...d.data() }));
  }

  return results;
}

// ── Réponses aux quiz ──
export async function getQuizResponses(userId: string, courseId: string) {
  if (!userId) return [];
  const q = query(
    collection(db, "quizResponses"),
    where("userId", "==", userId),
    where("courseId", "==", courseId)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// ── Progression des exercices ──
// Chaque exercice a un document « dernière tentative » (id = uid_exo) et un « première tentative »
// (id = uid_exo_first) : on ne garde que la dernière.
export async function getExoProgress(
  userId: string,
  exoIds: string[]
) {
  if (!userId || exoIds.length === 0) return [];

  const results: any[] = [];

  for (let i = 0; i < exoIds.length; i += BATCH_SIZE) {
    const batch = exoIds.slice(i, i + BATCH_SIZE);
    const snap = await getDocs(
      query(collection(db, "exerciseProgress"), where("userId", "==", userId), where("exoId", "in", batch))
    );
    snap.docs.forEach((d) => {
      if (d.data().attemptType !== "first") results.push({ id: d.id, ...d.data() });
    });
  }

  return results;
}
