import { SITE_CONTACT, SITE_NAME, SITE_URL } from "@/lib/content/site";
import type {
  Article,
  Comparison,
  FaqItem,
  GlossaryTerm,
  TopicPage,
} from "@/lib/content/types";

function absolute(path: string): string {
  return path.startsWith("http") ? path : `${SITE_URL}${path}`;
}

export function breadcrumbSchema(
  items: readonly { label: string; href?: string }[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.label,
      ...(item.href ? { item: absolute(item.href) } : {}),
    })),
  };
}

export function faqSchema(faqs: readonly FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

const publisher = {
  "@type": "Organization",
  name: SITE_NAME,
  url: SITE_URL,
  logo: {
    "@type": "ImageObject",
    url: `${SITE_URL}/icons/icon-512.png`,
  },
};

export function articleSchema(article: Article) {
  const url = absolute(`/blog/${article.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    description: article.description,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    inLanguage: "en",
    articleSection: article.category,
    author: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
    publisher,
    image: [`${SITE_URL}/og/zone2-share.png`],
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    url,
  };
}

export function comparisonSchema(comparison: Comparison) {
  const url = absolute(`/compare/${comparison.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: comparison.title,
    description: comparison.description,
    datePublished: comparison.publishedAt,
    dateModified: comparison.updatedAt,
    inLanguage: "en",
    articleSection: "Comparisons",
    author: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
    publisher,
    image: [`${SITE_URL}/og/zone2-share.png`],
    about: {
      "@type": "Thing",
      name: comparison.competitor,
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    url,
  };
}

export function collectionSchema({
  title,
  description,
  path,
  items,
}: {
  title: string;
  description: string;
  path: string;
  items: readonly { name: string; path: string }[];
}) {
  const url = absolute(path);
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: title,
    description,
    url,
    inLanguage: "en",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        url: absolute(item.path),
      })),
    },
  };
}

/** The app itself, as one entity that every page can point to. */
const appEntity = {
  "@type": "WebApplication",
  "@id": `${SITE_URL}/#app`,
  name: SITE_NAME,
  url: SITE_URL,
  description:
    "A clean, data-heavy, private training dashboard for endurance athletes that brings intervals.icu, Garmin Connect, and Strava together to plan the week, review activities, and follow fitness, fatigue, form, and recovery.",
  applicationCategory: "HealthApplication",
  applicationSubCategory: "Endurance training dashboard",
  operatingSystem: "Web browser, iOS, Android",
  browserRequirements: "Requires a modern web browser",
  inLanguage: "en",
  image: `${SITE_URL}/og/zone2-share.png`,
  screenshot: `${SITE_URL}/screenshots/screen-calendar.webp`,
  featureList: [
    "Training calendar with month, week, and agenda views",
    "Activity analysis with power, heart rate, pace, cadence, and route",
    "Race training plans, AI planner, workout builder, and workout library",
    "Fitness (CTL), fatigue (ATL), and form (TSB) chart",
    "Garmin sleep, HRV, resting heart rate, body battery, and stress",
    "Optional AI Coach with your own AI provider key",
    "Strava and intervals.icu automation rules",
    "Coach mode for adding athletes and planning their training",
    "Zone2 Group messages and intervals.icu chats",
    "Activity notes, saved activities, and custom metrics for activity files",
    "Google Calendar, Google Tasks, Todoist, and .ics calendar connections",
    "Installable app with an optional read-only offline snapshot",
  ],
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  publisher: { "@id": `${SITE_URL}/#organization` },
};

export const softwareApplicationSchema = {
  "@context": "https://schema.org",
  ...appEntity,
};

export function topicSchema(topic: TopicPage, path: string) {
  const url = absolute(path);
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": url,
    name: topic.title,
    headline: topic.title,
    description: topic.description,
    abstract: topic.answer,
    url,
    inLanguage: "en",
    datePublished: topic.publishedAt,
    dateModified: topic.updatedAt,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#app` },
    publisher,
    primaryImageOfPage: {
      "@type": "ImageObject",
      url: `${SITE_URL}/og/zone2-share.png`,
    },
  };
}

export function glossarySchema(terms: readonly GlossaryTerm[], path: string) {
  const url = absolute(path);
  return {
    "@context": "https://schema.org",
    "@type": "DefinedTermSet",
    "@id": url,
    name: "Endurance training glossary",
    url,
    inLanguage: "en",
    hasDefinedTerm: terms.map((term) => ({
      "@type": "DefinedTerm",
      "@id": `${url}#${term.id}`,
      name: term.term,
      ...(term.aka ? { alternateName: term.aka } : {}),
      description: term.definition,
      inDefinedTermSet: url,
      url: `${url}#${term.id}`,
    })),
  };
}

/** WebSite, Organization, and the app itself, linked by @id. */
export const siteGraphSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: SITE_URL,
      description:
        "A clean, data-heavy, private training dashboard for endurance athletes. Plan your week, review activities, and follow fitness and recovery.",
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512.png`,
      founder: { "@type": "Person", name: "Sawyer Schulz" },
      email: SITE_CONTACT.email,
      telephone: SITE_CONTACT.phone,
      address: {
        "@type": "PostalAddress",
        addressLocality: SITE_CONTACT.city,
        addressRegion: SITE_CONTACT.region,
        addressCountry: "US",
      },
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "owner",
        email: SITE_CONTACT.email,
        telephone: SITE_CONTACT.phone,
        availableLanguage: "English",
      },
    },
    appEntity,
  ],
};
