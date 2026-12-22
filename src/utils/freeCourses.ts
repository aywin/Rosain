// Cours gratuits historiques : sert tant que le champ `access` n'est pas renseigné sur le cours.
// La source de vérité est désormais `course.access` ("free" | "premium"), modifiable depuis l'admin.
const LEGACY_FREE_IDS = [
  "HxkLc38XSrZsj0J2A1wW",
  "sA8txrEkWg80LVlcME8n",
  "GctXVocsgaIvFOmeg3yd",
];

export function isFreeCourse(courseId: string, access?: string | null): boolean {
  if (access === "free") return true;
  if (access === "premium") return false;
  return LEGACY_FREE_IDS.includes(courseId);
}
