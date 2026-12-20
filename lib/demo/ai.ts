import type { AiTrainingPlan } from "@/lib/ai/plan";
import {
  applyRuleToResult,
  type AutomationActivity,
  type AutomationResult,
  type AutomationRule,
  type AutomationRuleDraft,
} from "@/lib/automation";
import {
  addDays,
  diffDays,
  isValidDateKey,
  startOfWeekKey,
  type DateKey,
} from "@/lib/date-keys";
import {
  buildTrainingPlan,
  defaultPlanForm,
  getPlanTemplate,
  parseTargetTimeInput,
  type PlanFormValues,
  type PlanLevel,
  type PlanTemplateId,
} from "@/lib/plan-templates";
import { SPORT_GROUPS, getSportGroup, type SportGroupId } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  formatPace,
  type UnitSystem,
} from "@/lib/units";

type ChatMessage = { role: "user" | "assistant"; content: string };

const SPORT_PLURALS: Record<SportGroupId, [string, string]> = {
  run: ["run", "runs"],
  ride: ["ride", "rides"],
  swim: ["swim", "swims"],
  strength: ["strength session", "strength sessions"],
  walk: ["walk", "walks"],
  other: ["session", "sessions"],
};

function timeOfDayLabel(startedAt: string | null | undefined): string {
  const match = /T(\d{2}):/.exec(startedAt ?? "");
  if (!match) return "Daily";
  const hour = Number(match[1]);
  if (hour < 11) return "Morning";
  if (hour < 14) return "Midday";
  if (hour < 18) return "Afternoon";
  return "Evening";
}

/** Canned chat reply for the demo session. No network or AI key is used. */
export function buildDemoChatReply(messages: ChatMessage[]): {
  reply: string;
  actions: never[];
} {
  const last =
    [...messages].reverse().find((message) => message.role === "user")
      ?.content ?? "";
  const text = last.toLowerCase();

  if (/\b(workout|plan|schedule|create|build|add)\b/.test(text)) {
    return {
      reply:
        "Demo mode cannot create workouts or change your calendar. Connect your account and Garmin MCP to plan real sessions. In the sample week, you have a 6 km easy run, an intervals session, and a long ride planned.",
      actions: [],
    };
  }
  if (/\b(load|week|training|form|fitness|session|run)\b/.test(text)) {
    return {
      reply:
        "Sample training snapshot: last week had 5 sessions (3 runs, 1 ride, 1 strength), about 42 km of running, and a training load near 312. Fitness is steady and form is neutral. Open Fitness & wellness for the full charts.",
      actions: [],
    };
  }
  if (/\b(shoe|mileage|alert)\b/.test(text)) {
    return {
      reply:
        "Shoes live in Tools → Shoes. Add a shoe, set an alert mileage, and choose which runs count. In demo mode you can test the tracker with sample runs, but changes stay in this browser.",
      actions: [],
    };
  }
  return {
    reply:
      "This is the mytempo.me demo. You are looking at sample athlete Alex Morgan. Everything is read-only, and changes you make to shoes or automation rules stay in this browser. Connect your own account to use real training data.",
    actions: [],
  };
}

function buildPeriodRecap(
  trigger: Extract<AutomationRule["trigger"], { type: "repeat" }>,
  activities: readonly AutomationActivity[],
  units: UnitSystem,
): string {
  const periodLabel = trigger.frequency === "monthly" ? "Last month" : "Last week";
  if (activities.length === 0) return `${periodLabel}: no matching activities.`;

  const sessions = activities.length;
  const totalMeters = activities.reduce(
    (sum, activity) => sum + (activity.distanceMeters ?? 0),
    0,
  );
  const totalLoad = activities.reduce(
    (sum, activity) => sum + (activity.trainingLoad ?? 0),
    0,
  );
  const counts = new Map<SportGroupId, number>();
  for (const activity of activities) {
    const group = getSportGroup(activity.type);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  const sportSummary = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([group, count]) => {
      const [one, many] = SPORT_PLURALS[group];
      return `${count} ${count === 1 ? one : many}`;
    })
    .join(", ");

  const highlight = [...activities].sort(
    (a, b) =>
      (b.distanceMeters ?? 0) - (a.distanceMeters ?? 0) ||
      (b.trainingLoad ?? 0) - (a.trainingLoad ?? 0),
  )[0];
  const highlightDistance =
    highlight?.distanceMeters && highlight.distanceMeters > 0
      ? `${formatDistanceShort(highlight.distanceMeters, units)} `
      : "";

  const parts = [
    `${sessions} ${sessions === 1 ? "session" : "sessions"}`,
    totalMeters > 0 ? `${formatDistanceShort(totalMeters, units)} total` : null,
    sportSummary || null,
    totalLoad > 0 ? `load ${Math.round(totalLoad)}` : null,
  ].filter(Boolean);

  const highlightText = highlight
    ? ` Highlight: ${highlight.name}${highlightDistance ? ` (${highlightDistance.trim()})` : ""}.`
    : "";
  return `${periodLabel}: ${parts.join(", ")}.${highlightText}`;
}

