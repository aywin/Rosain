// Programme d'un cours : les vidéos dans l'ordre, chaque exercice placé après la vidéo à laquelle il est rattaché.
export interface CourseVideo {
  id: string;
  title: string;
  url: string;
  order?: number;
  quizzes?: any[];
}

export interface CourseExo {
  id: string;
  title: string;
  videoAfter?: string;
}

export type ContentItem =
  | ({ type: "video" } & CourseVideo)
  | ({ type: "exo" } & CourseExo);

export function buildCourseContent(videos: CourseVideo[], exos: CourseExo[]): ContentItem[] {
  const sorted = [...videos].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const placed = new Set<string>();
  const merged: ContentItem[] = [];

  sorted.forEach((video) => {
    merged.push({ type: "video", ...video });
    exos
      .filter((e) => e.videoAfter === video.id)
      .forEach((exo) => {
        placed.add(exo.id);
        merged.push({ type: "exo", ...exo });
      });
  });

  // Un exercice rattaché à une vidéo disparue ne doit pas devenir invisible : il va en fin de parcours.
  exos.filter((e) => !placed.has(e.id)).forEach((exo) => merged.push({ type: "exo", ...exo }));
  return merged;
}
