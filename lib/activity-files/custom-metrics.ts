import { z } from "zod";

/**
 * Client-safe types, storage validation, formula helpers, and examples for
 * programmable metrics. Formulas run on the server in a restricted JavaScript
 * evaluator (lib/activity-metrics/evaluator.ts); results are stored per
 * activity for signed-in accounts.
 */

export const CUSTOM_METRICS_STORAGE_KEY = "splitline:custom-metrics:v1";
/** Same-tab event dispatched when saved metrics change (used by account sync). */
export const CUSTOM_METRICS_CHANGE_EVENT = "splitline:custom-metrics-changed";
export const MAX_CUSTOM_METRICS = 20;
export const CUSTOM_METRIC_NAME_MAX = 60;
export const CUSTOM_METRIC_DESCRIPTION_MAX = 160;
export const CUSTOM_METRIC_UNIT_MAX = 16;
export const CUSTOM_METRIC_CODE_MAX = 4_000;
export const CUSTOM_METRIC_SERIES_MAX_POINTS = 10_000;

export type CustomMetric = {
  id: string;
  name: string;
  description: string;
  unit: string;
  /** JavaScript function body that receives `fit` and `summary`. */
  code: string;
  updatedAt: string;
};

export type CustomMetricPoint = {
  x: number;
  y: number;
};

export type CustomMetricResult =
  | { kind: "number"; value: number }
  | { kind: "series"; points: CustomMetricPoint[] };

/** Outcome of one server run: a result or a short, safe error message. */
export type CustomMetricOutcome =
  | CustomMetricResult
  | { kind: "error"; message: string };

/** One metric's saved outcome, tied to the metric definition it came from. */
export type StoredCustomMetricOutcome = {
  metricId: string;
  metricUpdatedAt: string;
  outcome: CustomMetricOutcome;
};

/** API reply for running one or more metrics on one activity or file. */
export type CustomMetricRunResponse = {
  outcomes: Array<{ metricId: string; outcome: CustomMetricOutcome }>;
  /** True when the signed-in account stored the outcomes for next time. */
  saved: boolean;
};

/** API reply with saved outcomes for one activity or file. */
export type CustomMetricStoredResponse = {
  /** False for guests, demo sessions, or when the store is not set up. */
  saved: boolean;
  results: StoredCustomMetricOutcome[];
};

/** Fit stream arrays and file summary passed to a formula. */
export type CustomMetricInput = {
  fit: {
    time: number[];
    distance: (number | null)[];
    heartrate: (number | null)[];
    watts: (number | null)[];
    speed: (number | null)[];
    cadence: (number | null)[];
    altitude: (number | null)[];
    temp: (number | null)[];
    latitude: (number | null)[];
    longitude: (number | null)[];
  };
  summary: Record<string, unknown>;
};

export const customMetricSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(CUSTOM_METRIC_NAME_MAX),
  description: z.string().trim().max(CUSTOM_METRIC_DESCRIPTION_MAX),
  unit: z.string().trim().max(CUSTOM_METRIC_UNIT_MAX),
  code: z.string().min(1).max(CUSTOM_METRIC_CODE_MAX),
  updatedAt: z.string().max(40),
});

export const customMetricListSchema = z.array(customMetricSchema).max(MAX_CUSTOM_METRICS);

