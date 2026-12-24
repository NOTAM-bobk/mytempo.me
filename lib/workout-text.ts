import { isValidDateKey, MAX_DATE_KEY, MIN_DATE_KEY } from "@/lib/date-keys";
import {
  GARMIN_WORKOUT_SPORTS,
  buildGarminWorkoutPlan,
  defaultWorkoutForm,
  parsePace,
  workoutPlanSchema,
  type GarminWorkoutDuration,
  type GarminWorkoutPlan,
  type GarminWorkoutSimpleStep,
  type GarminWorkoutSimpleStepKind,
  type GarminWorkoutStep,
  type GarminWorkoutTarget,
  type WorkoutFormErrors,
  type WorkoutFormValues,
} from "@/lib/garmin-mcp/workout-spec";
import {
  metersToDisplayDistance,
  type UnitSystem,
} from "@/lib/units";

/** Example text for the fast workout builder. */
export const WORKOUT_TEXT_EXAMPLE = [
  "- 10m 60%",
  "5x 3m 105% 2m 50%",
  "- 10m 50%",
].join("\n");

export type WorkoutTextLineError = {
  line: number;
  message: string;
};

export type WorkoutTextParseResult =
  | { ok: true; steps: GarminWorkoutStep[] }
  | { ok: false; errors: WorkoutTextLineError[] };

type ParsedSimpleStep = {
  duration: GarminWorkoutDuration;
  target?: GarminWorkoutTarget;
};

type DurationParse =
  | { kind: "duration"; duration: GarminWorkoutDuration }
  | { kind: "error"; message: string };

type TargetParse =
  | { matched: false }
  | { matched: true; target?: GarminWorkoutTarget; error?: string };

const TIME_TOKEN =
  /^(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m(?:in)?)?(?:(\d+(?:\.\d+)?)s(?:ec)?)?$/i;
const DISTANCE_TOKEN =
  /^(\d+(?:\.\d+)?)(km|mi|miles?|kilometers?|mtr|meters?)$/i;

/**
 * Map an effort percentage to a heart-rate zone. The ranges follow the usual
 * five-zone scale, so 60% is Z2, 50% is Z1, and 105% is Z5.
 */
export function percentToZone(percent: number): number {
  if (percent < 56) return 1;
  if (percent < 76) return 2;
  if (percent < 88) return 3;
  if (percent <= 100) return 4;
  return 5;
}

function parseDurationToken(token: string): DurationParse | null {
  const distance = DISTANCE_TOKEN.exec(token);
  if (distance) {
    const value = Number(distance[1]);
    const unit = (distance[2] ?? "").toLowerCase();
    let meters = value;
    if (unit === "km" || unit.startsWith("kilometer")) meters = value * 1_000;
    else if (unit === "mi" || unit.startsWith("mile")) meters = value * 1_609.344;
    const rounded = Math.round(meters * 10) / 10;
    if (!Number.isFinite(rounded) || rounded < 1 || rounded > 1_000_000) {
      return {
        kind: "error",
        message: "Use a distance from 1 mtr to 1,000 km.",
      };
    }
    return { kind: "duration", duration: { type: "distance", meters: rounded } };
  }

  const time = TIME_TOKEN.exec(token);
  if (time && (time[1] || time[2] || time[3])) {
    const hours = Number(time[1] ?? 0);
    const minutes = Number(time[2] ?? 0);
    const seconds = Number(time[3] ?? 0);
    const total = Math.round(hours * 3_600 + minutes * 60 + seconds);
    if (!Number.isFinite(total) || total < 5 || total > 86_400) {
      return {
        kind: "error",
        message: "Use a time from 5s to 24h.",
      };
    }
    return { kind: "duration", duration: { type: "time", seconds: total } };
  }

  return null;
}

