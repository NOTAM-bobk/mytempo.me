import { addDays, isValidDateKey, type DateKey } from "@/lib/date-keys";
import type { ProxyTarget } from "@/lib/intervals/proxy-policy";
import type {
  ActivityDetail,
  ActivityInterval,
  ActivityStreams,
  ActivitySummary,
  ActivityZoneSet,
  ActivityZoneSummary,
  AthleteCurve,
  AthleteProfile,
  CalendarEventSummary,
  CurveKind,
  SportZoneGroup,
  WellnessDay,
} from "@/lib/intervals/types";

/**
 * Deterministic sample training data for the read-only demo session. All
 * dates are relative to `today` so the calendar and trends always look alive.
 */

type DemoKind = "run" | "ride" | "swim" | "strength" | "walk";

type DaySchedule = {
  kind: DemoKind;
  name: string;
  distanceMeters: number | null;
  timeSeconds: number;
  type: string;
  hour: number;
  minute: number;
  category?: string;
  race?: boolean;
};

const DEMO_TODAY_FALLBACK: DateKey = "2026-12-19";
const HISTORY_DAYS = 84;
const FUTURE_DAYS = 14;
const STREAM_POINTS = 240;
const RACE_OFFSET_DAYS = 10;

const SPORT_TYPES: Record<DemoKind, string> = {
  run: "Run",
  ride: "Ride",
  swim: "Swim",
  strength: "WeightTraining",
  walk: "Hike",
};

function dayIndexOf(date: DateKey): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

function weekDayOf(date: DateKey): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function eventIdForDay(date: DateKey): string {
  return String(80_000 + (Math.abs(dayIndexOf(date)) % 100_000));
}

function noteIdForDay(date: DateKey): string {
  return String(580_000 + (Math.abs(dayIndexOf(date)) % 100_000));
}

function activityIdFor(kind: DemoKind, date: DateKey): string {
  return `demo-${kind}-${date.replace(/-/g, "")}`;
}

function parseActivityId(
  id: string,
): { kind: DemoKind; date: DateKey } | null {
  const match = /^demo-(run|ride|swim|strength|walk)-(\d{4})(\d{2})(\d{2})$/.exec(
    id,
  );
  if (!match) return null;
  const kind = match[1] as DemoKind;
  const date = `${match[2]}-${match[3]}-${match[4]}`;
  if (!isValidDateKey(date)) return null;
  return { kind, date };
}

/** Base metrics for a scheduled session kind on a date, or null on rest days. */
function baseMetrics(kind: DemoKind, date: DateKey): DaySchedule | null {
  const dow = weekDayOf(date);
  const week = Math.floor(dayIndexOf(date) / 7);
  const evenWeek = Math.abs(week) % 2 === 0;
  const cycle = Math.abs(week) % 3;

  if (kind === "run") {
    if (dow === 1) {
      const distance = 6000 + cycle * 1000;
      return {
        kind,
        name: "Morning Run",
        distanceMeters: distance,
        timeSeconds: Math.round((distance / 1000) * 302),
        type: SPORT_TYPES.run,
        hour: 7,
        minute: 0,
      };
    }
    if (dow === 3) {
      const distance = 8000;
      return {
        kind,
        name: "Intervals",
        distanceMeters: distance,
        timeSeconds: Math.round((distance / 1000) * 255),
        type: SPORT_TYPES.run,
        hour: 17,
        minute: 30,
      };
    }
    if (dow === 5) {
      const distance = 5000;
      return {
        kind,
        name: "Evening Run",
        distanceMeters: distance,
        timeSeconds: Math.round((distance / 1000) * 314),
        type: SPORT_TYPES.run,
        hour: 18,
        minute: 15,
      };
    }
    if (dow === 0) {
      const distance = 14000 + cycle * 3000;
      return {
        kind,
        name: "Sunday Long Run",
        distanceMeters: distance,
        timeSeconds: Math.round((distance / 1000) * 330),
        type: SPORT_TYPES.run,
        hour: 8,
        minute: 30,
      };
    }
    return null;
  }

  if (kind === "ride") {
    if (dow === 2 && evenWeek) {
      const distance = 32000 + cycle * 4000;
      return {
        kind,
        name: "Lunch Ride",
        distanceMeters: distance,
        timeSeconds: Math.round((distance / 1000) * 132),
        type: SPORT_TYPES.ride,
        hour: 12,
        minute: 15,
      };
    }
    if (dow === 6 && evenWeek) {
      const distance = 45000 + cycle * 6000;
      return {
        kind,
        name: "Saturday Ride",
        distanceMeters: distance,
        timeSeconds: Math.round((distance / 1000) * 138),
        type: SPORT_TYPES.ride,
        hour: 9,
        minute: 0,
      };
    }
    return null;
  }

  if (kind === "swim") {
    if (dow === 4 && evenWeek) {
      return {
        kind,
        name: "Pool Swim",
        distanceMeters: 1800,
        timeSeconds: 2400,
        type: SPORT_TYPES.swim,
        hour: 19,
        minute: 0,
      };
    }
    return null;
  }

  if (kind === "strength") {
    if (dow === 2 && !evenWeek) {
      return {
        kind,
        name: "Strength Session",
        distanceMeters: null,
        timeSeconds: 2700,
        type: SPORT_TYPES.strength,
        hour: 18,
        minute: 0,
      };
    }
    return null;
  }

  if (kind === "walk") {
    if (dow === 6 && !evenWeek) {
      return {
        kind,
        name: "Trail Hike",
        distanceMeters: 11000,
        timeSeconds: 6600,
        type: SPORT_TYPES.walk,
        hour: 10,
        minute: 0,
      };
    }
    return null;
  }

  return null;
}

