import { z } from "zod";
import { SPORT_GROUPS, type SportGroupId } from "@/lib/sports";

export const AUTOMATION_STORAGE_KEY = "mytempo:automation:v1";

export const AUTOMATION_SPORTS = [
  "run",
  "ride",
  "swim",
  "strength",
  "walk",
] as const satisfies readonly SportGroupId[];

export type AutomationSport = (typeof AUTOMATION_SPORTS)[number];

export const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const WEEKDAY_SHORT = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const activityTriggerSchema = z
  .object({ type: z.literal("activity") })
  .strict();

export const repeatTriggerSchema = z
  .object({
    type: z.literal("repeat"),
    frequency: z.enum(["weekly", "monthly"]),
    weekday: z.number().int().min(0).max(6),
    dayOfMonth: z.number().int().min(1).max(28),
    time: z.string().regex(TIME_PATTERN, "Use a time like 07:00."),
  })
  .strict();

export type AutomationTrigger =
  | z.infer<typeof activityTriggerSchema>
  | z.infer<typeof repeatTriggerSchema>;

export const automationActionsSchema = z
  .object({
    autoName: z.boolean(),
    autoDescription: z.boolean(),
    addTag: z.boolean(),
    tag: z.string().trim().max(40, "Keep the tag to 40 characters or fewer."),
    recap: z.boolean(),
    // Shoe assignment was added after the first rules shipped, so these
    // fields have defaults that let older saved rules load unchanged.
    autoShoe: z.boolean().default(false),
    shoeId: z
      .string()
      .trim()
      .max(40, "Keep the gear ID to 40 characters or fewer.")
      .default(""),
    shoeName: z
      .string()
      .trim()
      .max(80, "Keep the shoe name to 80 characters or fewer.")
      .default(""),
  })
  .strict();
export type AutomationActions = z.infer<typeof automationActionsSchema>;

/** True when the rule asks AI to change the activity. */
export function hasAiActions(actions: AutomationActions): boolean {
  return actions.autoName || actions.autoDescription || actions.addTag;
}

export const automationRuleSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    name: z
      .string()
      .trim()
      .min(1, "Give this rule a name.")
      .max(80, "Keep the name to 80 characters or fewer."),
    trigger: z.discriminatedUnion("type", [
      activityTriggerSchema,
      repeatTriggerSchema,
    ]),
    sports: z.array(z.enum(AUTOMATION_SPORTS)),
    actions: automationActionsSchema,
    // Shoe-only activity rules do not use the AI, so the instruction can be empty.
    instruction: z
      .string()
      .trim()
      .max(600, "Keep the instruction to 600 characters or fewer."),
    enabled: z.boolean(),
  })
  .strict()
  .superRefine((rule, ctx) => {
    if (rule.trigger.type === "activity") {
      if (!hasAiActions(rule.actions) && !rule.actions.autoShoe) {
        ctx.addIssue({
          code: "custom",
          path: ["actions"],
          message: "Turn on at least one action.",
        });
      }
      if (rule.actions.addTag && rule.actions.tag.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["actions", "tag"],
          message: "Enter the tag to add.",
        });
      }
      if (rule.actions.autoShoe && rule.actions.shoeId.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["actions", "shoeId"],
          message: "Choose a shoe or enter a Strava gear ID.",
        });
      } else if (
        rule.actions.autoShoe &&
        !/^[A-Za-z0-9_-]{1,40}$/.test(rule.actions.shoeId)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["actions", "shoeId"],
          message:
            "Use letters, numbers, dashes, or underscores for the gear ID.",
        });
      }
      if (hasAiActions(rule.actions) && rule.instruction.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["instruction"],
          message: "Describe what the AI should do.",
        });
      }
    } else {
      if (!rule.actions.recap) {
        ctx.addIssue({
          code: "custom",
          path: ["actions", "recap"],
          message: "Turn on the AI recap for repeat rules.",
        });
      }
      if (rule.instruction.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["instruction"],
          message: "Describe what the AI should do.",
        });
      }
    }
  });

export type AutomationRule = Omit<
  z.infer<typeof automationRuleSchema>,
  "id"
> & { id: string };

export type AutomationRuleDraft = Omit<AutomationRule, "id" | "enabled">;

export function createBlankRule(id: string): AutomationRule {
  return {
    id,
    name: "",
    trigger: { type: "activity" },
    sports: [],
    actions: {
      autoName: true,
      autoDescription: false,
      addTag: false,
      tag: "",
      recap: false,
      autoShoe: false,
      shoeId: "",
      shoeName: "",
    },
    instruction: "",
    enabled: true,
  };
}

