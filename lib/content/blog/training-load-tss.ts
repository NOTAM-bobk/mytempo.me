import type { Article } from "@/lib/content/types";

export const trainingLoadTssArticle: Article = {
  slug: "what-is-tss-training-load",
  title: "What is TSS? Training load explained for endurance athletes",
  description:
    "What Training Stress Score (TSS) and training load mean, how they are calculated from power, heart rate, or pace, and how they feed fitness and fatigue.",
  excerpt:
    "Training load puts one number on how hard a session was, combining duration and intensity. Add the days together and you get fitness, fatigue, and form.",
  category: "Data",
  publishedAt: "2026-12-23",
  updatedAt: "2026-12-23",
  readingMinutes: 6,
  keyTakeaways: [
    "Training load scores a session by both how long and how hard it was.",
    "On the TSS scale, one hour at threshold scores about 100.",
    "Daily load feeds fitness (CTL), fatigue (ATL), and form (TSB).",
    "Compare load within one method and one sport; heart-rate and power scores can differ.",
  ],
  sections: [
    {
      id: "definition",
      heading: "What training load means",
      blocks: [
        {
          type: "paragraph",
          text: "Training load is a single number for the stress of a session. A long easy ride and a short hard interval session can both be tiring, in different ways. A load score combines duration and intensity so you can compare them and add them up over a week.",
        },
        {
          type: "paragraph",
          text: "Training Stress Score, or TSS, is the best-known version. It was developed by Dr. Andrew Coggan for cycling with a power meter, and TSS is a trademark of TrainingPeaks. Other tools, including intervals.icu, use the same idea and call it load.",
        },
        {
          type: "callout",
          title: "The anchor point",
          text: "One hour at your functional threshold, the hardest effort you could hold for about an hour, scores about 100.",
        },
      ],
    },
    {
      id: "how-it-is-calculated",
      heading: "How it is calculated",
      blocks: [
        {
          type: "paragraph",
          text: "With power, TSS uses normalized power (NP), intensity factor (IF, which is NP divided by FTP), and duration. The formula is: TSS = (seconds × NP × IF) ÷ (FTP × 3,600) × 100. Because intensity is squared through IF, a little more intensity adds a lot of load.",
        },
        {
          type: "table",
          table: {
            caption: "Rough TSS for one hour at different intensities",
            headers: ["Intensity factor", "Feels like", "About TSS per hour"],
            rows: [
              ["0.60", "Easy, zone 2", "36"],
              ["0.75", "Steady endurance", "56"],
              ["0.85", "Tempo", "72"],
              ["1.00", "Threshold", "100"],
            ],
          },
        },
        {
          type: "paragraph",
          text: "Without power, tools estimate load from heart rate (often called hrTSS) or from running pace against threshold pace (rTSS). These are useful, but they are not interchangeable with power-based TSS. Heart rate lags behind short efforts and rises with heat, so a hard interval session can score lower on heart rate than on power.",
        },
      ],
    },
    {
      id: "fitness-and-fatigue",
      heading: "From load to fitness, fatigue, and form",
      blocks: [
        {
          type: "paragraph",
          text: "Daily load is the input for the fitness and fatigue model. Fitness (CTL) is a rolling average of load over about 42 days. Fatigue (ATL) is a rolling average over about 7 days. Form (TSB) is fitness minus fatigue. Read more in [how to read fitness, fatigue, and form](/blog/how-to-read-fitness-fatigue-and-form).",
        },
        {
          type: "list",
          items: [
            "A week of 400 load is about 57 per day on average.",
            "If that continues for six weeks, fitness settles near 57.",
            "Raise weekly load gradually; a sudden jump shows up as a steep ramp rate.",
          ],
        },
      ],
    },
    {
      id: "using-it",
      heading: "How to use load without overthinking it",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "Pick one method per sport and stick with it, so the numbers stay comparable.",
            "Keep your threshold (FTP, threshold heart rate, or threshold pace) up to date. An old threshold makes every score wrong.",
            "Look at weekly totals and trends, not single sessions.",
            "Check load next to sleep and HRV. The same load feels different after a short night.",
          ],
        },
        {
          type: "paragraph",
          text: "zone2.fyi reads load from intervals.icu and shows it on the [fitness, fatigue, and form chart](/features/fitness-fatigue-form) with ramp rate and time in zones.",
        },
      ],
    },
  ],
  faqs: [
    {
      question: "What is a good TSS for a workout?",
      answer:
        "There is no single good number. An easy hour might score 30 to 50, a hard interval session 70 to 100, and a long ride or run can score well over 150. What matters is how the week adds up and whether you recover.",
    },
    {
      question: "Is TSS the same as intervals.icu load?",
      answer:
        "They use the same idea and scale. intervals.icu calls it load and can calculate it from power, heart rate, or pace.",
    },
    {
      question: "Why is my heart-rate load lower than my power load?",
      answer:
        "Heart rate takes time to rise during short efforts, so it can underestimate hard intervals. Heat and fatigue can push it the other way on easy days.",
    },
  ],
  relatedArticles: [
    "how-to-read-fitness-fatigue-and-form",
    "80-20-training-easy-hard",
    "how-to-taper-before-a-race",
  ],
  relatedComparisons: ["trainingpeaks", "intervals-icu"],
};