/** What happens on this date: a race overrides the normal schedule. */
function scheduleForDay(date: DateKey, today: DateKey): DaySchedule | null {
  if (date === addDays(today, RACE_OFFSET_DAYS)) {
    return {
      kind: "run",
      name: "Riverside 10K",
      distanceMeters: 10000,
      timeSeconds: 2700,
      type: SPORT_TYPES.run,
      hour: 9,
      minute: 0,
      category: "RACE_A",
      race: true,
    };
  }
  const dow = weekDayOf(date);
  const order = ["run", "ride", "swim", "strength", "walk"] as const;
  for (const kind of order) {
    if (dow === 2 && (kind === "ride" || kind === "strength")) {
      const ride = baseMetrics("ride", date);
      if (ride) return ride;
      const strength = baseMetrics("strength", date);
      if (strength) return strength;
      continue;
    }
    if (dow === 6 && (kind === "ride" || kind === "walk")) {
      const ride = baseMetrics("ride", date);
      if (ride) return ride;
      const walk = baseMetrics("walk", date);
      if (walk) return walk;
      continue;
    }
    if (kind === "walk") continue;
    const session = baseMetrics(kind, date);
    if (session) return session;
  }
  return null;
}

function startDateLocal(date: DateKey, hour: number, minute: number): string {
  return `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`;
}

function intensityFor(schedule: DaySchedule): number {
  if (schedule.name === "Intervals") return 1.25;
  if (schedule.name === "Sunday Long Run" || schedule.kind === "ride") return 0.95;
  if (schedule.kind === "strength") return 0.7;
  if (schedule.kind === "walk") return 0.5;
  return 0.85;
}

function loadFor(schedule: DaySchedule): number {
  return Math.max(
    8,
    Math.round((schedule.timeSeconds / 60) * intensityFor(schedule)),
  );
}

function heartRateFor(schedule: DaySchedule, date: DateKey): number | null {
  const wave = Math.round(Math.sin(dayIndexOf(date) / 3) * 4);
  if (schedule.kind === "strength") return null;
  if (schedule.name === "Intervals") return 162 + wave;
  if (schedule.kind === "run") {
    return (schedule.name === "Sunday Long Run" ? 143 : 147) + wave;
  }
  if (schedule.kind === "ride") return 136 + wave;
  if (schedule.kind === "swim") return 131 + wave;
  return 112 + wave;
}

function activitySummaryFor(
  schedule: DaySchedule,
  date: DateKey,
  today: DateKey,
): ActivitySummary {
  const local = startDateLocal(date, schedule.hour, schedule.minute);
  const distance = schedule.distanceMeters;
  const pairedOffset = dayIndexOf(today) - dayIndexOf(date);
  const paired = pairedOffset >= 0 && pairedOffset < FUTURE_DAYS;
  return {
    id: activityIdFor(schedule.kind, date),
    name: schedule.name,
    startDateLocal: local,
    startDate: `${local}Z`,
    type: schedule.type,
    distanceMeters: distance,
    movingTimeSeconds: schedule.timeSeconds,
    elevationGainMeters:
      distance === null
        ? null
        : Math.round(
            (distance / 1000) *
              (schedule.kind === "ride" ? 9 : schedule.kind === "walk" ? 24 : 12),
          ),
    averageSpeedMps:
      distance !== null && schedule.timeSeconds > 0
        ? distance / schedule.timeSeconds
        : null,
    averageHeartRate: heartRateFor(schedule, date),
    averageWatts: schedule.kind === "ride" ? 188 + (Math.abs(weekDayOf(date)) % 3) * 9 : null,
    trainingLoad: loadFor(schedule),
    limited: false,
    pairedEventId: paired ? eventIdForDay(date) : null,
    compliance: paired ? 100 : null,
  };
}