/** Strict check for a synced or posted metric list. Null when anything is off. */
export function parseCustomMetricList(value: unknown): CustomMetric[] | null {
  const result = customMetricListSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** Validate one stored or returned outcome. Null when the shape is wrong. */
export function parseCustomMetricOutcome(value: unknown): CustomMetricOutcome | null {
  if (!value || typeof value !== "object") return null;
  const record = value as {
    kind?: unknown;
    value?: unknown;
    points?: unknown;
    message?: unknown;
  };
  if (record.kind === "number") {
    return typeof record.value === "number" && Number.isFinite(record.value)
      ? { kind: "number", value: record.value }
      : null;
  }
  if (record.kind === "error") {
    if (typeof record.message !== "string" || record.message.length === 0) {
      return null;
    }
    return { kind: "error", message: record.message.slice(0, 300) };
  }
  if (record.kind === "series") {
    if (!Array.isArray(record.points)) return null;
    const points: CustomMetricPoint[] = [];
    for (const item of record.points) {
      if (points.length >= CUSTOM_METRIC_SERIES_MAX_POINTS) break;
      if (!item || typeof item !== "object") continue;
      const point = item as { x?: unknown; y?: unknown };
      if (
        typeof point.x === "number" &&
        Number.isFinite(point.x) &&
        typeof point.y === "number" &&
        Number.isFinite(point.y)
      ) {
        points.push({ x: point.x, y: point.y });
      }
    }
    return points.length >= 2 ? { kind: "series", points } : null;
  }
  return null;
}

/** Read saved metrics from localStorage text. Bad data is dropped quietly. */
export function parseStoredCustomMetrics(raw: string | null): CustomMetric[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  const result = customMetricListSchema.safeParse(parsed);
  if (!result.success) {
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      const single = customMetricSchema.safeParse(item);
      return single.success ? [single.data] : [];
    });
  }
  return result.data;
}

export function serializeCustomMetrics(metrics: readonly CustomMetric[]): string {
  return JSON.stringify(metrics.slice(0, MAX_CUSTOM_METRICS));
}

export type CustomMetricExample = {
  id: string;
  name: string;
  description: string;
  unit: string;
  code: string;
};

/** Ready-to-edit starting points shown in the formula editor. */
export const CUSTOM_METRIC_EXAMPLES: readonly CustomMetricExample[] = [
  {
    id: "efficiency-factor",
    name: "Efficiency factor",
    description: "Average power divided by average heart rate.",
    unit: "W/bpm",
    code: `// fit holds the raw second-by-second arrays from the file.
// summary holds the file stats (distance, duration, averages, and so on).
const power = mean(fit.watts);
const hr = mean(fit.heartrate);
if (power === null || hr === null || hr <= 0) return null;
return round(power / hr, 2);`,
  },
  {
    id: "best-5-minute-power",
    name: "Best 5-minute power",
    description: "Highest rolling 5-minute average power in the file.",
    unit: "W",
    code: `let best = null;
let start = 0;
let sum = 0;
let count = 0;
for (let i = 0; i < fit.watts.length; i += 1) {
  const watts = fit.watts[i];
  if (typeof watts === "number") {
    sum += watts;
    count += 1;
  }
  while (fit.time[i] - fit.time[start] > 300) {
    const dropped = fit.watts[start];
    if (typeof dropped === "number") {
      sum -= dropped;
      count -= 1;
    }
    start += 1;
  }
  if (fit.time[i] - fit.time[0] >= 300 && count > 0) {
    const average = sum / count;
    if (best === null || average > best) best = average;
  }
}
return best === null ? null : Math.round(best);`,
  },
  {
    id: "time-above-160",
    name: "Time above 160 bpm",
    description: "Minutes spent with heart rate at or above 160 bpm.",
    unit: "min",
    code: `let seconds = 0;
for (let i = 1; i < fit.heartrate.length; i += 1) {
  const hr = fit.heartrate[i];
  if (typeof hr === "number" && hr >= 160) {
    seconds += fit.time[i] - fit.time[i - 1];
  }
}
return round(seconds / 60, 1);`,
  },
  {
    id: "cardiac-drift",
    name: "Cardiac drift",
    description: "Percent rise in heart rate per unit of speed from first half to second half.",
    unit: "%",
    code: `let half = 0;
for (let i = 0; i < fit.time.length; i += 1) {
  if (fit.time[i] >= fit.time[fit.time.length - 1] / 2) {
    half = i;
    break;
  }
}
const ratio = (from, to) => {
  let speed = 0;
  let speedCount = 0;
  let hr = 0;
  let hrCount = 0;
  for (let i = from; i < to; i += 1) {
    const s = fit.speed[i];
    const h = fit.heartrate[i];
    if (typeof s === "number" && s > 0) {
      speed += s;
      speedCount += 1;
    }
    if (typeof h === "number") {
      hr += h;
      hrCount += 1;
    }
  }
  if (speedCount === 0 || hrCount === 0) return null;
  return (hr / hrCount) / (speed / speedCount);
};
const first = ratio(0, half);
const second = ratio(half, fit.time.length);
if (first === null || second === null || first <= 0) return null;
return round((second / first - 1) * 100, 1);`,
  },
  {
    id: "smoothed-heart-rate",
    name: "Smoothed heart rate",
    description: "Rolling average heart rate chart over time.",
    unit: "bpm",
    code: `// Return a list of points for a custom chart.
const smooth = rollingMean(fit.heartrate, 15);
return smooth.map((hr, i) => ({ x: fit.time[i], y: hr }));`,
  },
];

