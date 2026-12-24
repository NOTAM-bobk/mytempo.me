import { z } from "zod";
import {
  addDays,
  isValidDateKey,
  type DateKey,
} from "@/lib/date-keys";
import {
  PHASE_LABELS,
  PLAN_GOALS,
  PLAN_GOAL_OPTIONS,
  type PlanGoal,
  type PlanPhase,
  type PlanSession,
  type PlanSessionType,
  type PlanSport,
  type PlanWeek,
} from "@/lib/plan-templates";
import type { SessionPayload } from "@/lib/session";
import type { UnitSystem } from "@/lib/units";
import { resolveAiConfigs, type AiConfig } from "./config";
import { AiRequestError } from "./errors";
import { aiModelCandidates, isAiModelUnavailable } from "./providers";

const MODEL_TIMEOUT_MS = 45_000;
const MAX_MODEL_RESPONSE_CHARS = 500_000;
const MAX_PLAN_WEEKS = 16;
const MAX_PLAN_SESSIONS = 120;
const MAX_PLAN_WINDOW_DAYS = 364;
const DESCRIPTION_MAX = 600;
const NAME_MAX = 120;

const dateKeyString = z
  .string()
  .refine((value) => isValidDateKey(value), "Use a valid date.");

export const AI_PLAN_PROMPT_SUGGESTIONS = [
  "An 8-week 10K plan with 4 runs a week",
  "A sub-3:45 marathon plan with 5 days a week",
  "A 4-week base plan to get back into running",
  "A two-week taper before a half marathon",
] as const;

export const aiPlanRequestSchema = z
  .object({
    prompt: z
      .string()
      .trim()
      .min(5, "Describe the plan you want in a few words.")
      .max(2_000, "Keep the prompt to 2,000 characters or fewer."),
    today: dateKeyString.optional(),
    weekStartsOn: z.union([z.literal(0), z.literal(1)]).optional(),
    units: z.enum(["metric", "imperial"]).optional(),
    raceDate: z.union([dateKeyString, z.null()]).optional(),
    daysPerWeek: z
      .number()
      .int()
      .min(2, "Choose 2 to 7 days per week.")
      .max(7, "Choose 2 to 7 days per week.")
      .nullable()
      .optional(),
    goal: z.enum(PLAN_GOALS).optional(),
  })
  .strict();

export type AiPlanRequest = z.infer<typeof aiPlanRequestSchema>;

export type AiTrainingPlan = {
  title: string;
  summary: string;
  raceDate: DateKey | null;
  weeks: PlanWeek[];
  notes: string[];
};

/* -------------------------------------------------------------------------- */
/* Model output parsing                                                       */
/* -------------------------------------------------------------------------- */

const rawSessionSchema = z.object({
  date: z.string().max(40).optional(),
  sport: z.string().max(40).optional(),
  type: z.string().max(40).optional(),
  name: z.string().max(300).optional(),
  description: z.string().max(2_500).optional(),
  durationMinutes: z.number().finite().min(0).max(600).nullable().optional(),
  distanceMeters: z.number().finite().min(0).max(200_000).nullable().optional(),
});

const rawWeekSchema = z.object({
  weekNumber: z.number().optional(),
  startDate: z.string().max(40).optional(),
  endDate: z.string().max(40).optional(),
  focus: z.string().max(300).optional(),
  sessions: z.array(rawSessionSchema).min(1).max(7),
});

const rawPlanSchema = z.object({
  title: z.string().max(300).optional(),
  summary: z.string().max(4_000).optional(),
  raceDate: z.string().max(40).nullable().optional(),
  notes: z.array(z.string().max(600)).max(12).optional(),
  weeks: z.array(rawWeekSchema).min(1).max(MAX_PLAN_WEEKS),
});

const SESSION_TYPES = new Set<PlanSessionType>([
  "easy",
  "long",
  "tempo",
  "intervals",
  "cross",
  "rest",
  "race",
  "strength",
  "brick",
]);