export function demoTodayKey(): DateKey {
  return new Date().toISOString().slice(0, 10) || DEMO_TODAY_FALLBACK;
}

export function demoAthlete(): AthleteProfile {
  return {
    id: "i0",
    name: "Alex Morgan",
    firstName: "Alex",
    lastName: "Morgan",
    measurementPreference: "meters",
    weightKg: 68,
    weightPrefLb: false,
    fahrenheit: false,
    timezone: "UTC",
  };
}

export function demoActivities(
  oldest: DateKey,
  newest: DateKey,
  today: DateKey,
): ActivitySummary[] {
  const activities: ActivitySummary[] = [];
  const first = addDays(today, -HISTORY_DAYS);
  for (let offset = 0; offset < HISTORY_DAYS; offset += 1) {
    const date = addDays(first, offset);
    if (date < oldest || date > newest || date >= today) continue;
    const schedule = scheduleForDay(date, today);
    if (!schedule) continue;
    activities.push(activitySummaryFor(schedule, date, today));
  }
  return activities.sort((a, b) =>
    (a.startDateLocal ?? "").localeCompare(b.startDateLocal ?? ""),
  );
}

function describePlanned(schedule: DaySchedule): string {
  if (schedule.race) return "Local road race. Target 45 minutes.";
  if (schedule.name === "Intervals") {
    return "Warm up, 5 x 3 minutes at threshold, cool down.";
  }
  if (schedule.name === "Sunday Long Run") {
    return "Easy long run. Keep the effort conversational.";
  }
  if (schedule.kind === "ride") return "Steady aerobic ride.";
  if (schedule.kind === "swim") return "Technique and steady laps.";
  if (schedule.kind === "strength") return "Full body strength session.";
  if (schedule.kind === "walk") return "Easy hike on the trails.";
  return "Easy aerobic run.";
}

export function demoEvents(
  oldest: DateKey,
  newest: DateKey,
  today: DateKey,
): CalendarEventSummary[] {
  const events: CalendarEventSummary[] = [];
  const first = addDays(today, -FUTURE_DAYS + 1);
  for (let offset = 0; offset < HISTORY_DAYS + FUTURE_DAYS; offset += 1) {
    const date = addDays(first, offset);
    if (date < oldest || date > newest) continue;
    if (date < addDays(today, -FUTURE_DAYS + 1)) continue;
    if (date > addDays(today, FUTURE_DAYS)) continue;
    const schedule = scheduleForDay(date, today);
    if (schedule) {
      events.push({
        id: eventIdForDay(date),
        startDateLocal: startDateLocal(date, schedule.hour, schedule.minute),
        endDateLocal: null,
        category: schedule.category ?? "WORKOUT",
        type: schedule.type,
        name: schedule.name,
        description: describePlanned(schedule),
        plannedTimeSeconds: schedule.timeSeconds,
        plannedDistanceMeters: schedule.distanceMeters,
        plannedLoad: loadFor(schedule),
        canEdit: true,
      });
    }
    if (date === today) {
      events.push({
        id: noteIdForDay(date),
        startDateLocal: startDateLocal(date, 20, 0),
        endDateLocal: null,
        category: "NOTE",
        type: null,
        name: "Note",
        description: "Check shoe mileage after Sunday's long run.",
        plannedTimeSeconds: null,
        plannedDistanceMeters: null,
        plannedLoad: null,
        canEdit: true,
      });
    }
  }
  return events.sort((a, b) =>
    (a.startDateLocal ?? "").localeCompare(b.startDateLocal ?? ""),
  );
}

export function demoWellnessDay(date: DateKey): WellnessDay | null {
  if (!isValidDateKey(date)) return null;
  const index = dayIndexOf(date);
  const wave = Math.sin(index / 4);
  return {
    date,
    restingHeartRate: 52 + Math.round(wave * 2),
    hrv: Math.round(64 + wave * 7),
    sleepSeconds: Math.round((7.6 + Math.sin(index / 5) * 0.5) * 3600),
    sleepScore: Math.round(82 + wave * 6),
    steps: Math.round(9800 + Math.cos(index / 3) * 2400),
    weightKg: Math.round((68.1 + Math.sin(index / 9) * 0.4) * 10) / 10,
    ctl: Math.round((41 + (index % 28) * 0.18) * 10) / 10,
    atl: Math.round((44 + wave * 6) * 10) / 10,
    rampRate: Math.round(wave * 2.4 * 10) / 10,
    readiness: Math.round(78 + wave * 8),
  };
}

