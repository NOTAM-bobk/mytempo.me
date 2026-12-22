import type { Article } from "@/lib/content/types";

export const balancedTrainingWeekArticle: Article = {
  slug: "balanced-training-week-for-busy-athletes",
  title: "How to plan a balanced training week around a busy job",
  description:
    "Build a repeatable training week around work and family: hard days, easy days, long sessions, strength, and rest.",
  excerpt:
    "A good week is not the one with the most sessions. It is the one you can repeat. Here is a simple template and how to adapt it.",
  category: "Training",
  publishedAt: "2026-12-17",
  updatedAt: "2026-12-22",
  readingMinutes: 6,
  keyTakeaways: [
    "Plan from your real calendar, not an ideal week you will never repeat.",
    "Keep two quality sessions and make the rest genuinely easy.",
    "Protect sleep and one full rest day; adjust volume before you drop the habit.",
  ],
  sections: [
    {
      id: "start-with-reality",
      heading: "Start with your real calendar",
      blocks: [
        {
          type: "paragraph",
          text: "Most training plans fail for a boring reason: they ignore work, family, and sleep. A week with five hard sessions looks great on paper and falls apart by Wednesday. A better approach is to start with the hours you truly have and build a repeatable week around them.",
        },
        {
          type: "paragraph",
          text: "Write down your fixed commitments first. Work meetings, school drop-off, travel, and family time go on the calendar before workouts. Then find two windows for quality sessions and a few smaller windows for easy movement. The goal is consistency over months, not a perfect week.",
        },
        {
          type: "callout",
          title: "The one-week test",
          text: "Could you repeat this week four times in a row with your normal job and sleep? If not, make it smaller before you start.",
        },
      ],
    },
    {
      id: "principles",
      heading: "Four rules that keep a week balanced",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "**Two quality sessions are usually enough.** A threshold or interval run, a hard ride, or a race-specific workout can carry the intensity for the week.",
            "**Keep easy days easy.** If every medium day becomes a race, you collect fatigue without the recovery that makes adaptation work.",
            "**Put hard days near each other when life allows.** Grouping quality work can leave the rest of the week calmer for family and work.",
            "**Protect sleep and one full rest day.** Training adapts when you recover. A rest day is part of the plan, not a failure.",
          ],
        },
        {
          type: "paragraph",
          text: "The 80/20 idea is a useful check: most of your weekly time should be easy, with a smaller share at moderate or hard effort. Our guide to [the 80/20 rule](/blog/80-20-training-easy-hard) explains how to measure it without counting every minute.",
        },
      ],
    },
    {
      id: "template",
      heading: "A repeatable seven-day template",
      blocks: [
        {
          type: "paragraph",
          text: "This template fits a typical five-day training week for a runner or cyclist who works full time. Move the days to match your life. If you train four days, drop the Friday easy session first and keep the rest.",
        },
        {
          type: "table",
          table: {
            caption: "Example balanced training week",
            headers: ["Day", "Session", "Why it sits here"],
            rows: [
              [
                "Monday",
                "Rest or 20-minute easy walk",
                "Recover from the weekend and start the work week calm",
              ],
              [
                "Tuesday",
                "Quality session: intervals or threshold",
                "Fresh legs after Monday and a full workday ahead",
              ],
              [
                "Wednesday",
                "Easy session 40 to 60 minutes and optional strength",
                "Build aerobic volume without adding stress",
              ],
              [
                "Thursday",
                "Second quality session or steady tempo",
                "A second touch of intensity while keeping Friday light",
              ],
              [
                "Friday",
                "Rest or very easy 30 minutes",
                "Arrive at the weekend with energy",
              ],
              [
                "Saturday",
                "Long easy session",
                "The main endurance day when work pressure is lower",
              ],
              [
                "Sunday",
                "Recovery session and 15 minutes of mobility",
                "A soft finish that sets up next week",
              ],
            ],
          },
        },
        {
          type: "paragraph",
          text: "If you ride and run, put the long ride on Saturday and the long run on Sunday only if you tolerate back-to-back days. Otherwise make Sunday a short easy run or rest. Strength work fits best after an easy session or on a separate day, not before your key intervals.",
        },
      ],
    },
    {
      id: "busy-weeks",
      heading: "What to do in a busy week",
      blocks: [
        {
          type: "paragraph",
          text: "Some weeks will go sideways. Travel, a sick child, or a deadline can take your training time. Have a minimum version of the week ready. That might be two 30-minute easy sessions and one short quality workout. Keeping the habit matters more than matching the original plan.",
        },
        {
          type: "list",
          items: [
            "**Shorten before skipping.** A 25-minute easy run still counts as showing up.",
            "**Drop volume first, not sleep.** Cutting a long session is better than cutting sleep for a week.",
            "**Do not stack missed sessions.** If you miss Tuesday, do not cram two hard days into Thursday.",
            "**Check your load trend.** A sudden drop in fitness is normal after a busy week. Trust that it comes back.",
          ],
        },
        {
          type: "paragraph",
          text: "After a busy week, check [fitness, fatigue, and form](/blog/how-to-read-fitness-fatigue-and-form). A lower fitness line is not a crisis. If fatigue has dropped and sleep is good, you can resume normal training with one easy day first.",
        },
      ],
    },
    {
      id: "plan-in-the-app",
      heading: "Put the week on a calendar",
      blocks: [
        {
          type: "paragraph",
          text: "A plan in your head becomes a negotiation every morning. Put sessions on a calendar so the week is already decided. In zone2.fyi, you can drag sessions to a new day when work changes, add notes, and keep races and repeats in one timeline. Connect intervals.icu or Garmin Connect during onboarding to see completed activities beside the plan.",
        },
        {
          type: "paragraph",
          text: "If you want help drafting a week, the optional AI plan builder in zone2.fyi can suggest sessions from your constraints. You review the plan before anything is added to your calendar. You can also compare planning features in our [TrainingPeaks comparison](/compare/trainingpeaks) and [Final Surge comparison](/compare/final-surge).",
        },
        {
          type: "paragraph",
          text: "This is general training information, not medical or coaching advice. Adjust the template to your health, experience, and schedule.",
        },
      ],
    },
  ],
  faqs: [
    {
      question: "How many hard sessions should I do each week?",
      answer:
        "Most recreational endurance athletes do well with one or two quality sessions per week. More advanced athletes may do more under guidance, but easy volume and recovery still matter.",
    },
    {
      question: "Is it okay to train five days a week with a full-time job?",
      answer:
        "Yes, if the sessions fit your real schedule and most of them are easy. Keep one full rest day and protect sleep.",
    },
    {
      question: "What if I only have three days to train?",
      answer:
        "Use one quality session, one long easy session, and one shorter easy session. Consistency across months matters more than the number of days in one week.",
    },
    {
      question: "Should I do strength training on hard days?",
      answer:
        "Strength work can fit after an easy session or on a separate day. Avoid heavy leg work the day before a key interval session unless you know you recover well.",
    },
  ],
  relatedArticles: [
    "80-20-training-easy-hard",
    "how-to-read-fitness-fatigue-and-form",
    "how-to-find-zone-2-heart-rate",
  ],
  relatedComparisons: ["trainingpeaks", "final-surge", "strava"],
};
