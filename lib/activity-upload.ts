import { z } from "zod";
import { isValidDateKey, MAX_DATE_KEY, MIN_DATE_KEY } from "@/lib/date-keys";
import { displayDistanceToMeters, type UnitSystem } from "@/lib/units";

/** Largest activity file accepted by the proxy upload route. */
export const ACTIVITY_UPLOAD_MAX_BYTES = 15 * 1024 * 1024;
export const ACTIVITY_UPLOAD_MAX_LABEL = "15 MB";

/** File extensions intervals.icu accepts for activity uploads. */
export const ACTIVITY_FILE_EXTENSIONS = [
  ".fit",
  ".fit.gz",
  ".gpx",
  ".gpx.gz",
  ".tcx",
  ".tcx.gz",
  ".zip",
  ".gz",
] as const;

export const ACTIVITY_FILE_ACCEPT = ACTIVITY_FILE_EXTENSIONS.join(",");

/** True when Strava accepts this file name (FIT, TCX, or GPX, optionally gzipped). */
export function stravaUploadTypeForFile(fileName: string): string | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(".fit.gz")) return "fit.gz";
  if (lower.endsWith(".tcx.gz")) return "tcx.gz";
  if (lower.endsWith(".gpx.gz")) return "gpx.gz";
  if (lower.endsWith(".fit")) return "fit";
  if (lower.endsWith(".tcx")) return "tcx";
  if (lower.endsWith(".gpx")) return "gpx";
  return null;
}

export const MANUAL_ACTIVITY_SPORT_OPTIONS: readonly {
  value: string;
  label: string;
}[] = [
  { value: "Run", label: "Run" },
  { value: "TrailRun", label: "Trail run" },
  { value: "Ride", label: "Ride" },
  { value: "VirtualRide", label: "Virtual ride" },
  { value: "Swim", label: "Swim" },
  { value: "WeightTraining", label: "Strength" },
  { value: "Hike", label: "Hike" },
  { value: "Walk", label: "Walk" },
  { value: "Other", label: "Other" },
];

export const MANUAL_ACTIVITY_TYPES = MANUAL_ACTIVITY_SPORT_OPTIONS.map(
  (option) => option.value,
) as [string, ...string[]];

/** Client-side check for a chosen activity file. Returns an error message or null. */
export function validateActivityUploadFile(
  file: { name: string; size: number } | null | undefined,
): string | null {
  if (!file || file.name.trim().length === 0) {
    return "Choose an activity file to upload.";
  }
  const lower = file.name.trim().toLowerCase();
  if (!ACTIVITY_FILE_EXTENSIONS.some((extension) => lower.endsWith(extension))) {
    return "Use a FIT, TCX, GPX, or ZIP file.";
  }
  if (file.size <= 0) {
    return "The file is empty.";
  }
  if (file.size > ACTIVITY_UPLOAD_MAX_BYTES) {
    return `The file is too large. Use a file up to ${ACTIVITY_UPLOAD_MAX_LABEL}.`;
  }
  return null;
}

function cleanedText(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export type ManualActivityInput = {
  name: string;
  type: string;
  /** Local date-time in YYYY-MM-DDTHH:mm:ss form. */
  startDateLocal: string;
  movingTimeSeconds: number | null;
  distanceMeters: number | null;
  trainingLoad: number | null;
  description: string | null;
};

const MAX_TIME_SECONDS = 7 * 86_400;
const MAX_DISTANCE_METERS = 1_000_000;
const MAX_LOAD = 10_000;
const LOCAL_DATE_TIME_PATTERN =
  /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d):00$/;

const manualActivityBaseSchema = z
  .object({
    name: z.string(),
    type: z.string(),
    startDateLocal: z.string(),
    movingTimeSeconds: z.number().int().nullable(),
    distanceMeters: z.number().nullable(),
    trainingLoad: z.number().int().nullable(),
    description: z.string().nullable(),
  })
  .strict();

