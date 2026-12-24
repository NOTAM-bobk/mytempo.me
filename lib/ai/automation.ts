import {
  applyRuleToResult,
  parseAutomationAiResult,
  type AutomationActivity,
  type AutomationResult,
  type AutomationRule,
  type AutomationRuleDraft,
} from "@/lib/automation";
import type { DateKey } from "@/lib/date-keys";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import type { SessionPayload } from "@/lib/session";
import {
  formatDistanceShort,
  formatDurationShort,
  formatPace,
  type UnitSystem,
} from "@/lib/units";
import { resolveAiConfigs, type AiConfig } from "./config";
import { AiRequestError } from "./errors";

const MODEL_TIMEOUT_MS = 45_000;

type OpenAiMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string };

type OpenAiReply = {
  choices?: Array<{ message?: { content?: unknown } }>;
};

export type AutomationPromptInput = {
  activity?: AutomationActivity;
  activities?: AutomationActivity[];
  periodStart?: string;
  periodEnd?: string;
};

function extractContent(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (const part of value) {
      if (part && typeof part === "object" && !Array.isArray(part)) {
        const entry = part as { type?: unknown; text?: unknown };
        if (entry.type === "text" && typeof entry.text === "string") {
          parts.push(entry.text);
        }
      }
    }
    return parts.length > 0 ? parts.join("") : null;
  }
  return null;
}

function buildSystemPrompt(isRecap: boolean, units: UnitSystem): string {
  const unitLine = `Use ${units === "imperial" ? "imperial units (miles, feet)" : "metric units (kilometers, meters)"} for any distances or paces.`;
  if (isRecap) {
    return [
      "You are zone2.fyi's automation assistant. You turn one repeat automation rule into a short recap of the activities in the period.",
      'Return only a JSON object with these keys: "name" (null), "description" (null), "tag" (null), "recap" (string).',
      "Fill only the recap. Set name, description, and tag to null.",
      "Summarize only the activities provided: number of sessions, total distance, total load, and one highlight.",
      "Never invent sessions, distances, or loads that are not in the activity data. No markdown, no code fence, no extra text.",
      "Keep recap to 700 characters or fewer.",
      unitLine,
    ].join("\n");
  }
  return [
    "You are zone2.fyi's automation assistant. You turn one automation rule into suggestions for one activity.",
    'Return only a JSON object with these keys: "name" (string or null), "description" (string or null), "tag" (string or null), "recap" (null).',
    "Fill a field only when the rule enables that action. Set other fields to null.",
    "Never invent facts that are not in the activity data. No markdown, no code fence, no extra text.",
    "Keep name to 70 characters or fewer, description to 500 characters or fewer, and tag to one short word.",
    unitLine,
  ].join("\n");
}

function activityFacts(activity: AutomationActivity, units: UnitSystem) {
  const distance =
    activity.distanceMeters !== null
      ? formatDistanceShort(activity.distanceMeters, units)
      : "unknown distance";
  const duration =
    activity.movingTimeSeconds !== null
      ? formatDurationShort(activity.movingTimeSeconds)
      : "unknown time";
  const pace =
    activity.averageSpeedMps !== null && activity.averageSpeedMps > 0
      ? formatPace(1000 / activity.averageSpeedMps, units)
      : "unknown";
  return {
    name: activity.name,
    sport: getSportLabel(activity.type) || getSportGroup(activity.type),
    date: activity.date,
    startedAt: activity.startedAt ?? null,
    distance,
    duration,
    pace,
    averageHeartRate:
      activity.averageHeartRate !== null
        ? `${Math.round(activity.averageHeartRate)} bpm`
        : null,
    trainingLoad:
      activity.trainingLoad !== null
        ? Math.round(activity.trainingLoad)
        : null,
  };
}

