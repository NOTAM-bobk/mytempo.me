import type { Article } from "@/lib/content/types";

export const zone2PaceVsHeartRateArticle: Article = {
  slug: "zone-2-running-pace-vs-heart-rate",
  title: "Zone 2 running: pace vs heart rate",
  description:
    "Should easy runs follow pace or heart rate? Learn when each signal helps and how to use both for true zone 2 running.",
  excerpt:
    "Heart rate tells you what your body is doing. Pace tells you what you are producing. Good easy runs use both, with one as the guardrail.",
  category: "Training",
  publishedAt: "2026-12-14",
  updatedAt: "2026-12-22",
  readingMinutes: 5,
  keyTakeaways: [
    "Heart rate is a response; pace is an output. They rarely tell the same story every day.",
    "Use heart rate as a guardrail in heat, fatigue, and easy base runs.",
    "Use pace as a guide on cool, flat days and for race-specific sessions.",
  ],
  sections: [
    {
      id: "the-short-answer",
      heading: "The short answer",
      blocks: [
        {
          type: "paragraph",
          text: "For most easy runs, start with an easy pace that passes the talk test, then watch your heart rate as a guardrail. If heart rate climbs above your zone 2 range while your breathing gets harder, slow down. On hot, humid, or hilly days, trust heart rate and effort more than pace. On cool, flat days when you feel good, pace can lead.",
        },
        {
          type: "paragraph",
          text: "The mistake is treating either number as fixed. Your watch does not know how much sleep you got, how hot it is, or how much caffeine is in your blood. Both signals are useful, but neither is the whole truth.",
        },
      ],
    },
    {
      id: "what-each-signal-tells-you",
      heading: "What each signal tells you",
      blocks: [
        {
          type: "table",
          table: {
            caption: "Pace and heart rate compared on an easy run",
            headers: ["Signal", "What it measures", "Strength", "Weakness"],
            rows: [
              [
                "Heart rate",
                "How hard your heart is working to support the effort",
                "Reflects heat, stress, hydration, and fatigue",
                "Lags behind pace changes and varies day to day",
              ],
              [
                "Pace",
                "How fast you are moving over the ground",
                "Simple, stable on flat ground, and easy to repeat",
                "Does not show internal stress from heat, hills, or fatigue",
              ],
              [
                "Effort (RPE)",
                "How hard the session feels overall",
                "Works without a strap and catches everything",
                "Easy to talk yourself into going faster",
              ],
            ],
          },
        },
        {
          type: "paragraph",
          text: "Heart rate also responds slowly. At the start of a run, it takes two to five minutes to rise to the effort. During short intervals, it can trail behind the work. That lag matters less for steady zone 2 runs, where you hold the same effort for 40 minutes or more.",
        },
      ],
    },
    {
      id: "when-to-use-heart-rate",
      heading: "When to let heart rate lead",
      blocks: [
        {
          type: "list",
          items: [
            "**Hot or humid days.** Heart rate rises in heat even when pace stays easy. Slow down and keep the effort comfortable.",
            "**Recovery days.** After a hard workout or a bad night of sleep, heart rate can be higher at the same pace.",
            "**Aerobic base runs.** If the goal is easy volume, heart rate helps you stay below the point where stress builds.",
            "**Returning from a break.** Fitness fades faster than the memory of your old pace. Heart rate keeps you honest.",
            "**You wear a chest strap.** Wrist optical heart rate can lag or lock onto your step rate. A strap is more reliable.",
          ],
        },
        {
          type: "callout",
          title: "Guardrail rule",
          text: "Start easy for 10 minutes. If your heart rate is still above your zone 2 range and you cannot talk in full sentences, slow down until it settles. Do not sprint to make up the pace later.",
        },
      ],
    },
    {
      id: "when-to-use-pace",
      heading: "When to let pace lead",
      blocks: [
        {
          type: "paragraph",
          text: "Pace is useful when conditions are stable and the workout has a specific purpose. On a cool, flat morning, a familiar easy pace can be a better guide than a heart rate that wanders because you drank coffee or slept badly. Pace is also useful for strides, tempo work, and race-pace sessions where the goal is to practice a speed.",
        },
        {
          type: "paragraph",
          text: "Even then, use heart rate as a check. If your target pace sends heart rate into zone 3 or 4 during an easy run, the pace is too fast for that day. If a hard session feels harder than usual and heart rate is high, consider shortening it or turning it into an easy day.",
        },
      ],
    },
    {
      id: "practical-example",
      heading: "A practical way to run zone 2",
      blocks: [
        {
          type: "paragraph",
          text: "Here is a simple routine that works for most runners. Begin with 10 minutes very easy to warm up. Move into a pace where you can speak full sentences. Check your heart rate after it stabilizes. If it sits inside your zone 2 range, hold that rhythm. If it drifts above the range and your breathing changes, ease back by 15 to 30 seconds per kilometer and let it settle.",
        },
        {
          type: "list",
          ordered: true,
          items: [
            "Warm up for 10 minutes at a very easy effort.",
            "Settle into a conversational pace that passes the talk test.",
            "Watch heart rate after 10 to 15 minutes. Stay inside your zone 2 range.",
            "If heart rate drifts up, slow down or cut the run shorter. Do not chase pace.",
            "Finish feeling like you could run another 10 to 15 minutes.",
          ],
        },
        {
          type: "paragraph",
          text: "If your pace at the same heart rate gets faster over weeks, that is a good sign. If pace at the same heart rate gets slower for several days, check sleep, stress, and training load before you push harder. Our guide to [aerobic decoupling](/blog/what-is-aerobic-decoupling) explains how to measure that drift on a steady run.",
        },
      ],
    },
    {
      id: "build-a-zone-2-habit",
      heading: "Use data to keep the habit",
      blocks: [
        {
          type: "paragraph",
          text: "Connect intervals.icu or Garmin Connect to zone2.fyi to see time in zones, heart rate trends, and your fitness and fatigue charts beside each run. You can read [how to read fitness, fatigue, and form](/blog/how-to-read-fitness-fatigue-and-form) to make sense of the load numbers.",
        },
        {
          type: "paragraph",
          text: "For a deeper look at how easy and hard days fit together, read [the 80/20 rule of endurance training](/blog/80-20-training-easy-hard). This is general training information, not medical or coaching advice.",
        },
      ],
    },
  ],
  faqs: [
    {
      question: "Is it better to run zone 2 by pace or heart rate?",
      answer:
        "Use both. Pace gives you a starting target, and heart rate tells you how your body is responding on that day. For easy runs, heart rate is usually the better guardrail.",
    },
    {
      question: "Why is my heart rate high at an easy pace?",
      answer:
        "Heat, humidity, hills, dehydration, poor sleep, stress, caffeine, and recent hard training can all raise heart rate. Slow down and check whether it settles within 15 minutes.",
    },
    {
      question: "Can I run zone 2 without a heart rate monitor?",
      answer:
        "Yes. Use the talk test and a 3 or 4 out of 10 effort rating. A watch or chest strap adds data, but you can train zone 2 without one.",
    },
    {
      question: "Should I walk when my heart rate goes too high?",
      answer:
        "On a hot day or during a recovery week, a short walk break is fine. It can help keep the session easy and lets you finish with good form.",
    },
  ],
  relatedArticles: [
    "how-to-find-zone-2-heart-rate",
    "what-is-aerobic-decoupling",
    "80-20-training-easy-hard",
  ],
  relatedComparisons: ["intervals-icu", "garmin-connect"],
};
