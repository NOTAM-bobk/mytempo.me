import type { Article } from "@/lib/content/types";

export const syncCalendarArticle: Article = {
  slug: "sync-garmin-coros-wahoo-zwift-to-one-calendar",
  title: "How to sync Garmin, COROS, Wahoo, and Zwift to one training calendar",
  description:
    "Connect your watch and indoor apps through intervals.icu, then plan and review everything in one place with zone2.fyi.",
  excerpt:
    "Most watches and indoor apps can feed one calendar. Here is the data path and the steps to set it up without duplicate activities.",
  category: "Setup",
  publishedAt: "2026-12-19",
  updatedAt: "2026-12-22",
  readingMinutes: 5,
  keyTakeaways: [
    "intervals.icu is the hub that pulls many devices and apps into one place.",
    "zone2.fyi connects to intervals.icu to turn that data into a weekly calendar and dashboard.",
    "Use one recording source per session and check for duplicate uploads.",
  ],
  sections: [
    {
      id: "the-data-path",
      heading: "The data path in one picture",
      blocks: [
        {
          type: "paragraph",
          text: "Most watches and indoor apps already work well with intervals.icu. Garmin, COROS, Wahoo, Zwift, and many others can send recorded activities there. zone2.fyi then connects to your intervals.icu account, reads your activities and calendar, and adds a clean weekly dashboard, Garmin recovery, and optional AI help.",
        },
        {
          type: "table",
          table: {
            caption: "How data flows into zone2.fyi",
            headers: ["Source", "Where it goes first", "What you see in zone2.fyi"],
            rows: [
              [
                "Garmin watch",
                "Garmin Connect, then intervals.icu",
                "Activities, splits, maps, and recovery data",
              ],
              [
                "COROS watch",
                "COROS app, then intervals.icu",
                "Activities, splits, maps, and training load",
              ],
              [
                "Wahoo bike computer",
                "Wahoo app, then intervals.icu",
                "Rides, power charts, intervals, and maps",
              ],
              [
                "Zwift",
                "Zwift, then intervals.icu",
                "Indoor rides, power data, and calendar history",
              ],
              [
                "Apple Watch or other apps",
                "Health sync app or intervals.icu upload",
                "Activities once they reach intervals.icu",
              ],
            ],
          },
        },
        {
          type: "paragraph",
          text: "If you only use Garmin, you can connect Garmin Connect directly to zone2.fyi during onboarding instead. Using both sources is also fine: intervals.icu can supply activities while Garmin Connect supplies sleep, HRV, and resting heart rate.",
        },
      ],
    },
    {
      id: "connect-intervals",
      heading: "Step 1: Send your devices to intervals.icu",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "Create an intervals.icu account and set your time zone and units.",
            "Open intervals.icu Settings and connect Garmin Connect, COROS, Wahoo, or Zwift. Each service has its own authorization step.",
            "Import older history if you want charts and fitness trends from past seasons. Some history imports need an intervals.icu Supporter plan.",
            "Record a short test activity and confirm it appears in intervals.icu before you continue.",
          ],
        },
        {
          type: "paragraph",
          text: "If an activity does not appear, check that the device uploaded to its own app first. Garmin watches, for example, sync to Garmin Connect, and intervals.icu pulls from Garmin Connect. A watch that has not synced to the phone cannot reach intervals.icu yet.",
        },
      ],
    },
    {
      id: "connect-zone2",
      heading: "Step 2: Connect intervals.icu to zone2.fyi",
      blocks: [
        {
          type: "paragraph",
          text: "Create a zone2.fyi account with email and password or Gmail. The onboarding flow opens after sign-up. Choose intervals.icu and paste two things from intervals.icu Settings under Developer Settings: your API key and your athlete ID. The athlete ID starts with an i, such as i12345.",
        },
        {
          type: "paragraph",
          text: "zone2.fyi checks the connection before it saves anything. After it connects, continue through onboarding to choose units, theme, accent color, week start, and default calendar view. Finish setup and open your calendar. You can add Garmin Connect later in Settings if you want recovery data such as sleep, HRV, and resting heart rate.",
        },
        {
          type: "callout",
          title: "Keys stay private",
          text: "Your intervals.icu key and Garmin key stay in an encrypted, httpOnly session cookie for that browser. They are not written into the account database or shown in page code.",
        },
      ],
    },
    {
      id: "duplicates",
      heading: "Fix duplicate activities",
      blocks: [
        {
          type: "paragraph",
          text: "Duplicates usually happen when one session reaches intervals.icu from two places. A ride recorded on a Garmin watch and saved to Zwift can arrive through Garmin Connect and through Zwift. A run recorded on a watch and on a phone can upload twice. The fix is to pick one source of truth for each session.",
        },
        {
          type: "list",
          items: [
            "**Choose one recorder.** Let the watch be the main source, or let the indoor app be the main source for trainer sessions.",
            "**Disconnect the extra path** if Zwift and Garmin both send the same ride to intervals.icu.",
            "**Delete the duplicate** in intervals.icu, then refresh zone2.fyi.",
            "**Check your calendar** after changing connections so planned workouts and completed activities still line up.",
          ],
        },
      ],
    },
    {
      id: "next-steps",
      heading: "Get the most from one calendar",
      blocks: [
        {
          type: "paragraph",
          text: "Once your activities arrive, open zone2.fyi and check the calendar, activities, and fitness pages. Add your planned sessions so the week stays in one place. If you use a coach or a plan elsewhere, you can still use zone2.fyi as your personal view. Read [what zone2.fyi adds on top of intervals.icu](/compare/intervals-icu) and [how it compares with Garmin Connect](/compare/garmin-connect).",
        },
        {
          type: "paragraph",
          text: "For the training side, read [how to read fitness, fatigue, and form](/blog/how-to-read-fitness-fatigue-and-form) next. This guide is general setup information, not medical or coaching advice.",
        },
      ],
    },
  ],
  faqs: [
    {
      question: "Do I need both intervals.icu and Garmin Connect?",
      answer:
        "Not always. intervals.icu can pull activities from Garmin, COROS, Wahoo, and many other sources. Connect Garmin Connect directly to zone2.fyi if you also want Garmin recovery data such as sleep and HRV.",
    },
    {
      question: "Which watches and apps work with intervals.icu?",
      answer:
        "Common sources include Garmin, COROS, Wahoo, Zwift, Polar, Suunto, and Apple Health through sync apps. Check intervals.icu's connections page for the current list.",
    },
    {
      question: "Why are my activities missing in zone2.fyi?",
      answer:
        "First check that the activity exists in intervals.icu or Garmin Connect. Then confirm the connection is still active in Settings. Refresh the page after a new upload.",
    },
    {
      question: "Can I connect intervals.icu during onboarding?",
      answer:
        "Yes. After you create a zone2.fyi account, onboarding asks you to connect intervals.icu or Garmin Connect. You can also skip and connect later in Settings.",
    },
  ],
  relatedArticles: [
    "how-to-find-zone-2-heart-rate",
    "how-to-read-fitness-fatigue-and-form",
  ],
  relatedComparisons: ["intervals-icu", "garmin-connect", "strava"],
};
