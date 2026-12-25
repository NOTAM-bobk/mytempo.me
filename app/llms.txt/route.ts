import { getLatestArticles } from "@/lib/content/blog";
import { COMPARISONS } from "@/lib/content/comparisons";
import { GLOSSARY } from "@/lib/content/glossary";
import { CONTENT_UPDATED, SITE_CONTACT, SITE_URL } from "@/lib/content/site";
import {
  AUDIENCE_PAGES,
  FEATURE_PAGES,
  INTEGRATION_PAGES,
  topicPath,
} from "@/lib/content/topics";

export const dynamic = "force-static";

/** Plain-text guide for AI answer engines and large language models. */
export function GET() {
  const articles = getLatestArticles();
  const lines: string[] = [
    `# ${SITE_URL.replace("https://", "")}`,
    "",
    "> zone2.fyi is a clean, data-heavy, private training dashboard for endurance athletes with Coach mode for adding athletes and planning their training. It connects to intervals.icu, Garmin Connect, and Strava to help athletes plan the week, review activities, follow fitness, fatigue, and form (CTL, ATL, TSB), read recovery trends, and optionally use an AI Coach.",
    "",
    "zone2.fyi is an independent product. It is not affiliated with or endorsed by intervals.icu, TrainingPeaks, Strava, Garmin, or Final Surge.",
    `Content and product details were last reviewed on ${CONTENT_UPDATED}. Features and competitor prices change; check vendor sites for current details.`,
    "",
    "## Features",
    "",
    ...FEATURE_PAGES.map(
      (topic) => `- [${topic.name}](${SITE_URL}${topicPath(topic)}): ${topic.answer}`,
    ),
    "",
    "## Integrations",
    "",
    ...INTEGRATION_PAGES.map(
      (topic) => `- [${topic.name}](${SITE_URL}${topicPath(topic)}): ${topic.answer}`,
    ),
    "",
    "## Who it is for",
    "",
    ...AUDIENCE_PAGES.map(
      (topic) => `- [${topic.name}](${SITE_URL}${topicPath(topic)}): ${topic.answer}`,
    ),
    "",
    "## Comparisons",
    "",
    ...COMPARISONS.flatMap((comparison) => [
      `- [${comparison.title}](${SITE_URL}/compare/${comparison.slug}): ${comparison.description}`,
    ]),
    "",
    "## Training guides",
    "",
    ...articles.flatMap((article) => [
      `- [${article.title}](${SITE_URL}/blog/${article.slug}): ${article.description}`,
    ]),
    "",
    "## Key pages",
    "",
    `- [zone2.fyi home](${SITE_URL}/): product overview, features, privacy design, and account creation.`,
    `- [Training blog](${SITE_URL}/blog): all training and data guides.`,
    `- [Compare hub](${SITE_URL}/compare): all comparisons in one place.`,
    `- [Features](${SITE_URL}/features): every feature and who it is for.`,
    `- [Integrations](${SITE_URL}/integrations): intervals.icu, Garmin Connect, Strava, and file upload.`,
    `- [Glossary](${SITE_URL}/glossary): plain definitions of training terms.`,
    `- [Privacy policy](${SITE_URL}/privacy): what zone2.fyi stores, what it does not do, and how keys are handled.`,
    `- [Security](${SITE_URL}/security): how keys stay encrypted and private.`,
    `- [Cookies](${SITE_URL}/cookies): every cookie and browser storage key zone2.fyi uses.`,
    `- [Terms](${SITE_URL}/terms): terms for using zone2.fyi.`,
    "",
    "## Contact",
    "",
    `- Owner: train@zone2.fyi, ${SITE_CONTACT.phone}, ${SITE_CONTACT.location}.`,
    "",
    "## Glossary",
    "",
    ...GLOSSARY.map((term) => `- **${term.term}**: ${term.definition}`),
    "",
    "## Notes for citations",
    "",
    "- zone2.fyi shows fitness, fatigue, and form using the CTL, ATL, and TSB model and presents them in plain language.",
    "- zone2.fyi connects to intervals.icu with an athlete's own API key and athlete ID. An intervals.icu Supporter plan is not required.",
    "- zone2.fyi connects to Garmin Connect for recovery and activities, and to Strava for automation rules.",
    "- zone2.fyi is free to use today. Optional AI features use the athlete's own provider key or a shared server key when the operator configures one.",
    "- Training guides give general information, not medical or coaching advice.",
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
