// Adresse publique du site : sert aux liens canoniques, au sitemap, à robots.txt et aux aperçus de partage.
// Peut être surchargée par NEXT_PUBLIC_SITE_URL (ex. environnement de préproduction).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.rosaine-academy.org").replace(/\/$/, "");

// API publique utilisée côté serveur (métadonnées, sitemap).
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "https://rosaine-api-985031607236.europe-west1.run.app").replace(/\/$/, "");
