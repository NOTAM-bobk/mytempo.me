import type { Article } from "@/lib/content/types";

export const eightyTwentyArticle: Article = {
  slug: "80-20-training-easy-hard",
  title: "The 80/20 rule of endurance training (and how to check it in your data)",
  description:
    "Use the 80/20 principle to keep most training easy and make hard sessions count. See how to check your zone distribution.",
  excerpt:
    "Most endurance training should be easy. The hard part is making easy truly easy and hard truly hard. Here is how to check.",
  category: "Training",
  publishedAt: "2026-12-21",
  updatedAt: "2026-12-22",
  readingMinutes: 5,
  keyTakeaways: [
    "The 80/20 idea keeps most sessions easy and a smaller share moderate or hard.",
    "Easy sessions should be conversational; hard sessions should have a clear purpose.",
    "Check time in zones over two to four weeks, not one workout.",
  ],
  sections: [
    {
      id: "what-it-means",
      heading: "What 80/20 training means",
      blocks: [
        {
          type: "paragraph",
          text: "The 80/20 rule is a simple way to describe polarized endurance training. About 80 percent of your training time is easy, below your aerobic threshold. About 20 percent is moderate or hard, around threshold and above. The exact split varies by sport, season, and athlete, but the main idea is stable: most training should be easy enough to repeat.",
        },
        {
          type: "paragraph",
          text: "The rule is not a law. Some athletes do well with more threshold work in certain phases. But many recreational athletes fall into the same trap: easy days drift into moderate, and hard days are not hard enough. The result is a week that feels busy but lacks both recovery and a clear stimulus.",
        },
        {
          type: "callout",
          title: "The simple version",
          text: "Make easy days truly easy, make hard days truly hard, and let the easy days take most of the time.",
        },
      ],
    },
    {
      id: "why-easy-works",
      heading: "Why easy volume works",
      blocks: [
        {
          type: "paragraph",
          text: "Easy work builds your aerobic system: more capillaries, better fat use, and stronger heart and muscle adaptations for endurance. It also adds training volume without the fatigue cost of hard sessions. That is why elite endurance athletes spend most of their week at a pace that looks surprisingly relaxed.",
        },
        {
          type: "paragraph",
          text: "Hard sessions add the top end: threshold, VO2 max, and race-specific speed. You need both. The error is blending them into a pile of medium-hard sessions that never build a deep aerobic base and never give you fresh legs for real intensity.",
        },
      ],
    },
    {
      id: "what-counts-as-hard",
      heading: "What counts as easy and hard?",
      blocks: [
        {
          type: "table",
          table: {
            headers: ["Zone", "Feel", "Typical share"],
            rows: [
              [
                "Zone 1",
                "Very easy, recovery pace, full conversation",
                "Often part of the easy share",
              ],
              [
                "Zone 2",
                "Comfortable endurance, full sentences, 3 or 4 out of 10",
                "Most of the 80 percent easy share",
              ],
              [
                "Zone 3",
                "Moderate tempo, short sentences, steady effort",
                "Keep limited for many athletes",
              ],
              [
                "Zone 4",
                "Threshold, hard but controlled, 20 to 60 minute effort",
                "Part of the hard share",
              ],
              [
                "Zone 5 and above",
                "Intervals, VO2 max, very hard breathing",
                "Small, specific doses in the hard share",
              ],
            ],
          },
        },
        {
          type: "paragraph",
          text: "Different platforms name zones differently. TrainingPeaks, intervals.icu, and Garmin may not agree on exact boundaries. What matters is consistency: use one zone model and read the trend. Our guide to [finding your zone 2 heart rate](/blog/how-to-find-zone-2-heart-rate) helps you set the easy boundary without a lab.",
        },
      ],
    },
    {
      id: "check-your-data",
      heading: "How to check your distribution",
      blocks: [
        {
          type: "paragraph",
          text: "Most training apps show time in zones by week, month, or season. Open your last two to four weeks and look at the share of time below your aerobic threshold versus above it. Do not judge one interval workout by itself. A hard interval session may spend most of its time in easy zones because of warm-ups and recoveries.",
        },
        {
          type: "list",
          ordered: true,
          items: [
            "Open your calendar or fitness page and pick a four-week range.",
            "Find time in zones by heart rate or pace.",
            "Add the easy zones together and compare them with threshold and above.",
            "Check how many sessions felt truly easy versus moderate-hard.",
            "Adjust one thing next week: slow the easy days or shorten the moderate ones.",
          ],
        },
        {
          type: "paragraph",
          text: "In zone2.fyi, the fitness page shows time in zones alongside CTL, ATL, and TSB. That lets you see whether a high-load week still has enough easy volume. Connect intervals.icu or Garmin Connect to include heart rate and power zones.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      blocks: [
        {
          type: "list",
          items: [
            "**Easy days too hard.** If you cannot talk comfortably, it is not an easy day.",
            "**Hard days too soft.** A hard session should have a target, such as threshold reps or a specific interval set.",
            "**Junk miles.** Extra moderate running or riding adds fatigue without a clear purpose. Cut it or slow it down.",
            "**Chasing perfect percentages.** You do not need to hit 80.0 percent. Look for the general pattern over weeks.",
            "**Ignoring how you feel.** Sleep, stress, and illness change what you can absorb. Reduce load when your body asks.",
          ],
        },
        {
          type: "paragraph",
          text: "A simple two-week experiment: keep your hard sessions the same, slow your easy sessions until you can speak in full sentences, and check your energy and sleep. Many athletes find they finish the block fresher with the same or better fitness. Read [how to read fitness, fatigue, and form](/blog/how-to-read-fitness-fatigue-and-form) to track the result without overreacting to daily changes.",
        },
      ],
    },
    {
      id: "fit-it-together",
      heading: "Fit it into your week",
      blocks: [
        {
          type: "paragraph",
          text: "Use [our balanced training week template](/blog/balanced-training-week-for-busy-athletes) to place two quality sessions and fill the rest with easy work. If you are comparing where to track it, see how [zone2.fyi compares with intervals.icu](/compare/intervals-icu) and [TrainingPeaks](/compare/trainingpeaks).",
        },
        {
          type: "paragraph",
          text: "This article is general training information, not medical or coaching advice. Adjust the balance with a qualified coach or doctor who knows your situation.",
        },
      ],
    },
  ],
  faqs: [
    {
      question: "Is the 80/20 rule by time or by sessions?",
      answer:
        "Most guidance uses training time or session count over a week or block. The exact measure matters less than keeping most training genuinely easy.",
    },
    {
      question: "Does 80/20 mean 80 percent of sessions are easy?",
      answer:
        "Not exactly. It usually refers to the split between low intensity and moderate-to-high intensity. With warm-ups and recoveries, many hard sessions still contain some easy time.",
    },
    {
      question: "Can I do 80/20 training with only four hours a week?",
      answer:
        "Yes. With limited time, keep one quality session and make the remaining sessions easy. Consistency over months matters more than hitting an exact percentage.",
    },
    {
      question: "What is zone 3 in 80/20 training?",
      answer:
        "Zone 3 is moderate tempo effort between easy endurance and threshold. Many athletes keep time there limited because it adds fatigue without giving the full benefit of either easy or hard work.",
    },
  ],
  relatedArticles: [
    "balanced-training-week-for-busy-athletes",
    "how-to-find-zone-2-heart-rate",
    "zone-2-running-pace-vs-heart-rate",
  ],
  relatedComparisons: ["trainingpeaks", "intervals-icu", "strava"],
};
