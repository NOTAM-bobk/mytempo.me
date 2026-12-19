import { z } from "zod";
import { isValidDateKey } from "@/lib/date-keys";
import { SPORT_GROUPS, SPORT_GROUP_IDS, type SportGroupId } from "@/lib/sports";

export const AUTOMATION_STORAGE_KEY = "mytempo:automation:v1";

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const repeatTriggerSchema = z.object({
  type: z.literal("repeat"),
  frequency: z.enum(["weekly", "monthly"]),
  /** 0 = Sunday, 1 = Monday, ... 6 = Saturday. */
  weekday: z.number().int().min(0).max(6),
  dayOfMonth: z.number().int().min(1).max(31),
  time: z.string().regex(TIME_PATTERN, "Use a time like 07:00."),
});

const automationTriggerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("activity") }),
  repeatTriggerSchema,
]);

export type AutomationTrigger = z.infer<typeof automationTriggerSchema>;
export type AutomationRepeatTrigger = z.infer<typeof repeatTriggerSchema>;

const automationActionsSchema = z.object({
  autoName: z.boolean(),
  autoDescription: z.boolean(),
  addTag: z.boolean(),
  tag: z.string().trim().max(40, "Keep the tag to 40 characters or fewer."),
  recap: z.boolean(),
});

export type AutomationActions = z.infer<typeof automationActionsSchema>;

const automationRuleShape = {
  id: z.string().trim().min(1).max(64),
  name: z
    .string()
    .trim()
    .min(1, "Give this rule a name.")
    .max(80, "Keep the name to 80 characters or fewer."),
  enabled: z.boolean(),
  trigger: automationTriggerSchema,
  sports: z.array(z.enum(SPORT_GROUP_IDS)).max(SPORT_GROUP_IDS.length),
  actions: automationActionsSchema,
  instruction: z
    .string()
    .trim()
    .min(1, "Describe what the AI should do.")
    .max(1_000, "Keep the instruction to 1000 characters or fewer."),
};

export const automationRuleSchema = z
  .object(automationRuleShape)
  .superRefine((rule, ctx) => {
    const { actions } = rule;
    if (rule.trigger.type === "repeat" && !actions.recap) {
      ctx.addIssue({
        code: "custom",
        path: ["actions", "recap"],
        message: "Turn on the AI recap for repeat rules.",
      });
      return;
    }
    if (
      !actions.autoName &&
      !actions.autoDescription &&
      !actions.addTag &&
      !actions.recap
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["actions"],
        message: "Turn on at least one AI action.",
      });
      return;
    }
    if (actions.addTag && !normalizeTag(actions.tag)) {
      ctx.addIssue({
        code: "custom",
        path: ["actions", "tag"],
        message: "Enter the tag to add.",
      });
    }
  });

export type AutomationRuleDraft = Omit<AutomationRule, "id" | "enabled">;
export type AutomationRule = z.infer<typeof automationRuleSchema>;

export type AutomationTemplate = {
  id: string;
  label: string;
  description: string;
  name: string;
  trigger: AutomationTrigger;
  sports: SportGroupId[];
  actions: AutomationActions;
  instruction: string;
};

const ACTIVITY_TEMPLATE_ACTIONS: AutomationActions = {
  autoName: false,
  autoDescription: false,
  addTag: false,
  tag: "",
  recap: false,
};

