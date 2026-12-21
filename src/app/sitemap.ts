import type { MetadataRoute } from "next";

const base = process.env.NEXT_PUBLIC_SITE_URL || "https://rosaine.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/about", "/courses", "/login", "/signup", "/privacy", "/terms"].map((path) => ({
    url: `${base}${path}`,
    lastModified: new Date(),
  }));
}
