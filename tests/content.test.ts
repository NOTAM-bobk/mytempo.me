import { describe, expect, it } from "vitest";
import { GET as getLlmsTxt } from "@/app/llms.txt/route";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import {
  ARTICLES,
  getArticle,
  getFeaturedArticle,
  getLatestArticles,
} from "@/lib/content/blog";
import { getComparison } from "@/lib/content/comparisons";
import { GLOSSARY } from "@/lib/content/glossary";
import { SITE_URL } from "@/lib/content/site";
import { TOPIC_PAGES, getTopicByPath, topicPath } from "@/lib/content/topics";


const INTERNAL_PATHS = new Set([
  "/",
  "/blog",
  "/compare",
  "/features",
  "/integrations",
  "/glossary",
  "/signup",
  "/privacy",
  "/terms",
  "/cookies",
  "/security",
]);

function expectValidInternalLink(href: string) {
  const blogMatch = /^\/blog\/([^/]+)$/.exec(href);
  const compareMatch = /^\/compare\/([^/]+)$/.exec(href);
  if (blogMatch) expect(getArticle(blogMatch[1] ?? ""), href).toBeDefined();
  else if (compareMatch) expect(getComparison(compareMatch[1] ?? ""), href).toBeDefined();
  else if (/^\/(features|integrations|for)\/[^/]+$/.test(href)) expect(getTopicByPath(href), href).toBeDefined();
  else expect(INTERNAL_PATHS.has(href), href).toBe(true);
}

function collectStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(collectStrings);
  if (value && typeof value === "object") {
    return Object.values(value).flatMap(collectStrings);
  }
  return [];
}

function internalLinks(texts: string[]): string[] {
  const links: string[] = [];
  const pattern = /\]\((\/[^)\s]*)\)/g;
  for (const text of texts) {
    for (const match of text.matchAll(pattern)) {
      const href = match[1];
      if (href) links.push(href.split("#")[0] ?? href);
    }
  }
  return links;
}

