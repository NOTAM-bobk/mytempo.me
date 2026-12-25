import type { Comparison } from "@/lib/content/types";

export const COMPARISONS: readonly Comparison[] = [
  {
    slug: "intervals-icu",
    competitor: "intervals.icu",
    shortName: "intervals.icu",
    title: "zone2.fyi vs intervals.icu: clean, data-heavy dashboard or deep analysis?",
    description:
      "Compare zone2.fyi and intervals.icu on calendar planning, activity analysis, fitness tracking, coaching tools, privacy, and cost.",
    answer:
      "intervals.icu is a deep, mostly free analysis platform for endurance athletes and coaches. zone2.fyi is a clean, data-heavy training dashboard that connects to intervals.icu or Garmin Connect and turns the same data into a focused week: calendar, activities, fitness, recovery, optional AI help, and Coach mode for adding athletes and planning their training. Many athletes use both: intervals.icu for deep charts and zone2.fyi for the daily view.",
    intro: [
      "intervals.icu has earned a strong following among self-coached cyclists, runners, and triathletes. It packs detailed charts, automatic interval detection, power curves, and a workout builder into a free core product. zone2.fyi takes a different approach: it reads your intervals.icu data and presents the week in a clean, data-heavy, mobile-friendly dashboard.",
      "This comparison is for athletes who already use intervals.icu, or who are choosing a training home. It covers where each tool is strongest, where they overlap, and why using both can make sense. zone2.fyi is an independent app and is not affiliated with intervals.icu.",
    ],
    publishedAt: "2026-12-22",
    updatedAt: "2026-12-22",
    competitorUrl: "https://intervals.icu/",
    pricingNote:
      "Pricing and features were checked in December 2026. intervals.icu lists a free core plan and an optional Supporter plan of about $4 per month. Check intervals.icu for current details.",
    bestFor: {
      zone2: [
        "Athletes who want a clean, data-heavy weekly calendar and a quick activity review",
        "Riders and runners who connect intervals.icu or Garmin Connect",
        "People who want optional AI help while keeping keys private",
      ],
      competitor: [
        "Cyclists and coaches who want custom charts and power curves",
        "Self-coached athletes who like tuning every metric by hand",
        "Coaches who manage a roster of athletes and plans",
      ],
    },
    groups: [
      {
        id: "planning",
        title: "Planning and workouts",
        rows: [
          {
            feature: "Training calendar",
            zone2:
              "Week, month, and agenda views with drag-and-drop rescheduling, notes, races, and planned sessions",
            competitor:
              "Drag-and-drop training calendar with weekly totals and plan imports",
          },
          {
            feature: "Workout builder",
            zone2:
              "Build and save reusable workouts, add repeats, and place them on the calendar",
            competitor:
              "Power, heart rate, pace, and cadence targets with export to devices and indoor apps",
          },
          {
            feature: "Plan tools",
            zone2:
              "Planning page, workout library, and an optional AI plan builder",
            competitor:
              "Training plans, plan editor, and annual planning tools (some features need Supporter)",
          },
        ],
      },
      {
        id: "analysis",
        title: "Activity and fitness analysis",
        rows: [
          {
            feature: "Activity review",
            zone2:
              "Clean charts, maps, splits, zones, intervals, best efforts, weather at start, and gear",
            competitor:
              "Deep stream charts, automatic interval detection, custom charts, and power curves",
          },
          {
            feature: "Fitness tracking",
            zone2:
              "Fitness, fatigue, and form (CTL, ATL, TSB), volume, workload ratio, and personal records",
            competitor:
              "Fitness chart, custom fitness curves, eFTP estimates, power rankings, and athlete physiology tools",
          },
          {
            feature: "Recovery data",
            zone2:
              "Garmin sleep, HRV, resting heart rate, body battery, stress, and readiness trends beside training load",
            competitor:
              "Wellness fields and custom charts based on the sources you connect",
          },
        ],
      },
      {
        id: "extras",
        title: "Coaching, AI, and privacy",
        rows: [
          {
            feature: "Coaching and teams",
            zone2:
              "Coach mode to add athletes, plan their training on the calendar after they accept, share a workout library, and message them; no team groups or compliance reports",
            competitor:
              "Follow and coach other athletes, athlete tagging, plans, and compliance overviews",
          },
          {
            feature: "AI assistant",
            zone2:
              "Optional built-in AI chat and plan help using your own provider key or a server key",
            competitor:
              "Supporter plan includes an MCP connector for AI tools you run yourself",
          },
          {
            feature: "Automation",
            zone2:
              "Strava rules for renaming, descriptions, and shoes, plus planned-workout checks",
            competitor:
              "Automation is not a core focus of the main athlete feature list",
          },
          {
            feature: "Privacy",
            zone2:
              "Email account, encrypted session cookie for keys, no ads, and page analytics from Datasite (no visitor ID, respects Do Not Track) and Google Analytics via Google Tag Manager",
            competitor:
              "Private-by-default athlete data with opt-in follow and coach requests",
          },
          {
            feature: "Price",
            zone2:
              "Free to use; optional AI uses your own provider key or the app's shared server key",
            competitor:
              "Free core plan; optional Supporter plan about $4 per month (December 2026)",
          },
        ],
      },
    ],
    zone2Strengths: [
      "A clean, data-heavy weekly view built for phones and desktops",
      "One place for calendar, activities, fitness, Garmin recovery, messages, and Automation",
      "Optional AI chat that can read training data and propose changes",
      "No ads; Datasite counts page views without a visitor ID and Google Analytics runs through Google Tag Manager; wearable keys stay encrypted on the server",
    ],
    competitorStrengths: [
      "Very deep free analytics, especially for cycling power data",
      "Custom charts, power curves, eFTP estimates, and advanced interval tools",
      "Mature coaching, athlete management, plans, and team features",
      "Open API and an active community that tunes the platform",
    ],
    verdict: [
      "Choose intervals.icu if you enjoy digging into raw data, want custom charts, or coach other athletes. Its free analytics are hard to beat, and its Supporter tier is inexpensive.",
      "Choose zone2.fyi if you want a simpler daily dashboard and a clear weekly plan without losing access to intervals.icu. You can keep intervals.icu for analysis and use zone2.fyi as the home for your training week, Garmin recovery, and optional AI guidance.",
    ],
    faqs: [
      {
        question: "Is zone2.fyi a replacement for intervals.icu?",
        answer:
          "No. zone2.fyi reads data from intervals.icu when you connect it, so you still need an intervals.icu account for that path. Many athletes use both: intervals.icu for deep analysis and zone2.fyi for the weekly view.",
      },
      {
        question: "Do I need intervals.icu Supporter to use zone2.fyi?",
        answer:
          "No. zone2.fyi connects with a standard intervals.icu API key and athlete ID. You do not need a paid intervals.icu plan for that connection.",
      },
      {
        question: "Can I use zone2.fyi without intervals.icu?",
        answer:
          "Yes. You can connect Garmin Connect directly for recovery and activities, and you can connect Strava for activity automation. The calendar and planning features work without intervals.icu, but activities from a watch need a connected source.",
      },
      {
        question: "Which one is cheaper?",
        answer:
          "Both have free options. intervals.icu has an optional Supporter plan of about $4 per month. zone2.fyi has no subscription fee today; optional AI features use a key you provide or a shared server key when the operator configures one.",
      },
    ],
    relatedComparisons: ["trainingpeaks", "strava", "garmin-connect"],
    relatedArticles: [
      "trainingpeaks-vs-intervals-icu",
      "how-to-read-fitness-fatigue-and-form",
      "sync-garmin-coros-wahoo-zwift-to-one-calendar",
    ],
  },
  {
    slug: "trainingpeaks",
    competitor: "TrainingPeaks",
    shortName: "TrainingPeaks",
    title: "zone2.fyi vs TrainingPeaks: simple weekly dashboard or full coaching platform?",
    description:
      "Compare zone2.fyi and TrainingPeaks on price, planning, workout sync, fitness analysis, coaching tools, and recovery data.",
    answer:
      "TrainingPeaks is a mature performance management and coaching platform with a large coach network, a plan marketplace, and deep analysis. zone2.fyi is a clean, data-heavy, private training dashboard with Coach mode for adding athletes and planning their training. TrainingPeaks fits athletes who work with a coach on its shared calendar; zone2.fyi fits athletes and coaches who want a clean week, clear activity review, and optional AI help at no subscription cost.",
    intro: [
      "TrainingPeaks helped popularize training load metrics such as TSS, CTL, ATL, and TSB. Its ecosystem includes structured plans, device sync, coach tools, and a marketplace with plans from many coaches. zone2.fyi follows the same training science but wraps it in a clean, data-heavy interface with a smaller feature set.",
      "This page compares the two for athletes who train on their own or with a coach. Features and prices change, so treat the table as a December 2026 snapshot and check TrainingPeaks for its current offer.",
    ],
    publishedAt: "2026-12-22",
    updatedAt: "2026-12-22",
    competitorUrl: "https://www.trainingpeaks.com/",
    pricingNote:
      "Pricing was checked in December 2026. TrainingPeaks lists a free Basic athlete account and Premium at about $19.95 per month or $134.99 per year (about $11.25 per month). Coach plans cost extra. Check TrainingPeaks for current prices.",
    bestFor: {
      zone2: [
        "Self-coached athletes who want a clean, data-heavy weekly plan and clear analysis",
        "Athletes who connect intervals.icu, Garmin Connect, or Strava",
        "People who want optional AI help with no subscription fee",
      ],
      competitor: [
        "Athletes who work with a coach on a shared calendar",
        "Riders and runners who want a large plan marketplace and device ecosystem",
        "Teams and coaches who need athlete rosters and comments",
      ],
    },
    groups: [
      {
        id: "price",
        title: "Cost and access",
        rows: [
          {
            feature: "Athlete price",
            zone2:
              "Free to use; optional AI uses your own provider key or a shared server key",
            competitor:
              "Free Basic account; Premium about $19.95 per month or $134.99 per year (December 2026)",
          },
          {
            feature: "Coaching plans",
            zone2:
              "Free Coach mode for adding athletes and planning their training; no coach marketplace or coach matching",
            competitor:
              "Coach Edition plans, Coach Match packages, and a large coach directory",
          },
        ],
      },
      {
        id: "planning",
        title: "Planning and workouts",
        rows: [
          {
            feature: "Calendar",
            zone2:
              "Week, month, and agenda views with drag-and-drop rescheduling, notes, and races",
            competitor:
              "Shared calendar for athletes and coaches with planned workout details",
          },
          {
            feature: "Workout builder",
            zone2:
              "Saved workout library, repeats, planning tools, and an optional AI plan builder",
            competitor:
              "Structured workout builder with power, heart rate, and pace targets",
          },
          {
            feature: "Device sync",
            zone2:
              "Reads data through intervals.icu, Garmin Connect, or Strava; writes through intervals.icu",
            competitor:
              "Syncs planned and completed workouts with a wide range of watches and indoor platforms",
          },
          {
            feature: "Training plans",
            zone2: "Built-in workout library and AI plan builder",
            competitor:
              "Large marketplace of plans from many coaches, plus custom coach plans",
          },
        ],
      },
      {
        id: "analysis",
        title: "Analysis and recovery",
        rows: [
          {
            feature: "Fitness metrics",
            zone2:
              "Fitness, fatigue, and form (CTL, ATL, TSB), volume, workload ratio, and personal records",
            competitor:
              "Performance Management Chart, TSS-based load, peak performances, and advanced charts",
          },
          {
            feature: "Activity detail",
            zone2:
              "Charts, maps, splits, zones, intervals, best efforts, and weather at start",
            competitor:
              "Detailed charts, stacked charts, equipment tracking, and coach comments",
          },
          {
            feature: "Recovery data",
            zone2:
              "Garmin sleep, HRV, resting heart rate, body battery, stress, and readiness trends beside load",
            competitor:
              "Health and recovery metrics depend on device connections and the plan you use",
          },
          {
            feature: "AI help",
            zone2:
              "Optional built-in chat that can read training data and propose calendar changes",
            competitor:
              "Not a focus of the standard athlete plan; analysis is chart and coach driven",
          },
          {
            feature: "Privacy",
            zone2:
              "Email account, encrypted session cookie for keys, no ads, and page analytics from Datasite (no visitor ID, respects Do Not Track) and Google Analytics via Google Tag Manager",
            competitor:
              "Established platform with its own account, privacy, and data policies",
          },
        ],
      },
    ],
    zone2Strengths: [
      "No subscription fee for the core training dashboard",
      "A clean, data-heavy view of the week, load, and recovery without dense tables",
      "Optional AI chat that uses your own key and asks before it changes the calendar",
      "Messages, Automation, Progress, and Athlete Brain in the same account",
    ],
    competitorStrengths: [
      "The best-known training load model and a mature performance management chart",
      "Deep coach tools, a large coach marketplace, and shared athlete calendars",
      "Broad device sync and a huge library of training plans",
      "Long track record and a large user community",
    ],
    verdict: [
      "Choose TrainingPeaks if you work with a coach, want access to its plan marketplace, or need its full analysis ecosystem. It is a proven platform with deep roots in endurance coaching.",
      "Choose zone2.fyi if you want a clean, data-heavy weekly home and prefer to avoid another subscription, whether you plan your own training or coach a small group with Coach mode. You still get fitness, fatigue, form, activity charts, Garmin recovery, and optional AI guidance in one private place.",
    ],
    faqs: [
      {
        question: "Does zone2.fyi use TSS and CTL?",
        answer:
          "zone2.fyi calculates fitness, fatigue, and form with the familiar CTL, ATL, and TSB model using training load from intervals.icu or Garmin. The exact load score depends on the connected source.",
      },
      {
        question: "Can I move my TrainingPeaks data to zone2.fyi?",
        answer:
          "zone2.fyi does not import TrainingPeaks files directly. If your activities sync to intervals.icu or Garmin Connect, connect that source to zone2.fyi and it will read your history from there.",
      },
      {
        question: "Is zone2.fyi good for triathletes?",
        answer:
          "Yes. It supports multisport calendars, activity review, fitness tracking, and Garmin recovery in one place. Athletes who need detailed power modeling often keep intervals.icu or TrainingPeaks for analysis and use zone2.fyi for the weekly plan.",
      },
    ],
    relatedComparisons: ["intervals-icu", "final-surge", "strava"],
    relatedArticles: [
      "how-to-read-fitness-fatigue-and-form",
      "trainingpeaks-vs-intervals-icu",
      "balanced-training-week-for-busy-athletes",
    ],
  },
  {
    slug: "strava",
    competitor: "Strava",
    shortName: "Strava",
    title: "zone2.fyi vs Strava: training dashboard or social fitness app?",
    description:
      "Compare zone2.fyi and Strava for planning, training analysis, recovery, segments, social features, and price. They solve different jobs.",
    answer:
      "Strava is a social fitness network built around activity sharing, segments, routes, and community. zone2.fyi is a private training dashboard built around planning your week and reading your training load. They are complementary: many athletes share runs on Strava and use zone2.fyi to plan and review training. zone2.fyi can also connect Strava to automate activity edits.",
    intro: [
      "Strava is often the first app athletes open after a run or ride. It is excellent for kudos, segments, routes, and finding new places to train. zone2.fyi answers different questions: what is planned this week, how did the session go, and how is training load changing?",
      "This comparison looks at where each product fits. It is not a claim that one replaces the other. Most athletes will get more from using Strava for the social layer and zone2.fyi for the training layer.",
    ],
    publishedAt: "2026-12-22",
    updatedAt: "2026-12-22",
    competitorUrl: "https://www.strava.com/",
    pricingNote:
      "Pricing was checked in December 2026. Strava has a free tier and a subscription that was listed at about $11.99 per month or $79.99 per year in the US. Features and prices vary by region. Check Strava for current details.",
    bestFor: {
      zone2: [
        "Athletes who want a structured weekly calendar and workout planning",
        "Self-coached athletes who want fitness, fatigue, and form beside Garmin recovery",
        "People who want private training data with no ads or social feed",
      ],
      competitor: [
        "Runners and riders who enjoy segments, routes, and friendly competition",
        "Athletes who want a social feed, clubs, and kudos from friends",
        "People who record activities on a phone or watch without a plan",
      ],
    },
    groups: [
      {
        id: "purpose",
        title: "Main purpose",
        rows: [
          {
            feature: "Core focus",
            zone2:
              "Private training dashboard for planning, activity review, fitness, and recovery",
            competitor:
              "Social fitness network for recording, sharing, segments, routes, and community",
          },
          {
            feature: "Social feed and kudos",
            zone2: "No public feed; private Messages for Zone2 Groups and intervals.icu chats",
            competitor: "Activity feed, follows, kudos, comments, clubs, and challenges",
          },
          {
            feature: "Segments and leaderboards",
            zone2: "No segments or public leaderboards",
            competitor: "Segments, leaderboards, and Live Segments (some need a subscription)",
          },
          {
            feature: "Routes and maps",
            zone2: "Route maps for your activities; no route builder or navigation",
            competitor: "Route builder, suggested routes, and offline routes on paid plans",
          },
        ],
      },
      {
        id: "training",
        title: "Training tools",
        rows: [
          {
            feature: "Training calendar",
            zone2:
              "Week, month, and agenda views with drag-and-drop rescheduling, notes, and repeats",
            competitor: "No full training calendar or drag-and-drop plan board",
          },
          {
            feature: "Workout planning",
            zone2:
              "Saved workouts, structured steps, planning page, and optional AI plan builder",
            competitor:
              "Guided workouts and training plans vary by plan and partnership; no full workout builder",
          },
          {
            feature: "Fitness tracking",
            zone2:
              "Fitness, fatigue, and form (CTL, ATL, TSB), volume, workload ratio, and personal records",
            competitor:
              "Fitness and Freshness score and Relative Effort with a subscription",
          },
          {
            feature: "Activity analysis",
            zone2:
              "Charts, maps, splits, zones, intervals, best efforts, and weather at start",
            competitor:
              "Basic activity summary for all users; advanced analysis with a subscription",
          },
          {
            feature: "Recovery data",
            zone2:
              "Garmin sleep, HRV, resting heart rate, body battery, stress, and readiness trends",
            competitor: "Recovery is not the main focus; some insights come from connected devices",
          },
          {
            feature: "Automation",
            zone2:
              "Rules that rename new Strava activities, write descriptions, and assign shoes",
            competitor: "No personal rule runner for automatic activity edits",
          },
        ],
      },
      {
        id: "price",
        title: "Price and privacy",
        rows: [
          {
            feature: "Price",
            zone2:
              "Free to use; optional AI uses your own provider key or a shared server key",
            competitor:
              "Free tier; subscription about $11.99 per month or $79.99 per year in the US (December 2026)",
          },
          {
            feature: "Privacy",
            zone2:
              "Private by default, no ads, page analytics from Datasite (no visitor ID, respects Do Not Track) and Google Analytics via Google Tag Manager, and an encrypted session cookie for keys",
            competitor:
              "Privacy and visibility controls for activities, profile, and followers",
          },
          {
            feature: "AI help",
            zone2:
              "Optional built-in chat that can read training data and propose calendar changes",
            competitor:
              "Athlete Intelligence and AI insights on subscriber plans (availability varies)",
          },
        ],
      },
    ],
    zone2Strengths: [
      "A real planning calendar with workouts, repeats, notes, and rescheduling",
      "Training load and recovery in one private dashboard",
      "Strava automation rules can edit new activities for you",
      "No ads, no public feed, and no social pressure",
    ],
    competitorStrengths: [
      "The largest social network for endurance athletes",
      "Segments and leaderboards that make hard efforts fun",
      "Route discovery, route building, and offline maps",
      "Simple phone and watch recording with a familiar feed",
    ],
    verdict: [
      "Choose Strava for the social side: sharing activities, chasing segments, finding routes, and staying in touch with friends and clubs.",
      "Choose zone2.fyi for the training side: planning the week, reviewing activities, tracking fitness and recovery, and automating Strava edits. Connect Strava to zone2.fyi if you want your activities to flow into a private training log without giving up the social app.",
    ],
    faqs: [
      {
        question: "Does zone2.fyi replace Strava?",
        answer:
          "No. Strava is a social network and activity recorder. zone2.fyi is a training dashboard. Most athletes keep both: Strava for sharing and segments, zone2.fyi for planning and analysis.",
      },
      {
        question: "Can zone2.fyi connect to Strava?",
        answer:
          "Yes. You can connect Strava to zone2.fyi so automation rules can rename new activities, write descriptions, add tags, and assign shoes. zone2.fyi does not copy your full Strava history into its database.",
      },
      {
        question: "Is Strava enough for training analysis?",
        answer:
          "Strava's paid plan adds a training log, fitness score, and more analysis, which is enough for many casual athletes. Athletes who plan structured weeks or want detailed fitness and recovery context usually add a training dashboard such as zone2.fyi or intervals.icu.",
      },
    ],
    relatedComparisons: ["intervals-icu", "garmin-connect", "trainingpeaks"],
    relatedArticles: [
      "sync-garmin-coros-wahoo-zwift-to-one-calendar",
      "balanced-training-week-for-busy-athletes",
    ],
  },
  {
    slug: "garmin-connect",
    competitor: "Garmin Connect",
    shortName: "Garmin Connect",
    title: "zone2.fyi vs Garmin Connect: watch app or training dashboard?",
    description:
      "Compare zone2.fyi and Garmin Connect on health data, planning, activity analysis, routes, recovery, and price. Use both for different jobs.",
    answer:
      "Garmin Connect is the companion app for Garmin watches. It records activities, tracks health metrics such as sleep, HRV, and Training Readiness, and handles routes and device settings. zone2.fyi is a training dashboard that reads Garmin data and combines it with intervals.icu or planning tools. Use Garmin Connect for your watch and zone2.fyi for your training week.",
    intro: [
      "If you wear a Garmin watch, Garmin Connect is where your data lands first. It is very good at device features: sync, health tracking, route maps, LiveTrack, and Garmin Coach plans. zone2.fyi does not replace that. It connects to Garmin through your Garmin API key or intervals.icu and adds a clearer planning and training view.",
      "This comparison explains which jobs belong in Garmin Connect and which belong in zone2.fyi. It is written for Garmin users who want more from their training data without changing watches.",
    ],
    publishedAt: "2026-12-22",
    updatedAt: "2026-12-22",
    competitorUrl: "https://connect.garmin.com/",
    pricingNote:
      "Pricing and features were checked in December 2026. Garmin Connect is free with a Garmin device. Garmin Connect+ is an optional paid subscription. Features and prices change; check Garmin for current details. zone2.fyi is free to use, and optional AI features use your own provider key or a shared server key.",
    bestFor: {
      zone2: [
        "Garmin users who want a structured weekly calendar and workout planning",
        "Athletes who combine Garmin recovery with intervals.icu activities",
        "People who want optional AI planning and no ads",
      ],
      competitor: [
        "Garmin watch owners who want device setup, sync, and native health metrics",
        "Athletes who use Garmin Coach plans or Garmin navigation",
        "People who want one app for watch data, routes, and LiveTrack",
      ],
    },
    groups: [
      {
        id: "health",
        title: "Health and recovery",
        rows: [
          {
            feature: "Primary health data",
            zone2:
              "Reads Garmin sleep, HRV, resting heart rate, body battery, stress, steps, and readiness trends",
            competitor:
              "Native source for Garmin health data, sleep score, HRV status, Training Readiness, and VO2 max",
          },
          {
            feature: "Recovery in context",
            zone2:
              "Shows Garmin recovery beside training load, calendar notes, and activity history",
            competitor:
              "Deep device health views, trends, and daily readiness factors",
          },
          {
            feature: "Multi-source history",
            zone2:
              "Can read intervals.icu for activities and Garmin for recovery, plus Strava automation",
            competitor:
              "Built around Garmin devices; third-party data support is limited",
          },
        ],
      },
      {
        id: "training",
        title: "Training and planning",
        rows: [
          {
            feature: "Training calendar",
            zone2:
              "Week, month, and agenda views with drag-and-drop rescheduling, notes, races, and repeats",
            competitor:
              "Garmin Coach plans, scheduled workouts, and an activity calendar",
          },
          {
            feature: "Workout planner",
            zone2:
              "Saved workouts, structured steps, planning page, and optional AI plan builder",
            competitor:
              "Garmin Coach plans and workout creation that syncs to a Garmin watch",
          },
          {
            feature: "Activity analysis",
            zone2:
              "Charts, maps, splits, zones, intervals, best efforts, weather at start, and gear",
            competitor:
              "Native activity summaries, maps, laps, charts, and Performance Dashboard extras on Connect+",
          },
          {
            feature: "Fitness tracking",
            zone2:
              "Fitness, fatigue, and form (CTL, ATL, TSB), volume, workload ratio, and personal records",
            competitor:
              "Training load, training status, and Performance Dashboard charts (some features need Connect+)",
          },
          {
            feature: "Routes and navigation",
            zone2: "Route maps for finished activities; no route builder or turn-by-turn directions",
            competitor:
              "Route builder, courses on watch, LiveTrack, and 3D maps on Connect+",
          },
          {
            feature: "AI help",
            zone2:
              "Optional built-in chat that can read training data and propose calendar changes",
            competitor:
              "Active Intelligence summaries on Connect+ (varies by plan and region)",
          },
        ],
      },
      {
        id: "price",
        title: "Price and privacy",
        rows: [
          {
            feature: "Price",
            zone2:
              "Free to use; optional AI uses your own provider key or a shared server key",
            competitor:
              "Free with a Garmin device; optional Garmin Connect+ subscription",
          },
          {
            feature: "Privacy",
            zone2:
              "Email account, encrypted session cookie for keys, no ads, and page analytics from Datasite (no visitor ID, respects Do Not Track) and Google Analytics via Google Tag Manager",
            competitor:
              "Garmin account, device data settings, and Garmin privacy policy",
          },
        ],
      },
    ],
    zone2Strengths: [
      "A clean, data-heavy weekly calendar that Garmin Connect does not try to be",
      "Combines Garmin recovery with intervals.icu activities in one view",
      "Optional AI planning that asks before it writes to the calendar",
      "No ads; Datasite counts page views without a visitor ID and Google Analytics runs through Google Tag Manager; keys stay encrypted on the server",
    ],
    competitorStrengths: [
      "Native sync and deepest access to Garmin watch features",
      "Best-in-class device health metrics, Training Readiness, and sleep tracking",
      "Routes, courses, LiveTrack, and safe device integration",
      "Garmin Coach plans that live on your watch",
    ],
    verdict: [
      "Keep Garmin Connect for the watch: syncing activities, checking Training Readiness, building routes, and using Garmin Coach. It is the source of your device health data.",
      "Use zone2.fyi for the training layer above the watch: plan the week, review activities alongside Garmin recovery, track fitness and form, and use optional AI help. Connect Garmin Connect or intervals.icu during onboarding to bring your data in.",
    ],
    faqs: [
      {
        question: "Do I need Garmin Connect to use zone2.fyi?",
        answer:
          "Only if you want to connect Garmin data directly. You can also use zone2.fyi with intervals.icu alone or connect both sources.",
      },
      {
        question: "Does zone2.fyi work with Garmin watches?",
        answer:
          "Yes. Garmin watches sync with Garmin Connect, and zone2.fyi reads your Garmin sleep, HRV, resting heart rate, body battery, stress, steps, and activities through the Garmin API key.",
      },
      {
        question: "Is Garmin Connect+ needed for zone2.fyi?",
        answer:
          "No. zone2.fyi reads standard Garmin Connect data. You do not need a Garmin Connect+ subscription.",
      },
    ],
    relatedComparisons: ["intervals-icu", "strava", "trainingpeaks"],
    relatedArticles: [
      "sync-garmin-coros-wahoo-zwift-to-one-calendar",
      "how-to-find-zone-2-heart-rate",
    ],
  },
  {
    slug: "final-surge",
    competitor: "Final Surge",
    shortName: "Final Surge",
    title: "zone2.fyi vs Final Surge: independent dashboard or coach-led training log?",
    description:
      "Compare zone2.fyi and Final Surge on athlete pricing, coaching tools, workout planning, injury tracking, device sync, and analysis.",
    answer:
      "Final Surge is a free athlete training log with strong coaching and team tools, including workout plans, coach rosters, and a Pain and Injury Report. zone2.fyi is a clean, data-heavy training dashboard with planning, activity analysis, fitness tracking, Garmin recovery, optional AI help, and Coach mode for adding athletes and planning their training. Final Surge fits coaches who need team rosters and injury reports; zone2.fyi fits athletes and coaches who want a private weekly view.",
    intro: [
      "Final Surge has deep roots in running and coaching. Athlete accounts are free, coaches pay to manage groups, and the platform includes structured workouts, plan libraries, team features, and injury tracking. zone2.fyi is a clean, data-heavy dashboard for the week, training load, recovery, optional AI guidance, and Coach mode for adding athletes and planning their training.",
      "This comparison helps you decide which home fits your situation. If a coach assigns your training, Final Surge is built for that relationship. If you plan your own training or coach athletes with a smaller roster, zone2.fyi may feel cleaner and more focused.",
    ],
    publishedAt: "2026-12-22",
    updatedAt: "2026-12-22",
    competitorUrl: "https://www.finalsurge.com/",
    pricingNote:
      "Pricing was checked in December 2026. Final Surge lists free athlete accounts, an optional Athlete Premium at about $6.58 per month billed annually, and coach plans at about $19 per month for 1 to 5 athletes or $39 per month for up to 100. Check Final Surge for current details.",
    bestFor: {
      zone2: [
        "Self-coached athletes who want a clean, data-heavy weekly plan and clear analysis",
        "Athletes who combine intervals.icu or Garmin recovery with one dashboard",
        "People who want optional AI planning without a subscription",
      ],
      competitor: [
        "Athletes who work with a running or triathlon coach",
        "Coaches and teams that need rosters, plans, and comments",
        "Athletes who want native iOS and Android apps plus injury tracking",
      ],
    },
    groups: [
      {
        id: "price",
        title: "Cost",
        rows: [
          {
            feature: "Athlete account",
            zone2:
              "Free to use; optional AI uses your own provider key or a shared server key",
            competitor:
              "Free athlete account; optional Athlete Premium about $6.58 per month billed annually (December 2026)",
          },
          {
            feature: "Coach plans",
            zone2:
              "Free Coach mode for adding athletes and planning their training; no team groups or reports",
            competitor:
              "Coach plans about $19 per month for 1 to 5 athletes or $39 per month for up to 100 (December 2026)",
          },
        ],
      },
      {
        id: "planning",
        title: "Planning and coaching",
        rows: [
          {
            feature: "Calendar",
            zone2:
              "Week, month, and agenda views with drag-and-drop rescheduling, notes, races, and repeats",
            competitor:
              "Shared training calendar with drag-and-drop planning and team views",
          },
          {
            feature: "Workout builder",
            zone2:
              "Saved workouts, repeats, planning tools, and an optional AI plan builder",
            competitor:
              "Structured workouts with pace, heart rate, and power targets and a workout library",
          },
          {
            feature: "Coaching tools",
            zone2:
              "Coach mode lets coaches add athletes by public ID or public name, plan training on their calendars, keep a workout library, and message them; no team groups or athlete reports",
            competitor:
              "Coach rosters, team groups, comments, plan assignment, and athlete reports",
          },
          {
            feature: "Injury tracking",
            zone2: "No dedicated pain or injury report",
            competitor:
              "Pain and Injury Report (PAIR) for tracking pain location, level, and patterns",
          },
          {
            feature: "Mobile apps",
            zone2: "Responsive web app that works on phone and desktop",
            competitor: "Native iOS and Android apps",
          },
        ],
      },
      {
        id: "data",
        title: "Data and analysis",
        rows: [
          {
            feature: "Device sync",
            zone2:
              "Activities through intervals.icu or Strava automation; recovery through Garmin Connect",
            competitor:
              "Sync with Garmin, Apple Watch, COROS, Polar, Suunto, Wahoo, Zwift, TrainerRoad, and more",
          },
          {
            feature: "Fitness tracking",
            zone2:
              "Fitness, fatigue, and form (CTL, ATL, TSB), volume, workload ratio, and personal records",
            competitor:
              "Stats, analysis dashboards, and coach workout reports",
          },
          {
            feature: "Recovery data",
            zone2:
              "Garmin sleep, HRV, resting heart rate, body battery, stress, and readiness trends",
            competitor:
              "Apple Health sync; Premium adds HRV and morning readiness",
          },
          {
            feature: "AI help",
            zone2:
              "Optional built-in chat that can read training data and propose calendar changes",
            competitor: "Not a core feature of the athlete app",
          },
          {
            feature: "Privacy",
            zone2:
              "Email account, encrypted session cookie for keys, no ads, and page analytics from Datasite (no visitor ID, respects Do Not Track) and Google Analytics via Google Tag Manager",
            competitor: "Final Surge account with its own privacy and data policies",
          },
        ],
      },
    ],
    zone2Strengths: [
      "A clean, data-heavy weekly dashboard for athletes and coaches",
      "Fitness, fatigue, form, activity review, and Garmin recovery in one place",
      "Optional AI chat and plan builder with a confirmation step",
      "No ads; Datasite counts page views without a visitor ID and Google Analytics runs through Google Tag Manager; wearable keys stay encrypted on the server",
    ],
    competitorStrengths: [
      "Free athlete accounts with strong value for coached athletes",
      "Mature coaching tools, team features, and plan libraries",
      "Pain and Injury Report for tracking niggles over time",
      "Native mobile apps and broad device sync",
    ],
    verdict: [
      "Choose Final Surge if you work with a coach or team, need injury tracking, or want native mobile apps and a broad device ecosystem. Its free athlete account is a strong deal.",
      "Choose zone2.fyi if you want a clean, data-heavy, private home for planning, training load, Garmin recovery, and optional AI help, with Coach mode for adding athletes and planning their training. If you already use intervals.icu for deep analysis, zone2.fyi adds the weekly layer above it.",
    ],
    faqs: [
      {
        question: "Is Final Surge free for athletes?",
        answer:
          "Final Surge offers a free athlete account. An optional Athlete Premium plan adds features such as HRV, morning readiness, weather, and a route builder for a small annual fee.",
      },
      {
        question: "Can I use zone2.fyi with a coach?",
        answer:
          "Yes. Coach mode lets coaches add athletes by public ID or public name, plan training on their calendars after they accept, keep a workout library, and message them. If your coach assigns workouts in Final Surge or TrainingPeaks, you can keep that workflow and use zone2.fyi as your training view.",
      },
      {
        question: "Does zone2.fyi have injury tracking?",
        answer:
          "No. zone2.fyi does not have a dedicated pain or injury report. Use Final Surge or a medical professional for injury tracking and advice.",
      },
    ],
    relatedComparisons: ["trainingpeaks", "intervals-icu", "strava"],
    relatedArticles: [
      "balanced-training-week-for-busy-athletes",
      "how-to-read-fitness-fatigue-and-form",
    ],
  },
];

export function getComparison(slug: string): Comparison | undefined {
  return COMPARISONS.find((comparison) => comparison.slug === slug);
}

export function getComparisonSlugs(): string[] {
  return COMPARISONS.map((comparison) => comparison.slug);
}