export const AUTOMATION_TEMPLATES: readonly AutomationTemplate[] = [
  {
    id: "name-runs",
    label: "Name my runs",
    description: "Give each new running activity a short, clear name.",
    name: "Name my runs",
    trigger: { type: "activity" },
    sports: ["run"],
    actions: { ...ACTIVITY_TEMPLATE_ACTIONS, autoName: true },
    instruction:
      "Give each run a short name that describes the session, like Easy 6K or Tempo intervals.",
  },
  {
    id: "tag-intervals",
    label: "Tag interval sessions",
    description: "Add the intervals tag to hard sessions.",
    name: "Tag interval sessions",
    trigger: { type: "activity" },
    sports: [],
    actions: {
      ...ACTIVITY_TEMPLATE_ACTIONS,
      addTag: true,
      tag: "intervals",
    },
    instruction:
      "Add the intervals tag when the activity includes hard intervals or repeats. Keep the rest untagged.",
  },
  {
    id: "describe-rides",
    label: "Describe my rides",
    description: "Write a short description for each new ride.",
    name: "Describe my rides",
    trigger: { type: "activity" },
    sports: ["ride"],
    actions: { ...ACTIVITY_TEMPLATE_ACTIONS, autoDescription: true },
    instruction:
      "Write one or two plain sentences that describe the ride and its main effort. Do not invent data.",
  },
  {
    id: "weekly-recap",
    label: "Weekly recap",
    description: "Write a recap of the week every Monday morning.",
    name: "Weekly recap",
    trigger: {
      type: "repeat",
      frequency: "weekly",
      weekday: 1,
      dayOfMonth: 1,
      time: "07:00",
    },
    sports: [],
    actions: { ...ACTIVITY_TEMPLATE_ACTIONS, recap: true },
    instruction:
      "Write a short recap of the week: number of sessions, total distance, total load, and one highlight.",
  },
];

function cloneTrigger(trigger: AutomationTrigger): AutomationTrigger {
  return { ...trigger };
}

export function createBlankRule(id: string): AutomationRule {
  return {
    id,
    name: "",
    enabled: true,
    trigger: { type: "activity" },
    sports: [],
    actions: { ...ACTIVITY_TEMPLATE_ACTIONS },
    instruction: "",
  };
}

export function createRuleFromTemplate(
  template: AutomationTemplate,
  id: string,
): AutomationRule {
  return {
    id,
    name: template.name,
    enabled: true,
    trigger: cloneTrigger(template.trigger),
    sports: [...template.sports],
    actions: { ...template.actions },
    instruction: template.instruction,
  };
}

/* -------------------------------------------------------------------------- */
/* Activity and test request schemas                                          */
/* -------------------------------------------------------------------------- */

const automationActivitySchema = z.object({
  id: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(200),
  type: z.string().max(80).nullable(),
  date: z.string().refine(isValidDateKey, "Use a date like 2026-12-17."),
  startedAt: z.string().max(60).nullable().optional(),
  distanceMeters: z.number().finite().min(0).nullable(),
  movingTimeSeconds: z.number().finite().min(0).nullable(),
  averageSpeedMps: z.number().finite().min(0).nullable(),
  averageHeartRate: z.number().finite().min(0).nullable(),
  trainingLoad: z.number().finite().min(0).nullable(),
});

export type AutomationActivity = z.infer<typeof automationActivitySchema>;

export const automationTestRequestSchema = z
  .object({
    rule: automationRuleSchema,
    activity: automationActivitySchema.optional(),
    activities: z.array(automationActivitySchema).max(100).optional(),
    periodStart: z.string().refine(isValidDateKey).optional(),
    periodEnd: z.string().refine(isValidDateKey).optional(),
    units: z.enum(["metric", "imperial"]),
  })
  .superRefine((value, ctx) => {
    if (value.rule.trigger.type === "repeat") {
      if (!value.activities || value.activities.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["activities"],
          message: "Add at least one activity from the period to test this recap.",
        });
      }
      return;
    }
    if (!value.activity) {
      ctx.addIssue({
        code: "custom",
        path: ["activity"],
        message: "Pick an activity to test this rule.",
      });
    }
  });

export type AutomationTestRequest = z.infer<typeof automationTestRequestSchema>;

/* -------------------------------------------------------------------------- */
/* Display helpers                                                            */
/* -------------------------------------------------------------------------- */

