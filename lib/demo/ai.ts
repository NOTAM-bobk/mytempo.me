import {
  applyRuleToResult,
  type AutomationActivity,
  type AutomationResult,
  type AutomationRule,
  type AutomationRuleDraft,
} from "@/lib/automation";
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
