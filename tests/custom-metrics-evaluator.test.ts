import { describe, expect, it } from "vitest";
import {
  CUSTOM_METRIC_EXAMPLES,
  type CustomMetricInput,
} from "@/lib/activity-files/custom-metrics";
import {
  CustomMetricError,
  evaluateCustomMetric,
} from "@/lib/activity-metrics/evaluator";

/**
 * 10-minute 1 Hz ride with known values:
 * - heart rate 140 bpm for the first 5 minutes, 165 bpm for the last 5.
 * - 200 W, 3 m/s, 85 rpm, 100 m altitude, 12 C everywhere.
 * - time 0..599, distance 3 * time.
 */
function makeFit(): CustomMetricInput["fit"] {
  const count = 600;
  const time: number[] = [];
  const distance: (number | null)[] = [];
  const heartrate: (number | null)[] = [];
  const watts: (number | null)[] = [];
  const speed: (number | null)[] = [];
  const cadence: (number | null)[] = [];
  const altitude: (number | null)[] = [];
  const temp: (number | null)[] = [];
  const latitude: (number | null)[] = [];
  const longitude: (number | null)[] = [];
  for (let index = 0; index < count; index += 1) {
    time.push(index);
    distance.push(index * 3);
    heartrate.push(index < 300 ? 140 : 165);
    watts.push(200);
    speed.push(3);
    cadence.push(85);
    altitude.push(100);
    temp.push(12);
    latitude.push(40 + index * 0.00001);
    longitude.push(-105);
  }
  return {
    time,
    distance,
    heartrate,
    watts,
    speed,
    cadence,
    altitude,
    temp,
    latitude,
    longitude,
  };
}

const SUMMARY: Record<string, unknown> = {
  title: "Morning ride",
  sport: "Ride",
  format: "fit",
  durationSeconds: 600,
  movingTimeSeconds: 600,
  distanceMeters: 1797,
  averageHeartRate: 152.5,
  trainingLoad: 42,
  labels: ["tempo", "morning"],
};

function run(code: string, fit: CustomMetricInput["fit"] = makeFit()) {
  return evaluateCustomMetric({ code, fit, summary: SUMMARY });
}

function errorFor(code: string): string {
  try {
    run(code);
  } catch (error) {
    expect(error).toBeInstanceOf(CustomMetricError);
    return (error as Error).message;
  }
  throw new Error("Expected the formula to fail.");
}

describe("custom metric examples on the server evaluator", () => {
  it("efficiency factor returns mean power over mean heart rate", () => {
    // mean watts 200, mean heart rate (140 * 300 + 165 * 300) / 600 = 152.5.
    expect(run(CUSTOM_METRIC_EXAMPLES[0]!.code)).toEqual({
      kind: "number",
      value: 1.31,
    });
  });

  it("best 5-minute power finds the rolling window average", () => {
    expect(run(CUSTOM_METRIC_EXAMPLES[1]!.code)).toEqual({
      kind: "number",
      value: 200,
    });
  });

  it("time above 160 bpm adds the seconds above the threshold", () => {
    expect(run(CUSTOM_METRIC_EXAMPLES[2]!.code)).toEqual({
      kind: "number",
      value: 5,
    });
  });

  it("cardiac drift compares the two halves", () => {
    // First half ratio 140 / 3, second half 165 / 3 -> +17.857%.
    expect(run(CUSTOM_METRIC_EXAMPLES[3]!.code)).toEqual({
      kind: "number",
      value: 17.9,
    });
  });

  it("smoothed heart rate returns one chart point per sample", () => {
    const result = run(CUSTOM_METRIC_EXAMPLES[4]!.code);
    expect(result.kind).toBe("series");
    if (result.kind !== "series") return;
    expect(result.points).toHaveLength(600);
    expect(result.points[0]).toEqual({ x: 0, y: 140 });
    expect(result.points[299]).toEqual({ x: 299, y: 140 });
    // Index 300: 14 samples of 140 and one of 165 in the 15-sample window.
    expect(result.points[300]!.x).toBe(300);
    expect(result.points[300]!.y).toBeCloseTo((14 * 140 + 165) / 15, 10);
    expect(result.points[599]).toEqual({ x: 599, y: 165 });
  });

  it("returns a clear error when an example has no usable data", () => {
    const fit = makeFit();
    fit.watts = fit.watts.map(() => null);
    expect(() => run(CUSTOM_METRIC_EXAMPLES[0]!.code, fit)).toThrow(
      "The formula must return a number or an array of points.",
    );
    expect(() => run(CUSTOM_METRIC_EXAMPLES[0]!.code, fit)).toThrow(
      CustomMetricError,
    );
  });
});

