import type { Article } from "@/lib/content/types";

export const aerobicDecouplingArticle: Article = {
  slug: "what-is-aerobic-decoupling",
  title: "What is aerobic decoupling and when should you use it?",
  description:
    "What aerobic decoupling (Pa:HR drift) means, how to measure it on a steady session, and when the number matters.",
  excerpt:
    "Aerobic decoupling compares your pace or power with heart rate over a long steady session. It can show how well your aerobic engine holds up.",
  category: "Data",
  publishedAt: "2026-12-18",
  updatedAt: "2026-12-22",
  readingMinutes: 5,
  keyTakeaways: [
    "Aerobic decoupling tracks how much heart rate drifts for the same pace or power.",
    "Test it on a steady 60 to 90 minute effort with similar terrain and conditions.",
    "Treat one high number as a clue, not a verdict. Heat and fatigue can skew it.",
  ],
  sections: [
    {
      id: "definition",
      heading: "What aerobic decoupling means",
      blocks: [
        {
          type: "paragraph",
          text: "Aerobic decoupling, sometimes called Pa:HR drift, compares the second half of a steady session with the first half. For the same pace or power, does your heart rate stay steady, or does it climb? If heart rate rises while output stays the same, your aerobic system is working harder to hold the effort. That gap is decoupling.",
        },
        {
          type: "paragraph",
          text: "Coaches use it as a simple field check of aerobic durability. A well-paced, steady session at a comfortable effort should show a small gap. A large gap suggests the effort was above your aerobic range, or that heat, dehydration, hills, or fatigue made the session harder than planned.",
        },
        {
          type: "callout",
          title: "A simple way to think about it",
          text: "Output stays the same, heart rate climbs. The size of that climb is the decoupling number.",
        },
      ],
    },
    {
      id: "how-to-measure",
      heading: "How to measure it",
      blocks: [
        {
          type: "paragraph",
          text: "You need a steady session long enough for heart rate to settle, usually 60 to 90 minutes. Warm up for the first 15 to 20 minutes and leave that part out. Split the remaining work into two halves. Compare the ratio of pace or power to heart rate in each half.",
        },
        {
          type: "list",
          ordered: true,
          items: [
            "Pick a flat or steady route, or use a trainer with a fixed power target.",
            "Warm up for 15 to 20 minutes, then start the timer.",
            "Hold a constant easy effort for at least 60 minutes.",
            "Compare average pace or power and average heart rate in the first and second halves.",
            "Calculate the percentage change in the output-to-heart-rate ratio.",
          ],
        },
        {
          type: "paragraph",
          text: "The math is simple. Divide pace or power by heart rate for each half. Subtract the first-half ratio from the second-half ratio, divide by the first-half ratio, and multiply by 100. A positive number means heart rate drifted up for the same output. Some tools reverse the ratio; what matters is the size of the change.",
        },
        {
          type: "table",
          table: {
            headers: ["Decoupling", "Common reading", "What to check"],
            rows: [
              [
                "Under 5 percent",
                "Good aerobic stability",
                "Effort and conditions were steady",
              ],
              [
                "5 to 10 percent",
                "Some drift",
                "Heat, fueling, hills, or pace slightly too hard",
              ],
              [
                "Over 10 percent",
                "Large drift",
                "Too hard, dehydrated, tired, or not recovered",
              ],
            ],
          },
        },
      ],
    },
    {
      id: "why-it-happens",
      heading: "Why heart rate drifts",
      blocks: [
        {
          type: "list",
          items: [
            "**Heat and humidity.** Blood goes to the skin to cool you, so the heart works faster for the same pace.",
            "**Dehydration.** Lower blood volume means a higher heart rate at the same output.",
            "**Going too hard.** If the session drifts above your aerobic range, heart rate climbs as fatigue builds.",
            "**Hills and wind.** Pace can stay constant while power changes, or the reverse. Use power on a bike for a cleaner test.",
            "**Low fuel or fatigue.** A long session with no fuel, or a test after a hard week, can raise heart rate.",
            "**Illness or recovery.** Caffeine, poor sleep, or a coming cold can all change the number.",
          ],
        },
        {
          type: "paragraph",
          text: "This is why decoupling is a clue, not a diagnosis. A single high number does not mean your fitness is poor. It means something in the session or the day changed. Repeat the test on a similar route, in similar weather, with similar sleep and fuel before you draw a trend.",
        },
      ],
    },
    {
      id: "how-to-use-it",
      heading: "How to use the number in training",
      blocks: [
        {
          type: "paragraph",
          text: "Run or ride a steady test every four to six weeks during a base block. Keep the route, duration, and effort similar. If decoupling gets smaller over time, your aerobic base is improving. If it gets larger while training load is rising, check whether easy days are truly easy and whether you are recovering.",
        },
        {
          type: "paragraph",
          text: "Decoupling can also tell you what to fix. High heart rate drift with stable pace and good fueling points toward heat or fatigue. Low drift but high perceived effort points toward sleep or cumulative load. Use your [zone 2 heart rate guide](/blog/how-to-find-zone-2-heart-rate) to make sure the test sits in the right range.",
        },
        {
          type: "paragraph",
          text: "In zone2.fyi, open an activity to see charts, splits, and zones beside the session. For the bigger picture, connect intervals.icu or Garmin Connect and check [fitness, fatigue, and form](/blog/how-to-read-fitness-fatigue-and-form) across the block.",
        },
      ],
    },
    {
      id: "limitations",
      heading: "Limitations to keep in mind",
      blocks: [
        {
          type: "paragraph",
          text: "Decoupling is not as precise as a lab test and it is easy to test badly. Wrist heart rate can be noisy, hills make pace comparisons uneven, and a windy day can change power output. On a bike, use a power meter and a steady trainer session for the cleanest number. On foot, pick a flat loop and avoid stoplights.",
        },
        {
          type: "paragraph",
          text: "It is also not a reason to train hard every day. The test itself is a steady aerobic session. Most of your training should still feel repeatable and calm. This is general training information, not medical advice.",
        },
      ],
    },
  ],
  faqs: [
    {
      question: "What is a good aerobic decoupling percentage?",
      answer:
        "Many coaches treat under 5 percent as good aerobic stability on a steady session. Values between 5 and 10 percent can be normal in heat or on a less controlled route.",
    },
    {
      question: "What is the difference between aerobic decoupling and cardiac drift?",
      answer:
        "Cardiac drift is the general rise in heart rate during a long session. Aerobic decoupling measures how much that drift changes the relationship between heart rate and pace or power.",
    },
    {
      question: "How long should a decoupling test be?",
      answer:
        "Use at least 60 minutes of steady work after the warm-up. A 90-minute session gives a clearer signal if you tolerate the duration.",
    },
    {
      question: "Can I measure decoupling without a power meter?",
      answer:
        "Yes. On a flat run or ride, use pace and heart rate. On a bike, power gives a cleaner comparison, especially on hills or in wind.",
    },
  ],
  relatedArticles: [
    "zone-2-running-pace-vs-heart-rate",
    "how-to-find-zone-2-heart-rate",
    "how-to-read-fitness-fatigue-and-form",
  ],
  relatedComparisons: ["intervals-icu", "garmin-connect", "trainingpeaks"],
};