export type AutomationTemplate = {
  id: string;
  title: string;
  description: string;
  example: string;
  rule: AutomationRuleDraft;
};

export const AUTOMATION_TEMPLATES: readonly AutomationTemplate[] = [
  {
    id: "name-runs",
    title: "Auto-name runs",
    description:
      "Give every run a short, friendly name with the distance and time of day.",
    example: "Sunrise 6K shakeout",
    rule: {
      name: "Auto-name runs",
      trigger: { type: "activity" },
      sports: ["run"],
      actions: {
        autoName: true,
        autoDescription: false,
        addTag: false,
        tag: "",
        recap: false,
        autoShoe: false,
        shoeId: "",
        shoeName: "",
      },
      instruction:
        "Give each run a short, friendly name with the distance and time of day. Keep it under five words.",
    },
  },
  {
    id: "describe-rides",
    title: "Describe rides",
    description:
      "Write a two-sentence summary of each ride: the route feel and the main effort.",
    example: "Steady spin on the river loop. Held zone 2 with a tailwind home.",
    rule: {
      name: "Describe rides",
      trigger: { type: "activity" },
      sports: ["ride"],
      actions: {
        autoName: false,
        autoDescription: true,
        addTag: false,
        tag: "",
        recap: false,
        autoShoe: false,
        shoeId: "",
        shoeName: "",
      },
      instruction:
        "Write two short sentences about the ride. Mention the route feel and the main effort. Do not invent details.",
    },
  },
  {
    id: "tag-intervals",
    title: "Tag interval sessions",
    description:
      "Add the tag \"intervals\" when a run includes repeated hard efforts.",
    example: "Tag added: intervals",
    rule: {
      name: "Tag interval sessions",
      trigger: { type: "activity" },
      sports: ["run"],
      actions: {
        autoName: false,
        autoDescription: false,
        addTag: true,
        tag: "intervals",
        recap: false,
        autoShoe: false,
        shoeId: "",
        shoeName: "",
      },
      instruction:
        "Check if the run includes repeated hard efforts or fast laps. If it does, add the tag intervals.",
    },
  },
  {
    id: "weekly-recap",
    title: "Weekly recap",
    description:
      "Every Monday morning, write a recap of last week's training with sessions, distance, load, and one highlight.",
    example:
      "Last week: 5 sessions, 42 km, load 312. Two quality runs and a long ride.",
    rule: {
      name: "Weekly recap",
      trigger: {
        type: "repeat",
        frequency: "weekly",
        weekday: 1,
        dayOfMonth: 1,
        time: "07:00",
      },
      sports: [],
      actions: {
        autoName: false,
        autoDescription: false,
        addTag: false,
        tag: "",
        recap: true,
        autoShoe: false,
        shoeId: "",
        shoeName: "",
      },
      instruction:
        "Summarize last week's training: number of sessions, total distance, total load, and one highlight.",
    },
  },
];

export function createRuleFromTemplate(
  template: AutomationTemplate,
  id: string,
): AutomationRule {
  return {
    ...template.rule,
    trigger: { ...template.rule.trigger },
    sports: [...template.rule.sports],
    actions: { ...template.rule.actions },
    id,
    enabled: true,
  };
}

export function createRuleId(): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `rule-${random}`;
}

export const PROMPT_SUGGESTIONS = [
  "Short and fun name",
  "Include distance and pace",
  "Mention the time of day",
  "Add one coaching note",
  "Keep it under two sentences",
] as const;

/* -------------------------------------------------------------------------- */
/* Display helpers                                                            */
/* -------------------------------------------------------------------------- */

export function formatRepeatSchedule(
  trigger: Extract<AutomationTrigger, { type: "repeat" }>,
): string {
  if (trigger.frequency === "monthly") {
    return `Every month on day ${trigger.dayOfMonth} at ${trigger.time}`;
  }
  return `Every ${WEEKDAY_NAMES[trigger.weekday]} at ${trigger.time}`;
}

export function formatTrigger(trigger: AutomationTrigger): string {
  if (trigger.type === "repeat") return formatRepeatSchedule(trigger);
  return "When a new activity arrives";
}

export function formatRuleSports(sports: readonly AutomationSport[]): string {
  if (sports.length === 0) return "Any sport";
  return sports.map((sport) => SPORT_GROUPS[sport].label).join(", ");
}

