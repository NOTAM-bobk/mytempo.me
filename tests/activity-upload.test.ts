import { describe, expect, it } from "vitest";
import {
  ACTIVITY_UPLOAD_MAX_BYTES,
  buildManualActivityInput,
  defaultManualActivityForm,
  manualActivityWriteSchema,
  toUpstreamManualActivityPayload,
  validateActivityUploadFile,
} from "@/lib/activity-upload";

describe("validateActivityUploadFile", () => {
  it("accepts FIT, TCX, GPX, and ZIP files within the size limit", () => {
    expect(validateActivityUploadFile({ name: "ride.fit", size: 1024 })).toBeNull();
    expect(validateActivityUploadFile({ name: "run.TCX", size: 1024 })).toBeNull();
    expect(validateActivityUploadFile({ name: "walk.gpx", size: 1024 })).toBeNull();
    expect(validateActivityUploadFile({ name: "bundle.zip", size: 1024 })).toBeNull();
    expect(
      validateActivityUploadFile({
        name: "ride.fit.gz",
        size: ACTIVITY_UPLOAD_MAX_BYTES,
      }),
    ).toBeNull();
  });

  it("rejects missing, wrong-type, empty, and oversize files", () => {
    expect(validateActivityUploadFile(null)).toBe("Choose an activity file to upload.");
    expect(validateActivityUploadFile({ name: "notes.txt", size: 100 })).toBe(
      "Use a FIT, TCX, GPX, or ZIP file.",
    );
    expect(validateActivityUploadFile({ name: "ride.fit", size: 0 })).toBe(
      "The file is empty.",
    );
    expect(
      validateActivityUploadFile({
        name: "ride.fit",
        size: ACTIVITY_UPLOAD_MAX_BYTES + 1,
      }),
    ).toBe("The file is too large. Use a file up to 15 MB.");
  });
});

describe("manual activity form and payload", () => {
  it("builds a metric payload from the form in kilometers", () => {
    const form = {
      ...defaultManualActivityForm("2026-12-19"),
      name: "  Evening run  ",
      type: "Run",
      time: "18:30",
      durationMinutes: "45",
      distance: "8.5",
      load: "62",
      description: " Easy pace. ",
    };
    const result = buildManualActivityInput(form, "metric");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input).toEqual({
      name: "Evening run",
      type: "Run",
      startDateLocal: "2026-12-19T18:30:00",
      movingTimeSeconds: 2700,
      distanceMeters: 8500,
      trainingLoad: 62,
      description: "Easy pace.",
    });
  });

  it("converts miles to meters and allows empty optional fields", () => {
    const form = {
      ...defaultManualActivityForm("2026-12-19"),
      name: "Lunch walk",
      type: "Walk",
      distance: "3.1",
    };
    const result = buildManualActivityInput(form, "imperial");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.movingTimeSeconds).toBeNull();
    expect(result.input.trainingLoad).toBeNull();
    expect(result.input.distanceMeters).toBeCloseTo(4988.97, 1);
    expect(result.input.description).toBeNull();
  });

  it("reports field errors for missing name, bad time, and bad numbers", () => {
    const form = {
      ...defaultManualActivityForm(""),
      name: "  ",
      type: "Skateboard",
      time: "25:99",
      durationMinutes: "0",
      distance: "-3",
      load: "1.5",
    };
    const result = buildManualActivityInput(form, "metric");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.name).toBe("Add a name for this activity.");
    expect(result.errors.type).toBe("Choose a sport from the list.");
    expect(result.errors.date).toBe("Choose a valid date.");
    expect(result.errors.time).toBe("Use a 24-hour time like 07:30.");
    expect(result.errors.durationMinutes).toBe("Enter minutes from 1 to 10,080.");
    expect(result.errors.distance).toBeTruthy();
    expect(result.errors.load).toBe("Enter a whole load from 1 to 10,000.");
  });

  it("validates the API input and maps it to upstream intervals.icu fields", () => {
    const parsed = manualActivityWriteSchema.safeParse({
      name: "Manual ride",
      type: "Ride",
      startDateLocal: "2026-12-18T07:15:00",
      movingTimeSeconds: 3600,
      distanceMeters: 25000,
      trainingLoad: 80,
      description: null,
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(toUpstreamManualActivityPayload(parsed.data)).toEqual({
      name: "Manual ride",
      type: "Ride",
      start_date_local: "2026-12-18T07:15:00",
      moving_time: 3600,
      elapsed_time: 3600,
      distance: 25000,
      icu_training_load: 80,
    });

    const badType = manualActivityWriteSchema.safeParse({
      name: "Manual ride",
      type: "Skateboard",
      startDateLocal: "2026-12-18T07:15:00",
      movingTimeSeconds: null,
      distanceMeters: null,
      trainingLoad: null,
      description: null,
    });
    expect(badType.success).toBe(false);
    if (!badType.success) {
      expect(badType.error.issues[0]?.path[0]).toBe("type");
    }
  });

  it("omits empty optional upstream fields", () => {
    const parsed = manualActivityWriteSchema.safeParse({
      name: "Stretch",
      type: "Other",
      startDateLocal: "2026-12-18T20:00:00",
      movingTimeSeconds: null,
      distanceMeters: null,
      trainingLoad: null,
      description: "   ",
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.description).toBeNull();
    expect(toUpstreamManualActivityPayload(parsed.data)).toEqual({
      name: "Stretch",
      type: "Other",
      start_date_local: "2026-12-18T20:00:00",
    });
  });
});
