import type { MetadataRoute } from "next";
import { getLatestArticles } from "@/lib/content/blog";
import { COMPARISONS } from "@/lib/content/comparisons";
import { CONTENT_UPDATED, SITE_URL } from "@/lib/content/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const articles = getLatestArticles();
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/`,
      lastModified: CONTENT_UPDATED,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/blog`,
      lastModified: CONTENT_UPDATED,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/compare`,
      lastModified: CONTENT_UPDATED,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    ...["/privacy", "/cookies", "/terms", "/security"].map((path) => ({
      url: `${SITE_URL}${path}`,
      lastModified: CONTENT_UPDATED,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];

  const articlePages: MetadataRoute.Sitemap = articles.map((article) => ({
    url: `${SITE_URL}/blog/${article.slug}`,
    lastModified: article.updatedAt,
    changeFrequency: "monthly",
    priority: article.featured ? 0.8 : 0.7,
  }));

  const comparisonPages: MetadataRoute.Sitemap = COMPARISONS.map(
    (comparison) => ({
      url: `${SITE_URL}/compare/${comparison.slug}`,
      lastModified: comparison.updatedAt,
      changeFrequency: "monthly",
      priority: 0.75,
    }),
  );

  return [...staticPages, ...articlePages, ...comparisonPages];
}
