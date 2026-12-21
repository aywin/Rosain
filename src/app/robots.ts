import type { MetadataRoute } from "next";

const base = process.env.NEXT_PUBLIC_SITE_URL || "https://rosaine.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/teacher", "/parent", "/eleve", "/profile", "/quota-ai", "/ecole", "/rejoindre"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
