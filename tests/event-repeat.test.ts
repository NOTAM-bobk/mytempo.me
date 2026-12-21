import { describe, expect, it } from "vitest";
import {
  MAX_REPEAT_EVENTS,
  buildEventWriteInput,
  buildRepeatedEventInputs,
  defaultRepeatUntil,
  type EventFormValues,
} from "@/lib/planning";

function makeForm(overrides: Partial<EventFormValues> = {}): EventFormValues {
  return {
    category: "WORKOUT",
    type: "Run",
    name: "Tempo run",
    description: "Steady tempo.",
    startDate: "2026-12-18",
    startTime: "07:30",
    allDay: false,
    endDate: "",
    durationMinutes: "45",
    distance: "8",
    load: "60",
    repeat: "none",
    repeatUntil: "",
    ...overrides,
  };
}

function makeInput(overrides: Partial<EventFormValues> = {}) {
  const result = buildEventWriteInput(makeForm(overrides), "metric");
  if (!result.ok) throw new Error("Test form should be valid.");
  return result.input;
}

describe("repeating events", () => {
  it("returns one input when repeat is off", () => {
    const first = makeInput();
    const result = buildRepeatedEventInputs(first, "none", "");
    expect(result).toEqual({ ok: true, inputs: [first] });
  });

  it("expands a weekly event and keeps its start time", () => {
    const first = makeInput({ repeat: "weekly", repeatUntil: "2027-01-15" });
    const result = buildRepeatedEventInputs(
      first,
      "weekly",
      "2027-01-15",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.inputs.map((input) => input.startDateLocal)).toEqual([
      "2026-12-18T07:30:00",
      "2026-12-25T07:30:00",
      "2027-01-01T07:30:00",
      "2027-01-08T07:30:00",
      "2027-01-15T07:30:00",
    ]);
    expect(result.inputs[1]?.name).toBe("Tempo run");
    expect(result.inputs[1]?.plannedTimeSeconds).toBe(2700);
  });

  it("shifts the end date of a multi-day event for each copy", () => {
    const first = makeInput({
      category: "RACE_C",
      endDate: "2026-12-20",
      repeat: "biweekly",
      repeatUntil: "2027-01-16",
    });
    const result = buildRepeatedEventInputs(
      first,
      "biweekly",
      "2027-01-16",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.inputs.map((input) => input.startDateLocal)).toEqual([
      "2026-12-18T07:30:00",
      "2027-01-01T07:30:00",
      "2027-01-15T07:30:00",
    ]);
    expect(result.inputs[0]?.endDateLocal).toBe("2026-12-21T00:00:00");
    expect(result.inputs[1]?.endDateLocal).toBe("2027-01-04T00:00:00");
    expect(result.inputs[2]?.endDateLocal).toBe("2027-01-18T00:00:00");
  });

  it("clamps monthly repeats to the last day of shorter months", () => {
    const first = makeInput({
      startDate: "2027-01-31",
      repeat: "monthly",
      repeatUntil: "2027-04-30",
    });
    const result = buildRepeatedEventInputs(first, "monthly", "2027-04-30");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.inputs.map((input) => input.startDateLocal)).toEqual([
      "2027-01-31T07:30:00",
      "2027-02-28T07:30:00",
      "2027-03-31T07:30:00",
      "2027-04-30T07:30:00",
    ]);
  });

  it("rejects repeat ranges over the event limit", () => {
    const first = makeInput({ repeat: "weekly", repeatUntil: "2027-06-30" });
    const result = buildRepeatedEventInputs(first, "weekly", "2027-06-30");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.repeatUntil).toContain(String(MAX_REPEAT_EVENTS));
  });

  it("allows exactly the maximum number of events", () => {
    const first = makeInput({ startDate: "2027-01-01" });
    const result = buildRepeatedEventInputs(
      first,
      "daily",
      "2027-01-20",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.inputs).toHaveLength(MAX_REPEAT_EVENTS);
  });

  it("rejects a missing or reversed last repeat date", () => {
    const first = makeInput({ startDate: "2026-12-18" });
    const missing = buildRepeatedEventInputs(first, "weekly", "");
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.errors.repeatUntil).toBe("Choose the last repeat date.");
    }
    const reversed = buildRepeatedEventInputs(first, "weekly", "2026-12-01");
    expect(reversed.ok).toBe(false);
    if (!reversed.ok) {
      expect(reversed.errors.repeatUntil).toContain("cannot be before");
    }
  });

  it("suggests a sensible default end date", () => {
    expect(defaultRepeatUntil("2026-12-18", "none")).toBe("");
    expect(defaultRepeatUntil("2026-12-18", "daily")).toBe("2026-12-24");
    expect(defaultRepeatUntil("2026-12-18", "weekly")).toBe("2027-01-14");
    expect(defaultRepeatUntil("2026-12-18", "biweekly")).toBe("2027-01-28");
    expect(defaultRepeatUntil("2026-12-18", "monthly")).toBe("2027-03-18");
  });
});