export function demoWellnessRange(
  oldest: DateKey,
  newest: DateKey,
): WellnessDay[] {
  const days: WellnessDay[] = [];
  const start = oldest < addDays(newest, -120) ? addDays(newest, -120) : oldest;
  for (let offset = 0; offset <= 200; offset += 1) {
    const date = addDays(start, offset);
    if (date > newest) break;
    const day = demoWellnessDay(date);
    if (day) days.push(day);
  }
  return days;
}

function hrZoneSet(schedule: DaySchedule): ActivityZoneSet {
  const bounds = [124, 142, 156, 168, 185];
  const fractions =
    schedule.name === "Intervals"
      ? [0.16, 0.24, 0.2, 0.28, 0.12]
      : schedule.kind === "ride"
        ? [0.2, 0.42, 0.22, 0.12, 0.04]
        : [0.3, 0.42, 0.17, 0.08, 0.03];
  const buckets = bounds.map((upper, index) => ({
    zone: index + 1,
    seconds: Math.round(schedule.timeSeconds * (fractions[index] ?? 0)),
    lower: index === 0 ? null : (bounds[index - 1] ?? 0) + 1,
    upper,
  }));
  const totalSeconds = buckets.reduce((sum, bucket) => sum + bucket.seconds, 0);
  return { kind: "heartRate", totalSeconds, buckets };
}

function paceZoneSet(schedule: DaySchedule): ActivityZoneSet | null {
  if (schedule.distanceMeters === null || schedule.timeSeconds <= 0) return null;
  const threshold =
    schedule.kind === "swim"
      ? 1.22
      : schedule.kind === "run"
        ? 3.75
        : 5.6;
  const percents = [77, 88, 95, 103, 111, 999];
  const fractions =
    schedule.name === "Intervals"
      ? [0.15, 0.25, 0.2, 0.25, 0.15, 0]
      : [0.42, 0.38, 0.12, 0.06, 0.02, 0];
  const buckets = percents.map((percent, index) => ({
    zone: index + 1,
    seconds: Math.round(schedule.timeSeconds * (fractions[index] ?? 0)),
    lower: index === 0 ? null : (threshold * (percents[index - 1] ?? 0)) / 100,
    upper: percent >= 999 ? null : (threshold * percent) / 100,
  }));
  const totalSeconds = buckets.reduce((sum, bucket) => sum + bucket.seconds, 0);
  if (totalSeconds <= 0) return null;
  return { kind: "pace", totalSeconds, buckets, basis: "pace" };
}

function powerZoneSet(schedule: DaySchedule): ActivityZoneSet | null {
  if (schedule.kind !== "ride") return null;
  const ftp = 245;
  const percents = [55, 75, 87, 95, 105, 120];
  const fractions = [0.2, 0.42, 0.2, 0.13, 0.05, 0];
  const buckets = percents.map((percent, index) => ({
    zone: index + 1,
    seconds: Math.round(schedule.timeSeconds * (fractions[index] ?? 0)),
    lower: index === 0 ? null : Math.round((ftp * (percents[index - 1] ?? 0)) / 100),
    upper: Math.round((ftp * percent) / 100),
  }));
  const totalSeconds = buckets.reduce((sum, bucket) => sum + bucket.seconds, 0);
  return { kind: "power", totalSeconds, buckets };
}

function zoneSetsFor(schedule: DaySchedule): ActivityZoneSet[] {
  const sets: ActivityZoneSet[] = [hrZoneSet(schedule)];
  const power = powerZoneSet(schedule);
  if (power) sets.push(power);
  const pace = paceZoneSet(schedule);
  if (pace) sets.push(pace);
  return sets;
}