describe("custom metric evaluator language support", () => {
  it("supports arrays, objects, closures, and common array methods", () => {
    expect(
      run(`
        const double = (x) => x * 2;
        const xs = [1, 2, 3, 4].map(double).filter((x) => x > 4);
        const total = xs.reduce((acc, x) => acc + x, 0);
        return { value: total, label: "sum" }.value;
      `),
    ).toEqual({ kind: "number", value: 14 });
    expect(
      run(`
        const list = [5, 3, 9, 1];
        const found = list.find((x) => x > 4);
        const has = list.includes(9);
        const sorted = list.slice().sort((a, b) => a - b);
        const first = sorted[0];
        const last = sorted.at(-1);
        const joined = sorted.join("-");
        const index = list.indexOf(3);
        const every = list.every((x) => x > 0);
        const some = list.some((x) => x > 8);
        return (
          (found === 5 ? 1 : 0) +
          (has ? 10 : 0) +
          first +
          last +
          (joined === "1-3-5-9" ? 100 : 0) +
          index * 1000 +
          (every ? 10000 : 0) +
          (some ? 100000 : 0)
        );
      `),
    ).toEqual({ kind: "number", value: 111121 });
  });

  it("supports for, for...of, while, do...while, break, and continue", () => {
    expect(
      run(`
        let total = 0;
        for (let i = 0; i < 10; i += 1) {
          if (i % 2 === 0) continue;
          total += i;
        }
        for (const value of [1, 2, 3, 4]) {
          if (value === 4) break;
          total += value;
        }
        let n = 0;
        while (n < 3) n += 1;
        do { n += 1; } while (n < 5);
        return total + n; // 25 + 6 + 5 = 36
      `),
    ).toEqual({ kind: "number", value: 36 });
  });

  it("supports functions, recursion, and lexical scope", () => {
    expect(
      run(`
        function fact(n) {
          if (n <= 1) return 1;
          return n * fact(n - 1);
        }
        const add = (a) => (b) => a + b;
        const make = () => {
          let count = 0;
          return () => {
            count += 1;
            return count;
          };
        };
        const next = make();
        next();
        next();
        return fact(5) + add(2)(3) + next(); // 120 + 5 + 3
      `),
    ).toEqual({ kind: "number", value: 128 });
  });

  it("supports strings, numbers, Math, and helpers", () => {
    expect(
      run(`
        const label = "  Zone2 Ride  ".trim().toLowerCase().split(" ");
        const fixed = (1.2345).toFixed(2);
        const upper = "abc".toUpperCase();
        const starts = "hello".startsWith("he");
        const replaced = "a-b-c".replaceAll("-", "_");
        const repeated = "x".repeat(3);
        const rounded = round(2.71828, 3);
        const mx = Math.max(1, 9, 4);
        const mn = min([3, 1, 2]);
        const sm = sum([1, 2, null, 3]);
        const gm = mean([2, 4, 6]);
        const total = label.length + fixed.length + upper.length + repeated.length + replaced.length;
        return total + rounded + mx + mn + sm + gm + (starts ? 100 : 0);
      `),
    ).toEqual({
      kind: "number",
      value: (2 + 4 + 3 + 3 + 5) + 2.718 + 9 + 1 + 6 + 4 + 100,
    });
  });

  it("supports logical, nullish, ternary, and compound operators", () => {
    expect(
      run(`
        const a = null ?? 4;
        const b = 0 || 7;
        const c = 2 && 3;
        const d = a > 3 ? 10 : 20;
        let e = 5;
        e **= 2;
        e -= 5;
        const f = 2 ** 3 ** 2; // right associative: 2 ** 9
        return a + b + c + d + e + (f === 512 ? 1 : 0) + (typeof fit.time) .length;
      `),
    ).toEqual({
      kind: "number",
      value: 4 + 7 + 3 + 10 + 20 + 1 + 6,
    });
  });

  it("reads fit arrays and summary fields without changing the input", () => {
    const fit = makeFit();
    const result = evaluateCustomMetric({
      code: `
        fit.watts[0] = 9999;
        return summary.distanceMeters + fit.distance[10] + summary.labels.length;
      `,
      fit,
      summary: SUMMARY,
    });
    expect(result).toEqual({ kind: "number", value: 1797 + 30 + 2 });
    expect(fit.watts[0]).toBe(200);
  });

  it("accepts a plain list of numbers as a chart over sample time", () => {
    expect(run("return [10, 20, 30];")).toEqual({
      kind: "series",
      points: [
        { x: 0, y: 10 },
        { x: 1, y: 20 },
        { x: 2, y: 30 },
      ],
    });
  });

  it("accepts x/y objects and keeps only finite numeric points", () => {
    expect(
      run(`
        return [
          { x: fit.distance[0], y: 1 },
          { x: 10, y: 2 },
          { x: "no", y: 3 },
          { y: 4 },
          [1, 2],
        ];
      `),
    ).toEqual({
      kind: "series",
      points: [
        { x: 0, y: 1 },
        { x: 10, y: 2 },
      ],
    });
  });

  it("limits chart output to 10,000 points", () => {
    const result = run(`
      const out = [];
      for (let i = 0; i < 20000; i += 1) out.push({ x: i, y: i });
      return out;
    `);
    expect(result.kind).toBe("series");
    if (result.kind === "series") expect(result.points).toHaveLength(10_000);
  });

  it("uses rollingMean with a moving window and skips nulls", () => {
    expect(
      run(`
        const meanValues = rollingMean([1, null, 3, 5, 7], 2);
        return meanValues.map((value, index) => ({ x: index, y: value ?? -1 }));
      `),
    ).toEqual({
      kind: "series",
      points: [
        { x: 0, y: 1 },
        { x: 1, y: 1 },
        { x: 2, y: 3 },
        { x: 3, y: 4 },
        { x: 4, y: 6 },
      ],
    });
  });
});

