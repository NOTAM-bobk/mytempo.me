import type { GlossaryTerm } from "@/lib/content/types";

export const GLOSSARY_UPDATED = "2026-12-23";

/** Plain-English definitions of endurance training terms, A to Z. */
export const GLOSSARY: readonly GlossaryTerm[] = [
  {
    id: "aerobic-decoupling",
    term: "Aerobic decoupling",
    aka: "Pa:HR, Pw:HR drift",
    definition:
      "How much heart rate drifts up for the same pace or power over a steady session, comparing the second half with the first. Under about 5 percent usually means good aerobic stability.",
    link: { href: "/blog/what-is-aerobic-decoupling", label: "Aerobic decoupling guide" },
  },
  {
    id: "atl",
    term: "ATL (fatigue)",
    aka: "Acute Training Load",
    definition:
      "A rolling average of training load over about the last 7 days. It rises fast after hard days and falls fast with rest.",
    link: { href: "/blog/how-to-read-fitness-fatigue-and-form", label: "Fitness, fatigue, and form guide" },
  },
  {
    id: "body-battery",
    term: "Body battery",
    definition:
      "A Garmin score from 0 to 100 that estimates your energy reserves from heart rate variability, stress, sleep, and activity.",
    link: { href: "/features/recovery-tracking", label: "Recovery tracking" },
  },
  {
    id: "cadence",
    term: "Cadence",
    definition:
      "Steps per minute when running, or pedal revolutions per minute when cycling.",
  },
  {
    id: "ctl",
    term: "CTL (fitness)",
    aka: "Chronic Training Load",
    definition:
      "A rolling average of training load over about 42 days. It rises slowly with consistent training and is the usual stand-in for fitness.",
    link: { href: "/features/fitness-fatigue-form", label: "Fitness chart in zone2.fyi" },
  },
  {
    id: "ftp",
    term: "FTP",
    aka: "Functional Threshold Power",
    definition:
      "The highest power a cyclist can hold for about an hour, in watts. Power zones and TSS are set from it.",
    link: { href: "/blog/zone-2-cycling-power-heart-rate", label: "Zone 2 cycling guide" },
  },
  {
    id: "hrv",
    term: "HRV",
    aka: "Heart Rate Variability",
    definition:
      "The variation in time between heartbeats, usually measured overnight in milliseconds. Compared with your own baseline, a lower value often signals stress or fatigue.",
    link: { href: "/blog/hrv-resting-heart-rate-recovery", label: "HRV and recovery guide" },
  },
  {
    id: "intensity-factor",
    term: "Intensity factor (IF)",
    definition:
      "Normalized power divided by FTP. An IF of 1.0 means the session was ridden at threshold; easy rides are often around 0.6 to 0.7.",
  },
  {
    id: "lthr",
    term: "LTHR",
    aka: "Lactate Threshold Heart Rate",
    definition:
      "Your heart rate at lactate threshold, roughly the hardest effort you can hold for about an hour. Many heart-rate zone systems are set from it.",
  },
  {
    id: "normalized-power",
    term: "Normalized power (NP)",
    definition:
      "An adjusted average power that weights hard surges more heavily, giving a better estimate of the real cost of a variable ride than plain average power.",
  },
  {
    id: "ramp-rate",
    term: "Ramp rate",
    definition:
      "How fast fitness (CTL) is rising, usually per week. A steep ramp rate means training load is climbing quickly and recovery needs extra care.",
  },
  {
    id: "resting-heart-rate",
    term: "Resting heart rate",
    definition:
      "Your lowest steady heart rate, usually measured overnight. A rise of several beats above normal can point to fatigue, illness, or poor sleep.",
    link: { href: "/blog/hrv-resting-heart-rate-recovery", label: "HRV and recovery guide" },
  },
  {
    id: "taper",
    term: "Taper",
    definition:
      "A planned cut in training volume before a race, often over one to three weeks, so fatigue drops while fitness stays.",
    link: { href: "/blog/how-to-taper-before-a-race", label: "How to taper" },
  },
  {
    id: "training-load",
    term: "Training load",
    aka: "Load",
    definition:
      "One number for the stress of a session, combining duration and intensity. Daily load feeds fitness, fatigue, and form.",
    link: { href: "/blog/what-is-tss-training-load", label: "Training load guide" },
  },
  {
    id: "tsb",
    term: "TSB (form)",
    aka: "Training Stress Balance",
    definition:
      "Fitness minus fatigue (CTL minus ATL). Positive form means you are fresh; negative form means you are carrying fatigue from recent training.",
    link: { href: "/blog/how-to-read-fitness-fatigue-and-form", label: "Fitness, fatigue, and form guide" },
  },
  {
    id: "tss",
    term: "TSS",
    aka: "Training Stress Score",
    definition:
      "A training load score developed by Dr. Andrew Coggan. One hour at threshold scores about 100. TSS is a trademark of TrainingPeaks.",
    link: { href: "/blog/what-is-tss-training-load", label: "What is TSS?" },
  },
  {
    id: "vo2max",
    term: "VO2max",
    definition:
      "The most oxygen your body can use during hard exercise, in millilitres per kilogram per minute. Watches estimate it from heart rate and pace or power.",
  },
  {
    id: "zone-2",
    term: "Zone 2",
    definition:
      "Steady, conversational endurance effort below the first threshold. On the bike it is about 56 to 75 percent of FTP in Coggan's power levels.",
    link: { href: "/blog/how-to-find-zone-2-heart-rate", label: "Find your zone 2 heart rate" },
  },
];
