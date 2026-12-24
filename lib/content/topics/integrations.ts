import type { TopicPage } from "@/lib/content/types";

const PUBLISHED = "2026-12-23";

export const INTEGRATION_PAGES: readonly TopicPage[] = [
  {
    slug: "intervals-icu",
    kind: "integration",
    name: "intervals.icu",
    title: "Connect intervals.icu to zone2.fyi: calendar, activities, and fitness",
    description:
      "Connect intervals.icu with your API key and athlete ID to load your calendar, activities, fitness, and chats into zone2.fyi. No Supporter plan needed.",
    eyebrow: "Integration · intervals.icu",
    answer:
      "zone2.fyi connects to intervals.icu with your own API key and athlete ID, both found on the intervals.icu Developer Settings page. Once connected, zone2.fyi loads your calendar, activities, fitness, fatigue, and form, and your intervals.icu chats. An intervals.icu Supporter plan is not required.",
    highlights: [
      "Calendar, activities, fitness, and chats",
      "Connect with your API key and athlete ID",
      "No intervals.icu Supporter plan required",
      "Send planned workouts back to your intervals.icu calendar",
    ],
    sections: [
      {
        id: "how-to-connect",
        heading: "How to connect intervals.icu",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Create a zone2 account at [zone2.fyi/signup](/signup).",
              "In intervals.icu, open [Settings](https://intervals.icu/settings) and find the Developer Settings section.",
              "Copy your API key and your athlete ID.",
              "Paste both into zone2.fyi during setup, or later in Settings → Connections.",
            ],
          },
          {
            type: "callout",
            title: "Your key stays encrypted",
            text: "Connection keys are encrypted. You can keep them on this device only or delete them in Settings. Only keys are saved from connected providers, never their activity or fitness history. See the [privacy note](/privacy).",
          },
        ],
      },
      {
        id: "what-you-get",
        heading: "What you get",
        blocks: [
          {
            type: "list",
            items: [
              "Your intervals.icu calendar in the [zone2.fyi calendar](/features/training-calendar), with month, week, and agenda views.",
              "Every activity with [stream charts, route, laps, and zones](/features/activity-analysis).",
              "[Fitness, fatigue, and form](/features/fitness-fatigue-form) in plain words.",
              "Planned workouts from the workout builder, the library, and race plans sent to your intervals.icu calendar.",
              "Your intervals.icu chats in Messages.",
              "[Automation](/features/automation) rules that run when you upload an activity to intervals.icu.",
            ],
          },
        ],
      },
      {
        id: "one-hub",
        heading: "Use intervals.icu as the hub for every device",
        blocks: [
          {
            type: "paragraph",
            text: "intervals.icu can sync with many watches and indoor apps. Connect them to intervals.icu once, then plan and review everything in zone2.fyi. The step-by-step guide is in [how to sync Garmin, COROS, Wahoo, and Zwift to one calendar](/blog/sync-garmin-coros-wahoo-zwift-to-one-calendar).",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Do I need an intervals.icu Supporter plan to use zone2.fyi?",
        answer: "No. zone2.fyi works with your own intervals.icu API key and athlete ID.",
      },
      {
        question: "Where do I find my intervals.icu API key and athlete ID?",
        answer: "Both are on the intervals.icu Developer Settings page, under Settings.",
      },
      {
        question: "Is zone2.fyi made by intervals.icu?",
        answer:
          "No. zone2.fyi is an independent app and is not affiliated with or endorsed by intervals.icu. See the [comparison](/compare/intervals-icu) for how they differ.",
      },
    ],
    relatedTopics: ["/integrations/garmin-connect", "/features/fitness-fatigue-form", "/features/training-calendar"],
    relatedArticles: ["sync-garmin-coros-wahoo-zwift-to-one-calendar", "trainingpeaks-vs-intervals-icu"],
    relatedComparisons: ["intervals-icu"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "garmin-connect",
    kind: "integration",
    name: "Garmin Connect",
    title: "Connect Garmin Connect to zone2.fyi: sleep, HRV, and activities",
    description:
      "Connect Garmin Connect with a Personal API key to load sleep, HRV, resting heart rate, readiness, steps, and activities into zone2.fyi.",
    eyebrow: "Integration · Garmin Connect",
    answer:
      "zone2.fyi connects to Garmin Connect with a Garmin Personal API key that you create in Garmin Connect under Settings → Personal API Tokens. Once connected, zone2.fyi loads sleep, HRV, resting heart rate, readiness, body battery, stress, steps, and activities, and shows them beside your training load.",
    highlights: [
      "Sleep, HRV, resting heart rate, and readiness",
      "Body battery, stress, steps, and activities",
      "Connect with a Garmin Personal API key",
      "Send workouts from the workout builder to Garmin Connect",
    ],
    sections: [
      {
        id: "how-to-connect",
        heading: "How to connect Garmin Connect",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Create a zone2 account at [zone2.fyi/signup](/signup).",
              "In Garmin Connect, open Settings, then [Personal API Tokens](https://connect.garmin.com/app/settings/personalApiToken), and create a key.",
              "Paste the key into zone2.fyi during setup, or later in Settings → Connections.",
            ],
          },
          {
            type: "paragraph",
            text: "For AI questions, zone2.fyi can also read Garmin data through a Garmin MCP server, such as Garmin Community MCP. That option is in Settings → Connections.",
          },
        ],
      },
      {
        id: "what-you-get",
        heading: "What you get",
        blocks: [
          {
            type: "list",
            items: [
              "[Recovery](/features/recovery-tracking): sleep, HRV, resting heart rate, body battery, and stress beside training load.",
              "Daily recovery numbers on the [calendar](/features/training-calendar).",
              "Garmin activities with [charts, route, and zones](/features/activity-analysis).",
              "Workouts from the workout builder sent to Garmin Connect.",
            ],
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Where do I create a Garmin Personal API key?",
        answer: "In Garmin Connect under Settings → Personal API Tokens.",
      },
      {
        question: "Can I use zone2.fyi with Garmin but without intervals.icu?",
        answer:
          "Yes. Garmin Connect loads recovery data and activities. intervals.icu adds the training calendar and fitness, fatigue, and form, so many athletes connect both.",
      },
      {
        question: "Is zone2.fyi made by Garmin?",
        answer:
          "No. zone2.fyi is independent and not affiliated with or endorsed by Garmin. See [zone2.fyi vs Garmin Connect](/compare/garmin-connect).",
      },
    ],
    relatedTopics: ["/features/recovery-tracking", "/integrations/intervals-icu", "/integrations/activity-files"],
    relatedArticles: ["hrv-resting-heart-rate-recovery", "sync-garmin-coros-wahoo-zwift-to-one-calendar"],
    relatedComparisons: ["garmin-connect"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "strava",
    kind: "integration",
    name: "Strava",
    title: "Strava automations in zone2.fyi: names, notes, and gear",
    description:
      "Connect Strava in zone2.fyi Automation to rename new activities, set shoes and bikes, sport type, and trainer or commute flags automatically.",
    eyebrow: "Integration · Strava",
    answer:
      "zone2.fyi connects to Strava in Automation. Rules then run on new Strava uploads to give activities a short name, pick a Strava shoe or bike, set the sport type, and turn on trainer or commute flags. Rules only change activities that arrive after a rule is active.",
    highlights: [
      "Automatic names for new activities",
      "Set Strava shoes and bikes",
      "Trainer and commute flags",
      "Rules run right after upload",
    ],
    sections: [
      {
        id: "how-to-connect",
        heading: "How to connect Strava",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Create a zone2 account at [zone2.fyi/signup](/signup).",
              "Open Automation and connect Strava.",
              "Create a rule, test it on a recent activity, and save it.",
            ],
          },
        ],
      },
      {
        id: "rules",
        heading: "Rules for Strava",
        blocks: [
          {
            type: "list",
            items: [
              "Give each run a short, friendly name with the distance and time of day.",
              "Set one of your Strava shoes or bikes on matching activities.",
              "Set the activity type, or turn on the trainer or commute flag.",
            ],
          },
          {
            type: "paragraph",
            text: "New Strava activities run right after upload, even when the page is closed. You can also select Check now for recent activities. See all rule types on the [Automation page](/features/automation).",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Does zone2.fyi replace Strava?",
        answer:
          "No. Strava is a social fitness app. zone2.fyi is a training dashboard and uses Strava for automation rules. Read [zone2.fyi vs Strava](/compare/strava).",
      },
      {
        question: "Do Strava rules need an AI key?",
        answer: "No. Gear, sport type, trainer, and commute rules need no AI key.",
      },
    ],
    relatedTopics: ["/features/automation", "/integrations/intervals-icu"],
    relatedArticles: ["sync-garmin-coros-wahoo-zwift-to-one-calendar"],
    relatedComparisons: ["strava"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "activity-files",
    kind: "integration",
    name: "FIT, TCX, and GPX files",
    title: "Upload FIT, TCX, GPX, or ZIP activity files to zone2.fyi",
    description:
      "Upload FIT, TCX, GPX, or ZIP files from any watch or bike computer and read them with charts, route, laps, and zones in zone2.fyi.",
    eyebrow: "Integration · Activity files",
    answer:
      "zone2.fyi accepts FIT, TCX, GPX, and ZIP activity files, so you can bring sessions from any watch or bike computer. Uploaded files open with stream charts, route, laps, and zones, and they are kept only when you choose to upload them.",
    highlights: ["FIT, TCX, GPX, and ZIP files", "Works with any device that exports files", "Add a manual session too"],
    sections: [
      {
        id: "how-to-upload",
        heading: "How to upload a file",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Export the activity from your watch, bike computer, or app as a FIT, TCX, or GPX file. Put several files in a ZIP to upload them at once.",
              "In zone2.fyi, open Activities, then Activity files, and upload the file.",
              "Open the activity to see the charts, route, laps, and zones.",
            ],
          },
          {
            type: "paragraph",
            text: "Files you upload yourself in Activity files are kept only when you choose to upload them. Read the [privacy note](/privacy).",
          },
        ],
      },
      {
        id: "which-format",
        heading: "Which file format to pick",
        blocks: [
          {
            type: "table",
            table: {
              headers: ["Format", "Best for", "Holds"],
              rows: [
                ["FIT", "Garmin, Wahoo, COROS, and most bike computers", "The richest data: power, heart rate, cadence, laps, and device details"],
                ["TCX", "Older Garmin exports and some apps", "Laps, heart rate, cadence, and position"],
                ["GPX", "Routes and simple GPS tracks", "Position and time, sometimes heart rate"],
              ],
            },
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Can I use zone2.fyi with a COROS or Wahoo device?",
        answer:
          "Yes, by uploading FIT files or by syncing the device to intervals.icu. A direct COROS connection is on the way.",
      },
      {
        question: "Do I need intervals.icu or Garmin to use zone2.fyi?",
        answer:
          "No. You can upload FIT, TCX, GPX, or ZIP files in Activity files and connect a provider later.",
      },
    ],
    relatedTopics: ["/features/activity-analysis", "/integrations/intervals-icu"],
    relatedArticles: ["sync-garmin-coros-wahoo-zwift-to-one-calendar"],
    relatedComparisons: [],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
];