function buildUserPrompt(
  rule: AutomationRule | AutomationRuleDraft,
  input: AutomationPromptInput,
  units: UnitSystem,
  today: DateKey,
): string {
  const rules = {
    trigger: rule.trigger,
    sports: rule.sports,
    actions: rule.actions,
    instruction: rule.instruction,
  };
  if (rule.trigger.type === "repeat") {
    const list = input.activities ?? [];
    return [
      `Today is ${today}.`,
      `Rule: ${JSON.stringify(rules)}`,
      `Period: ${input.periodStart ?? "start"} to ${input.periodEnd ?? today}.`,
      `Matching activities (${list.length}): ${JSON.stringify(
        list.map((activity) => activityFacts(activity, units)),
      )}`,
      "Write the recap for this period and return only the JSON object.",
    ].join("\n");
  }
  const activity = input.activity;
  return [
    `Today is ${today}.`,
    `Rule: ${JSON.stringify(rules)}`,
    `Activity facts: ${JSON.stringify(
      activity ? activityFacts(activity, units) : null,
    )}`,
    "Write the suggestions for this activity and return only the JSON object.",
  ].join("\n");
}

async function requestAutomationModel(
  config: AiConfig,
  messages: OpenAiMessage[],
  signal?: AbortSignal,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MODEL_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onAbort, { once: true });
  }

  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.4,
      }),
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
    });
  } catch {
    throw new AiRequestError("network");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }

  if (!response.ok) {
    let detail: string | undefined;
    try {
      const raw = await response.text();
      const parsed = JSON.parse(raw) as { error?: { message?: unknown } };
      if (typeof parsed.error?.message === "string") {
        detail = parsed.error.message.replace(/\s+/g, " ").trim().slice(0, 160);
      }
    } catch {
      // Keep the generic provider message.
    }
    if (response.status === 401 || response.status === 403) {
      throw new AiRequestError("unauthorized", response.status);
    }
    if (response.status === 404) {
      throw new AiRequestError("not_found", 404, detail);
    }
    if (response.status === 429) {
      throw new AiRequestError("rate_limited", 429);
    }
    if (
      response.type === "opaqueredirect" ||
      (response.status >= 300 && response.status < 400)
    ) {
      throw new AiRequestError("upstream", response.status);
    }
    throw new AiRequestError("upstream", response.status, detail);
  }

  let parsed: OpenAiReply;
  try {
    const raw = await response.text();
    if (raw.length > 500_000) throw new Error("Response too large.");
    parsed = JSON.parse(raw) as OpenAiReply;
  } catch {
    throw new AiRequestError("invalid_response");
  }
  const content = extractContent(parsed.choices?.[0]?.message?.content);
  if (!content) throw new AiRequestError("invalid_response");
  return content;
}

/** Run one rule against one activity (or a period of activities) with AI. */
export async function runAiAutomation(input: {
  rule: AutomationRule | AutomationRuleDraft;
  units: UnitSystem;
  today: DateKey;
  session: SessionPayload;
  signal?: AbortSignal;
} & AutomationPromptInput): Promise<AutomationResult> {
  const configs = resolveAiConfigs(input.session);
  if (configs.length === 0) throw new AiRequestError("not_configured");

  const isRecap = input.rule.trigger.type === "repeat";
  if (isRecap ? !(input.activities && input.activities.length > 0) : !input.activity) {
    throw new AiRequestError("invalid_response");
  }

  const messages: OpenAiMessage[] = [
    { role: "system", content: buildSystemPrompt(isRecap, input.units) },
    {
      role: "user",
      content: buildUserPrompt(
        input.rule,
        {
          activity: input.activity,
          activities: input.activities,
          periodStart: input.periodStart,
          periodEnd: input.periodEnd,
        },
        input.units,
        input.today,
      ),
    },
  ];

  let content: string | null = null;
  let lastError: unknown = null;
  for (let index = 0; index < configs.length; index += 1) {
    const config = configs[index]!;
    try {
      content = await requestAutomationModel(config, messages, input.signal);
      break;
    } catch (error) {
      lastError = error;
      const canUseBackup =
        index < configs.length - 1 &&
        !input.signal?.aborted &&
        error instanceof AiRequestError &&
        error.kind !== "not_configured" &&
        error.kind !== "invalid_base_url";
      if (!canUseBackup) throw error;
    }
  }
  if (content === null) {
    throw lastError ?? new AiRequestError("not_found");
  }

  const parsed = parseAutomationAiResult(content);
  if (!parsed) throw new AiRequestError("invalid_response");
  const applied = applyRuleToResult(input.rule, parsed);
  if (
    !applied.name &&
    !applied.description &&
    !applied.tag &&
    !applied.recap
  ) {
    throw new AiRequestError("invalid_response");
  }
  return applied;
}
