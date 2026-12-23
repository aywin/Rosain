// Adresse publique du site : sert aux liens canoniques, au sitemap, à robots.txt et aux aperçus de partage.
// Peut être surchargée par NEXT_PUBLIC_SITE_URL (ex. environnement de préproduction).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.rosaine-academy.org").replace(/\/$/, "");

// Backend de production (Cloud Run). NEXT_PUBLIC_API_URL peut le remplacer, sauf s'il désigne
// l'ancien backend Render, retiré : il n'a pas les routes /content, /admin ni /org.
export const PRODUCTION_API_URL = "https://rosaine-api-985031607236.europe-west1.run.app";
const LEGACY_API_HOSTS = ["rosaineback.onrender.com"];

function pickApiUrl(): string {
  const fromEnv = (process.env.NEXT_PUBLIC_API_URL || "").trim();
  if (fromEnv && !LEGACY_API_HOSTS.some((h) => fromEnv.includes(h))) return fromEnv;
  return process.env.NODE_ENV === "production" ? PRODUCTION_API_URL : "http://127.0.0.1:8000";
}

// URL de l'API (navigateur et serveur).
export const API_URL = pickApiUrl().replace(/\/$/, "");