export function demoActivityDetail(
  id: string,
  today: DateKey,
): ActivityDetail | null {
  const parsed = parseActivityId(id);
  if (!parsed) return null;
  const schedule = baseMetrics(parsed.kind, parsed.date);
  if (!schedule || schedule.kind !== parsed.kind) return null;
  if (parsed.date >= today || parsed.date < addDays(today, -HISTORY_DAYS)) {
    return null;
  }
  const date = parsed.date;
  const summary = activitySummaryFor(schedule, date, today);
  const speed = summary.averageSpeedMps;
  const distance = summary.distanceMeters;
  const isRun = schedule.kind === "run";
  const isRide = schedule.kind === "ride";
  return {
    id,
    name: summary.name,
    description: isRun
      ? "Easy aerobic running, kept the effort steady and finished strong."
      : isRide
        ? "Steady ride on the river loop. Held zone 2 with a tailwind home."
        : null,
    startDateLocal: summary.startDateLocal,
    startDate: summary.startDate,
    type: summary.type,
    subType: null,
    trainer: false,
    commute: false,
    race: false,
    limited: false,
    deviceName: "Garmin Forerunner 265",
    distanceMeters: distance,
    movingTimeSeconds: schedule.timeSeconds,
    elapsedTimeSeconds: schedule.timeSeconds + 180,
    elevationGainMeters: summary.elevationGainMeters,
    elevationLossMeters: summary.elevationGainMeters,
    averageSpeedMps: speed,
    maxSpeedMps: speed !== null ? speed * 1.28 : null,
    averageHeartRate: summary.averageHeartRate,
    maxHeartRate:
      summary.averageHeartRate !== null
        ? summary.averageHeartRate + 18
        : null,
    averageCadence: isRun ? 174 : isRide ? 86 : null,
    maxCadence: isRun ? 191 : isRide ? 104 : null,
    calories: Math.round((schedule.timeSeconds / 60) * (isRide ? 9.5 : 10.5)),
    averageTempC: 12,
    hasWeather: true,
    averageWeatherTempC: 13,
    averageFeelsLikeC: 12,
    averageWindSpeedMps: 3.2,
    averageWindGustMps: 5.6,
    prevailingWindDeg: 240,
    averageClouds: 35,
    headwindPercent: 28,
    tailwindPercent: 26,
    maxRain: 0,
    maxSnow: 0,
    averageWatts: summary.averageWatts,
    weightedAverageWatts: summary.averageWatts
      ? Math.round(summary.averageWatts * 1.05)
      : null,
    maxWatts: summary.averageWatts
      ? Math.round(summary.averageWatts * 1.9)
      : null,
    trainingLoad: summary.trainingLoad,
    intensityPercent: isRide ? 71 : schedule.name === "Intervals" ? 98 : 74,
    variabilityIndex: isRide ? 1.06 : isRun ? 1.02 : null,
    ftpWatts: isRide ? 245 : null,
    joules: summary.averageWatts
      ? Math.round(summary.averageWatts * schedule.timeSeconds)
      : null,
    weightKg: 68,
    decouplingPercent: isRun || isRide ? 2.4 : null,
    efficiencyFactor:
      isRun && speed && summary.averageHeartRate
        ? Math.round(((speed * 60) / summary.averageHeartRate) * 100) / 100
        : null,
    trimp: Math.round(schedule.timeSeconds / 60 / 3),
    strainScore: null,
    powerLoad: isRide ? Math.round(schedule.timeSeconds / 60) : null,
    hrLoad: Math.round((summary.averageHeartRate ?? 130) / 3),
    paceLoad: isRun ? Math.round((distance ?? 0) / 1000) : null,
    stanceTimeMs: isRun ? 246 : null,
    verticalOscillationMm: isRun ? 8.2 : null,
    verticalRatio: isRun ? 7.4 : null,
    strideLengthMeters: isRun && speed ? Math.round(speed * 0.58 * 100) / 100 : null,
    stanceBalancePercent: isRun ? 50.4 : null,
    legSpringStiffness: isRun ? 9.6 : null,
    impactLoadingRate: isRun ? 76 : null,
    zoneSets: zoneSetsFor(schedule),
  };
}

