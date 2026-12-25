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
    // Flag and type actions work on Strava and intervals.icu without an AI key.
    markCommute: z.boolean().default(false),
    markTrainer: z.boolean().default(false),
    changeType: z.boolean().default(false),
    sportType: z.string().trim().max(40).default(""),
    // Planned-activity actions run on a repeat schedule without AI. Fields
    // have defaults so rules saved before this action load unchanged.
    addPlanned: z.boolean().default(false),
    planName: z
      .string()
      .trim()
      .max(120, "Keep the activity name to 120 characters or fewer.")
      .default(""),
    planSport: z.string().trim().max(40).default("Run"),
    planDescription: z
      .string()
      .trim()
      .max(600, "Keep the description to 600 characters or fewer.")
      .default(""),
    planDurationMinutes: z
      .number()
      .int()
      .min(0, "Enter minutes from 0 to 1,440.")
      .max(1440, "Enter minutes from 0 to 1,440.")
      .default(45),
    planDistanceKm: z
      .number()
      .min(0, "Enter a distance from 0 to 1,000 km.")
      .max(1000, "Enter a distance from 0 to 1,000 km.")
      .default(0),
    planLoad: z
      .number()
      .int()
      .min(0, "Enter a load from 0 to 10,000.")
      .max(10000, "Enter a load from 0 to 10,000.")
      .default(0),
    planTime: z
      .string()
      .regex(TIME_PATTERN, "Use a time like 07:00.")
      .default("07:00"),
    planDayOffset: z
      .number()
      .int()
      .min(0, "Plan 0 to 7 days ahead.")
      .max(7, "Plan 0 to 7 days ahead.")
      .default(0),
  })
  .strict();
export type AutomationActions = z.infer<typeof automationActionsSchema>;

export function defaultAutomationActions(
  overrides: Partial<AutomationActions> = {},
): AutomationActions {
  return {
    autoName: false,
    autoDescription: false,
    addTag: false,
    tag: "",
    recap: false,
    autoShoe: false,
    shoeId: "",
    shoeName: "",
    markCommute: false,
    markTrainer: false,
    changeType: false,
    sportType: "",
    addPlanned: false,
    planName: "",
    planSport: "Run",
    planDescription: "",
    planDurationMinutes: 45,
    planDistanceKm: 0,
    planLoad: 0,
    planTime: "07:00",
    planDayOffset: 0,
    ...overrides,
  } as AutomationActions;
}

/** Activity types a rule can set. Strava and intervals.icu accept these names. */
export const AUTOMATION_ACTIVITY_TYPES = [
  { value: "Run", label: "Run" },
  { value: "TrailRun", label: "Trail run" },
  { value: "Ride", label: "Ride" },
  { value: "MountainBikeRide", label: "Mountain bike ride" },
  { value: "GravelRide", label: "Gravel ride" },
  { value: "VirtualRide", label: "Virtual ride" },
  { value: "Swim", label: "Swim" },
  { value: "Walk", label: "Walk" },
  { value: "Hike", label: "Hike" },
  { value: "WeightTraining", label: "Strength" },
  { value: "Yoga", label: "Yoga" },
  { value: "Other", label: "Other" },
] as const;

export type AutomationActivityType =
  (typeof AUTOMATION_ACTIVITY_TYPES)[number]["value"];

export function isAutomationActivityType(
  value: string,
): value is AutomationActivityType {
  return AUTOMATION_ACTIVITY_TYPES.some((option) => option.value === value);
}

export function activityTypeLabel(value: string): string {
  return (
    AUTOMATION_ACTIVITY_TYPES.find((option) => option.value === value)?.label ??
    value
  );
}

/** True when the rule asks AI to change the activity. */
export function hasAiActions(actions: AutomationActions): boolean {
  return actions.autoName || actions.autoDescription || actions.addTag;
}