function normalizeTag(value: string): string {
  return value.trim().replace(/^#+/, "").trim().slice(0, 40);
}

export function formatRepeatSchedule(trigger: AutomationRepeatTrigger): string {
  if (trigger.frequency === "monthly") {
    return `Every month on day ${trigger.dayOfMonth} at ${trigger.time}`;
  }
  const weekday = WEEKDAY_NAMES[trigger.weekday] ?? WEEKDAY_NAMES[1];
  return `Every ${weekday} at ${trigger.time}`;
}

export function formatTrigger(trigger: AutomationTrigger): string {
  return trigger.type === "repeat"
    ? formatRepeatSchedule(trigger)
    : "When a new activity arrives";
}

export function formatRuleSports(sports: readonly SportGroupId[]): string {
  if (sports.length === 0) return "Any sport";
  return sports.map((sport) => SPORT_GROUPS[sport].label).join(", ");
}

export function formatRuleActions(
  rule: Pick<AutomationRule, "actions">,
): string[] {
  const labels: string[] = [];
  const { actions } = rule;
  if (actions.autoName) labels.push("Rename with AI");
  if (actions.autoDescription) labels.push("Rewrite description with AI");
  if (actions.addTag) {
    const tag = normalizeTag(actions.tag);
    labels.push(tag ? `Add tag "${tag}"` : "Add tag");
  }
  if (actions.recap) labels.push("Write an AI recap");
  return labels;
}

export function summarizeRule(rule: AutomationRule | AutomationRuleDraft): string {
  const actions = formatRuleActions(rule);
  return [
    formatTrigger(rule.trigger),
    formatRuleSports(rule.sports),
    actions.length > 0 ? actions.join(", ") : "No actions",
  ].join(" · ");
}

/* -------------------------------------------------------------------------- */
/* Storage and AI result parsing                                              */
/* -------------------------------------------------------------------------- */

/** Parse saved rules and drop bad data, never throw. */
export function parseStoredRules(
  raw: string | null | undefined,
): AutomationRule[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const rules: AutomationRule[] = [];
  for (const item of parsed.slice(0, 100)) {
    const result = automationRuleSchema.safeParse(item);
    if (result.success) rules.push(result.data);
  }
  return rules;
}

export type AutomationAiResult = {
  name: string | null;
  description: string | null;
  tag: string | null;
  recap: string | null;
};

export type AutomationResult = AutomationAiResult & {
  demo?: boolean;
};

function cleanField(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

/**
 * Read the JSON object the AI returns. Accepts plain JSON, fenced JSON, and
 * JSON wrapped in a short sentence. Returns null when nothing usable is found.
 */
export function parseAutomationAiResult(
  content: string,
): AutomationAiResult | null {
  if (typeof content !== "string") return null;
  const trimmed = content.trim();
  if (!trimmed) return null;

  let parsed: unknown;
  const candidates = [trimmed];
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end > start) {
    const slice = trimmed.slice(start, end + 1);
    if (slice !== trimmed) candidates.push(slice);
  }
  for (const candidate of candidates) {
    try {
      parsed = JSON.parse(candidate);
      break;
    } catch {
      // Try the next candidate.
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  const name = cleanField(record.name, 70);
  const description = cleanField(record.description, 500);
  const rawTag = cleanField(record.tag, 40);
  const tag = rawTag ? normalizeTag(rawTag) || null : null;
  const recap = cleanField(record.recap, 700);
  if (!name && !description && !tag && !recap) return null;
  return { name, description, tag, recap };
}

/** Keep only the fields the rule actions allow. */
export function applyRuleToResult(
  rule: AutomationRule | AutomationRuleDraft,
  result: AutomationAiResult & { demo?: boolean },
): AutomationResult {
  const { actions } = rule;
  const applied: AutomationResult = {
    name: actions.autoName ? result.name : null,
    description: actions.autoDescription ? result.description : null,
    tag: actions.addTag ? normalizeTag(actions.tag) || null : null,
    recap: actions.recap ? result.recap : null,
  };
  if (result.demo) applied.demo = true;
  return applied;
}