export function demoActivityIntervals(
  id: string,
  today: DateKey,
): ActivityInterval[] | null {
  const detail = demoActivityDetail(id, today);
  if (!detail) return null;
  const parsed = parseActivityId(id);
  if (!parsed) return null;
  const schedule = baseMetrics(parsed.kind, parsed.date);
  if (!schedule) return null;
  const total = schedule.timeSeconds;
  const distance = schedule.distanceMeters;
  const avgSpeed = detail.averageSpeedMps;
  const hr = detail.averageHeartRate ?? 140;
  const steps: Array<{ label: string; type: string; share: number; speedFactor: number }> =
    schedule.name === "Intervals"
      ? [
          { label: "Warm up", type: "WARMUP", share: 0.2, speedFactor: 0.82 },
          { label: "Rep 1", type: "WORK", share: 0.09, speedFactor: 1.12 },
          { label: "Recovery", type: "RECOVERY", share: 0.04, speedFactor: 0.72 },
          { label: "Rep 2", type: "WORK", share: 0.09, speedFactor: 1.12 },
          { label: "Recovery", type: "RECOVERY", share: 0.04, speedFactor: 0.72 },
          { label: "Rep 3", type: "WORK", share: 0.09, speedFactor: 1.12 },
          { label: "Recovery", type: "RECOVERY", share: 0.04, speedFactor: 0.72 },
          { label: "Rep 4", type: "WORK", share: 0.09, speedFactor: 1.12 },
          { label: "Rep 5", type: "WORK", share: 0.09, speedFactor: 1.12 },
          { label: "Cool down", type: "COOLDOWN", share: 0.23, speedFactor: 0.8 },
        ]
      : schedule.kind === "ride"
        ? [
            { label: "Warm up", type: "WARMUP", share: 0.2, speedFactor: 0.85 },
            { label: "Steady block", type: "WORK", share: 0.6, speedFactor: 1.04 },
            { label: "Cool down", type: "COOLDOWN", share: 0.2, speedFactor: 0.82 },
          ]
        : [
            { label: "First half", type: "WORK", share: 0.5, speedFactor: 1 },
            { label: "Second half", type: "WORK", share: 0.5, speedFactor: 1 },
          ];

  let elapsed = 0;
  const intervals: ActivityInterval[] = steps.map((step, index) => {
    const moving = Math.max(1, Math.round(total * step.share));
    const distancePart =
      distance === null || avgSpeed === null
        ? null
        : Math.round(moving * avgSpeed * step.speedFactor);
    const startTime = elapsed;
    const endTime = elapsed + moving;
    elapsed = endTime;
    const avgStepSpeed =
      avgSpeed !== null ? avgSpeed * step.speedFactor : null;
    return {
      id: String(index + 1),
      type: step.type,
      label: step.label,
      startIndex: Math.round((startTime / total) * (STREAM_POINTS - 1)),
      endIndex: Math.round((endTime / total) * (STREAM_POINTS - 1)),
      startTimeSeconds: startTime,
      endTimeSeconds: endTime,
      movingTimeSeconds: moving,
      elapsedTimeSeconds: moving,
      distanceMeters: distancePart,
      averageSpeedMps: avgStepSpeed,
      averageWatts:
        schedule.kind === "ride"
          ? Math.round(190 * (step.type === "WORK" ? 1.12 : 0.88))
          : null,
      weightedAverageWatts: null,
      averageHeartRate:
        step.type === "RECOVERY" ? Math.max(120, hr - 12) : hr,
      maxHeartRate: Math.min(188, hr + 14),
      averageCadence:
        detail.averageCadence !== null ? detail.averageCadence : null,
    };
  });
  return intervals;
}

export function demoActivityStreams(
  id: string,
  today: DateKey,
): ActivityStreams | null {
  const detail = demoActivityDetail(id, today);
  if (!detail) return null;
  const total = detail.movingTimeSeconds ?? 1800;
  const distance = detail.distanceMeters;
  const speed = detail.averageSpeedMps;
  const hasRoute = detail.type !== "WeightTraining";
  const n = STREAM_POINTS;
  const time: number[] = [];
  const distances: (number | null)[] = [];
  const speeds: (number | null)[] = [];
  const heartrate: (number | null)[] = [];
  const cadence: (number | null)[] = [];
  const altitude: (number | null)[] = [];
  const temp: (number | null)[] = [];
  const latitude: (number | null)[] = [];
  const longitude: (number | null)[] = [];
  const baseHr = detail.averageHeartRate ?? 140;
  const baseAlt = 410;

  for (let index = 0; index < n; index += 1) {
    const t = index / (n - 1);
    time.push(Math.round(t * total));
    const wave = Math.sin(t * Math.PI * 2);
    distances.push(distance !== null ? Math.round(t * distance) : null);
    speeds.push(speed !== null ? Math.max(0, speed * (1 + wave * 0.06)) : null);
    heartrate.push(
      Math.round(baseHr - 8 + t * 14 + Math.sin(t * Math.PI * 5) * 4),
    );
    cadence.push(
      detail.averageCadence !== null
        ? Math.round(detail.averageCadence + Math.sin(t * Math.PI * 4) * 4)
        : null,
    );
    altitude.push(
      Math.round(baseAlt + Math.sin(t * Math.PI * 2) * 14 + t * 6),
    );
    temp.push(12);
    if (hasRoute) {
      const angle = t * Math.PI * 2;
      latitude.push(Number((47.3769 + Math.sin(angle) * 0.009 + Math.sin(angle * 3) * 0.0015).toFixed(6)));
      longitude.push(Number((8.5417 + Math.sin(angle * 0.5) * 0.02 + Math.cos(angle) * 0.004).toFixed(6)));
    } else {
      latitude.push(null);
      longitude.push(null);
    }
  }

  return {
    originalLength: n,
    time,
    distance: distances,
    watts:
      detail.averageWatts !== null
        ? time.map((_, index) =>
            Math.round(
              (detail.averageWatts ?? 190) *
                (1 + Math.sin((index / (n - 1)) * Math.PI * 4) * 0.1),
            ),
          )
        : time.map(() => null),
    heartrate,
    speed: speeds,
    cadence,
    altitude,
    temp,
    latitude,
    longitude,
  };
}

