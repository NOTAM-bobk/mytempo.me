import type { TopicPage } from "@/lib/content/types";

const PUBLISHED = "2026-12-23";

export const AUDIENCE_PAGES: readonly TopicPage[] = [
  {
    slug: "runners",
    kind: "audience",
    name: "Runners",
    title: "A training dashboard for runners: plan, read every run, recover",
    description:
      "zone2.fyi helps runners plan race weeks, read pace and heart rate on every run, follow fitness and recovery, and predict times from 5K to a marathon.",
    eyebrow: "For runners",
    answer:
      "zone2.fyi gives runners one place to plan the week, read pace, heart rate, and cadence on every run, follow fitness, fatigue, and form, and check sleep and HRV before a hard session. Race plans build to a goal distance with a taper, and race predictions run from 5K to a marathon.",
    highlights: [
      "Race plans with cutback weeks and a taper",
      "Pace, heart rate, cadence, and splits on every run",
      "Race predictions from 5K to a marathon",
      "Strava rules to name runs and set shoes",
    ],
    sections: [
      {
        id: "plan",
        heading: "Plan the block",
        blocks: [
          {
            type: "paragraph",
            text: "Pick a race distance for a week-by-week [training plan](/features/training-plans) with key sessions, cutback weeks, and a taper. Keep most runs easy; our guides explain [how to find your zone 2 heart rate](/blog/how-to-find-zone-2-heart-rate) and whether to follow [pace or heart rate](/blog/zone-2-running-pace-vs-heart-rate).",
          },
        ],
      },
      {
        id: "read",
        heading: "Read every run",
        blocks: [
          {
            type: "paragraph",
            text: "Each run opens with [pace, heart rate, cadence, and elevation](/features/activity-analysis) beside the route, laps, and splits. Check [aerobic decoupling](/blog/what-is-aerobic-decoupling) on a steady long run, and use [Automation](/features/automation) to set the right Strava shoe on every run.",
          },
        ],
      },
      {
        id: "race",
        heading: "Race ready",
        blocks: [
          {
            type: "paragraph",
            text: "[Training tools](/features/training-tools) predict race times from 5K to a marathon from your recent best efforts. Watch form rise during the taper on the [fitness chart](/features/fitness-fatigue-form).",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Is zone2.fyi good for marathon training?",
        answer:
          "zone2.fyi builds race plans by distance with a taper, shows fitness and form, and predicts times up to the marathon. It gives general guidance, not personal coaching.",
      },
      {
        question: "Can zone2.fyi predict my race time?",
        answer:
          "Yes. Training tools estimate times from 5K to a marathon from your recent best efforts. Treat them as a guide.",
      },
    ],
    relatedTopics: ["/for/triathletes", "/features/training-plans", "/features/training-tools"],
    relatedArticles: ["zone-2-running-pace-vs-heart-rate", "how-to-taper-before-a-race", "80-20-training-easy-hard"],
    relatedComparisons: ["strava", "garmin-connect"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "cyclists",
    kind: "audience",
    name: "Cyclists",
    title: "A training dashboard for cyclists: power, load, and recovery",
    description:
      "zone2.fyi helps cyclists read power and heart rate on every ride, follow fitness, fatigue, and form, compare power curves, and export workouts as .zwo files.",
    eyebrow: "For cyclists",
    answer:
      "zone2.fyi gives cyclists power, heart rate, cadence, and elevation charts on every ride, power curves against the previous period, and fitness, fatigue, and form on one chart. The workout builder exports .zwo files that import into intervals.icu and Zwift, and Automation can flag indoor rides as trainer sessions.",
    highlights: [
      "Power, heart rate, and cadence on every ride",
      "Power curves against the previous period",
      "Workouts as .zwo files for intervals.icu and Zwift",
      "Trainer and commute flags with Automation",
    ],
    sections: [
      {
        id: "ride-data",
        heading: "Ride data that reads clearly",
        blocks: [
          {
            type: "paragraph",
            text: "Open any ride for [power, heart rate, cadence, and elevation](/features/activity-analysis) beside the route, laps, and zones. [Power curves](/features/training-tools) show your best output for each duration against the previous period.",
          },
          {
            type: "paragraph",
            text: "For steady endurance rides, read [zone 2 cycling with power and heart rate](/blog/zone-2-cycling-power-heart-rate).",
          },
        ],
      },
      {
        id: "indoor",
        heading: "Indoor and outdoor in one place",
        blocks: [
          {
            type: "paragraph",
            text: "Build a structured session in the workout builder and export it as a .zwo file, which imports into intervals.icu and Zwift. Sync Zwift and your bike computer through intervals.icu to keep every ride on one [calendar](/features/training-calendar).",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Does zone2.fyi work with Zwift?",
        answer:
          "Workouts from the workout builder export as .zwo files that import into Zwift. Zwift rides reach zone2.fyi when Zwift syncs to intervals.icu.",
      },
      {
        question: "Does zone2.fyi show power curves?",
        answer:
          "Yes. Power curves show your best output for each duration compared with the previous period.",
      },
    ],
    relatedTopics: ["/for/triathletes", "/features/training-tools", "/integrations/intervals-icu"],
    relatedArticles: ["zone-2-cycling-power-heart-rate", "what-is-tss-training-load", "what-is-aerobic-decoupling"],
    relatedComparisons: ["trainingpeaks", "intervals-icu"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "triathletes",
    kind: "audience",
    name: "Triathletes",
    title: "A training dashboard for triathletes: swim, bike, and run in one week",
    description:
      "zone2.fyi puts swim, bike, run, and strength sessions on one calendar, with one fitness chart, recovery data, and zones for each sport.",
    eyebrow: "For triathletes",
    answer:
      "zone2.fyi puts swim, bike, run, and strength sessions on one calendar with each sport in its own color, one fitness, fatigue, and form chart across all three sports, and heart-rate zones set per sport. Garmin sleep and HRV sit beside the training load, which helps when three sports add up to a lot of fatigue.",
    highlights: [
      "Swim, bike, run, and strength on one calendar",
      "One fitness chart across every sport",
      "Heart-rate zones per sport",
      "Recovery beside the total load",
    ],
    sections: [
      {
        id: "one-week",
        heading: "Three sports, one week",
        blocks: [
          {
            type: "paragraph",
            text: "The [calendar](/features/training-calendar) shows each sport in its own color, with a filter to see one sport at a time. The [fitness chart](/features/fitness-fatigue-form) adds load from every sport, so you see the real total. Our guide to [a balanced training week](/blog/balanced-training-week-for-busy-athletes) helps place key sessions.",
          },
        ],
      },
      {
        id: "zones",
        heading: "Zones for each sport",
        blocks: [
          {
            type: "paragraph",
            text: "Heart rate on the bike usually runs lower than on the run for the same effort. Set [zones for each sport](/features/training-tools) so time in zones is right for each one.",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Can I see swim, bike, and run load together?",
        answer: "Yes. The fitness, fatigue, and form chart combines load from every sport.",
      },
      {
        question: "Can I set different heart-rate zones for swim, bike, and run?",
        answer:
          "Yes. Zones are set per sport, so time in zones is right for each one.",
      },
    ],
    relatedTopics: ["/for/runners", "/for/cyclists", "/features/recovery-tracking"],
    relatedArticles: ["balanced-training-week-for-busy-athletes", "80-20-training-easy-hard", "how-to-taper-before-a-race"],
    relatedComparisons: ["trainingpeaks"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
  {
    slug: "coaches",
    kind: "audience",
    name: "Coaches",
    title: "zone2.fyi for coaches: plan athletes' weeks and keep in touch",
    description:
      "Coach mode lets endurance coaches add athletes by public ID, plan activities on their calendars, keep a workout library, and message them.",
    eyebrow: "For coaches",
    answer:
      "Coaches use zone2.fyi Coach mode to add athletes by public ID or public name, plan activities on their calendars after they accept, reuse workouts from a library, and message them. Planned activities show on the athlete's calendar marked as from the coach.",
    highlights: [
      "Add athletes by public ID or name",
      "Plan on each athlete's calendar",
      "Workout library",
      "Messages and group chats",
    ],
    sections: [
      {
        id: "workflow",
        heading: "A simple coaching workflow",
        blocks: [
          {
            type: "paragraph",
            text: "Turn on [Coach mode](/features/coach-mode) in Account → Coach. Send each athlete a request with their public ID or public name. When they accept, click a day on the coach calendar to plan an activity. It shows on their calendar, says it is from you, and they cannot edit it there.",
          },
          {
            type: "paragraph",
            text: "Group chats hosted by zone2.fyi keep a squad together. Clubs are a paid feature at $4 a month and are coming soon.",
          },
        ],
      },
    ],
    faqs: [
      {
        question: "Do my athletes need a zone2 account?",
        answer:
          "Yes. Athletes need a zone2 account with a public ID so you can send a request and plan on their calendar.",
      },
      {
        question: "How do I message my athletes?",
        answer:
          "Use Messages. It includes group chats hosted by zone2.fyi and your existing intervals.icu chats.",
      },
    ],
    relatedTopics: ["/features/coach-mode", "/features/training-plans"],
    relatedArticles: ["balanced-training-week-for-busy-athletes"],
    relatedComparisons: ["trainingpeaks", "final-surge"],
    publishedAt: PUBLISHED,
    updatedAt: PUBLISHED,
  },
];
