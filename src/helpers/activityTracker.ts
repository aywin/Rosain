// src/helpers/activityTracker.ts
// La progression (vidéo, quiz, exercices) est écrite par le serveur, jamais par le navigateur :
// un client ne peut pas s'attribuer de score ni marquer une vidéo comme terminée.
"use client";

import { reportVideoProgress } from "@/helpers/contentApi";

interface VideoProgressReport {
  videoId: string;
  position: number;
  duration: number;
}

export async function logVideoProgress(data: VideoProgressReport): Promise<boolean> {
  try {
    const r = await reportVideoProgress(data.videoId, data.position, data.duration);
    return r.completed;
  } catch (err) {
    console.error("Erreur logVideoProgress:", err);
    return false;
  }
}