const DEFAULT_SESSION_NAME: Record<PlanSessionType, string> = {
  easy: "Easy run",
  long: "Long run",
  tempo: "Tempo run",
  intervals: "Intervals",
  cross: "Cross training",
  rest: "Rest day",
  race: "Race day",
  strength: "Strength session",
  brick: "Brick workout",
};

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function normalizeSessionType(
  rawType: string | undefined,
  name: string,
): PlanSessionType {
  const lowerType = (rawType ?? "").trim().toLowerCase();
  if (SESSION_TYPES.has(lowerType as PlanSessionType)) {
    return lowerType as PlanSessionType;
  }
  const text = `${lowerType} ${name}`.toLowerCase();
  if (/\brest\b|\boff\b|recovery day/.test(text)) return "rest";
  if (/\brace\b/.test(text)) return "race";
  if (/\blong\b/.test(text)) return "long";
  if (/interval|\breps?\b|track|fartlek|hill/.test(text)) return "intervals";
  if (/tempo|threshold|marathon.?pace|cruise/.test(text)) return "tempo";
  if (/strength|gym|lift|core/.test(text)) return "strength";
  if (/\bbrick\b/.test(text)) return "brick";
  if (/cross|bike|cycl|swim|elliptical|row/.test(text)) return "cross";
  return "easy";
}

function normalizeSport(
  rawSport: string | undefined,
  type: PlanSessionType,
): PlanSport {
  const lower = (rawSport ?? "").trim().toLowerCase();
  if (lower === "run" || lower === "running" || lower === "jog") return "Run";
  if (lower === "ride" || lower === "bike" || lower === "cycling" || lower === "cycle") {
    return "Ride";
  }
  if (lower === "swim" || lower === "swimming") return "Swim";
  if (
    lower === "other" ||
    lower === "strength" ||
    lower === "cross" ||
    lower === "brick"
  ) {
    return "Other";
  }
  if (lower) return "Other";
  if (
    type === "cross" ||
    type === "rest" ||
    type === "strength" ||
    type === "brick"
  ) {
    return "Other";
  }
  if (type === "race") return "Run";
  return "Run";
}

function validDateInWindow(
  value: string | undefined | null,
  today: DateKey,
  maxDate: DateKey,
): DateKey | null {
  if (typeof value !== "string") return null;
  const key = value.trim().slice(0, 10);
  if (!isValidDateKey(key)) return null;
  if (key < today || key > maxDate) return null;
  return key;
}

function inferPhase(
  weekIndex: number,
  totalWeeks: number,
  focus: string,
  sessions: readonly PlanSession[],
): PlanPhase {
  if (sessions.some((session) => session.type === "race")) return "race";
  if (/taper|sharpen|race week|dress rehears/i.test(focus)) return "taper";
  if (weekIndex === totalWeeks - 1 && totalWeeks <= 2) return "taper";
  const ratio = totalWeeks <= 1 ? 0 : weekIndex / (totalWeeks - 1);
  if (ratio < 0.35) return "base";
  if (ratio < 0.7) return "build";
  return "peak";
}

/**
 * Validate and normalize a model's JSON plan. Sessions outside today through
 * the next year are dropped, weeks with no sessions are removed, and the
 * result always uses the app's plan types.
 */
