import { z } from "zod";

/**
 * Client-safe types, storage validation, and formula helpers for
 * programmable metrics. User formulas run in a sandboxed iframe served from
 * `/api/activity-files/metric-sandbox`, never on the server.
 */

export const CUSTOM_METRICS_STORAGE_KEY = "splitline:custom-metrics:v1";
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

const customMetricSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(CUSTOM_METRIC_NAME_MAX),
  description: z.string().trim().max(CUSTOM_METRIC_DESCRIPTION_MAX),
  unit: z.string().trim().max(CUSTOM_METRIC_UNIT_MAX),
  code: z.string().min(1).max(CUSTOM_METRIC_CODE_MAX),
  updatedAt: z.string().max(40),
});

const customMetricListSchema = z.array(customMetricSchema).max(MAX_CUSTOM_METRICS);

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
- The formula is the body of a JavaScript function. Do not wrap it in a function. Do not use imports, require, fetch, DOM APIs, or async code.
- It receives two objects:
  - fit: raw second-by-second arrays from an activity file. fit.time (seconds, always numbers), fit.distance (metres), fit.heartrate, fit.watts, fit.speed (m/s), fit.cadence, fit.altitude, fit.temp, fit.latitude, fit.longitude. Every array except fit.time can contain null samples, and arrays may have different lengths.
  - summary: file stats, as title, sport, format, startedAt, durationSeconds, movingTimeSeconds, distanceMeters, averageHeartRate, maxHeartRate, averagePowerWatts, maxPowerWatts, averageSpeedMps, elevationGainMeters, calories, and trainingLoad.
- Helpers in scope (they skip nulls): mean(list), sum(list), min(list), max(list), round(value, digits), rollingMean(list, window).
- For a chart, return an array of at least 2 points shaped { x, y } with finite numbers, sorted by x ascending. For a single number, return a number. Return null when there is not enough data.
- Use seconds for x when the chart is over time and metres when it is over distance, so the axis labels format correctly. The chart treats x values from 60 to 7 days as time.
- Keep the code under 4,000 characters. Smooth noisy streams where it helps (for example with rollingMean), and handle nulls and empty arrays safely.
- Keep the code plain and readable. Add only short comments that explain the steps.

When I answer, reply with:
1. Name (60 characters or fewer)
2. Unit (16 characters or fewer, may be empty)
3. Description (160 characters or fewer, one plain sentence)
4. JavaScript formula in one fenced code block, ready to paste into the formula field.`;

/**
 * Source for the sandboxed iframe. It runs user formulas with a strict
 * self-CSP: no network, no images, no styles, only scripts and eval. The
 * parent adds `sandbox="allow-scripts"`, so the frame also has an opaque
 * origin and cannot touch the app's cookies or DOM.
 */
export const METRIC_SANDBOX_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; connect-src 'none'; img-src 'none'; style-src 'none'; base-uri 'none'; form-action 'none'">
<title>Metric sandbox</title>
</head>
<body>
<script>
(function () {
  "use strict";
  function numbers(values) {
    if (!Array.isArray(values)) return [];
    var list = [];
    for (var i = 0; i < values.length; i += 1) {
      var value = values[i];
      if (typeof value === "number" && Number.isFinite(value)) list.push(value);
    }
    return list;
  }
  function mean(values) {
    var list = numbers(values);
    if (list.length === 0) return null;
    var total = 0;
    for (var i = 0; i < list.length; i += 1) total += list[i];
    return total / list.length;
  }
  function sum(values) {
    var list = numbers(values);
    var total = 0;
    for (var i = 0; i < list.length; i += 1) total += list[i];
    return total;
  }
  function max(values) {
    var list = numbers(values);
    if (list.length === 0) return null;
    var best = list[0];
    for (var i = 1; i < list.length; i += 1) if (list[i] > best) best = list[i];
    return best;
  }
  function min(values) {
    var list = numbers(values);
    if (list.length === 0) return null;
    var best = list[0];
    for (var i = 1; i < list.length; i += 1) if (list[i] < best) best = list[i];
    return best;
  }
  function round(value, digits) {
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    var factor = Math.pow(10, typeof digits === "number" ? digits : 0);
    return Math.round(value * factor) / factor;
  }
  function rollingMean(values, window) {
    var size = Math.max(1, Math.floor(typeof window === "number" ? window : 5));
    var out = [];
    var queue = [];
    var total = 0;
    for (var i = 0; i < values.length; i += 1) {
      var value = values[i];
      if (typeof value === "number" && Number.isFinite(value)) {
        queue.push(value);
        total += value;
      } else {
        queue.push(null);
      }
      while (queue.length > size) {
        var removed = queue.shift();
        if (typeof removed === "number") total -= removed;
      }
      var count = 0;
      for (var j = 0; j < queue.length; j += 1) {
        if (typeof queue[j] === "number") count += 1;
      }
      out.push(count > 0 ? total / count : null);
    }
    return out;
  }
  function normalize(result, times) {
    if (typeof result === "number" && Number.isFinite(result)) {
      return { kind: "number", value: result };
    }
    if (!Array.isArray(result)) {
      throw new Error("The formula must return a number or an array of points.");
    }
    var points = [];
    for (var i = 0; i < result.length && points.length < ${CUSTOM_METRIC_SERIES_MAX_POINTS}; i += 1) {
      var item = result[i];
      if (typeof item === "number" && Number.isFinite(item)) {
        var x = Array.isArray(times) && typeof times[i] === "number" ? times[i] : i;
        points.push({ x: x, y: item });
      } else if (item && typeof item === "object" && typeof item.x === "number" && typeof item.y === "number" && Number.isFinite(item.x) && Number.isFinite(item.y)) {
        points.push({ x: item.x, y: item.y });
      }
    }
    if (points.length < 2) {
      throw new Error("A chart formula must return at least 2 points with numeric x and y.");
    }
    return { kind: "series", points: points };
  }
  window.addEventListener("message", function (event) {
    var data = event.data;
    if (!data || data.type !== "run") return;
    try {
      if (typeof data.code !== "string" || data.code.length === 0) {
        throw new Error("Add a formula before running.");
      }
      var fn = new Function(
        "fit",
        "summary",
        "mean",
        "sum",
        "max",
        "min",
        "round",
        "rollingMean",
        "fetch",
        "XMLHttpRequest",
        "WebSocket",
        "importScripts",
        data.code
      );
      var result = fn(
        data.fit,
        data.summary,
        mean,
        sum,
        max,
        min,
        round,
        rollingMean,
        undefined,
        undefined,
        undefined,
        undefined
      );
      var normalized = normalize(result, data.fit && data.fit.time);
      parent.postMessage({ type: "result", id: data.id, result: normalized }, "*");
    } catch (error) {
      parent.postMessage(
        {
          type: "error",
          id: data.id,
          message:
            error && typeof error.message === "string"
              ? error.message.slice(0, 300)
              : "The formula failed.",
        },
        "*"
      );
    }
  });
  parent.postMessage({ type: "ready" }, "*");
})();
</script>
</body>
</html>`;
