import { aerobicDecouplingArticle } from "@/lib/content/blog/aerobic-decoupling";
import { balancedTrainingWeekArticle } from "@/lib/content/blog/balanced-training-week";
import { eightyTwentyArticle } from "@/lib/content/blog/eighty-twenty";
import { fitnessFatigueFormArticle } from "@/lib/content/blog/fitness-fatigue-form";
import { syncCalendarArticle } from "@/lib/content/blog/sync-calendar";
import { trainingPeaksVsIntervalsIcuArticle } from "@/lib/content/blog/trainingpeaks-vs-intervals-icu";
import { zone2HeartRateArticle } from "@/lib/content/blog/zone-2-heart-rate";
import { zone2PaceVsHeartRateArticle } from "@/lib/content/blog/zone-2-pace-vs-heart-rate";
import { hrvRecoveryArticle } from "@/lib/content/blog/hrv-recovery";
import { taperArticle } from "@/lib/content/blog/taper";
import { trainingLoadTssArticle } from "@/lib/content/blog/training-load-tss";
import { zone2CyclingArticle } from "@/lib/content/blog/zone-2-cycling";
import type { Article } from "@/lib/content/types";

export const ARTICLES: readonly Article[] = [
  zone2HeartRateArticle,
  zone2PaceVsHeartRateArticle,
  fitnessFatigueFormArticle,
  balancedTrainingWeekArticle,
  aerobicDecouplingArticle,
  syncCalendarArticle,
  trainingPeaksVsIntervalsIcuArticle,
  eightyTwentyArticle,
  trainingLoadTssArticle,
  hrvRecoveryArticle,
  taperArticle,
  zone2CyclingArticle,
];

export function getArticle(slug: string): Article | undefined {
  return ARTICLES.find((article) => article.slug === slug);
}

export function getArticleSlugs(): string[] {
  return ARTICLES.map((article) => article.slug);
}

export function getFeaturedArticle(): Article {
  return ARTICLES.find((article) => article.featured) ?? ARTICLES[0]!;
}

export function getLatestArticles(): Article[] {
  return [...ARTICLES].sort((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt),
  );
}

export function getArticlesBySlugs(slugs: readonly string[]): Article[] {
  return slugs
    .map((slug) => getArticle(slug))
    .filter((article): article is Article => Boolean(article));
}