export function parseAiPlanObject(
  raw: unknown,
  today: DateKey,
): AiTrainingPlan | null {
  const parsed = rawPlanSchema.safeParse(raw);
  if (!parsed.success) return null;
  const data = parsed.data;
  const maxDate = addDays(today, MAX_PLAN_WINDOW_DAYS);

  type ValidWeek = {
    rawStart: string | undefined;
    rawEnd: string | undefined;
    rawFocus: string | undefined;
    sessions: PlanSession[];
  };
  const validWeeks: ValidWeek[] = [];

  for (const week of data.weeks) {
    const sessions: PlanSession[] = [];
    for (const session of week.sessions) {
      const date = validDateInWindow(session.date, today, maxDate);
      if (!date) continue;
      const name = cleanText(session.name, NAME_MAX);
      const type = normalizeSessionType(session.type, name);
      const sport = normalizeSport(session.sport, type);
      const description =
        cleanText(session.description, DESCRIPTION_MAX) ||
        (type === "rest"
          ? "Rest day. Keep it easy and let the body adapt."
          : "Follow the session at a controlled effort.");
      const durationMinutes =
        typeof session.durationMinutes === "number" && session.durationMinutes > 0
          ? Math.round(session.durationMinutes)
          : null;
      const distanceMeters =
        typeof session.distanceMeters === "number" && session.distanceMeters > 0
          ? Math.round(session.distanceMeters)
          : null;
      sessions.push({
        date,
        type,
        sport,
        name: name || DEFAULT_SESSION_NAME[type],
        description,
        durationMinutes,
        distanceMeters,
      });
    }
    if (sessions.length === 0) continue;
    sessions.sort((a, b) => a.date.localeCompare(b.date));
    validWeeks.push({
      rawStart: week.startDate,
      rawEnd: week.endDate,
      rawFocus: week.focus,
      sessions: sessions.slice(0, 7),
    });
    if (validWeeks.length >= MAX_PLAN_WEEKS) break;
  }

  if (validWeeks.length === 0) return null;

  let sessionBudget = MAX_PLAN_SESSIONS;
  const weeks: PlanWeek[] = [];
  let raceDate: DateKey | null = null;

  for (let index = 0; index < validWeeks.length; index += 1) {
    if (sessionBudget <= 0) break;
    const week = validWeeks[index]!;
    const sessions = week.sessions.slice(0, sessionBudget);
    sessionBudget -= sessions.length;
    const first = sessions[0]!;
    const last = sessions[sessions.length - 1]!;
    const startDate =
      validDateInWindow(week.rawStart, today, maxDate) ?? first.date;
    const endCandidate =
      validDateInWindow(week.rawEnd, today, maxDate) ?? last.date;
    const endDate = endCandidate < startDate ? startDate : endCandidate;
    const focus = cleanText(week.rawFocus, 160);
    const phase = inferPhase(index, validWeeks.length, focus, sessions);
    const targetDistanceMeters = sessions.reduce(
      (sum, session) => sum + (session.distanceMeters ?? 0),
      0,
    );
    const race = sessions.find((session) => session.type === "race");
    if (race && raceDate === null) raceDate = race.date;
    weeks.push({
      weekNumber: index + 1,
      startDate,
      endDate,
      phase,
      focus: focus || `Week ${index + 1}: ${PHASE_LABELS[phase]}`,
      targetDistanceMeters,
      sessions,
    });
  }

  if (weeks.length === 0) return null;

  const rawRaceDate = validDateInWindow(data.raceDate ?? null, today, maxDate);
  const notes = (data.notes ?? [])
    .map((note) => cleanText(note, 300))
    .filter(Boolean)
    .slice(0, 6);

  return {
    title: cleanText(data.title, NAME_MAX) || "AI training plan",
    summary:
      cleanText(data.summary, 1_500) ||
      `${weeks.length}-week plan with ${weeks.reduce(
        (sum, week) => sum + week.sessions.length,
        0,
      )} sessions.`,
    raceDate: rawRaceDate ?? raceDate,
    weeks,
    notes,
  };
}

/** Strip optional code fences and parse the first JSON object in a reply. */
export function parseAiPlanContent(
  content: string,
  today: DateKey,
): AiTrainingPlan | null {
  let text = content.trim();
  if (text.includes("```")) {
    text = text.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1)) as unknown;
  } catch {
    return null;
  }
  return parseAiPlanObject(raw, today);
}

/* -------------------------------------------------------------------------- */
/* Prompting                                                                  */
/* -------------------------------------------------------------------------- */

function buildSystemPrompt(args: {
  today: DateKey;
  units: UnitSystem;
  weekStartsOn: 0 | 1;
  raceDate: DateKey | null;
  daysPerWeek: number | null;
  goal: PlanGoal | null;
}): string {
  const unitLabel =
    args.units === "imperial" ? "imperial units (miles, feet)" : "metric units (kilometers, meters)";
  const lines = [
    "You are zone2.fyi's running coach. You build safe, practical training plans for one athlete.",
    "Return only one JSON object and no markdown, no code fences, and no extra text.",
    'JSON shape: {"title": string, "summary": string, "raceDate": "YYYY-MM-DD" or null, "notes": string[], "weeks": [{"weekNumber": number, "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD", "focus": string, "sessions": [{"date": "YYYY-MM-DD", "sport": "Run"|"Ride"|"Swim"|"Other", "type": "easy"|"long"|"tempo"|"intervals"|"cross"|"rest"|"strength"|"race", "name": string, "description": string, "durationMinutes": number or null, "distanceMeters": number or null}]}]}',
    `Today is ${args.today}. First day of the week is ${args.weekStartsOn === 1 ? "Monday" : "Sunday"}. Use ${unitLabel} when you write descriptions. Always store distanceMeters in meters and durationMinutes in minutes.`,
    `Rules: use 1 to ${MAX_PLAN_WEEKS} weeks, max 7 sessions per week and max ${MAX_PLAN_SESSIONS} sessions total. Every session date must be between ${args.today} and ${addDays(args.today, MAX_PLAN_WINDOW_DAYS)} in YYYY-MM-DD form. Start the plan with the athlete's next training week. Include easy days, 1-2 quality days, a long run, and at least one rest day each week. Add cutback weeks and a taper when the plan ends with a race. Put a "race" session on the race date when one is given or implied.`,
    "Keep session names short (under 70 characters) and descriptions under 280 characters. Include a warm-up and cool-down for quality sessions.",
    "Be conservative and safe: never add more than about 10 percent weekly volume, never plan more than 3 quality sessions a week, and do not give medical advice.",
  ];
  if (args.raceDate) lines.push(`The athlete's race date is ${args.raceDate}.`);
  if (args.daysPerWeek) {
    lines.push(`The athlete wants ${args.daysPerWeek} training days per week.`);
  }
  if (args.goal) {
    const option = PLAN_GOAL_OPTIONS.find((item) => item.value === args.goal);
    if (option) {
      lines.push(
        `Main goal: ${option.label} — ${option.hint} Shape the quality sessions and week focus lines to match this goal.`,
      );
    }
  }
  return lines.join("\n");
}