function parseTargetToken(token: string): TargetParse {
  const percent = /^(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?%$/.exec(token);
  if (percent) {
    const low = Number(percent[1]);
    const high = percent[2] !== undefined ? Number(percent[2]) : low;
    const value = (low + high) / 2;
    if (!Number.isFinite(value) || value < 20 || value > 200) {
      return {
        matched: true,
        error: "Use a percentage from 20% to 200%.",
      };
    }
    return {
      matched: true,
      target: { type: "heart_rate_zone", zone: percentToZone(value) },
    };
  }

  const zone = /^z([1-5])$/i.exec(token);
  if (zone) {
    return {
      matched: true,
      target: { type: "heart_rate_zone", zone: Number(zone[1]) },
    };
  }

  const pace = /^(\d{1,2}:\d{2})(?:-(\d{1,2}:\d{2}))?(?:\/km)?$/i.exec(token);
  if (pace) {
    const fastest = pace[1] ?? "";
    const slowest = pace[2] ?? fastest;
    if (parsePace(fastest) === null || parsePace(slowest) === null) {
      return {
        matched: true,
        error: "Use a pace like 4:30 or 4:30-4:45/km.",
      };
    }
    if (parsePace(fastest)! > parsePace(slowest)!) {
      return {
        matched: true,
        error: "Put the faster pace first, like 4:30-4:45.",
      };
    }
    return {
      matched: true,
      target: { type: "pace", fastest, slowest },
    };
  }

  return { matched: false };
}

function parseStepSequence(
  input: string,
  line: number,
):
  | { ok: true; steps: ParsedSimpleStep[] }
  | { ok: false; error: WorkoutTextLineError } {
  const tokens = input
    .replace(/[(),+]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0 && token !== "/");

  const steps: ParsedSimpleStep[] = [];
  let current: ParsedSimpleStep | null = null;

  for (const token of tokens) {
    const duration = parseDurationToken(token);
    if (duration) {
      if (duration.kind === "error") {
        return { ok: false, error: { line, message: duration.message } };
      }
      if (current) steps.push(current);
      current = { duration: duration.duration };
      continue;
    }

    if (!current) {
      return {
        ok: false,
        error: {
          line,
          message: `"${token}" is not a duration. Start each step with a time like 10m or a distance like 1km.`,
        },
      };
    }

    if (current.target) {
      return {
        ok: false,
        error: {
          line,
          message: `"${token}" comes after a target. Start a new step with a time like 10m.`,
        },
      };
    }

    const target = parseTargetToken(token);
    if (!target.matched) {
      return {
        ok: false,
        error: {
          line,
          message: `"${token}" is not a target. Use a percentage like 60%, a zone like Z2, or a pace like 4:30-4:45.`,
        },
      };
    }
    if (target.error) {
      return { ok: false, error: { line, message: target.error } };
    }
    if (target.target) current.target = target.target;
  }

  if (current) steps.push(current);

  if (steps.length === 0) {
    return {
      ok: false,
      error: { line, message: "Add a step like 10m 60%." },
    };
  }

  return { ok: true, steps };
}

function toSimpleStep(
  step: ParsedSimpleStep,
  kind: GarminWorkoutSimpleStepKind,
): GarminWorkoutSimpleStep {
  return {
    kind,
    duration: step.duration,
    ...(step.target ? { target: step.target } : {}),
  };
}

function isEasyTarget(target: GarminWorkoutTarget | undefined): boolean {
  if (!target) return true;
  return target.type === "heart_rate_zone" && target.zone <= 2;
}

function stripBullet(line: string): string {
  return line
    .trim()
    .replace(/^[-*•]\s*/, "")
    .trim();
}

const REPEAT_PATTERN = /^(\d+)\s*[x×]\s*(.*)$/i;

/**
 * Parse plain-text workout steps, for example:
 *
 *   - 10m 60%
 *   5x 3m 105% 2m 50%
 *   - 10m 50%
 *
 * A line can be a step (`10m 60%`), an inline repeat (`5x 3m 105% 2m 50%`),
 * or a repeat header (`5x`) that applies to the lines below it until a blank
 * line. Units: s, m, h for time; mtr, km, mi for distance. Targets: percent
 * (mapped to a heart-rate zone), Z1 to Z5, or a pace like 4:30-4:45/km.
 */
export function parseWorkoutText(raw: string): WorkoutTextParseResult {
  const lines = raw.split(/\r?\n/);
  const errors: WorkoutTextLineError[] = [];
  const top: Array<{ line: number; step: GarminWorkoutStep }> = [];
  let index = 0;

  while (index < lines.length) {
    const lineNumber = index + 1;
    const cleaned = stripBullet(lines[index] ?? "");
    index += 1;
    if (!cleaned || cleaned.startsWith("#")) continue;

    const repeat = REPEAT_PATTERN.exec(cleaned);
    if (repeat) {
      const times = Number(repeat[1]);
      const rest = (repeat[2] ?? "").trim();
      if (!Number.isInteger(times) || times < 1 || times > 20) {
        errors.push({ line: lineNumber, message: "Use 1 to 20 repeats, like 5x." });
        if (!rest) {
          while (index < lines.length && stripBullet(lines[index] ?? "")) {
            index += 1;
          }
        }
        continue;
      }

      if (rest) {
        const parsed = parseStepSequence(rest, lineNumber);
        if (!parsed.ok) {
          errors.push(parsed.error);
          continue;
        }
        if (parsed.steps.length > 4) {
          errors.push({
            line: lineNumber,
            message: "A repeat holds up to 4 steps.",
          });
          continue;
        }
        top.push({
          line: lineNumber,
          step: {
            kind: "repeat",
            times,
            steps: parsed.steps.map((step, stepIndex) =>
              toSimpleStep(
                step,
                stepIndex % 2 === 0 ? "interval" : "recovery",
              ),
            ),
          },
        });
        continue;
      }

      // Block form: read the steps below until a blank line or the next repeat.
      const block: ParsedSimpleStep[] = [];
      let blockError = false;
      while (index < lines.length) {
        const nextNumber = index + 1;
        const nextCleaned = stripBullet(lines[index] ?? "");
        if (!nextCleaned) {
          index += 1;
          break;
        }
        if (nextCleaned.startsWith("#")) {
          index += 1;
          continue;
        }
        if (REPEAT_PATTERN.test(nextCleaned)) break;
        const parsed = parseStepSequence(nextCleaned, nextNumber);
        index += 1;
        if (!parsed.ok) {
          errors.push(parsed.error);
          blockError = true;
          continue;
        }
        if (parsed.steps.length !== 1) {
          errors.push({
            line: nextNumber,
            message:
              "Put one step on each line inside a repeat, or write them after 5x on one line.",
          });
          blockError = true;
          continue;
        }
        block.push(parsed.steps[0]!);
      }

      if (blockError) continue;
      if (block.length === 0) {
        errors.push({
          line: lineNumber,
          message:
            "Add at least one step under 5x, or write it on the same line like 5x 3m 105% 2m 50%.",
        });
        continue;
      }
      if (block.length > 4) {
        errors.push({
          line: lineNumber,
          message: "A repeat holds up to 4 steps.",
        });
        continue;
      }
      top.push({
        line: lineNumber,
        step: {
          kind: "repeat",
          times,
          steps: block.map((step, stepIndex) =>
            toSimpleStep(
              step,
              stepIndex % 2 === 0 ? "interval" : "recovery",
            ),
          ),
        },
      });
      continue;
    }

    const parsed = parseStepSequence(cleaned, lineNumber);
    if (!parsed.ok) {
      errors.push(parsed.error);
      continue;
    }
    if (parsed.steps.length > 1) {
      errors.push({
        line: lineNumber,
        message:
          "Put one step per line, or start with 5x to repeat the steps on this line.",
      });
      continue;
    }
    top.push({
      line: lineNumber,
      step: toSimpleStep(parsed.steps[0]!, "interval"),
    });
  }

  if (errors.length > 0) {
    return {
      ok: false,
      errors: [...errors].sort((a, b) => a.line - b.line),
    };
  }

  if (top.length === 0) {
    return {
      ok: false,
      errors: [{ line: 1, message: "Add at least one step, like 10m 60%." }],
    };
  }

  // Label easy first and last steps as warm up and cool down so the preview
  // and exported intervals.icu text read like a normal session.
  const first = top[0]?.step;
  const last = top[top.length - 1]?.step;
  if (first && first.kind !== "repeat" && isEasyTarget(first.target)) {
    first.kind = "warmup";
  }
  if (
    top.length > 1 &&
    last &&
    last.kind !== "repeat" &&
    isEasyTarget(last.target)
  ) {
    last.kind = "cooldown";
  }

  return { ok: true, steps: top.map((entry) => entry.step) };
}

export type TextWorkoutBuildResult =
  | { ok: true; plan: GarminWorkoutPlan }
  | {
      ok: false;
      errors: WorkoutFormErrors;
      lineErrors: WorkoutTextLineError[];
      planErrors: string[];
    };

/**
 * Combine the builder metadata (name, sport, date, notes) with plain-text
 * steps into a validated workout plan.
 */
export function buildWorkoutPlanFromText(
  form: WorkoutFormValues,
  text: string,
): TextWorkoutBuildResult {
  const errors: WorkoutFormErrors = {};

  const name = form.name.trim();
  if (name.length === 0) errors.name = "Add a name for the workout.";
  else if (name.length > 120) {
    errors.name = "Keep the name to 120 characters or fewer.";
  }

  const scheduleDate = form.scheduleDate.trim();
  if (
    scheduleDate &&
    (!isValidDateKey(scheduleDate) ||
      scheduleDate < MIN_DATE_KEY ||
      scheduleDate > MAX_DATE_KEY)
  ) {
    errors.scheduleDate = "Choose a valid date.";
  }

  const description = form.description.trim();
  if (description.length > 500) {
    errors.description = "Keep the notes to 500 characters or fewer.";
  }

  const parsed = parseWorkoutText(text);
  if (!parsed.ok) {
    return { ok: false, errors, lineErrors: parsed.errors, planErrors: [] };
  }

  const sport = (GARMIN_WORKOUT_SPORTS as readonly string[]).includes(
    form.sport,
  )
    ? form.sport
    : "running";

  const checked = workoutPlanSchema.safeParse({
    name,
    sport,
    ...(description ? { description } : {}),
    scheduleDate: scheduleDate || null,
    steps: parsed.steps,
  });
  if (!checked.success) {
    const planErrors = [
      ...new Set(checked.error.issues.map((issue) => issue.message)),
    ];
    return { ok: false, errors, lineErrors: [], planErrors };
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, lineErrors: [], planErrors: [] };
  }

  return { ok: true, plan: checked.data as GarminWorkoutPlan };
}