/** True when the rule changes the activity without AI. */
export function hasNonAiActions(actions: AutomationActions): boolean {
  return (
    actions.autoShoe ||
    actions.markCommute ||
    actions.markTrainer ||
    actions.changeType
  );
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
    // Per-destination toggles. A missing entry means "enabled", so rules
    // saved before this field keep syncing to every destination they used.
    outputs: z
      .object({
        zone2: z.boolean().optional(),
        strava: z.boolean().optional(),
        googleCalendar: z.boolean().optional(),
        intervals: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((rule, ctx) => {
    if (rule.trigger.type === "activity") {
      if (!hasAiActions(rule.actions) && !hasNonAiActions(rule.actions)) {
        ctx.addIssue({
          code: "custom",
          path: ["actions"],
          message: "Turn on at least one action.",
        });
      }
      if (
        rule.actions.changeType &&
        !isAutomationActivityType(rule.actions.sportType)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["actions", "sportType"],
          message: "Choose the activity type to set.",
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
      if (rule.actions.addPlanned) {
        ctx.addIssue({
          code: "custom",
          path: ["actions", "addPlanned"],
          message: "Planned activities run on a repeat schedule.",
        });
      }
    } else {
      if (!rule.actions.recap && !rule.actions.addPlanned) {
        ctx.addIssue({
          code: "custom",
          path: ["actions", "recap"],
          message:
            "Turn on the AI recap or add a planned activity for repeat rules.",
        });
      }
      if (rule.actions.addPlanned) {
        if (rule.actions.planName.trim().length === 0) {
          ctx.addIssue({
            code: "custom",
            path: ["actions", "planName"],
            message: "Add a name for the planned activity.",
          });
        }
        if (!isAutomationActivityType(rule.actions.planSport)) {
          ctx.addIssue({
            code: "custom",
            path: ["actions", "planSport"],
            message: "Choose the sport for the planned activity.",
          });
        }
      }
      if (rule.actions.recap && rule.instruction.length === 0) {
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
    actions: defaultAutomationActions({ autoName: true }),
    instruction: "",
    enabled: true,
  };
}

export type AutomationTemplate = {
  id: string;
  title: string;
  description: string;
  example: string;
  rule: Omit<AutomationRuleDraft, "actions"> & {
    actions: Partial<AutomationActions>;
  };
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
        markCommute: false,
        markTrainer: false,
        changeType: false,
        sportType: "",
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
        markCommute: false,
        markTrainer: false,
        changeType: false,
        sportType: "",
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
        markCommute: false,
        markTrainer: false,
        changeType: false,
        sportType: "",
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
        markCommute: false,
        markTrainer: false,
        changeType: false,
        sportType: "",
      },
      instruction:
        "Summarize last week's training: number of sessions, total distance, total load, and one highlight.",
    },
  },
  {
    id: "mark-commutes",
    title: "Mark commute rides",
    description:
      "Turn on the commute flag for every ride. No AI key or instruction is needed.",
    example: "Commute flag turned on",
    rule: {
      name: "Mark commute rides",
      trigger: { type: "activity" },
      sports: ["ride"],
      actions: {
        autoName: false,
        autoDescription: false,
        addTag: false,
        tag: "",
        recap: false,
        autoShoe: false,
        shoeId: "",
        shoeName: "",
        markCommute: true,
        markTrainer: false,
        changeType: false,
        sportType: "",
      },
      instruction: "",
    },
  },
  {
    id: "name-rides",
    title: "Auto-name rides",
    description:
      "Give every ride a short, friendly name with the distance and time of day.",
    example: "Lunch spin 32K",
    rule: {
      name: "Auto-name rides",
      trigger: { type: "activity" },
      sports: ["ride"],
      actions: {
        autoName: true,
        autoDescription: false,
        addTag: false,
        tag: "",
        recap: false,
        autoShoe: false,
        shoeId: "",
        shoeName: "",
        markCommute: false,
        markTrainer: false,
        changeType: false,
        sportType: "",
      },
      instruction:
        "Give each ride a short, friendly name with the distance and time of day. Keep it under five words.",
    },
  },
  {
    id: "describe-strength",
    title: "Describe strength sessions",
    description:
      "Write a short note for each strength session: the main focus and how hard it felt.",
    example: "Full-body strength session with a focus on legs and core. Steady effort.",
    rule: {
      name: "Describe strength sessions",
      trigger: { type: "activity" },
      sports: ["strength"],
      actions: {
        autoName: false,
        autoDescription: true,
        addTag: false,
        tag: "",
        recap: false,
        autoShoe: false,
        shoeId: "",
        shoeName: "",
        markCommute: false,
        markTrainer: false,
        changeType: false,
        sportType: "",
      },
      instruction:
        "Write one or two short sentences about the strength session. Mention the main focus and how hard it felt. Do not invent details.",
    },
  },
  {
    id: "monthly-recap",
    title: "Monthly recap",
    description:
      "On the first morning of each month, recap last month's training with sessions, distance, load, and one highlight.",
    example:
      "Last month: 21 sessions, 186 km, load 1420. Three long rides and a new 10K best.",
    rule: {
      name: "Monthly recap",
      trigger: {
        type: "repeat",
        frequency: "monthly",
        weekday: 1,
        dayOfMonth: 1,
        time: "08:00",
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
        markCommute: false,
        markTrainer: false,
        changeType: false,
        sportType: "",
      },
      instruction:
        "Summarize last month's training: number of sessions, total distance, total load, and one highlight.",
    },
  },
  {
    id: "set-trail-type",
    title: "Fix trail run type",
    description:
      "Set the activity type of every run to Trail run. No AI key or instruction is needed.",
    example: "Activity type set to Trail run",
    rule: {
      name: "Fix trail run type",
      trigger: { type: "activity" },
      sports: ["run"],
      actions: {
        autoName: false,
        autoDescription: false,
        addTag: false,
        tag: "",
        recap: false,
        autoShoe: false,
        shoeId: "",
        shoeName: "",
        markCommute: false,
        markTrainer: false,
        changeType: true,
        sportType: "TrailRun",
      },
      instruction: "",
    },
  },
  {
    id: "plan-tempo-run",
    title: "Plan a weekly tempo run",
    description:
      "Every Sunday evening, add a Tuesday morning tempo run to your calendar. No AI key needed.",
    example: "Tempo run · Run · 50 min · Tuesday at 07:00",
    rule: {
      name: "Plan a weekly tempo run",
      trigger: {
        type: "repeat",
        frequency: "weekly",
        weekday: 0,
        dayOfMonth: 1,
        time: "18:00",
      },
      sports: [],
      actions: defaultAutomationActions({
        addPlanned: true,
        planName: "Tempo run",
        planSport: "Run",
        planDescription:
          "Warm up 15 min easy, then 25 min at tempo effort, cool down 10 min.",
        planDurationMinutes: 50,
        planLoad: 70,
        planTime: "07:00",
        planDayOffset: 2,
      }),
      instruction: "",
    },
  },
  {
    id: "plan-long-ride",
    title: "Plan a weekly long ride",
    description:
      "Every Saturday evening, add a Sunday long ride to your calendar. No AI key needed.",
    example: "Long ride · Ride · 120 min · 60 km · Sunday at 08:00",
    rule: {
      name: "Plan a weekly long ride",
      trigger: {
        type: "repeat",
        frequency: "weekly",
        weekday: 6,
        dayOfMonth: 1,
        time: "20:00",
      },
      sports: [],
      actions: defaultAutomationActions({
        addPlanned: true,
        planName: "Long ride",
        planSport: "Ride",
        planDescription:
          "Steady aerobic ride. Keep the effort conversational.",
        planDurationMinutes: 120,
        planDistanceKm: 60,
        planLoad: 120,
        planTime: "08:00",
        planDayOffset: 1,
      }),
      instruction: "",
    },
  },
  {
    id: "plan-strength",
    title: "Plan a strength session",
    description:
      "Every Monday morning, add an evening strength session for the same day. No AI key needed.",
    example: "Strength session · Strength · 45 min · Monday at 18:00",
    rule: {
      name: "Plan a strength session",
      trigger: {
        type: "repeat",
        frequency: "weekly",
        weekday: 1,
        dayOfMonth: 1,
        time: "07:00",
      },
      sports: [],
      actions: defaultAutomationActions({
        addPlanned: true,
        planName: "Strength session",
        planSport: "WeightTraining",
        planDescription:
          "Full-body strength: 10 min warm-up, main lifts, then 5 min mobility.",
        planDurationMinutes: 45,
        planLoad: 40,
        planTime: "18:00",
        planDayOffset: 0,
      }),
      instruction: "",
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
    actions: defaultAutomationActions(template.rule.actions),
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

function joinNatural(parts: readonly string[]): string {
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0]!;
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`;
}

/** One-line if part of a rule, used by the builder preview and rule cards. */
export function formatRuleIf(rule: {
  trigger: AutomationTrigger;
  sports: readonly AutomationSport[];
}): string {
  if (rule.trigger.type === "repeat") return formatRepeatSchedule(rule.trigger);
  if (rule.sports.length === 0) return "When a new activity arrives";
  const sports = rule.sports.map((sport) =>
    SPORT_GROUPS[sport].label.toLowerCase(),
  );
  return `When a new ${joinNatural(sports)} activity arrives`;
}

/** One-line then part of a rule. Reads as a sentence after "then". */
export function formatRuleThen(rule: {
  trigger: AutomationTrigger;
  actions: AutomationActions;
}): string {
  const a = rule.actions;
  const parts: string[] = [];
  if (rule.trigger.type === "repeat") {
    if (a.recap) parts.push("write an AI recap");
    if (a.addPlanned) {
      const sport = activityTypeLabel(a.planSport).toLowerCase();
      parts.push(
        a.planName
          ? `add a planned ${sport} called “${a.planName}”`
          : `add a planned ${sport} workout`,
      );
    }
    return joinNatural(parts);
  }
  if (a.autoName) parts.push("rename it with AI");
  if (a.autoDescription) parts.push("write a description with AI");
  if (a.addTag) {
    parts.push(a.tag ? `add the tag “${a.tag}”` : "add a tag");
  }
  if (a.autoShoe) {
    const gear = a.shoeName || a.shoeId;
    parts.push(gear ? `assign the gear “${gear}”` : "assign gear");
  }
  if (a.markCommute) parts.push("mark it as a commute");
  if (a.markTrainer) parts.push("mark it as an indoor trainer");
  if (a.changeType) {
    parts.push(
      a.sportType
        ? `set the type to ${activityTypeLabel(a.sportType)}`
        : "change the activity type",
    );
  }
  return joinNatural(parts);
}

/** Readable if/then preview of a rule, e.g. for the builder and rule cards. */
export function formatRuleSentence(rule: {
  trigger: AutomationTrigger;
  sports: readonly AutomationSport[];
  actions: AutomationActions;
}): string {
  const thenText = formatRuleThen(rule);
  return `${formatRuleIf(rule)}, then ${thenText || "choose at least one action"}.`;
}

/* -------------------------------------------------------------------------- */
/* Output targets                                                             */
/* -------------------------------------------------------------------------- */

/** Where an automation can send its result, in display order. */
export const AUTOMATION_OUTPUT_IDS = [
  "zone2",
  "strava",
  "googleCalendar",
  "intervals",
] as const;

export type AutomationOutputId = (typeof AUTOMATION_OUTPUT_IDS)[number];

export const AUTOMATION_OUTPUT_OPTIONS: readonly {
  id: AutomationOutputId;
  label: string;
  description: string;
}[] = [
  {
    id: "zone2",
    label: "Zone2 calendar",
    description: "Recaps and planned sessions saved in zone2.",
  },
  {
    id: "strava",
    label: "Strava",
    description: "Activity name, description, tags, flags, type, and gear.",
  },
  {
    id: "googleCalendar",
    label: "Google Calendar",
    description: "Copies of planned workouts and races.",
  },
  {
    id: "intervals",
    label: "intervals.icu",
    description: "Activity edits and planned workouts.",
  },
];

export function automationOutputOption(id: AutomationOutputId): {
  id: AutomationOutputId;
  label: string;
  description: string;
} {
  return AUTOMATION_OUTPUT_OPTIONS.find((option) => option.id === id)!;
}

/**
 * Destinations this rule writes to, based on its trigger and actions.
 * The editor shows each destination with its connection state.
 */
export function ruleOutputIds(rule: {
  trigger: AutomationTrigger;
  actions: AutomationActions;
  outputs?: Partial<Record<AutomationOutputId, boolean>>;
}): AutomationOutputId[] {
  const a = rule.actions;
  const activity = rule.trigger.type === "activity";
  const repeat = rule.trigger.type === "repeat";
  const outputs = rule.outputs ?? {};
  const enabled = (id: AutomationOutputId) => outputs[id] !== false;
  const ids: AutomationOutputId[] = [];
  if (repeat && (a.recap || a.addPlanned) && enabled("zone2"))
    ids.push("zone2");
  if (
    activity &&
    (hasAiActions(a) ||
      a.autoShoe ||
      a.markCommute ||
      a.markTrainer ||
      a.changeType) &&
    enabled("strava")
  ) {
    ids.push("strava");
  }
  if (repeat && a.addPlanned && enabled("googleCalendar"))
    ids.push("googleCalendar");
  if (
    ((activity &&
      (hasAiActions(a) || a.markCommute || a.markTrainer || a.changeType)) ||
      (repeat && a.addPlanned)) &&
    enabled("intervals")
  ) {
    ids.push("intervals");
  }
  return ids;
}

/** Display labels for the destinations a rule writes to. */
export function formatRuleOutputs(rule: {
  trigger: AutomationTrigger;
  actions: AutomationActions;
}): string[] {
  return ruleOutputIds(rule).map(
    (id) => automationOutputOption(id).label,
  );
}

export function formatRuleActions(rule: {
  trigger: AutomationTrigger;
  actions: AutomationActions;
}): string[] {
  const lines: string[] = [];
  if (rule.trigger.type === "repeat") {
    if (rule.actions.recap) lines.push("Write an AI recap");
    if (rule.actions.addPlanned) {
      const sport = activityTypeLabel(rule.actions.planSport);
      lines.push(
        rule.actions.planName
          ? `Add planned ${sport}: ${rule.actions.planName}`
          : `Add a planned ${sport}`,
      );
    }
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
  if (rule.actions.markCommute) lines.push("Mark as commute");
  if (rule.actions.markTrainer) lines.push("Mark as trainer");
  if (rule.actions.changeType) {
    lines.push(
      rule.actions.sportType
        ? `Set type to ${activityTypeLabel(rule.actions.sportType)}`
        : "Change activity type",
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
