import type { TopicPage } from "@/lib/content/types";

const PUBLISHED = "2026-12-23";

export const FEATURE_PAGES: readonly TopicPage[] = [
  {
    slug: "training-calendar",
    kind: "feature",
    name: "Training calendar",
    title: "Training calendar for intervals.icu and Garmin athletes",
    description:
      "Plan and review your training week in one calendar: month, week, and agenda views with planned sessions, completed activities, and daily recovery numbers.",
    eyebrow: "Feature · Calendar",
    answer:
      "The zone2.fyi training calendar shows planned sessions and completed activities from intervals.icu, Garmin Connect, and uploaded files in month, week, and agenda views. Each day can also show recovery numbers such as sleep, HRV, and resting heart rate, so you can see the week and how you absorbed it in one place.",
    highlights: [
      "Month, week, and agenda views sized for one thumb on a phone",
      "Planned sessions and completed activities on the same day",
      "Daily recovery numbers beside the training",
      "Import an .ics calendar file to show race dates and other events",
    ],
    sections: [
      {
        id: "what-it-shows",
        heading: "What the calendar shows",
        blocks: [
          {
            type: "paragraph",
            text: "The calendar is the first screen in zone2.fyi. It brings planned workouts, completed sessions, and notes into one view, with each sport in its own color. Days with data from Garmin Connect can also show daily numbers like sleep, HRV, and resting heart rate, so a hard session and a short night sit side by side.",
          },
          {
            type: "list",
            items: [
              "**Month view** for the shape of a training block.",
              "**Week view** for planning the next seven days.",
              "**Agenda view** for a simple list of what is coming and what is done.",
              "A sport filter to show only runs, rides, swims, or strength sessions.",
            ],
          },
        ],
      },
      {
        id: "planning-from-the-calendar",
        heading: "Plan from the calendar",
        blocks: [
          {
            type: "paragraph",
            text: "Add an event from the calendar, or fill the week from a race plan, the AI planner, or your saved workout library on the [Planning page](/features/training-plans). Planned sessions can be sent to your intervals.icu calendar, which many watches and indoor apps read from.",
          },
          {
            type: "paragraph",
            text: "You can also upload an .ics calendar file. Imported dates show as read-only entries and stay on your device, which is handy for race calendars or a club schedule.",
          },
        ],
      },
      {
        id: "phone",
        heading: "Built for the phone in your pocket",
        blocks: [
          {
            type: "paragraph",
            text: "The same calendar works on a phone. Add zone2.fyi to your home screen for an app-like view. An optional offline snapshot keeps a read-only copy of your latest calendar and fitness summary on the device, and signing out clears it.",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Which services fill the zone2.fyi calendar?",
        answer:
          "intervals.icu fills the calendar with planned and completed activities. Garmin Connect adds recovery numbers like sleep, HRV, and resting heart rate. You can also upload FIT, TCX, GPX, or ZIP files or add a manual session.",
      },
      {
        question: "Can I see my training calendar offline?",
        answer:
          "Yes, if you turn on the offline snapshot in Settings. It saves a read-only copy of your latest calendar and fitness summary on the device. It is off by default.",
      },
      {
        question: "Can I try the calendar without an account?",
        answer:
          "Yes. The live demo on the [home page](/) opens a read-only sample athlete, so you can explore the calendar without signing up.",
      },
    ],
    relatedTopics: ["/features/training-plans", "/integrations/intervals-icu", "/features/recovery-tracking"],
    relatedArticles: [
      "sync-garmin-coros-wahoo-zwift-to-one-calendar",
      "balanced-training-week-for-busy-athletes",
    ],
    relatedComparisons: ["intervals-icu", "trainingpeaks"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "activity-analysis",
    kind: "feature",
    name: "Activity analysis",
    title: "Activity analysis: power, heart rate, pace, and route in one view",
    description:
      "Open any run, ride, or swim for power, heart rate, pace, cadence, and elevation charts beside the route, laps, zones, splits, and weather.",
    eyebrow: "Feature · Activities",
    answer:
      "zone2.fyi opens every activity with stream charts for power, heart rate, pace, cadence, and elevation beside the route map, laps, time in zones, and splits. It also shows best efforts, gear, and the weather at the start, and you can upload FIT, TCX, GPX, or ZIP files or add a manual session.",
    highlights: [
      "Stream charts for power, heart rate, pace, cadence, and elevation",
      "Route map, laps, zones, and splits",
      "Best efforts, gear, and weather at the start",
      "Upload FIT, TCX, GPX, or ZIP files",
    ],
    sections: [
      {
        id: "inside-an-activity",
        heading: "Inside an activity",
        blocks: [
          {
            type: "paragraph",
            text: "Each session opens into one page. The stream charts sit beside the route on an OpenStreetMap map, with laps, splits, and time in each heart-rate or power zone below. Best efforts, the gear you used, and the weather at the start help explain why a session felt the way it did.",
          },
          {
            type: "paragraph",
            text: "Heart-rate zones come from the zones you set for each sport in Settings, in beats per minute. Saved zones apply to that sport on the activity zone charts and in the [training tools](/features/training-tools).",
          },
        ],
      },
      {
        id: "find-and-upload",
        heading: "Find, upload, and tidy sessions",
        blocks: [
          {
            type: "list",
            items: [
              "Search the full activity list.",
              "Upload a FIT, TCX, GPX, or ZIP file in [Activity files](/integrations/activity-files).",
              "Add a manual session for anything your watch missed.",
              "Use [Automation](/features/automation) rules to rename activities or set gear and flags.",
            ],
          },
        ],
      },
      {
        id: "reading-the-data",
        heading: "Reading the data",
        blocks: [
          {
            type: "paragraph",
            text: "A steady long session is the best place to check heart-rate drift for the same pace or power. Our guide to [aerobic decoupling](/blog/what-is-aerobic-decoupling) explains how to read it, and the [80/20 guide](/blog/80-20-training-easy-hard) shows how to check your time in zones across a week.",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Which file types can I upload to zone2.fyi?",
        answer: "FIT, TCX, GPX, or a ZIP file that holds them.",
      },
      {
        question: "Where do activities come from?",
        answer:
          "From intervals.icu, Garmin Connect, files you upload, and sessions you add by hand.",
      },
      {
        question: "Does zone2.fyi show time in heart-rate zones?",
        answer:
          "Yes. Activity pages show time in zones using the heart-rate zones you set for each sport in Settings.",
      },
    ],
    relatedTopics: ["/integrations/activity-files", "/features/fitness-fatigue-form", "/features/automation"],
    relatedArticles: ["what-is-aerobic-decoupling", "80-20-training-easy-hard"],
    relatedComparisons: ["strava", "garmin-connect"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "training-plans",
    kind: "feature",
    name: "Training plans",
    title: "Race training plans, an AI planner, and a workout library",
    description:
      "Build a week-by-week race plan by sport and distance, describe a goal to the AI planner, build single workouts, and reuse sessions from your library.",
    eyebrow: "Feature · Planning",
    answer:
      "zone2.fyi builds week-by-week race plans by sport and distance, with key sessions, cutback weeks, and a taper to race day. You can also describe a goal in your own words to the AI planner, build one workout at a time, or reuse sessions from a saved workout library.",
    highlights: [
      "Race plans by sport and distance",
      "Key sessions, cutback weeks, and a taper to race day",
      "AI plan from a goal in your own words",
      "Workout builder and saved workout library",
    ],
    sections: [
      {
        id: "race-plans",
        heading: "A race plan that fits real weeks",
        blocks: [
          {
            type: "paragraph",
            text: "Pick a sport and a race distance, and zone2.fyi lays out a week-by-week plan to race day. Each plan has key sessions, cutback weeks to absorb the work, and a taper before the race. Our guide on [how to taper](/blog/how-to-taper-before-a-race) explains why the last weeks look lighter.",
          },
        ],
      },
      {
        id: "ai-planner",
        heading: "Describe the goal instead",
        blocks: [
          {
            type: "paragraph",
            text: "If a template does not fit, describe the goal to the AI planner in plain words, like the race, the date, and the days you can train. It uses your own AI provider key, or a shared server key when the operator sets one. Nothing lands on your calendar until you confirm it.",
          },
        ],
      },
      {
        id: "workouts",
        heading: "Build and reuse workouts",
        blocks: [
          {
            type: "paragraph",
            text: "The workout builder lets you create one structured session at a time, then export it or send it to intervals.icu or Garmin Connect. Save it to the workout library and reuse it whenever the plan calls for it, or add a dated copy to your intervals.icu calendar.",
          },
          {
            type: "paragraph",
            text: "For a week you can repeat, read [how to plan a balanced training week](/blog/balanced-training-week-for-busy-athletes).",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Does zone2.fyi make race training plans?",
        answer:
          "Yes. Pick a sport and distance for a week-by-week plan with key sessions, cutback weeks, and a taper to race day.",
      },
      {
        question: "Do I need an AI key to use training plans?",
        answer:
          "No. Race plans, the workout builder, and the workout library work without one. Only the AI planner needs an AI provider key, or a shared key set by the operator.",
      },
      {
        question: "Can planned workouts go to my watch?",
        answer:
          "The workout builder can send a workout to intervals.icu or Garmin Connect, and race plans can be added to your intervals.icu calendar. Many watches and indoor apps read planned workouts from intervals.icu; check your device's settings.",
      },
    ],
    relatedTopics: ["/features/training-calendar", "/features/ai-coach", "/for/runners"],
    relatedArticles: ["how-to-taper-before-a-race", "balanced-training-week-for-busy-athletes"],
    relatedComparisons: ["trainingpeaks", "final-surge"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "fitness-fatigue-form",
    kind: "feature",
    name: "Fitness, fatigue, and form",
    title: "Fitness, fatigue, and form chart (CTL, ATL, TSB) in plain words",
    description:
      "Track fitness (CTL), fatigue (ATL), and form (TSB) from six weeks to all time, with ramp rate, load balance, time in zones, and adaptive tips.",
    eyebrow: "Feature · Fitness & wellness",
    answer:
      "The zone2.fyi performance chart tracks fitness (CTL), fatigue (ATL), and form (TSB) over any range from six weeks to all time. It adds ramp rate, load balance, and time in zones, and adaptive tips read your last four weeks of training and recovery to say what to keep and what to change before the next block.",
    highlights: [
      "Fitness (CTL), fatigue (ATL), and form (TSB)",
      "Ranges from 6 weeks to all time",
      "Ramp rate, load balance, and time in zones",
      "Adaptive tips from four weeks of training and recovery",
    ],
    sections: [
      {
        id: "the-chart",
        heading: "The performance chart",
        blocks: [
          {
            type: "paragraph",
            text: "Fitness is your long-term training load, fatigue is your recent load, and form is the gap between them. zone2.fyi draws all three on one chart and labels them in plain words, so you do not need to remember the acronyms. Read the full explanation in [how to read fitness, fatigue, and form](/blog/how-to-read-fitness-fatigue-and-form).",
          },
          {
            type: "table",
            table: {
              headers: ["Line", "Also called", "What it tells you"],
              rows: [
                ["Fitness", "CTL", "How much training you have absorbed over about six weeks"],
                ["Fatigue", "ATL", "How much training you have done in about the last week"],
                ["Form", "TSB", "Fitness minus fatigue: fresh when positive, tired when negative"],
              ],
            },
          },
        ],
      },
      {
        id: "beyond-the-chart",
        heading: "Ramp rate, balance, and zones",
        blocks: [
          {
            type: "list",
            items: [
              "**Ramp rate** shows how fast fitness is rising, which helps you spot a build that is too steep.",
              "**Load balance** compares recent and long-term load.",
              "**Time in zones** shows how much of your training was easy and how much was hard.",
            ],
          },
          {
            type: "paragraph",
            text: "Training load itself is explained in [what TSS and training load mean](/blog/what-is-tss-training-load).",
          },
        ],
      },
      {
        id: "adaptive-tips",
        heading: "Adaptive tips",
        blocks: [
          {
            type: "paragraph",
            text: "Adaptive tips read the last four weeks of training and recovery, then say what to keep and what to change before the next block. They are general guidance, not medical or coaching advice.",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Where do the fitness and fatigue numbers come from?",
        answer:
          "zone2.fyi reads your training load from intervals.icu and presents fitness (CTL), fatigue (ATL), and form (TSB) using the same model, in plain language.",
      },
      {
        question: "Do I need an intervals.icu Supporter plan?",
        answer:
          "No. zone2.fyi connects with your own intervals.icu API key and athlete ID, and a Supporter plan is not required.",
      },
      {
        question: "What range can the chart show?",
        answer: "From six weeks up to all time.",
      },
    ],
    relatedTopics: ["/features/recovery-tracking", "/integrations/intervals-icu"],
    relatedArticles: ["how-to-read-fitness-fatigue-and-form", "what-is-tss-training-load"],
    relatedComparisons: ["intervals-icu", "trainingpeaks"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "recovery-tracking",
    kind: "feature",
    name: "Recovery tracking",
    title: "Recovery tracking: sleep, HRV, and resting heart rate next to training",
    description:
      "See Garmin sleep, HRV, resting heart rate, body battery, and stress beside your training load, so a hard week reads in context.",
    eyebrow: "Feature · Recovery",
    answer:
      "zone2.fyi puts Garmin sleep, HRV, resting heart rate, body battery, and stress beside your training load. Seeing recovery next to the work helps you read a hard week in context and check your morning numbers before the first session.",
    highlights: [
      "Sleep, HRV, resting heart rate, body battery, and stress",
      "Recovery beside training load on the same page",
      "Morning recovery on the phone before the first session",
    ],
    sections: [
      {
        id: "recovery-in-context",
        heading: "Recovery in context",
        blocks: [
          {
            type: "paragraph",
            text: "One low HRV reading means little on its own. Next to three hard days and a short night, it tells a clearer story. zone2.fyi shows Garmin recovery numbers on the same page as your training, so you can see cause and effect without switching apps.",
          },
          {
            type: "paragraph",
            text: "Learn how to read these numbers in [HRV and resting heart rate: how to read recovery](/blog/hrv-resting-heart-rate-recovery).",
          },
        ],
      },
      {
        id: "what-you-need",
        heading: "What you need",
        blocks: [
          {
            type: "paragraph",
            text: "Recovery data comes from [Garmin Connect](/integrations/garmin-connect). Connect it during setup or later in Settings. Without Garmin, the calendar, activities, and fitness chart still work from intervals.icu or uploaded files.",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Which recovery metrics does zone2.fyi show?",
        answer:
          "Sleep, HRV, resting heart rate, body battery, and stress from Garmin Connect, plus other daily numbers like steps.",
      },
      {
        question: "Does zone2.fyi support WHOOP or Apple Health?",
        answer:
          "Not yet. COROS, WHOOP, and Apple Health are on the way. Garmin Connect, intervals.icu, Strava automations, and activity upload work today.",
      },
    ],
    relatedTopics: ["/integrations/garmin-connect", "/features/fitness-fatigue-form", "/features/training-calendar"],
    relatedArticles: ["hrv-resting-heart-rate-recovery", "how-to-read-fitness-fatigue-and-form"],
    relatedComparisons: ["garmin-connect"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "ai-coach",
    kind: "feature",
    name: "AI Coach",
    title: "AI Coach: ask questions about your own training data",
    description:
      "Connect your own AI provider and ask how the week went. The AI Coach reads activities, wellness, and planned events, and prepares calendar changes you confirm.",
    eyebrow: "Feature · AI Coach",
    answer:
      "The zone2.fyi AI Coach is an optional chat that reads your activities, wellness data, planned events, and Athlete Brain notes, then answers questions like how the week went. It can prepare calendar changes, but nothing changes until you confirm. It uses your own AI provider key, or a shared server key when the operator configures one.",
    highlights: [
      "Reads activities, wellness, and planned events",
      "Prepares calendar changes; nothing changes until you confirm",
      "Bring your own AI provider key",
      "Uses your Athlete Brain notes for context",
    ],
    sections: [
      {
        id: "ask-your-data",
        heading: "Ask your own data",
        blocks: [
          {
            type: "paragraph",
            text: "Ask in plain words: how did this week compare with last week, was yesterday's long run too hard, or what should Saturday look like. The AI Coach reads your recent activities, recovery, and planned sessions before it answers, and it reads your [Athlete Brain](/features/athlete-brain) notes so it remembers what matters to you.",
          },
        ],
      },
      {
        id: "you-stay-in-control",
        heading: "You stay in control",
        blocks: [
          {
            type: "paragraph",
            text: "The AI Coach can prepare changes to your calendar, like moving a session or adding a workout. You see the change first, and nothing is saved until you confirm it.",
          },
          {
            type: "callout",
            title: "Optional by design",
            text: "Every other part of zone2.fyi works without AI. The AI Coach gives general information, not medical or coaching advice.",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Which AI provider does the AI Coach use?",
        answer:
          "You connect your own AI provider key in Settings. When the operator of a deployment configures a shared server key, no key is stored in your session.",
      },
      {
        question: "Can the AI Coach change my calendar on its own?",
        answer: "No. It can prepare changes, but nothing changes until you confirm.",
      },
    ],
    relatedTopics: ["/features/athlete-brain", "/features/training-plans", "/features/training-calendar"],
    relatedArticles: ["balanced-training-week-for-busy-athletes"],
    relatedComparisons: ["intervals-icu", "trainingpeaks"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "athlete-brain",
    kind: "feature",
    name: "Athlete Brain",
    title: "Athlete Brain: private training notes the AI remembers",
    description:
      "Facts from your activities, lessons from the AI, and details you add live on one private canvas that the AI Coach reads before it answers.",
    eyebrow: "Feature · Athlete Brain",
    answer:
      "Athlete Brain is a private canvas in zone2.fyi that keeps facts from your activities, lessons from the AI Coach, and details you add yourself, like an old injury or a race goal. The AI Coach reads it before it answers, so its replies fit you. Athlete Brain saves to your zone2 account.",
    highlights: [
      "One private canvas of notes about you as an athlete",
      "Facts from activities, lessons from the AI, and your own notes",
      "The AI Coach reads it before it answers",
    ],
    sections: [
      {
        id: "why",
        heading: "Why a training memory helps",
        blocks: [
          {
            type: "paragraph",
            text: "Good coaches remember context: the knee that flares up after long descents, the race in May, the week you always travel. Athlete Brain keeps that context in one place so the [AI Coach](/features/ai-coach) does not start from zero every time.",
          },
        ],
      },
      {
        id: "where-it-lives",
        heading: "Where it lives",
        blocks: [
          {
            type: "paragraph",
            text: "Athlete Brain saves to your zone2 account with your progress and settings, so it follows you to another device. Read the [privacy note](/privacy) for what the account stores.",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Who can see my Athlete Brain?",
        answer:
          "It is private to your account. The AI Coach reads it only when you use the AI Coach.",
      },
      {
        question: "Does Athlete Brain need the AI Coach?",
        answer:
          "No. You can add your own notes without it. The AI Coach is optional and reads Athlete Brain only when you use it.",
      },
    ],
    relatedTopics: ["/features/ai-coach", "/features/progress"],
    relatedArticles: [],
    relatedComparisons: [],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "automation",
    kind: "feature",
    name: "Automation",
    title: "Strava and intervals.icu automation: names, notes, gear, and flags",
    description:
      "Rules that rename new activities, set gear, sport type, trainer and commute flags, and add planned workouts on a schedule, for Strava and intervals.icu.",
    eyebrow: "Feature · Automation",
    answer:
      "zone2.fyi Automation runs rules on new Strava and intervals.icu activities. Rules can give activities a short name, set the sport type, pick a Strava shoe or bike, and turn on trainer or commute flags. Repeat rules can add planned workouts to your intervals.icu calendar on a schedule. Rules only change activities that arrive after a rule is active.",
    highlights: [
      "Rename new activities with distance and time of day",
      "Set Strava gear, sport type, trainer, and commute flags",
      "Repeat rules add planned workouts on a schedule",
      "Most rules need no AI key",
    ],
    sections: [
      {
        id: "rules",
        heading: "What a rule can do",
        blocks: [
          {
            type: "list",
            items: [
              "Give each run a short, friendly name with the distance and time of day.",
              "Set the activity type to the sport you pick.",
              "Set one of your Strava shoes or bikes on matching activities.",
              "Turn on the trainer flag for indoor sessions, or the commute flag on Strava and intervals.icu.",
              "Add planned workouts to your intervals.icu calendar at a scheduled time.",
            ],
          },
        ],
      },
      {
        id: "when-rules-run",
        heading: "When rules run",
        blocks: [
          {
            type: "paragraph",
            text: "Rules run in the background when a matching activity arrives or a repeat schedule fires, even when the page is closed. You can also select Check now to run rules on recent activities. Rules only change activities that arrive after a rule is active, so your history stays as it is.",
          },
          {
            type: "paragraph",
            text: "Connect [Strava](/integrations/strava) or [intervals.icu](/integrations/intervals-icu) to let rules edit new activities.",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Can zone2.fyi rename my Strava activities automatically?",
        answer:
          "Yes. An Automation rule can give new Strava activities a short name with the distance and time of day.",
      },
      {
        question: "Will rules change my old activities?",
        answer: "No. Rules only change activities that arrive after a rule is active.",
      },
    ],
    relatedTopics: ["/integrations/strava", "/integrations/intervals-icu", "/features/activity-analysis"],
    relatedArticles: ["sync-garmin-coros-wahoo-zwift-to-one-calendar"],
    relatedComparisons: ["strava"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "training-tools",
    kind: "feature",
    name: "Training tools",
    title: "Training zones, power and pace curves, and race predictions",
    description:
      "Zones by sport, power and pace curves against the previous period, and race predictions from 5K to a marathon built from recent best efforts.",
    eyebrow: "Feature · Tools",
    answer:
      "The zone2.fyi Tools page shows training zones for each sport, power and pace curves compared with the previous period, and race predictions from 5K to a marathon built from your recent best efforts.",
    highlights: [
      "Training zones by sport",
      "Power and pace curves against the previous period",
      "Race predictions from 5K to a marathon",
    ],
    sections: [
      {
        id: "zones",
        heading: "Zones by sport",
        blocks: [
          {
            type: "paragraph",
            text: "Set heart-rate zones for each sport in beats per minute. Saved zones apply to that sport in the Zones tool and on activity zone charts. Not sure where zone 2 sits? Start with [how to find your zone 2 heart rate](/blog/how-to-find-zone-2-heart-rate), or for the bike, [zone 2 cycling with power and heart rate](/blog/zone-2-cycling-power-heart-rate).",
          },
        ],
      },
      {
        id: "curves-and-predictions",
        heading: "Curves and race predictions",
        blocks: [
          {
            type: "paragraph",
            text: "Power and pace curves show your best output for each duration and compare it with the previous period, so you can see where you improved. Race predictions estimate times from 5K to a marathon from your recent best efforts. Treat predictions as a guide; course, weather, and pacing on the day matter.",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Which race distances does zone2.fyi predict?",
        answer: "From 5K to a marathon, built from recent best efforts.",
      },
      {
        question: "Where do training zones apply?",
        answer:
          "Zones you save for a sport apply to that sport in the Zones tool and on activity zone charts.",
      },
    ],
    relatedTopics: ["/features/activity-analysis", "/for/runners", "/for/cyclists"],
    relatedArticles: ["how-to-find-zone-2-heart-rate", "zone-2-cycling-power-heart-rate"],
    relatedComparisons: ["intervals-icu"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "progress",
    kind: "feature",
    name: "Progress and streaks",
    title: "Training streaks, ranks, XP, and badges that reward consistency",
    description:
      "Ranks, XP, badges, quests, and a daily streak reward the weeks you show up. Two streak freezes arrive every Monday.",
    eyebrow: "Feature · Progress",
    answer:
      "zone2.fyi Progress rewards consistency with ranks, XP, badges, quests, and a daily streak. Two streak freezes arrive every Monday, so one missed day does not erase a training block. You can hide Progress in Settings, and your history stays saved.",
    highlights: [
      "Ranks, XP, badges, and quests",
      "A daily streak with two freezes every Monday",
      "Weekly compliance tracking",
      "Optional: hide it in Settings",
    ],
    sections: [
      {
        id: "consistency",
        heading: "Consistency you can see",
        blocks: [
          {
            type: "paragraph",
            text: "Endurance fitness comes from weeks stacked on weeks. Progress turns that into something you can see: XP for sessions, badges for milestones, quests for the week, and a rank that grows with you. Weekly compliance shows how closely you followed your plan.",
          },
          {
            type: "paragraph",
            text: "Two streak freezes arrive every Monday, so a rest day or a sick day does not reset the streak. Rest is part of training; see [how to plan a balanced week](/blog/balanced-training-week-for-busy-athletes).",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Can I turn off streaks and badges?",
        answer:
          "Yes. Progress and the streak card can be hidden in Settings. Existing history stays saved when they are off.",
      },
      {
        question: "What happens to my streak on a rest day?",
        answer:
          "Two streak freezes arrive every Monday, so a rest day or a sick day does not reset your streak.",
      },
    ],
    relatedTopics: ["/features/training-calendar", "/features/athlete-brain"],
    relatedArticles: ["balanced-training-week-for-busy-athletes"],
    relatedComparisons: ["strava"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "coach-mode",
    kind: "feature",
    name: "Coach mode",
    title: "Coach mode: plan activities and message the athletes you coach",
    description:
      "Add athletes by public ID, plan activities on their calendars, keep a workout library, and message them, all inside zone2.fyi.",
    eyebrow: "Feature · Coach mode",
    answer:
      "Coach mode in zone2.fyi lets a coach add athletes by their public ID or public name, plan activities on their calendars once they accept, keep a workout library, and message them. Planned activities show on the athlete's calendar marked as coming from the coach, and the athlete cannot edit them there.",
    highlights: [
      "Add athletes by public ID or public name",
      "Plan activities on an athlete's calendar after they accept",
      "Workout library and messages",
      "Turn it on in Account → Coach",
    ],
    sections: [
      {
        id: "how-it-works",
        heading: "How coach mode works",
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Turn on Coach mode from the account menu: Account → Coach.",
              "Add an athlete with their public ID or public name. They get a request to accept.",
              "When they accept, click a day on the coach calendar to add activities to their calendar.",
              "Planned activities show on the athlete's calendar and say they are from you.",
            ],
          },
        ],
      },
      {
        id: "talk",
        heading: "Stay in touch",
        blocks: [
          {
            type: "paragraph",
            text: "Messages include group chats hosted by zone2.fyi and your existing intervals.icu chats. Clubs are a paid feature at $4 a month and are coming soon.",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Can athletes edit workouts their coach planned?",
        answer:
          "No. Activities a coach plans show on the athlete's calendar marked as from the coach, and the athlete cannot edit them there.",
      },
      {
        question: "Does zone2.fyi have clubs?",
        answer:
          "Not yet. Clubs are a paid feature at $4 a month and are coming soon.",
      },
    ],
    relatedTopics: ["/for/coaches", "/features/training-plans"],
    relatedArticles: [],
    relatedComparisons: ["trainingpeaks", "final-surge"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
];