/** Validates the manual activity payload sent by the browser. */
export const manualActivityWriteSchema = manualActivityBaseSchema
  .superRefine((value, ctx) => {
    const name = value.name.trim();
    if (name.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: "Add a name for this activity.",
      });
    } else if (name.length > 160) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: "Keep the name to 160 characters or fewer.",
      });
    }

    if (!MANUAL_ACTIVITY_TYPES.includes(value.type.trim())) {
      ctx.addIssue({
        code: "custom",
        path: ["type"],
        message: "Choose a sport from the list.",
      });
    }

    const match = LOCAL_DATE_TIME_PATTERN.exec(value.startDateLocal.trim());
    const date = match?.[1] ?? null;
    if (!date || !isValidDateKey(date) || date < MIN_DATE_KEY || date > MAX_DATE_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["startDateLocal"],
        message: "Enter a valid date and time between 2000 and 2100.",
      });
    }

    if (
      value.movingTimeSeconds !== null &&
      (value.movingTimeSeconds < 60 || value.movingTimeSeconds > MAX_TIME_SECONDS)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["movingTimeSeconds"],
        message: "Duration must be between 1 minute and 7 days.",
      });
    }
    if (
      value.distanceMeters !== null &&
      (!Number.isFinite(value.distanceMeters) ||
        value.distanceMeters <= 0 ||
        value.distanceMeters > MAX_DISTANCE_METERS)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["distanceMeters"],
        message: "Distance must be greater than 0 and no more than 1,000 km.",
      });
    }
    if (
      value.trainingLoad !== null &&
      (value.trainingLoad < 1 || value.trainingLoad > MAX_LOAD)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["trainingLoad"],
        message: `Load must be between 1 and ${MAX_LOAD.toLocaleString("en-US")}.`,
      });
    }
    if (
      value.description !== null &&
      value.description.trim().length > 1000
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["description"],
        message: "Keep the description to 1,000 characters or fewer.",
      });
    }
  })
  .transform((value): ManualActivityInput => ({
    name: value.name.trim(),
    type: value.type.trim(),
    startDateLocal: value.startDateLocal.trim(),
    movingTimeSeconds: value.movingTimeSeconds,
    distanceMeters: value.distanceMeters,
    trainingLoad: value.trainingLoad,
    description: cleanedText(value.description),
  }));

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function tcxSportFor(type: string): string {
  switch (type) {
    case "Run":
    case "TrailRun":
    case "VirtualRun":
      return "Running";
    case "Ride":
    case "VirtualRide":
    case "MountainBikeRide":
    case "GravelRide":
    case "EBikeRide":
      return "Biking";
    case "Swim":
      return "Swimming";
    default:
      return "Other";
  }
}

/**
 * Build a minimal TCX file for a manual session so it can be uploaded to
 * Strava. Strava has no manual-create API, so a manual session becomes a TCX
 * with two trackpoints (start and end).
 */
export function buildManualActivityTcx(
  input: ManualActivityInput,
  timezoneOffsetMinutes = 0,
): string | null {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(
      input.startDateLocal,
    );
  if (!match || input.movingTimeSeconds === null) return null;
  const offset = Number.isFinite(timezoneOffsetMinutes)
    ? Math.max(-840, Math.min(840, Math.round(timezoneOffsetMinutes)))
    : 0;
  const startMs =
    Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6]),
    ) +
    offset * 60_000;
  if (!Number.isFinite(startMs)) return null;
  const endMs = startMs + input.movingTimeSeconds * 1_000;
  const iso = (ms: number) =>
    new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
  const distance = input.distanceMeters ?? 0;
  const sport = tcxSportFor(input.type);
  const name = escapeXml(input.name);

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">',
    "  <Activities>",
    `    <Activity Sport="${sport}">`,
    `      <Id>${iso(startMs)}</Id>`,
    `      <Lap StartTime="${iso(startMs)}">`,
    `        <TotalTimeSeconds>${input.movingTimeSeconds}</TotalTimeSeconds>`,
    `        <DistanceMeters>${distance.toFixed(2)}</DistanceMeters>`,
    "        <Calories>0</Calories>",
    "        <Intensity>Active</Intensity>",
    "        <TriggerMethod>Manual</TriggerMethod>",
    "        <Track>",
    `          <Trackpoint><Time>${iso(startMs)}</Time><DistanceMeters>0</DistanceMeters></Trackpoint>`,
    `          <Trackpoint><Time>${iso(endMs)}</Time><DistanceMeters>${distance.toFixed(2)}</DistanceMeters></Trackpoint>`,
    "        </Track>",
    "      </Lap>",
    `      <Notes>${name}</Notes>`,
    "    </Activity>",
    "  </Activities>",
    "</TrainingCenterDatabase>",
  ].join("\n");
}

