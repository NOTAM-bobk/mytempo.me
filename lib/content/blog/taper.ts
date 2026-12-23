import type { Article } from "@/lib/content/types";

export const taperArticle: Article = {
  slug: "how-to-taper-before-a-race",
  title: "How to taper before a race: 5K, half marathon, marathon, and triathlon",
  description:
    "How long to taper, how much to cut volume, why to keep some intensity, and how form (TSB) should look on race day.",
  excerpt:
    "A taper cuts training volume before a race so fatigue fades while fitness stays. Keep some intensity, cut the volume, and trust the work you already did.",
  category: "Training",
  publishedAt: "2026-12-23",
  updatedAt: "2026-12-23",
  readingMinutes: 6,
  keyTakeaways: [
    "Research reviews suggest cutting volume by about 40 to 60 percent over roughly two weeks works well for many athletes.",
    "Keep some intensity and keep training frequency close to normal.",
    "Longer races usually need longer tapers.",
    "Form (TSB) usually rises toward positive by race day.",
  ],
  sections: [
    {
      id: "why-taper",
      heading: "Why tapering works",
      blocks: [
        {
          type: "paragraph",
          text: "Fitness builds slowly and fades slowly. Fatigue builds quickly and fades quickly. A taper uses that gap: by cutting training for a short time, fatigue drops faster than fitness, so you arrive at the start line fresher without losing what you built.",
        },
        {
          type: "paragraph",
          text: "In the fitness and fatigue model, this shows up as form (TSB) rising. Read [how to read fitness, fatigue, and form](/blog/how-to-read-fitness-fatigue-and-form) for the background.",
        },
      ],
    },
    {
      id: "how-long",
      heading: "How long to taper",
      blocks: [
        {
          type: "table",
          table: {
            caption: "Common taper lengths. Adjust for your experience and how tired you are.",
            headers: ["Race", "Typical taper", "Notes"],
            rows: [
              ["5K and 10K", "About 7 to 10 days", "Keep short, sharp efforts"],
              ["Half marathon", "About 10 to 14 days", "Last long run around 10 to 14 days out"],
              ["Marathon", "About 2 to 3 weeks", "Volume drops step by step"],
              ["Sprint and Olympic triathlon", "About 7 to 10 days", "Keep touch in all three sports"],
              ["Half and full Ironman", "About 2 to 3 weeks", "Protect sleep and fueling practice"],
            ],
          },
        },
      ],
    },
    {
      id: "what-to-change",
      heading: "What to cut and what to keep",
      blocks: [
        {
          type: "list",
          items: [
            "**Cut volume.** Reduce weekly time or distance step by step, often by about 40 to 60 percent by race week.",
            "**Keep intensity.** Short race-pace or faster efforts keep you sharp. Do fewer of them, not none.",
            "**Keep frequency.** Train on most of your usual days, just shorter. Sudden extra rest days can leave you flat.",
            "**Add nothing new.** No new shoes, foods, or hard sessions you have not done before.",
          ],
        },
        {
          type: "callout",
          title: "Taper nerves are normal",
          text: "Feeling sluggish or restless during a taper is common. One easy session with a few short strides usually helps more than an extra hard workout.",
        },
      ],
    },
    {
      id: "race-day-form",
      heading: "What form should look like on race day",
      blocks: [
        {
          type: "paragraph",
          text: "Many athletes aim for form to be slightly positive on race day, often somewhere around +5 to +20, though the right number depends on the person and the race. Fitness drops a little during a taper; that is expected and small.",
        },
        {
          type: "paragraph",
          text: "zone2.fyi race [training plans](/features/training-plans) include a taper to race day, and the [fitness chart](/features/fitness-fatigue-form) shows form rising as you rest.",
        },
      ],
    },
  ],
  faqs: [
    {
      question: "Will I lose fitness during a taper?",
      answer:
        "A little, on paper. Fitness (CTL) drops slightly, but fatigue drops much faster, so you race better. Real fitness lost in two weeks of reduced training is small.",
    },
    {
      question: "Should I run a long run the week of a marathon?",
      answer:
        "Usually not. Most plans place the last long run two to three weeks before the marathon, then shorten it.",
    },
    {
      question: "How positive should TSB be on race day?",
      answer:
        "Many athletes aim for slightly positive form, around +5 to +20. Too high can mean you rested too long; learn your own number over several races.",
    },
  ],
  relatedArticles: [
    "how-to-read-fitness-fatigue-and-form",
    "what-is-tss-training-load",
    "balanced-training-week-for-busy-athletes",
  ],
  relatedComparisons: ["trainingpeaks", "final-surge"],
};