export function demoActivitiesAround(
  id: string,
  today: DateKey,
): ActivitySummary[] {
  const parsed = parseActivityId(id);
  const anchor = parsed?.date ?? today;
  const oldest = addDays(anchor, -8);
  const newest = addDays(anchor, 8);
  return demoActivities(oldest, newest, today)
    .filter((activity) => activity.id !== id)
    .sort((a, b) =>
      (b.startDateLocal ?? "").localeCompare(a.startDateLocal ?? ""),
    );
}

export function demoActivityZoneSummaries(
  oldest: DateKey,
  newest: DateKey,
  today: DateKey,
): ActivityZoneSummary[] {
  const summaries: ActivityZoneSummary[] = [];
  for (const activity of demoActivities(oldest, newest, today)) {
    const parsed = parseActivityId(activity.id);
    if (!parsed) continue;
    const schedule = baseMetrics(parsed.kind, parsed.date);
    if (!schedule) continue;
    summaries.push({
      id: activity.id,
      date: parsed.date,
      type: activity.type,
      zoneSets: zoneSetsFor(schedule),
    });
  }
  return summaries;
}

export function demoSportSettings(): SportZoneGroup[] {
  return [
    {
      id: "1",
      label: "Ride",
      types: ["Ride"],
      other: false,
      ftpWatts: 245,
      indoorFtpWatts: 235,
      lthr: 168,
      maxHeartRate: 190,
      thresholdPaceMps: null,
      heartRateZones: [
        { zone: 1, name: "Recovery", lower: null, upper: 124 },
        { zone: 2, name: "Endurance", lower: 125, upper: 142 },
        { zone: 3, name: "Tempo", lower: 143, upper: 156 },
        { zone: 4, name: "Threshold", lower: 157, upper: 168 },
        { zone: 5, name: "VO2 Max", lower: 169, upper: 185 },
      ],
      powerZones: [
        { zone: 1, name: "Recovery", lower: null, upper: 55 },
        { zone: 2, name: "Endurance", lower: 55, upper: 75 },
        { zone: 3, name: "Tempo", lower: 75, upper: 87 },
        { zone: 4, name: "Threshold", lower: 87, upper: 95 },
        { zone: 5, name: "VO2 Max", lower: 95, upper: 105 },
        { zone: 6, name: "Anaerobic", lower: 105, upper: 120 },
        { zone: 7, name: "Sprint", lower: 120, upper: null },
      ],
      paceZones: [],
    },
    {
      id: "2",
      label: "Run",
      types: ["Run"],
      other: false,
      ftpWatts: null,
      indoorFtpWatts: null,
      lthr: 170,
      maxHeartRate: 190,
      thresholdPaceMps: 3.75,
      heartRateZones: [
        { zone: 1, name: "Recovery", lower: null, upper: 124 },
        { zone: 2, name: "Easy", lower: 125, upper: 142 },
        { zone: 3, name: "Steady", lower: 143, upper: 156 },
        { zone: 4, name: "Threshold", lower: 157, upper: 168 },
        { zone: 5, name: "VO2 Max", lower: 169, upper: 185 },
      ],
      powerZones: [],
      paceZones: [
        { zone: 1, name: "Easy", lower: null, upper: 77 },
        { zone: 2, name: "Steady", lower: 77, upper: 88 },
        { zone: 3, name: "Tempo", lower: 88, upper: 95 },
        { zone: 4, name: "Threshold", lower: 95, upper: 103 },
        { zone: 5, name: "VO2 Max", lower: 103, upper: 111 },
        { zone: 6, name: "Sprint", lower: 111, upper: null },
      ],
    },
    {
      id: "3",
      label: "Swim",
      types: ["Swim"],
      other: false,
      ftpWatts: null,
      indoorFtpWatts: null,
      lthr: 160,
      maxHeartRate: 185,
      thresholdPaceMps: 1.22,
      heartRateZones: [
        { zone: 1, name: "Recovery", lower: null, upper: 124 },
        { zone: 2, name: "Endurance", lower: 125, upper: 142 },
        { zone: 3, name: "Tempo", lower: 143, upper: 156 },
        { zone: 4, name: "Threshold", lower: 157, upper: 168 },
        { zone: 5, name: "VO2 Max", lower: 169, upper: 185 },
      ],
      powerZones: [],
      paceZones: [
        { zone: 1, name: "Easy", lower: null, upper: 85 },
        { zone: 2, name: "Steady", lower: 85, upper: 95 },
        { zone: 3, name: "Threshold", lower: 95, upper: 105 },
        { zone: 4, name: "Sprint", lower: 105, upper: null },
      ],
    },
  ];
}

