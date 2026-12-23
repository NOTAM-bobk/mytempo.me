import type { Article } from "@/lib/content/types";

export const hrvRecoveryArticle: Article = {
  slug: "hrv-resting-heart-rate-recovery",
  title: "HRV and resting heart rate: how to read your recovery",
  description:
    "What heart rate variability (HRV) and resting heart rate say about recovery, why your own baseline matters, and how to use them to adjust training.",
  excerpt:
    "HRV and resting heart rate are two of the simplest recovery signals from a watch. Read them against your own baseline, next to sleep and training load.",
  category: "Data",
  publishedAt: "2026-12-23",
  updatedAt: "2026-12-23",
  readingMinutes: 6,
  keyTakeaways: [
    "Compare HRV and resting heart rate with your own baseline, not with other people.",
    "A trend over several days means more than one morning.",
    "Lower HRV plus higher resting heart rate often points to fatigue, stress, or illness.",
    "Use recovery numbers to adjust a session, not to replace how you feel.",
  ],
  sections: [
    {
      id: "what-hrv-is",
      heading: "What HRV is",
      blocks: [
        {
          type: "paragraph",
          text: "Heart rate variability (HRV) is the small change in time between heartbeats. Even at a steady 50 beats per minute, the gaps are not identical. Higher variability usually means the relaxing, rest-and-digest side of the nervous system is in charge. Lower variability often shows the body is under stress from training, poor sleep, illness, alcohol, or life.",
        },
        {
          type: "paragraph",
          text: "Most watches measure HRV overnight and report it in milliseconds, often as rMSSD. Garmin shows an overnight average and an HRV status against a personal baseline built from the last few weeks.",
        },
      ],
    },
    {
      id: "resting-heart-rate",
      heading: "What resting heart rate adds",
      blocks: [
        {
          type: "paragraph",
          text: "Resting heart rate is your lowest steady heart rate, usually measured overnight or right after waking. Aerobic training tends to lower it over months. Over days, a rise of several beats above your normal can mean you are tired, getting sick, dehydrated, or sleeping badly.",
        },
        {
          type: "table",
          table: {
            headers: ["HRV", "Resting heart rate", "Common reading"],
            rows: [
              ["Near baseline", "Near normal", "Recovered; train as planned"],
              ["Below baseline", "Higher than normal", "Under stress; consider an easier day"],
              ["Below baseline for several days", "Rising", "Accumulated fatigue or illness; rest and review the week"],
              ["Well above baseline", "Lower than normal", "Usually fine; occasionally a sign of deep fatigue after a very hard block"],
            ],
          },
        },
      ],
    },
    {
      id: "baseline",
      heading: "Why your baseline matters",
      blocks: [
        {
          type: "paragraph",
          text: "HRV varies widely between people because of age, genetics, and fitness. A value of 40 ms can be normal for one athlete and low for another. That is why watches compare you with yourself. Look at your 7-day average against your normal range, and pay attention when it stays outside that range for several days.",
        },
        {
          type: "callout",
          title: "Measure the same way",
          text: "Overnight readings from the same watch are the most consistent. Spot checks during the day vary with posture, caffeine, and stress.",
        },
      ],
    },
    {
      id: "using-it",
      heading: "How to use recovery data in training",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "Check the morning numbers before a key session.",
            "If HRV is low and resting heart rate is high, swap intensity for an easy session or rest.",
            "If one number is off but you feel good, train as planned and watch the trend.",
            "Review the week: hard sessions, sleep, travel, and stress usually explain a dip.",
          ],
        },
        {
          type: "paragraph",
          text: "zone2.fyi puts Garmin sleep, HRV, resting heart rate, body battery, and stress beside training load on the [recovery page](/features/recovery-tracking), so a dip reads in context. Connect it through [Garmin Connect](/integrations/garmin-connect).",
        },
      ],
    },
  ],
  faqs: [
    {
      question: "What is a good HRV score?",
      answer:
        "There is no universal good score. Compare your HRV with your own baseline. A stable or rising trend over weeks is a better sign than any single number.",
    },
    {
      question: "Should I skip training when HRV is low?",
      answer:
        "Not always. One low reading can be noise. When HRV is low for several days and resting heart rate is high, an easier day or rest is usually wise. See a doctor if you feel unwell.",
    },
    {
      question: "Why is my resting heart rate higher than usual?",
      answer:
        "Common causes are hard training, poor sleep, illness, heat, alcohol, dehydration, and stress.",
    },
  ],
  relatedArticles: [
    "how-to-read-fitness-fatigue-and-form",
    "balanced-training-week-for-busy-athletes",
    "what-is-tss-training-load",
  ],
  relatedComparisons: ["garmin-connect"],
};
