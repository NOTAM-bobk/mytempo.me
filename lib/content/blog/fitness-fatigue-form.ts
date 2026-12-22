import type { Article } from "@/lib/content/types";

export const fitnessFatigueFormArticle: Article = {
  slug: "how-to-read-fitness-fatigue-and-form",
  title: "How to read fitness, fatigue, and form (CTL, ATL, and TSB)",
  description:
    "A plain-English guide to CTL, ATL, and TSB: what fitness, fatigue, and form mean and how to use them without overreacting.",
  excerpt:
    "Fitness, fatigue, and form are three views of the same training load. Here is how to read them and what to do when the numbers move.",
  category: "Data",
  publishedAt: "2026-12-15",
  updatedAt: "2026-12-22",
  readingMinutes: 6,
  keyTakeaways: [
    "CTL is a rolling estimate of fitness, not a score of your worth as an athlete.",
    "ATL reacts faster than CTL, so form (TSB) shows how fresh or loaded you are.",
    "Use load numbers with sleep, HRV, mood, and how sessions actually feel.",
  ],
  sections: [
    {
      id: "what-is-the-pmc",
      heading: "What the performance management chart shows",
      blocks: [
        {
          type: "paragraph",
          text: "The performance management chart turns each workout into a training load value and smooths those values over time. Most endurance platforms, including zone2.fyi, intervals.icu, and TrainingPeaks, use the same family of metrics: chronic training load (CTL), acute training load (ATL), and training stress balance (TSB).",
        },
        {
          type: "paragraph",
          text: "The chart is not a test result. It is a rolling estimate built from your recent training. That makes it useful for spotting trends, but it also means one strange workout or one missed day does not matter much. Look at the direction over weeks, not the number on one morning.",
        },
        {
          type: "table",
          table: {
            caption: "Fitness, fatigue, and form at a glance",
            headers: ["Metric", "Common name", "What it reflects", "Typical window"],
            rows: [
              [
                "CTL",
                "Fitness",
                "Long-term training load you have absorbed",
                "About 42 days",
              ],
              [
                "ATL",
                "Fatigue",
                "Short-term training load and recent stress",
                "About 7 days",
              ],
              [
                "TSB",
                "Form",
                "Fitness minus fatigue, or how fresh you are",
                "CTL minus ATL",
              ],
              [
                "Ramp rate",
                "Load change",
                "How fast fitness is rising week to week",
                "7-day change in CTL",
              ],
            ],
          },
        },
      ],
    },
    {
      id: "fitness",
      heading: "Fitness (CTL): the slow number",
      blocks: [
        {
          type: "paragraph",
          text: "CTL rises when you train consistently and falls when you rest or train less. Think of it as a long memory of your training load. A rising line usually means you are adding stress at a rate your body can absorb. A flat line can mean maintenance. A falling line can mean a rest block, a busy week, or lost fitness.",
        },
        {
          type: "paragraph",
          text: "Do not chase a higher CTL for its own sake. Two athletes with the same fitness number can be in very different places. One may be sleeping well and hitting sessions with energy. The other may be carrying a nagging ache and poor sleep. The number cannot tell those stories apart.",
        },
      ],
    },
    {
      id: "fatigue",
      heading: "Fatigue (ATL): the fast number",
      blocks: [
        {
          type: "paragraph",
          text: "ATL responds quickly to hard days and short rest blocks. A big weekend or a block of intervals pushes it up, sometimes faster than CTL. That is normal. Fatigue is not a problem by itself; it is the stress that tells your body to adapt. The problem is when fatigue stays high for too long while sleep and recovery keep sliding.",
        },
        {
          type: "list",
          items: [
            "**A short rise after a hard block is expected.** It should come down with a few easy days.",
            "**Watch the gap.** A growing gap between high fatigue and low fitness can signal too much stress without enough consistency.",
            "**Check behavior.** If you are skipping sessions, sleeping badly, or dreading training, trust that more than a chart.",
          ],
        },
      ],
    },
    {
      id: "form",
      heading: "Form (TSB): how fresh you are",
      blocks: [
        {
          type: "paragraph",
          text: "Form is CTL minus ATL. When fatigue is higher than fitness, form is negative. That is normal during a build block. When fitness is higher than fatigue, form is positive, which often means you are fresh. Many athletes use rough ranges, with the usual reminder that individual differences matter.",
        },
        {
          type: "table",
          table: {
            headers: ["Form (TSB)", "Common feel", "When it is useful"],
            rows: [
              [
                "About +5 to +25",
                "Fresh and race ready",
                "Race week or a key session after a taper",
              ],
              [
                "About -10 to +5",
                "Normal training",
                "Regular build weeks with a mix of easy and hard days",
              ],
              [
                "About -10 to -30",
                "Loaded and fatigued",
                "Deep build blocks, for short periods",
              ],
              [
                "Below -30",
                "Very tired",
                "A warning sign for many athletes to add easy days",
              ],
            ],
          },
        },
        {
          type: "callout",
          title: "Your body has a vote",
          text: "A positive form score does not mean you should race if you are sick or injured. A negative form score does not mean a normal build week is failing. Use the chart to ask better questions, not to replace how you feel.",
        },
      ],
    },
    {
      id: "ramp-rate",
      heading: "Ramp rate: how fast is too fast?",
      blocks: [
        {
          type: "paragraph",
          text: "Ramp rate measures how quickly CTL changes, usually over seven days. A slow rise gives your body time to adapt. A fast jump may work for a short block, but it raises the chance that sleep, mood, or an old niggle starts to complain. A common cautious guideline is to keep weekly CTL increases around three to eight points, with more caution for athletes who are new to structured training.",
        },
        {
          type: "paragraph",
          text: "Context changes the answer. A young athlete with a large aerobic base may handle a bigger block than someone returning from illness or a busy work month. If your ramp rate jumps, do not panic. Check your sleep, resting heart rate, and the next few sessions, and give yourself permission to reduce a workout if needed.",
        },
      ],
    },
    {
      id: "use-it-well",
      heading: "How to use the numbers without obsessing",
      blocks: [
        {
          type: "paragraph",
          text: "Open the fitness page once or twice a week, not every hour. Ask three questions. Is my fitness trending in the direction I planned? Is my fatigue coming down after hard blocks? Is my form in a range that matches this part of the season? Then check how you feel and adjust the week.",
        },
        {
          type: "paragraph",
          text: "In zone2.fyi, the fitness page shows CTL, ATL, TSB, ramp rate, volume, and personal records together. Garmin recovery data such as sleep, HRV, and resting heart rate sits in the same dashboard, so you can read training load next to recovery. If you are planning your week, pair this guide with [how to plan a balanced training week](/blog/balanced-training-week-for-busy-athletes).",
        },
        {
          type: "paragraph",
          text: "This article is general training information, not medical advice. Load metrics are estimates. If you feel persistently unwell, see a qualified professional.",
        },
      ],
    },
  ],
  faqs: [
    {
      question: "What is a good CTL number?",
      answer:
        "There is no universal good number. CTL depends on your history, sport, and training volume. A steady upward trend that you tolerate well matters more than a specific target.",
    },
    {
      question: "What does negative TSB mean?",
      answer:
        "A negative form score means recent fatigue is higher than long-term fitness. That is normal during a build block. A deeply negative score over several days can signal that it is time to ease off.",
    },
    {
      question: "How often should I check fitness, fatigue, and form?",
      answer:
        "A quick weekly look is enough for most athletes. Check more often during a taper or a hard block if it helps you make a decision, but avoid staring at daily changes.",
    },
    {
      question: "Does zone2.fyi use TSS?",
      answer:
        "zone2.fyi shows fitness, fatigue, and form using training load from intervals.icu or Garmin. The load calculation depends on the connected source, so compare trends within one source rather than across platforms.",
    },
  ],
  relatedArticles: [
    "what-is-aerobic-decoupling",
    "balanced-training-week-for-busy-athletes",
    "80-20-training-easy-hard",
  ],
  relatedComparisons: ["trainingpeaks", "intervals-icu"],
};