export function formatRuleActions(rule: {
  trigger: AutomationTrigger;
  actions: AutomationActions;
}): string[] {
  const lines: string[] = [];
  if (rule.trigger.type === "repeat") {
    if (rule.actions.recap) lines.push("Write an AI recap");
    return lines;
  }
  if (rule.actions.autoName) lines.push("Rename with AI");
  if (rule.actions.autoDescription) lines.push("Write a description with AI");
  if (rule.actions.addTag) {
    lines.push(
      rule.actions.tag ? `Add tag "${rule.actions.tag}"` : "Add a tag",
    );
  }
  if (rule.actions.autoShoe) {
    lines.push(
      rule.actions.shoeName
        ? `Assign gear "${rule.actions.shoeName}"`
        : rule.actions.shoeId
          ? `Assign gear "${rule.actions.shoeId}"`
          : "Assign a shoe",
    );
  }
  return lines;
}

export function summarizeRule(rule: AutomationRule): string {
  return [
    formatTrigger(rule.trigger),
    formatRuleSports(rule.sports),
    ...formatRuleActions(rule),
  ].join(" · ");
}

/* -------------------------------------------------------------------------- */
/* Storage                                                                    */
/* -------------------------------------------------------------------------- */

/** Parse saved rules from localStorage. Bad data is dropped, never thrown. */
export function parseStoredRules(raw: string | null): AutomationRule[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const rules: AutomationRule[] = [];
  for (const item of parsed.slice(0, 50)) {
    const result = automationRuleSchema.safeParse(item);
    if (!result.success || !result.data.id) continue;
    rules.push(result.data as AutomationRule);
  }
  return rules;
}

/* -------------------------------------------------------------------------- */
/* AI preview                                                                 */
/* -------------------------------------------------------------------------- */

export const automationActivitySchema = z
  .object({
    id: z.string().max(64).optional(),
    name: z.string().trim().max(160),
    type: z.string().max(60).nullable(),
    date: z.string().max(20),
    startedAt: z.string().max(40).nullable().optional(),
    distanceMeters: z.number().nonnegative().nullable(),
    movingTimeSeconds: z.number().nonnegative().nullable(),
    averageSpeedMps: z.number().positive().nullable(),
    averageHeartRate: z.number().positive().nullable(),
    trainingLoad: z.number().nonnegative().nullable(),
  })
  .strict();

export type AutomationActivity = z.infer<typeof automationActivitySchema>;

export const automationTestRequestSchema = z
  .object({
    rule: automationRuleSchema,
    activity: automationActivitySchema.optional(),
    activities: z.array(automationActivitySchema).max(60).optional(),
    periodStart: z.string().max(20).optional(),
    periodEnd: z.string().max(20).optional(),
    units: z.enum(["metric", "imperial"]),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.rule.trigger.type === "repeat") {
      if (!value.activities || value.activities.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["activities"],
          message: "Add at least one activity from the period to test this recap.",
        });
      }
    } else if (!value.activity) {
      ctx.addIssue({
        code: "custom",
        path: ["activity"],
        message: "Choose an activity to test this rule.",
      });
    }
  });

export type AutomationTestRequest = z.infer<typeof automationTestRequestSchema>;

export type AutomationResult = {
  name: string | null;
  description: string | null;
  tag: string | null;
  recap: string | null;
  demo?: boolean;
};

const RESULT_LIMITS = {
  name: 80,
  description: 600,
  tag: 40,
  recap: 900,
} as const;

function cleanField(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, maxLength);
}

/**
 * Read the model's JSON answer. Accepts plain JSON or JSON inside a code
 * fence. Returns null when nothing usable is found.
 */
export function parseAutomationAiResult(raw: string): AutomationResult | null {
  let text = raw.trim();
  if (!text) return null;
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text);
  if (fence?.[1]) text = fence[1].trim();
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
      value = JSON.parse(text.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const result: AutomationResult = {
    name: cleanField(record.name, RESULT_LIMITS.name),
    description: cleanField(
      record.description,
      RESULT_LIMITS.description,
    ),
    tag: cleanField(record.tag, RESULT_LIMITS.tag)?.replace(/^#/, "") ?? null,
    recap: cleanField(record.recap, RESULT_LIMITS.recap),
  };
  if (
    !result.name &&
    !result.description &&
    !result.tag &&
    !result.recap
  ) {
    return null;
  }
  return result;
}

/** Apply the rule's toggles to an AI result so disabled fields stay empty. */
export function applyRuleToResult(
  rule: Pick<AutomationRule, "trigger" | "actions">,
  result: AutomationResult,
): AutomationResult {
  const activityRule = rule.trigger.type === "activity";
  return {
    name: activityRule && rule.actions.autoName ? result.name : null,
    description:
      activityRule && rule.actions.autoDescription ? result.description : null,
    tag: activityRule && rule.actions.addTag
      ? (rule.actions.tag || result.tag)
      : null,
    recap: !activityRule && rule.actions.recap ? result.recap : null,
    ...(result.demo ? { demo: true } : {}),
  };
}