describe("custom metric evaluator safety and errors", () => {
  it("reports syntax errors with a line number", () => {
    expect(errorFor("const x = 1;\nreturn x +;")).toContain("Syntax error on line 2");
    expect(errorFor("return (1 + 2;")).toContain("Syntax error");
    expect(errorFor("const a = `x`;")).toContain("template strings are not supported");
    expect(errorFor("return new Date();")).toContain('"new" is not supported');
    expect(errorFor("class A {}")).toContain('"class" is not supported');
    expect(errorFor("return 1 +")).toContain("Syntax error");
    expect(errorFor("const s = 'open;")).toContain("string is not closed");
  });

  it("has no network, timers, or host globals in scope", () => {
    expect(errorFor('return fetch("https://example.com");')).toBe(
      "fetch is not defined.",
    );
    expect(errorFor("return globalThis;")).toBe("globalThis is not defined.");
    expect(errorFor("return process.env;")).toBe("process is not defined.");
    expect(errorFor("return Function('return 1')();")).toBe(
      "Function is not defined.",
    );
    expect(errorFor("return eval('1');")).toBe("eval is not defined.");
    expect(errorFor("return window.location;")).toBe("window is not defined.");
    expect(errorFor("return Date.now();")).toBe("Date is not defined.");
  });

  it("blocks prototype and constructor access", () => {
    expect(errorFor("return fit.constructor;")).toBe(
      'The property "constructor" is not available in formulas.',
    );
    expect(errorFor('return fit["__proto__"];')).toBe(
      'The property "__proto__" is not available in formulas.',
    );
    expect(errorFor("const o = {}; o.constructor = 1; return 2;")).toBe(
      'The property "constructor" is not available in formulas.',
    );
    expect(errorFor("return [].map.constructor;")).toBe(
      'The property "constructor" is not available in formulas.',
    );
  });

  it("stops infinite loops and deep recursion", () => {
    expect(errorFor("while (true) {}")).toBe(
      "The formula took too long and was stopped.",
    );
    expect(
      errorFor("let i = 0; for (;;) { i += 1; } return i;"),
    ).toBe("The formula took too long and was stopped.");
    expect(
      errorFor("function f() { return f(); } return f();"),
    ).toBe("The formula called too many functions at once.");
  });

  it("stops formulas that build too much data", () => {
    expect(errorFor("const a = []; while (true) { a.push(1); } return a.length;")).toBe(
      "The formula created too much data and was stopped.",
    );
    expect(errorFor('return "x".repeat(300000).length;')).toBe(
      "The formula created too much data and was stopped.",
    );
  });

  it("rejects bad results and runtime mistakes with clear messages", () => {
    expect(errorFor("")).toBe("Add a formula before running.");
    expect(errorFor("// nothing")).toBe(
      "The formula must return a number or an array of points.",
    );
    expect(errorFor("return null;")).toBe(
      "The formula must return a number or an array of points.",
    );
    expect(errorFor("return 1 / 0;")).toBe(
      "The formula must return a number or an array of points.",
    );
    expect(errorFor("return [{ x: 1, y: 2 }];")).toBe(
      "A chart formula must return at least 2 points with numeric x and y.",
    );
    expect(errorFor("return [1, 'two'];")).toBe(
      "A chart formula must return at least 2 points with numeric x and y.",
    );
    expect(errorFor("return fit.missing.value;")).toBe(
      'Cannot read "value" of undefined.',
    );
    expect(errorFor("return unknownName + 1;")).toBe("unknownName is not defined.");
    expect(errorFor("const x = 1; x = 2; return x;")).toBe(
      "Assignment to constant variable.",
    );
    expect(errorFor("return fit.sum();")).toBe("fit.sum is not a function.");
    expect(run("return Math.round(1.5);")).toEqual({ kind: "number", value: 2 });
    expect(errorFor("y = 2;")).toBe("y is not defined.");
    expect(run("return [1, 2].map((x) => x + 1).length;")).toEqual({
      kind: "number",
      value: 2,
    });
  });
});