/**
 * Prompt for the "Copy AI prompt" button in Custom metrics. It tells the AI
 * to find out what chart the athlete wants before it writes any code, and
 * gives it the same context the formula editor has.
 */
export const CUSTOM_METRIC_AI_PROMPT = `You are helping me write a custom metric formula for the Custom metrics page on zone2.fyi.

First, ask me what I want the chart to show. Ask short, concrete questions: what the chart is for, the metric or story it should show, what goes on the x-axis (elapsed time in seconds, distance in metres, or sample index), and the unit for the y-axis. If my idea would not make a useful chart, say so and suggest a clearer one. Wait for my answers before you write any code.

Context for the formula you write:
- The formula is the body of a JavaScript function that runs on the zone2.fyi server in a restricted JavaScript engine. Do not wrap it in a function. Do not use imports, require, fetch, DOM APIs, async code, classes, "new", template strings, spread ("..."), or destructuring.
- It receives two objects:
  - fit: raw second-by-second arrays from an activity file. fit.time (seconds, always numbers), fit.distance (metres), fit.heartrate, fit.watts, fit.speed (m/s), fit.cadence, fit.altitude, fit.temp, fit.latitude, fit.longitude. Every array except fit.time can contain null samples, and arrays may have different lengths.
  - summary: activity stats, as title, sport, format, startedAt, durationSeconds, movingTimeSeconds, distanceMeters, averageHeartRate, maxHeartRate, averagePowerWatts, maxPowerWatts, averageSpeedMps, elevationGainMeters, calories, and trainingLoad.
- Helpers in scope (they skip nulls): mean(list), sum(list), min(list), max(list), round(value, digits), rollingMean(list, window). Math and Number methods such as Math.round, Math.min, Math.max, and Number.isFinite are available, along with isFinite(value). Plain JavaScript works for const/let, if/else, for, for...of, while, functions, arrow functions, ternary, and the usual array methods (map, filter, reduce, forEach, some, every, find, findIndex, includes, slice, join, sort) and string methods (toLowerCase, toUpperCase, trim, split, includes, startsWith, endsWith, slice, replace).
- Server limits: each run gets about two seconds of work, arrays can hold up to 150,000 items, and a chart can return at most 10,000 points.
- For a chart, return an array of at least 2 points shaped { x, y } with finite numbers, sorted by x ascending. For a single number, return a number. Return null when there is not enough data.
- Use seconds for x when the chart is over time and metres when it is over distance, so the axis labels format correctly. The chart treats x values from 60 to 7 days as time.
- Keep the code under 4,000 characters. Smooth noisy streams where it helps (for example with rollingMean), and handle nulls and empty arrays safely.

When I answer, reply with:
1. Name (60 characters or fewer)
2. Unit (16 characters or fewer, may be empty)
3. Description (160 characters or fewer, one plain sentence)
4. JavaScript formula in one fenced code block, ready to paste into the formula field.`;