export type DemoAutomationInput = {
  activity?: AutomationActivity;
  activities?: AutomationActivity[];
  periodStart?: string;
  periodEnd?: string;
};

/**
 * Deterministic stand-in for the AI automation preview so the demo shows
 * exactly what a rule would produce. Activity rules get one activity; repeat
 * rules get a recap of the activities in the tested period.
 */
export function buildDemoAutomationResult(
  rule: AutomationRule | AutomationRuleDraft,
  input: DemoAutomationInput,
  units: UnitSystem,
): AutomationResult {
  if (rule.trigger.type === "repeat") {
    const recap = buildPeriodRecap(
      rule.trigger,
      input.activities ?? [],
      units,
    );
    return applyRuleToResult(rule, {
      name: null,
      description: null,
      tag: null,
      recap,
      demo: true,
    });
  }

  const activity = input.activity;
  if (!activity) {
    return applyRuleToResult(rule, {
      name: null,
      description: null,
      tag: null,
      recap: null,
      demo: true,
    });
  }

  const distance = formatDistanceShort(activity.distanceMeters, units);
  const duration = formatDurationShort(activity.movingTimeSeconds) ?? "—";
  const pace =
    activity.averageSpeedMps !== null && activity.averageSpeedMps > 0
      ? formatPace(1000 / activity.averageSpeedMps, units)
      : null;
  const group = getSportGroup(activity.type);
  const sport = SPORT_GROUPS[group].label.toLowerCase();
  const prefix = timeOfDayLabel(activity.startedAt);
  const isQuality = /interval|lap|rep|tempo|threshold/i.test(activity.name);

  const name = isQuality
    ? `${prefix} ${distance} quality ${sport}`
    : `${prefix} ${distance} ${sport}`;

  const descriptionParts = [
    `${activity.name} on ${activity.date}: ${distance} in ${duration}`,
    pace ? `at ${pace}` : null,
    activity.averageHeartRate !== null
      ? `Average heart rate ${Math.round(activity.averageHeartRate)} bpm`
      : null,
  ].filter(Boolean);

  let description = descriptionParts.join(", ");
  if (activity.trainingLoad !== null) {
    description += `. Training load ${Math.round(activity.trainingLoad)}.`;
  } else {
    description += ".";
  }
  if (isQuality) {
    description += " A strong quality session with steady efforts.";
  }

  const recap = `Session recap: ${distance} ${sport} in ${duration}${
    pace ? ` at ${pace}` : ""
  }${isQuality ? ", with hard efforts" : ", kept mostly easy"}.${
    activity.trainingLoad !== null
      ? ` Load ${Math.round(activity.trainingLoad)}.`
      : ""
  } Keep the next day easy.`;

  return applyRuleToResult(rule, {
    name,
    description,
    tag: group,
    recap,
    demo: true,
  });
}

/* -------------------------------------------------------------------------- */
/* Demo AI training plan                                                      */
/* -------------------------------------------------------------------------- */

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  sixteen: 16,
  twenty: 20,
};

export type DemoAiPlanInput = {
  prompt: string;
  today: DateKey;
  units: UnitSystem;
  weekStartsOn?: 0 | 1;
  raceDate?: DateKey | null;
  daysPerWeek?: number | null;
};

function parseCount(token: string | undefined): number | null {
  if (!token) return null;
  const lower = token.toLowerCase();
  if (lower in NUMBER_WORDS) return NUMBER_WORDS[lower]!;
  const value = Number(lower);
  return Number.isFinite(value) ? value : null;
}

function detectPlanTemplate(prompt: string): PlanTemplateId {
  const text = prompt.toLowerCase();
  if (/half[\s-]*(?:marathon)?|21(?:\.1)?\s*k/.test(text)) return "half";
  if (/marathon|42(?:\.2)?\s*k/.test(text)) return "marathon";
  if (/\b5\s*k(?:m)?\b/.test(text)) return "5k";
  if (/\b10\s*k(?:m)?\b/.test(text)) return "10k";
  return "10k";
}

function detectLevel(prompt: string): PlanLevel {
  const text = prompt.toLowerCase();
  if (/beginner|new runner|new to running|from scratch|couch/.test(text)) {
    return "beginner";
  }
  if (/advanced|experienced|competitive|elite/.test(text)) return "advanced";
  return "intermediate";
}

function detectWeeks(prompt: string, templateId: PlanTemplateId): number {
  const template = getPlanTemplate(templateId);
  const match = /(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|sixteen|twenty)[\s-]*weeks?\b/i.exec(
    prompt,
  );
  const parsed = parseCount(match?.[1]);
  if (parsed === null) return template.defaultWeeks;
  return Math.min(template.maxWeeks, Math.max(template.minWeeks, Math.round(parsed)));
}

