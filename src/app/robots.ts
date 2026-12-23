import type { MetadataRoute } from "next";

import { SITE_URL as base } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/users", "/teacher", "/parent", "/eleve", "/profile", "/quota-ai", "/ecole", "/rejoindre", "/tuto", "/mark", "/mycourses", "/paiement"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