describe("content catalogue", () => {
  it("has unique article and comparison slugs", () => {
    const articleSlugs = ARTICLES.map((article) => article.slug);
    expect(new Set(articleSlugs).size).toBe(articleSlugs.length);
    const comparisonSlugs = [
      "intervals-icu",
      "trainingpeaks",
      "strava",
      "garmin-connect",
      "final-surge",
    ];
    for (const slug of comparisonSlugs) {
      expect(getComparison(slug)).toBeDefined();
    }
    expect(getLatestArticles()).toHaveLength(ARTICLES.length);
    expect(getFeaturedArticle().featured).toBe(true);
  });

  it("has complete, valid articles", () => {
    for (const article of ARTICLES) {
      expect(article.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(article.title.length).toBeGreaterThan(20);
      expect(article.description.length).toBeGreaterThan(70);
      expect(article.description.length).toBeLessThanOrEqual(170);
      expect(article.excerpt.length).toBeGreaterThan(40);
      expect(article.keyTakeaways.length).toBeGreaterThanOrEqual(3);
      expect(article.sections.length).toBeGreaterThanOrEqual(3);
      expect(article.faqs.length).toBeGreaterThanOrEqual(3);
      expect(article.readingMinutes).toBeGreaterThan(2);
      expect(article.updatedAt >= article.publishedAt).toBe(true);

      const ids = article.sections.map((section) => section.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) {
        expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(id).not.toBe("faq");
      }
      for (const section of article.sections) {
        expect(section.heading.length).toBeGreaterThan(3);
        expect(section.blocks.length).toBeGreaterThan(0);
        for (const block of section.blocks) {
          if (block.type === "table") {
            expect(block.table.rows.length).toBeGreaterThan(1);
            for (const row of block.table.rows) {
              expect(row).toHaveLength(block.table.headers.length);
              for (const cell of row) expect(cell.trim().length).toBeGreaterThan(0);
            }
          }
          if (block.type === "list") {
            expect(block.items.length).toBeGreaterThan(1);
          }
        }
      }
      for (const related of article.relatedArticles) {
        expect(getArticle(related)).toBeDefined();
        expect(related).not.toBe(article.slug);
      }
      for (const related of article.relatedComparisons) {
        expect(getComparison(related)).toBeDefined();
      }
      for (const text of collectStrings(article)) {
        for (const href of internalLinks([text])) expectValidInternalLink(href);
      }
    }
  });

  it("has complete, valid comparisons", () => {
    expect(ARTICLES.length).toBeGreaterThanOrEqual(8);
    for (const comparison of ["intervals-icu", "trainingpeaks", "strava", "garmin-connect", "final-surge"]) {
      const entry = getComparison(comparison);
      if (!entry) throw new Error(`Missing comparison ${comparison}`);
      expect(entry.slug).toBe(comparison);
      expect(entry.title.length).toBeGreaterThan(25);
      expect(entry.description.length).toBeGreaterThan(70);
      expect(entry.description.length).toBeLessThanOrEqual(175);
      expect(entry.answer.length).toBeGreaterThan(80);
      expect(entry.intro.length).toBeGreaterThanOrEqual(2);
      expect(entry.groups.length).toBeGreaterThanOrEqual(2);
      expect(entry.bestFor.zone2.length).toBeGreaterThanOrEqual(3);
      expect(entry.bestFor.competitor.length).toBeGreaterThanOrEqual(3);
      expect(entry.zone2Strengths.length).toBeGreaterThanOrEqual(3);
      expect(entry.competitorStrengths.length).toBeGreaterThanOrEqual(3);
      expect(entry.faqs.length).toBeGreaterThanOrEqual(3);
      expect(entry.pricingNote).toContain("2026");
      expect(entry.competitorUrl).toMatch(/^https:\/\//);
      expect(entry.updatedAt >= entry.publishedAt).toBe(true);

      const groupIds = entry.groups.map((group) => group.id);
      expect(new Set(groupIds).size).toBe(groupIds.length);
      for (const group of entry.groups) {
        expect(group.rows.length).toBeGreaterThan(0);
        for (const row of group.rows) {
          expect(row.feature.trim().length).toBeGreaterThan(0);
          expect(row.zone2.trim().length).toBeGreaterThan(0);
          expect(row.competitor.trim().length).toBeGreaterThan(0);
        }
      }
      for (const related of entry.relatedComparisons) {
        expect(getComparison(related)).toBeDefined();
        expect(related).not.toBe(comparison);
      }
      for (const related of entry.relatedArticles) {
        expect(getArticle(related)).toBeDefined();
      }
    }
  });

  it("has complete, valid feature, integration, and audience pages", () => {
    const paths = TOPIC_PAGES.map(topicPath);
    expect(new Set(paths).size).toBe(paths.length);
    const titles = TOPIC_PAGES.map((topic) => topic.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const topic of TOPIC_PAGES) {
      expect(topic.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(topic.title.length).toBeGreaterThan(20);
      expect(topic.title.length).toBeLessThanOrEqual(70);
      expect(topic.description.length).toBeGreaterThan(70);
      expect(topic.description.length).toBeLessThanOrEqual(170);
      expect(topic.answer.length).toBeGreaterThan(80);
      expect(topic.highlights.length).toBeGreaterThanOrEqual(3);
      expect(topic.sections.length).toBeGreaterThanOrEqual(1);
      expect(topic.faqs.length).toBeGreaterThanOrEqual(2);
      for (const related of topic.relatedTopics) {
        expect(getTopicByPath(related), related).toBeDefined();
      }
      for (const related of topic.relatedArticles) expect(getArticle(related), related).toBeDefined();
      for (const related of topic.relatedComparisons) expect(getComparison(related), related).toBeDefined();
      for (const text of collectStrings(topic)) {
        for (const href of internalLinks([text])) expectValidInternalLink(href);
      }
    }
    for (const term of GLOSSARY) {
      expect(term.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      if (term.link) expectValidInternalLink(term.link.href);
    }
  });

  it("publishes sitemap, robots, and llms.txt for all content", async () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls).toContain(`${SITE_URL}/blog`);
    expect(urls).toContain(`${SITE_URL}/compare`);
    for (const article of ARTICLES) {
      expect(urls).toContain(`${SITE_URL}/blog/${article.slug}`);
    }
    for (const comparison of ["intervals-icu", "trainingpeaks", "strava", "garmin-connect", "final-surge"]) {
      expect(urls).toContain(`${SITE_URL}/compare/${comparison}`);
    }
    for (const topic of TOPIC_PAGES) {
      expect(urls).toContain(`${SITE_URL}${topicPath(topic)}`);
    }
    expect(urls).toContain(`${SITE_URL}/glossary`);
    expect(new Set(urls).size).toBe(urls.length);
    for (const entry of sitemap()) {
      expect(entry.lastModified).toBeTruthy();
    }

    const robotRules = robots();
    expect(robotRules.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    expect(JSON.stringify(robotRules.rules)).toContain("/api/");

    const llms = await getLlmsTxt().text();
    expect(llms).toContain("# zone2.fyi");
    expect(llms).toContain("## Comparisons");
    expect(llms).toContain("## Training guides");
    expect(llms).toContain("## Features");
    for (const topic of TOPIC_PAGES) expect(llms).toContain(topicPath(topic));
    for (const article of ARTICLES) {
      expect(llms).toContain(`/blog/${article.slug}`);
    }
    for (const comparison of ["intervals-icu", "trainingpeaks", "strava", "garmin-connect", "final-surge"]) {
      expect(llms).toContain(`/compare/${comparison}`);
    }
  });
});
