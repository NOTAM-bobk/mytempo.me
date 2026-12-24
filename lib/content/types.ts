export type ContentTable = {
  caption?: string;
  headers: string[];
  rows: string[][];
};

export type ContentBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered?: boolean; items: string[] }
  | { type: "callout"; title?: string; text: string }
  | { type: "table"; table: ContentTable }
  | { type: "subheading"; text: string };

export type ContentSection = {
  id: string;
  heading: string;
  blocks: ContentBlock[];
};

export type FaqItem = {
  question: string;
  answer: string;
};

export type ArticleCategory = "Training" | "Data" | "Setup" | "Platforms";

export type Article = {
  slug: string;
  title: string;
  description: string;
  excerpt: string;
  category: ArticleCategory;
  publishedAt: string;
  updatedAt: string;
  readingMinutes: number;
  featured?: boolean;
  keyTakeaways: string[];
  sections: ContentSection[];
  faqs: FaqItem[];
  relatedArticles: string[];
  relatedComparisons: string[];
};

export type ComparisonRow = {
  feature: string;
  zone2: string;
  competitor: string;
};

export type ComparisonGroup = {
  id: string;
  title: string;
  rows: ComparisonRow[];
};

export type Comparison = {
  slug: string;
  competitor: string;
  shortName: string;
  title: string;
  description: string;
  answer: string;
  intro: string[];
  publishedAt: string;
  updatedAt: string;
  competitorUrl: string;
  pricingNote: string;
  bestFor: {
    zone2: string[];
    competitor: string[];
  };
  groups: ComparisonGroup[];
  zone2Strengths: string[];
  competitorStrengths: string[];
  verdict: string[];
  faqs: FaqItem[];
  relatedComparisons: string[];
  relatedArticles: string[];
};

export type TopicKind = "feature" | "integration" | "audience";

/** A product page: one feature, one data source, or one kind of athlete. */
export type TopicPage = {
  slug: string;
  kind: TopicKind;
  /** Short name for links and cards, like "Training calendar". */
  name: string;
  title: string;
  description: string;
  eyebrow: string;
  /** One-paragraph direct answer, written to be quoted by AI assistants. */
  answer: string;
  highlights: string[];
  sections: ContentSection[];
  faqs: FaqItem[];
  relatedTopics: string[];
  relatedArticles: string[];
  relatedComparisons: string[];
  publishedAt: string;
  updatedAt: string;
};

export type GlossaryTerm = {
  id: string;
  term: string;
  aka?: string;
  definition: string;
  link?: { href: string; label: string };
};
