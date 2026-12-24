import type { Article } from "@/lib/content/types";

export const zone2CyclingArticle: Article = {
  slug: "zone-2-cycling-power-heart-rate",
  title: "Zone 2 cycling: how to ride it with power and heart rate",
  description:
    "Find zone 2 on the bike with power (about 56 to 75 percent of FTP) and heart rate, avoid common mistakes, and plan zone 2 rides indoors and out.",
  excerpt:
    "Zone 2 on the bike is the steady endurance effort you could hold for hours while talking in full sentences. Power makes it precise; heart rate keeps it honest.",
  category: "Training",
  publishedAt: "2026-12-23",
  updatedAt: "2026-12-23",
  readingMinutes: 6,
  keyTakeaways: [
    "In Coggan's power levels, zone 2 (endurance) is about 56 to 75 percent of FTP.",
    "Power responds instantly; heart rate lags and drifts, so use both.",
    "Most riders drift too hard on climbs and too easy on descents.",
    "Indoor zone 2 is easier to control but heat raises heart rate.",
  ],
  sections: [
    {
      id: "what-it-is",
      heading: "What zone 2 means on the bike",
      blocks: [
        {
          type: "paragraph",
          text: "Zone 2 is steady endurance riding. Breathing is relaxed, you can talk in full sentences, and you could keep going for hours if fueled. It builds the aerobic base that supports every harder effort. In a three-zone model it sits below the first threshold, the point where breathing first starts to deepen.",
        },
      ],
    },
    {
      id: "power",
      heading: "Zone 2 with power",
      blocks: [
        {
          type: "paragraph",
          text: "With a power meter or smart trainer, zones are set from functional threshold power (FTP). In the widely used Coggan levels, zone 2 is about 56 to 75 percent of FTP.",
        },
        {
          type: "table",
          table: {
            caption: "Zone 2 power for a few FTP values (56 to 75 percent of FTP)",
            headers: ["FTP", "Zone 2 range"],
            rows: [
              ["200 W", "112 to 150 W"],
              ["250 W", "140 to 188 W"],
              ["300 W", "168 to 225 W"],
            ],
          },
        },
        {
          type: "paragraph",
          text: "The low end feels almost too easy; the top end starts to feel like work late in a long ride. Many riders aim for the middle of the range for long rides.",
        },
      ],
    },
    {
      id: "heart-rate",
      heading: "Zone 2 with heart rate",
      blocks: [
        {
          type: "paragraph",
          text: "Heart rate takes a minute or two to respond and drifts upward over long rides, especially in heat. Use it as a check: if power stays in zone 2 but heart rate keeps rising, the ride may be costing more than planned. That rise is [aerobic decoupling](/blog/what-is-aerobic-decoupling).",
        },
        {
          type: "paragraph",
          text: "Cycling heart rate usually runs lower than running heart rate for the same effort, so set separate bike zones. The [zone 2 heart rate guide](/blog/how-to-find-zone-2-heart-rate) covers the talk test and field tests.",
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
            "**Spiking on climbs.** Shift down early and accept a slower speed to stay in range.",
            "**Coasting too much.** Long descents and stops lower the average; time in zone matters more than average power.",
            "**Riding with faster friends.** Group rides often turn into tempo.",
            "**Ignoring heat indoors.** Use a fan; a hot room raises heart rate for the same power.",
          ],
        },
      ],
    },
    {
      id: "plan-it",
      heading: "How to fit zone 2 into the week",
      blocks: [
        {
          type: "paragraph",
          text: "Most of your riding time can be zone 2, with one or two harder sessions a week. The [80/20 guide](/blog/80-20-training-easy-hard) explains the balance. In zone2.fyi, the workout builder can export a zone 2 session as a .zwo file for Zwift or intervals.icu, and [activity pages](/features/activity-analysis) show time in zones after the ride. See [zone2.fyi for cyclists](/for/cyclists).",
        },
      ],
    },
  ],
  faqs: [
    {
      question: "What percentage of FTP is zone 2?",
      answer: "In Coggan's power levels, zone 2 (endurance) is about 56 to 75 percent of FTP.",
    },
    {
      question: "How long should a zone 2 ride be?",
      answer:
        "Anything from 45 minutes up works. Longer rides of 90 minutes or more give a bigger aerobic stimulus if you can recover from them.",
    },
    {
      question: "Should I use power or heart rate for zone 2 rides?",
      answer:
        "Use power to set the effort and heart rate to check how your body responds. Without a power meter, heart rate and the talk test work well.",
    },
  ],
  relatedArticles: [
    "how-to-find-zone-2-heart-rate",
    "what-is-aerobic-decoupling",
    "80-20-training-easy-hard",
  ],
  relatedComparisons: ["intervals-icu", "trainingpeaks"],
};