export type WorkoutPlanToFormResult =
  | { ok: true; form: WorkoutFormValues }
  | { ok: false; message: string };

const UNSUPPORTED_TEXT_WORKOUT =
  "Saved workouts hold one warm-up, one interval set, and one cool-down. Use Export .zwo or Copy steps for this workout.";

function formatFormNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Math.round(value * 100) / 100);
}

/**
 * Convert a text-built plan into the manual builder form so it can be saved
 * to a local or coach workout library. Workouts outside the form's shape
 * (one warm-up, one interval set, one cool-down) return a clear message.
 */
export function workoutPlanToForm(
  plan: GarminWorkoutPlan,
  base: WorkoutFormValues,
  unitSystem: UnitSystem,
): WorkoutPlanToFormResult {
  const unsupported = (message = UNSUPPORTED_TEXT_WORKOUT) =>
    ({ ok: false, message }) as const;

  const form: WorkoutFormValues = {
    ...defaultWorkoutForm(),
    ...base,
    name: plan.name,
    sport: plan.sport,
    scheduleDate: plan.scheduleDate ?? "",
    description: plan.description ?? "",
    warmupMinutes: "0",
    warmupZone: "0",
    warmupPaceFast: "",
    warmupPaceSlow: "",
    cooldownMinutes: "0",
    cooldownZone: "0",
    cooldownPaceFast: "",
    cooldownPaceSlow: "",
    repeats: "1",
    intervalMode: "time",
    intervalMinutes: "5",
    intervalDistance: "1",
    intervalTarget: "none",
    intervalZone: "3",
    paceFast: "4:30",
    paceSlow: "4:45",
    recoveryMinutes: "0",
    recoveryZone: "0",
  };

  const remaining = [...plan.steps];

  const first = remaining[0];
  if (first && first.kind === "warmup") {
    if (first.duration.type !== "time") {
      return unsupported(
        "Saved workouts need a warm-up measured in minutes. Use Export .zwo or Copy steps for this workout.",
      );
    }
    const minutes = first.duration.seconds / 60;
    if (minutes < 1 || minutes > 300) {
      return unsupported(
        "Saved workouts need a warm-up from 1 to 300 minutes. Use Export .zwo or Copy steps for this workout.",
      );
    }
    form.warmupMinutes = formatFormNumber(minutes);
    if (first.target?.type === "heart_rate_zone") {
      form.warmupZone = String(first.target.zone);
    } else if (first.target?.type === "pace") {
      form.warmupPaceFast = first.target.fastest;
      form.warmupPaceSlow = first.target.slowest;
    }
    remaining.shift();
  }

  const last = remaining[remaining.length - 1];
  if (last && last.kind === "cooldown") {
    if (last.duration.type !== "time") {
      return unsupported(
        "Saved workouts need a cool-down measured in minutes. Use Export .zwo or Copy steps for this workout.",
      );
    }
    const minutes = last.duration.seconds / 60;
    if (minutes < 1 || minutes > 300) {
      return unsupported(
        "Saved workouts need a cool-down from 1 to 300 minutes. Use Export .zwo or Copy steps for this workout.",
      );
    }
    form.cooldownMinutes = formatFormNumber(minutes);
    if (last.target?.type === "heart_rate_zone") {
      form.cooldownZone = String(last.target.zone);
    } else if (last.target?.type === "pace") {
      form.cooldownPaceFast = last.target.fastest;
      form.cooldownPaceSlow = last.target.slowest;
    }
    remaining.pop();
  }

  if (remaining.length !== 1) return unsupported();

  const main = remaining[0]!;
  let intervalStep: GarminWorkoutSimpleStep;
  let recoveryStep: GarminWorkoutSimpleStep | null = null;
  let times = 1;

  if (main.kind === "repeat") {
    times = main.times;
    if (times < 1 || times > 20) return unsupported();
    const inner = main.steps;
    if (inner.length === 0 || inner.length > 2) return unsupported();
    intervalStep = inner[0]!;
    if (intervalStep.kind !== "interval") return unsupported();
    if (inner[1]) {
      recoveryStep = inner[1];
      if (recoveryStep.kind !== "recovery" && recoveryStep.kind !== "rest") {
        return unsupported();
      }
    }
  } else {
    if (main.kind !== "interval") return unsupported();
    intervalStep = main;
  }

  if (times === 1 && recoveryStep) {
    return unsupported(
      "Saved workouts need two or more repeats to keep a recovery step. Use Export .zwo or Copy steps for this workout.",
    );
  }

  form.repeats = String(times);

  if (intervalStep.duration.type === "time") {
    const minutes = intervalStep.duration.seconds / 60;
    if (minutes < 0.5 || minutes > 600) {
      return unsupported(
        "Saved workouts need an interval from 0.5 to 600 minutes. Use Export .zwo or Copy steps for this workout.",
      );
    }
    form.intervalMode = "time";
    form.intervalMinutes = formatFormNumber(minutes);
  } else if (intervalStep.duration.type === "distance") {
    const value = metersToDisplayDistance(
      intervalStep.duration.meters,
      unitSystem,
    );
    const rounded = Math.round(value * 100) / 100;
    const unit = unitSystem === "imperial" ? "mi" : "km";
    const limit = unitSystem === "imperial" ? 621 : 1000;
    if (rounded <= 0 || rounded > limit) {
      return unsupported(
        `Saved workouts need an interval up to ${limit} ${unit}. Use Export .zwo or Copy steps for this workout.`,
      );
    }
    form.intervalMode = "distance";
    form.intervalDistance = String(rounded);
  } else {
    return unsupported(
      "Saved workouts need an interval with a set time or distance. Use Export .zwo or Copy steps for this workout.",
    );
  }

  if (intervalStep.target?.type === "heart_rate_zone") {
    form.intervalTarget = "zone";
    form.intervalZone = String(intervalStep.target.zone);
  } else if (intervalStep.target?.type === "pace") {
    form.intervalTarget = "pace";
    form.paceFast = intervalStep.target.fastest;
    form.paceSlow = intervalStep.target.slowest;
  } else {
    form.intervalTarget = "none";
  }

  if (times > 1 && recoveryStep) {
    if (recoveryStep.duration.type === "lap_button") {
      form.recoveryMinutes = "0";
    } else if (recoveryStep.duration.type === "time") {
      const minutes = recoveryStep.duration.seconds / 60;
      if (minutes < 0 || minutes > 180) {
        return unsupported(
          "Saved workouts need a recovery from 0 to 180 minutes. Use Export .zwo or Copy steps for this workout.",
        );
      }
      form.recoveryMinutes = formatFormNumber(minutes);
      if (recoveryStep.target) {
        if (recoveryStep.target.type !== "heart_rate_zone") {
          return unsupported(
            "Saved workouts support a heart-rate zone for recovery. Use Export .zwo or Copy steps for this workout.",
          );
        }
        form.recoveryZone = String(recoveryStep.target.zone);
      }
    } else {
      return unsupported(
        "Saved workouts use a time or lap button for recovery. Use Export .zwo or Copy steps for this workout.",
      );
    }
  } else if (times > 1) {
    form.recoveryMinutes = "0";
  }

  const checked = buildGarminWorkoutPlan(form, unitSystem);
  if (!checked.ok) {
    const message = Object.values(checked.errors)[0];
    return unsupported(
      message ?? "Check the workout text and try again.",
    );
  }

  return { ok: true, form };
}
