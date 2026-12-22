import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/content/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/onboarding",
          "/calendar",
          "/activities",
          "/fitness",
          "/planning",
          "/progress",
          "/wellness",
          "/messages",
          "/tools",
          "/brain",
          "/ai",
          "/automation",
          "/settings",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