function detectDaysPerWeek(
  prompt: string,
  templateId: PlanTemplateId,
): number {
  const match =
    /(\d)\s*(?:days?|runs?|sessions?)\s*(?:a|per|each|\/)?\s*(?:week|wk)/i.exec(prompt) ??
    /(\d)\s*x\s*(?:a|per)?\s*(?:week|wk)/i.exec(prompt);
  const parsed = parseCount(match?.[1]);
  const fallback = templateId === "marathon" ? 5 : 4;
  if (parsed === null) return fallback;
  return Math.min(6, Math.max(3, Math.round(parsed)));
}

function detectLongRunDay(prompt: string): number {
  const text = prompt.toLowerCase();
  const days: Array<[RegExp, number]> = [
    [/\bsaturday\b/, 6],
    [/\bsunday\b/, 0],
    [/\bmonday\b/, 1],
    [/\btuesday\b/, 2],
    [/\bwednesday\b/, 3],
    [/\bthursday\b/, 4],
    [/\bfriday\b/, 5],
  ];
  for (const [pattern, day] of days) {
    if (pattern.test(text)) return day;
  }
  return 0;
}

function detectTargetTime(
  prompt: string,
  templateId: PlanTemplateId,
): string {
  const match =
    /(?:sub|under|goal(?: time)?(?: of)?|target(?: time)?(?: of)?|break)[\s-]+(\d{1,2}:\d{2}(?::\d{2})?)/i.exec(
      prompt,
    ) ?? /(?:sub|under)[\s-]+(\d{1,2}:\d{2})/i.exec(prompt);
  if (!match?.[1]) return "";
  const parsed = parseTargetTimeInput(match[1], templateId);
  return parsed.ok && parsed.seconds !== null ? match[1] : "";
}

/**
 * Deterministic stand-in for the AI plan route in demo mode. It reads the
 * distance, length, days per week, and goal time from the prompt, then uses
 * the same plan generator as the template builder so the demo shows a real,
 * personalized plan without calling a provider.
 */
export function buildDemoAiPlan(input: DemoAiPlanInput): AiTrainingPlan {
  const today = input.today;
  const prompt = input.prompt;
  const templateId = detectPlanTemplate(prompt);
  const template = getPlanTemplate(templateId);
  const level = detectLevel(prompt);
  const requestedWeeks = detectWeeks(prompt, templateId);
  const daysPerWeek = Math.min(
    6,
    Math.max(
      3,
      typeof input.daysPerWeek === "number"
        ? Math.round(input.daysPerWeek)
        : detectDaysPerWeek(prompt, templateId),
    ),
  );
  const longRunDay = String(detectLongRunDay(prompt));
  const targetTime = detectTargetTime(prompt, templateId);
  const startWeek = startOfWeekKey(today, 1);
  const defaultRaceDate = addDays(startWeek, requestedWeeks * 7 - 1);
  const unitMeters = input.units === "imperial" ? 1_609.344 : 1_000;
  const weeklyDistance = String(
    Math.round((template.baseWeeklyKm[level] * 1_000) / unitMeters),
  );

  let note = "";
  let raceDate = defaultRaceDate;
  const providedRace =
    input.raceDate && isValidDateKey(input.raceDate) && input.raceDate > today
      ? input.raceDate
      : null;
  if (providedRace) {
    const weekendWeeks =
      Math.floor(diffDays(startOfWeekKey(providedRace, 1), startWeek) / 7) + 1;
    if (weekendWeeks >= template.minWeeks) {
      raceDate = providedRace;
    } else {
      note = ` I moved race day to ${formatDemoDate(defaultRaceDate)} because ${formatDemoDate(
        providedRace,
      )} was too close for a safe ${template.name} build.`;
    }
  }

  const values: PlanFormValues = {
    templateId,
    raceDate,
    daysPerWeek: String(daysPerWeek),
    weeklyDistance,
    level,
    targetTime,
    longRunDay,
  };
  let built = buildTrainingPlan(values, { today, units: input.units });
  if (!built.ok) {
    const fallback = defaultPlanForm(templateId, today, input.units);
    built = buildTrainingPlan(
      { ...fallback, daysPerWeek: String(daysPerWeek), level, longRunDay },
      { today, units: input.units },
    );
  }
  if (!built.ok) {
    // defaultPlanForm always produces a valid race date and inputs.
    throw new Error("Could not build the demo plan.");
  }
  const plan = built.plan;
  const sessionCount = plan.weeks.reduce(
    (sum, week) => sum + week.sessions.length,
    0,
  );

  return {
    title: `AI ${template.name} plan · ${plan.summary.totalWeeks} weeks`,
    summary: `A ${plan.summary.totalWeeks}-week ${template.name} plan for a ${level} runner with ${daysPerWeek} training days a week. It includes ${sessionCount} sessions and ends on ${formatDemoDate(
      plan.raceDate,
    )}.${note}`,
    raceDate: plan.raceDate,
    weeks: plan.weeks,
    notes: [
      ...plan.notes,
      "Demo plan: built from your prompt without calling an AI provider.",
    ],
  };
}

function formatDemoDate(dayKey: DateKey): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${dayKey}T12:00:00Z`));
}