function buildUserPrompt(prompt: string, today: DateKey): string {
  return `Today is ${today}.\nAthlete request: ${prompt}\nReturn only the JSON plan object.`;
}

type OpenAiMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string };

type OpenAiReply = {
  choices?: Array<{ message?: { content?: unknown } }>;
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

async function requestPlanModel(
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
      throw new AiRequestError("upstream", response.status, detail);
    }
    throw new AiRequestError("upstream", response.status, detail);
  }

  let parsed: OpenAiReply;
  try {
    const raw = await response.text();
    if (raw.length > MAX_MODEL_RESPONSE_CHARS) throw new Error("Response too large.");
    parsed = JSON.parse(raw) as OpenAiReply;
  } catch {
    throw new AiRequestError("invalid_response");
  }
  const content = extractContent(parsed.choices?.[0]?.message?.content);
  if (!content) throw new AiRequestError("invalid_response");
  return content;
}

export type RunAiPlanInput = {
  prompt: string;
  today: DateKey;
  units: UnitSystem;
  weekStartsOn: 0 | 1;
  raceDate?: DateKey | null;
  daysPerWeek?: number | null;
  goal?: PlanGoal | null;
  session: SessionPayload;
  signal?: AbortSignal;
};

/** Ask the configured AI provider for a structured training plan. */
export async function runAiPlan(input: RunAiPlanInput): Promise<AiTrainingPlan> {
  const configs = resolveAiConfigs(input.session);
  if (configs.length === 0) throw new AiRequestError("not_configured");

  const raceDate =
    input.raceDate && isValidDateKey(input.raceDate) ? input.raceDate : null;
  const daysPerWeek =
    typeof input.daysPerWeek === "number" &&
    Number.isInteger(input.daysPerWeek) &&
    input.daysPerWeek >= 2 &&
    input.daysPerWeek <= 7
      ? input.daysPerWeek
      : null;

  const goal =
    input.goal && (PLAN_GOALS as readonly string[]).includes(input.goal)
      ? input.goal
      : null;

  const messages: OpenAiMessage[] = [
    {
      role: "system",
      content: buildSystemPrompt({
        today: input.today,
        units: input.units,
        weekStartsOn: input.weekStartsOn,
        raceDate,
        daysPerWeek,
        goal,
      }),
    },
    { role: "user", content: buildUserPrompt(input.prompt, input.today) },
  ];

  let content: string | null = null;
  let lastError: unknown = null;
  for (let index = 0; index < configs.length; index += 1) {
    const config = configs[index]!;
    const hasBackup = index < configs.length - 1;
    for (const model of aiModelCandidates(config)) {
      try {
        content = await requestPlanModel(
          { ...config, model },
          messages,
          input.signal,
        );
        break;
      } catch (error) {
        lastError = error;
        if (
          error instanceof AiRequestError &&
          isAiModelUnavailable(error.status ?? 0, error.detail)
        ) {
          continue;
        }
        const canUseBackup =
          hasBackup &&
          !input.signal?.aborted &&
          error instanceof AiRequestError &&
          error.kind !== "not_configured" &&
          error.kind !== "invalid_base_url";
        if (canUseBackup) break;
        throw error;
      }
    }
    if (content !== null) break;
  }
  if (content === null) {
    throw lastError ?? new AiRequestError("not_found");
  }

  const plan = parseAiPlanContent(content, input.today);
  if (!plan) throw new AiRequestError("invalid_response");
  return plan;
}