const POWER_GRID = [1, 5, 15, 30, 60, 120, 300, 600, 1200, 2400, 3600, 5400, 7200];
const POWER_VALUES = [780, 720, 620, 530, 450, 400, 348, 320, 300, 276, 254, 238, 222];
const PACE_GRID = [200, 400, 800, 1000, 1600, 3000, 5000, 8000, 10000, 15000, 21097.5, 42195];
const PACE_VALUES = [36, 75, 160, 205, 345, 700, 1230, 2040, 2600, 4080, 6000, 12600];

function curveLabel(spec: string): string {
  if (spec === "all") return "All time";
  const match = /^r\.(\d{4}-\d{2}-\d{2})\.(\d{4}-\d{2}-\d{2})$/.exec(spec);
  if (!match) return spec;
  return `${match[1]} to ${match[2]}`;
}

function curveAdjustment(spec: string): number {
  if (spec === "all") return 1.02;
  const newest = spec.slice(-10);
  const day = Number(newest.replace(/-/g, "")) || 0;
  return 0.95 + (day % 9) * 0.02;
}

export function demoCurves(
  kind: CurveKind,
  specs: readonly string[],
  activityIds: readonly string[],
): AthleteCurve[] {
  return specs.slice(0, 2).map((spec) => {
    const adjustment = curveAdjustment(spec);
    const xs = kind === "power" ? POWER_GRID : PACE_GRID;
    const ys = kind === "power" ? POWER_VALUES : PACE_VALUES;
    return {
      id: spec,
      label: curveLabel(spec),
      startDateLocal: null,
      endDateLocal: null,
      days: spec === "all" ? 365 : 90,
      movingTimeSeconds: 18_000,
      trainingLoad: 420,
      points: xs.map((x, index) => ({
        x,
        y: Math.round((ys[index] ?? 0) * adjustment),
        activityId: activityIds[index % Math.max(1, activityIds.length)] ?? null,
      })),
    };
  });
}

function queryRange(query: Record<string, string> | undefined): {
  oldest: DateKey;
  newest: DateKey;
} | null {
  const oldest = query?.oldest;
  const newest = query?.newest;
  if (!oldest || !newest) return null;
  if (!isValidDateKey(oldest) || !isValidDateKey(newest)) return null;
  return { oldest, newest };
}

/**
 * Build the JSON payload for a demo GET request without calling upstream.
 * Returns null when the target has an unexpected shape.
 */
export function buildDemoProxyPayload(
  target: ProxyTarget,
  today: DateKey,
): Record<string, unknown> | null {
  const segments = target.upstreamPath.split("/").filter(Boolean);
  switch (target.resource) {
    case "athlete":
      return { athlete: demoAthlete() };
    case "activities": {
      const range = queryRange(target.query);
      if (!range) return null;
      return { activities: demoActivities(range.oldest, range.newest, today) };
    }
    case "events": {
      const range = queryRange(target.query);
      if (!range) return null;
      return { events: demoEvents(range.oldest, range.newest, today) };
    }
    case "wellness": {
      const date = segments[3] ?? "";
      if (!isValidDateKey(date)) return null;
      return { wellness: demoWellnessDay(date) };
    }
    case "wellnessRange": {
      const range = queryRange(target.query);
      if (!range) return null;
      return { wellness: demoWellnessRange(range.oldest, range.newest) };
    }
    case "activityZones": {
      const range = queryRange(target.query);
      if (!range) return null;
      return {
        activities: demoActivityZoneSummaries(
          range.oldest,
          range.newest,
          today,
        ),
      };
    }
    case "sportSettings":
      return { sportSettings: demoSportSettings() };
    case "athleteCurves": {
      const kind = target.curveKind;
      const raw = target.query?.curves;
      if ((kind !== "power" && kind !== "pace") || !raw) return null;
      const specs = raw.split(",");
      const range = queryRange({ oldest: addDays(today, -90), newest: today });
      const ids = range
        ? demoActivities(range.oldest, range.newest, today)
            .slice(-PACE_GRID.length)
            .map((activity) => activity.id)
            .reverse()
        : [];
      return { curves: demoCurves(kind, specs, ids) };
    }
    case "activitiesAround": {
      const activityId = target.query?.activity_id;
      if (!activityId) return null;
      return { activities: demoActivitiesAround(activityId, today) };
    }
    case "activityDetail": {
      const activity = demoActivityDetail(segments[1] ?? "", today);
      return activity ? { activity } : null;
    }
    case "activityIntervals": {
      const intervals = demoActivityIntervals(segments[1] ?? "", today);
      return intervals ? { intervals } : null;
    }
    case "activityStreams": {
      const streams = demoActivityStreams(segments[1] ?? "", today);
      return streams ? { streams } : null;
    }
  }
  return null;
}
