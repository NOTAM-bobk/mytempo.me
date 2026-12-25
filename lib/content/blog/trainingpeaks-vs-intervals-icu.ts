import type { Article } from "@/lib/content/types";

export const trainingPeaksVsIntervalsIcuArticle: Article = {
  slug: "trainingpeaks-vs-intervals-icu",
  title: "TrainingPeaks vs intervals.icu: which should a self-coached athlete use?",
  description:
    "TrainingPeaks and intervals.icu both track fitness, fatigue, and form. Compare their strengths, cost, and best use cases.",
  excerpt:
    "Both platforms speak the same training load language. The right pick depends on whether you want coaching tools, deep charts, or a lower cost.",
  category: "Platforms",
  publishedAt: "2026-12-20",
  updatedAt: "2026-12-22",
  readingMinutes: 6,
  keyTakeaways: [
    "TrainingPeaks is stronger for coaching, plans, and a mature analysis ecosystem.",
    "intervals.icu is stronger for low-cost, deep, customizable data analysis.",
    "zone2.fyi is not a replacement for either; it adds a clean, data-heavy weekly dashboard above them.",
  ],
  sections: [
    {
      id: "quick-answer",
      heading: "The quick answer",
      blocks: [
        {
          type: "paragraph",
          text: "If you work with a coach, want a large plan marketplace, or need a proven platform with broad device support, TrainingPeaks is the safer default. If you are self-coached, enjoy customizing charts, and want deep analytics without a subscription, intervals.icu is excellent value. Many data-minded athletes use intervals.icu for analysis and zone2.fyi for the weekly view.",
        },
        {
          type: "paragraph",
          text: "Both tools calculate fitness, fatigue, and form from training load. Both have calendars and workout builders. The difference is in focus, price, and how much time you want to spend in the tool.",
        },
      ],
    },
    {
      id: "overlap",
      heading: "Where they overlap",
      blocks: [
        {
          type: "list",
          items: [
            "**Training load:** both show fitness, fatigue, and form trends over time.",
            "**Activity analysis:** both show charts, zones, and session details.",
            "**Calendars:** both let you plan sessions and workouts on a calendar.",
            "**Device sync:** both connect to common watches and indoor platforms.",
            "**History:** both can hold seasons of training data and show progress.",
          ],
        },
        {
          type: "paragraph",
          text: "Because the core metrics are similar, switching between them can feel disorienting at first. Charts look different and load calculations can vary slightly by source. Pick one as your source of truth for load, then use other tools around it.",
        },
      ],
    },
    {
      id: "comparison",
      heading: "TrainingPeaks vs intervals.icu at a glance",
      blocks: [
        {
          type: "table",
          table: {
            caption: "Comparison checked in December 2026",
            headers: ["Area", "TrainingPeaks", "intervals.icu"],
            rows: [
              [
                "Athlete price",
                "Free Basic; Premium about $19.95 per month or $134.99 per year",
                "Free core; optional Supporter about $4 per month",
              ],
              [
                "Coaching",
                "Coach Edition, Coach Match, athlete rosters, comments, shared plans",
                "Coach and athlete follow tools, teams, and plans",
              ],
              [
                "Plans and workouts",
                "Large plan marketplace and structured workout builder",
                "Structured workout builder, training plans, and plan editor",
              ],
              [
                "Analysis",
                "Performance Management Chart, peak performances, stacked charts",
                "Fitness chart, power curves, eFTP, custom charts, automatic intervals",
              ],
              [
                "Device sync",
                "Very broad watch, trainer, and indoor app support",
                "Broad integrations including Garmin, COROS, Wahoo, Zwift, and Strava",
              ],
              [
                "Learning curve",
                "Polished but deep; many features sit behind Premium",
                "Dense interface with many settings and custom options",
              ],
              [
                "AI and tools",
                "Not the focus of the standard athlete plan",
                "Open API; Supporter adds an MCP connector for your own AI",
              ],
            ],
          },
        },
        {
          type: "paragraph",
          text: "Pricing changes often. The numbers above are for December 2026 and are meant as a rough guide, not a quote. Check each vendor before you buy.",
        },
      ],
    },
    {
      id: "choose-trainingpeaks",
      heading: "Choose TrainingPeaks if...",
      blocks: [
        {
          type: "list",
          items: [
            "You work with a coach who already uses TrainingPeaks.",
            "You want a polished onboarding path and a huge library of plans.",
            "You value a long-established platform and a mature mobile app.",
            "You need coach comments, athlete rosters, or plan assignment.",
            "You are willing to pay for Premium to unlock planning and analysis.",
          ],
        },
        {
          type: "paragraph",
          text: "TrainingPeaks has been the standard in endurance coaching for years. If your coach lives there, the shared calendar and comments are real value. Do not switch away from a tool that supports your coaching relationship unless you have a clear reason.",
        },
      ],
    },
    {
      id: "choose-intervals",
      heading: "Choose intervals.icu if...",
      blocks: [
        {
          type: "list",
          items: [
            "You are self-coached and want strong analytics for free.",
            "You like custom charts, power curves, and detailed interval review.",
            "You want an open API and integrations with other tools.",
            "You do not need a coach marketplace or plan shop.",
            "You are comfortable with a dense interface and some setup.",
          ],
        },
        {
          type: "paragraph",
          text: "intervals.icu is remarkably generous for a free platform. If your main goal is to understand your data deeply, it is one of the best options available.",
        },
      ],
    },
    {
      id: "where-zone2-fits",
      heading: "Where zone2.fyi fits",
      blocks: [
        {
          type: "paragraph",
          text: "zone2.fyi is not a direct replacement for either platform. It is a clean, data-heavy front end for the training week. Connect intervals.icu or Garmin Connect, then use zone2.fyi to plan sessions, review activities, check fitness and recovery, and ask an optional AI assistant for help.",
        },
        {
          type: "paragraph",
          text: "Some athletes run intervals.icu underneath and zone2.fyi on top. Others keep TrainingPeaks for their coach and use zone2.fyi as a personal dashboard. Read the full comparisons for [zone2.fyi vs intervals.icu](/compare/intervals-icu) and [zone2.fyi vs TrainingPeaks](/compare/trainingpeaks).",
        },
        {
          type: "paragraph",
          text: "This article is general product information, not medical or coaching advice. Features and prices change; check each vendor for current details.",
        },
      ],
    },
  ],
  faqs: [
    {
      question: "Is intervals.icu better than TrainingPeaks?",
      answer:
        "Neither is better for everyone. intervals.icu offers deeper free analytics and more customization. TrainingPeaks offers a more polished coaching ecosystem, plan marketplace, and established mobile experience.",
    },
    {
      question: "Can I import TrainingPeaks history into intervals.icu?",
      answer:
        "intervals.icu can import activity history from connected services and files. Check its current help pages for supported import paths and limits.",
    },
    {
      question: "Does zone2.fyi work with both TrainingPeaks and intervals.icu?",
      answer:
        "zone2.fyi connects directly to intervals.icu and Garmin Connect, not TrainingPeaks. If your activities reach intervals.icu or Garmin, zone2.fyi can read them there.",
    },
  ],
  relatedArticles: [
    "how-to-read-fitness-fatigue-and-form",
    "sync-garmin-coros-wahoo-zwift-to-one-calendar",
  ],
  relatedComparisons: ["intervals-icu", "trainingpeaks"],
};