/** Map validated app input to the upstream intervals.icu Activity fields. */
export function toUpstreamManualActivityPayload(
  input: ManualActivityInput,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    name: input.name,
    type: input.type,
    start_date_local: input.startDateLocal,
  };
  if (input.movingTimeSeconds !== null) {
    payload.moving_time = input.movingTimeSeconds;
    payload.elapsed_time = input.movingTimeSeconds;
  }
  if (input.distanceMeters !== null) {
    payload.distance = input.distanceMeters;
  }
  if (input.trainingLoad !== null) {
    payload.icu_training_load = input.trainingLoad;
  }
  if (input.description !== null) {
    payload.description = input.description;
  }
  return payload;
}

export type ManualActivityFormValues = {
  name: string;
  type: string;
  date: string;
  /** 24-hour HH:mm. */
  time: string;
  durationMinutes: string;
  /** In the athlete's display units (km or mi). */
  distance: string;
  load: string;
  description: string;
};

export type ManualActivityFormField = keyof ManualActivityFormValues;
export type ManualActivityFormErrors = Partial<
  Record<ManualActivityFormField, string>
>;

export type ManualActivityFormResult =
  | { ok: true; input: ManualActivityInput }
  | { ok: false; errors: ManualActivityFormErrors };

export function defaultManualActivityForm(date: string): ManualActivityFormValues {
  return {
    name: "",
    type: "Run",
    date,
    time: "07:00",
    durationMinutes: "",
    distance: "",
    load: "",
    description: "",
  };
}

function parseOptionalNumber(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : "invalid";
}

/** Validate the manual activity form and convert display units to metric. */
export function buildManualActivityInput(
  form: ManualActivityFormValues,
  unitSystem: UnitSystem,
): ManualActivityFormResult {
  const errors: ManualActivityFormErrors = {};
  const name = form.name.trim();
  if (name.length === 0) errors.name = "Add a name for this activity.";
  else if (name.length > 160) {
    errors.name = "Keep the name to 160 characters or fewer.";
  }

  const type = form.type.trim();
  if (!MANUAL_ACTIVITY_TYPES.includes(type)) {
    errors.type = "Choose a sport from the list.";
  }

  const date = form.date.trim();
  if (!isValidDateKey(date)) {
    errors.date = "Choose a valid date.";
  } else if (date < MIN_DATE_KEY || date > MAX_DATE_KEY) {
    errors.date = "Choose a date between 2000 and 2100.";
  }

  const time = form.time.trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    errors.time = "Use a 24-hour time like 07:30.";
  }

  const description = form.description.trim();
  if (description.length > 1000) {
    errors.description = "Keep the description to 1,000 characters or fewer.";
  }

  let movingTimeSeconds: number | null = null;
  const duration = parseOptionalNumber(form.durationMinutes);
  if (duration === "invalid") {
    errors.durationMinutes = "Enter minutes as a number.";
  } else if (duration !== null) {
    const seconds = Math.round(duration * 60);
    if (duration < 1 || seconds > MAX_TIME_SECONDS) {
      errors.durationMinutes = "Enter minutes from 1 to 10,080.";
    } else {
      movingTimeSeconds = seconds;
    }
  }

  let distanceMeters: number | null = null;
  const distance = parseOptionalNumber(form.distance);
  if (distance === "invalid") {
    errors.distance = "Enter distance as a number.";
  } else if (distance !== null) {
    const meters = displayDistanceToMeters(distance, unitSystem);
    if (distance <= 0 || meters > MAX_DISTANCE_METERS) {
      errors.distance =
        unitSystem === "imperial"
          ? "Enter a distance up to 621 mi."
          : "Enter a distance up to 1,000 km.";
    } else {
      distanceMeters = Math.round(meters * 100) / 100;
    }
  }

  let trainingLoad: number | null = null;
  const load = parseOptionalNumber(form.load);
  if (load === "invalid" || (load !== null && !Number.isInteger(load))) {
    errors.load = "Enter a whole load from 1 to 10,000.";
  } else if (load !== null) {
    if (load < 1 || load > MAX_LOAD) {
      errors.load = "Enter a whole load from 1 to 10,000.";
    } else {
      trainingLoad = load;
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    input: {
      name,
      type,
      startDateLocal: `${date}T${time}:00`,
      movingTimeSeconds,
      distanceMeters,
      trainingLoad,
      description: description.length > 0 ? description : null,
    },
  };
}
