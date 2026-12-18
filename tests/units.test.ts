import { describe, expect, it } from "vitest";
import {
  formatDistance,
  formatDistanceShort,
  formatDuration,
  formatDurationShort,
  formatElevation,
  formatPace,
  formatSpeed,
  formatSwimPace,
  formatTemperature,
  formatWeight,
  inferUnitSystem,
  resolveUnitSystem,
} from "@/lib/units";

describe("unit system selection", () => {
  it("infers imperial from the athlete profile", () => {
    expect(inferUnitSystem({ measurementPreference: "feet" })).toBe("imperial");
    expect(inferUnitSystem({ measurementPreference: "miles" })).toBe("imperial");
    expect(inferUnitSystem({ weightPrefLb: true })).toBe("imperial");
    expect(inferUnitSystem({ fahrenheit: true })).toBe("imperial");
  });

  it("infers metric from the athlete profile and defaults to metric", () => {
    expect(inferUnitSystem({ measurementPreference: "meters" })).toBe("metric");
    expect(inferUnitSystem({ measurementPreference: "metric" })).toBe("metric");
    expect(inferUnitSystem({ weightPrefLb: false, fahrenheit: false })).toBe(
      "metric",
    );
    expect(inferUnitSystem(null)).toBe("metric");
    expect(inferUnitSystem(undefined)).toBe("metric");
  });

  it("lets an explicit stored choice win over the profile", () => {
    expect(resolveUnitSystem("imperial", { measurementPreference: "meters" })).toBe(
      "imperial",
    );
    expect(resolveUnitSystem("metric", { measurementPreference: "feet" })).toBe(
      "metric",
    );
    expect(resolveUnitSystem(null, { measurementPreference: "feet" })).toBe(
      "imperial",
    );
  });
});

describe("distance and elevation", () => {
  it("formats runs and rides in both systems", () => {
    expect(formatDistance(10_000, "metric")).toBe("10.00 km");
    expect(formatDistance(10_000, "imperial")).toBe("6.21 mi");
    expect(formatDistance(1_609.344, "imperial")).toBe("1.00 mi");
    expect(formatDistance(400, "metric")).toBe("400 m");
    expect(formatDistance(0, "metric")).toBe("0 m");
    expect(formatDistance(1_609_344, "metric")).toBe("1609.34 km");
  });

  it("returns a dash for missing or invalid distances", () => {
    expect(formatDistance(null, "metric")).toBe("—");
    expect(formatDistance(undefined, "imperial")).toBe("—");
    expect(formatDistance(-5, "metric")).toBe("—");
    expect(formatDistance(Number.NaN, "metric")).toBe("—");
  });

  it("formats elevation in meters and feet", () => {
    expect(formatElevation(1_250, "metric")).toBe("1,250 m");
    expect(formatElevation(1_000, "imperial")).toBe("3,281 ft");
    expect(formatElevation(null, "metric")).toBe("—");
  });
});

describe("compact formatting for chips and summaries", () => {
  it("formats short distances with one decimal and trailing zeros trimmed", () => {
    expect(formatDistanceShort(10_000, "metric")).toBe("10 km");
    expect(formatDistanceShort(5_240, "metric")).toBe("5.2 km");
    expect(formatDistanceShort(400, "metric")).toBe("400 m");
    expect(formatDistanceShort(10_000, "imperial")).toBe("6.2 mi");
    expect(formatDistanceShort(1_000, "imperial")).toBe("0.6 mi");
    expect(formatDistanceShort(120_000, "metric")).toBe("120 km");
    expect(formatDistanceShort(null, "metric")).toBe("—");
    expect(formatDistanceShort(-1, "metric")).toBe("—");
  });

  it("formats human durations for a week or a single session", () => {
    expect(formatDurationShort(0)).toBe("0m");
    expect(formatDurationShort(45)).toBe("45s");
    expect(formatDurationShort(60)).toBe("1m");
    expect(formatDurationShort(3_600)).toBe("1h");
    expect(formatDurationShort(3_660)).toBe("1h 1m");
    expect(formatDurationShort(15_000)).toBe("4h 10m");
    expect(formatDurationShort(null)).toBe("—");
    expect(formatDurationShort(-1)).toBe("—");
  });
});

describe("time, pace, and speed", () => {
  it("formats durations with and without hours", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(59)).toBe("0:59");
    expect(formatDuration(60)).toBe("1:00");
    expect(formatDuration(3_661)).toBe("1:01:01");
    expect(formatDuration(10_800)).toBe("3:00:00");
    expect(formatDuration(-1)).toBe("—");
    expect(formatDuration(null)).toBe("—");
  });

  it("formats running pace per kilometer or mile", () => {
    expect(formatPace(272, "metric")).toBe("4:32 /km");
    expect(formatPace(300, "metric")).toBe("5:00 /km");
    expect(formatPace(272, "imperial")).toBe("7:18 /mi");
    expect(formatPace(0, "metric")).toBe("—");
    expect(formatPace(null, "imperial")).toBe("—");
  });

  it("rounds seconds correctly when they roll over a minute", () => {
    expect(formatPace(299.6, "metric")).toBe("5:00 /km");
  });

  it("formats swim pace per 100 meters or yards", () => {
    expect(formatSwimPace(120, "metric")).toBe("2:00 /100m");
    expect(formatSwimPace(120, "imperial")).toBe("1:50 /100yd");
    expect(formatSwimPace(null, "metric")).toBe("—");
  });

  it("formats speed and handles zero", () => {
    expect(formatSpeed(10, "metric")).toBe("36.0 km/h");
    expect(formatSpeed(10, "imperial")).toBe("22.4 mph");
    expect(formatSpeed(0, "metric")).toBe("0.0 km/h");
    expect(formatSpeed(-2, "metric")).toBe("—");
    expect(formatSpeed(undefined, "metric")).toBe("—");
  });
});

describe("weight and temperature", () => {
  it("formats weight in kilograms and pounds", () => {
    expect(formatWeight(70, "metric")).toBe("70.0 kg");
    expect(formatWeight(70, "imperial")).toBe("154.3 lb");
    expect(formatWeight(0, "metric")).toBe("—");
    expect(formatWeight(null, "metric")).toBe("—");
  });

  it("formats temperature in Celsius and Fahrenheit", () => {
    expect(formatTemperature(20, "metric")).toBe("20°C");
    expect(formatTemperature(20, "imperial")).toBe("68°F");
    expect(formatTemperature(-5, "imperial")).toBe("23°F");
    expect(formatTemperature(null, "imperial")).toBe("—");
  });
});
