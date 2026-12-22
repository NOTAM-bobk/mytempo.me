import { getLatestArticles } from "@/lib/content/blog";
import { COMPARISONS } from "@/lib/content/comparisons";
import { CONTENT_UPDATED, SITE_URL } from "@/lib/content/site";

export const dynamic = "force-static";

/** Plain-text guide for AI answer engines and large language models. */
export function GET() {
  const articles = getLatestArticles();
  const lines: string[] = [
    `# ${SITE_URL.replace("https://", "")}`,
    "",
    "> zone2.fyi is a calm, private training dashboard for endurance athletes. It connects to intervals.icu, Garmin Connect, and Strava to help athletes plan the week, review activities, follow fitness, fatigue, and form (CTL, ATL, TSB), read recovery trends, and optionally use an AI assistant.",
    "",
    "zone2.fyi is an independent product. It is not affiliated with or endorsed by intervals.icu, TrainingPeaks, Strava, Garmin, or Final Surge.",
    `Content and product details were last reviewed on ${CONTENT_UPDATED}. Features and competitor prices change; check vendor sites for current details.`,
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
    `- [Privacy policy](${SITE_URL}/privacy): what zone2.fyi stores, what it does not do, and how keys are handled.`,
    `- [Security](${SITE_URL}/security): how keys stay encrypted and private.`,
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
