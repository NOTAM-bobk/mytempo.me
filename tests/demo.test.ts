import { describe, expect, it } from "vitest";
import {
  AUTOMATION_TEMPLATES,
  createRuleFromTemplate,
  type AutomationRule,
} from "@/lib/automation";
import { buildDemoAutomationResult, buildDemoChatReply } from "@/lib/demo/ai";
import {
  buildDemoProxyPayload,
  demoActivities,
  demoEvents,
} from "@/lib/demo/data";
import { buildDemoGarminInsights } from "@/lib/demo/garmin";
import { resolveProxyTarget } from "@/lib/intervals/proxy-policy";
import type {
  ActivityDetail,
  ActivityInterval,
  ActivityStreams,
  ActivitySummary,
  AthleteCurve,
  AthleteProfile,
  CalendarEventSummary,
  SportZoneGroup,
  WellnessDay,
} from "@/lib/intervals/types";
import { providersFromSession } from "@/lib/providers";
import { createSessionToken, readSessionToken } from "@/lib/session";

const TODAY = "2026-12-19";
const AUTH = { athleteId: "i0" };

function proxyPayload(
  segments: string[],
  search = "",
): Record<string, unknown> | null {
  const target = resolveProxyTarget(
    "GET",
    segments,
    AUTH,
    new URLSearchParams(search),
  );
  expect(target).not.toBeNull();
  return target ? buildDemoProxyPayload(target, TODAY) : null;
}

describe("demo session", () => {
  it("round-trips a demo session with no credentials", async () => {
    const token = await createSessionToken({ demo: true });
    const session = await readSessionToken(token);
    expect(session?.demo).toBe(true);
    expect(session?.apiKey).toBeUndefined();

    const providers = providersFromSession(session);
    expect(providers).toEqual({
      intervals: true,
      garmin: true,
      strava: false,
      garminMcp: false,

      todoist: false,
      googleTasks: false,
      googleCalendar: false,
      ai: true,
    });

    const dated = await readSessionToken(
      await createSessionToken({ demo: true, demoDate: "2026-12-18" }),
    );
    expect(dated?.demoDate).toBe("2026-12-18");
  });

  it("refuses to create a demo session with credentials or a bad date", async () => {
    await expect(
      createSessionToken({ demo: true, apiKey: "test-key-123456" }),
    ).rejects.toThrow();
    await expect(
      createSessionToken({ demo: true, demoDate: "yesterday" }),
    ).rejects.toThrow();
  });
});

describe("demo proxy payloads", () => {
  it("serves an athlete profile", () => {
    const payload = proxyPayload(["athlete", "0"]);
    const athlete = payload?.athlete as AthleteProfile;
    expect(athlete.name).toBe("Alex Morgan");
    expect(athlete.weightKg).toBe(68);
  });

  it("serves activities with sport variety in a date range", () => {
    const payload = proxyPayload(
      ["athlete", "0", "activities"],
      "oldest=2026-11-19&newest=2026-12-19",
    );
    const activities = payload?.activities as ActivitySummary[];
    expect(activities.length).toBeGreaterThan(10);
    const groups = new Set(
      activities.map((activity) =>
        activity.type === "Run"
          ? "run"
          : activity.type === "Ride"
            ? "ride"
            : "other",
      ),
    );
    expect(groups.has("run")).toBe(true);
    expect(groups.has("ride")).toBe(true);
    for (const activity of activities) {
      expect(activity.id).toMatch(/^demo-/);
      expect(activity.limited).toBe(false);
      expect(activity.startDateLocal).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
  });

  it("serves planned events, a race, and paired past workouts", () => {
    const payload = proxyPayload(
      ["athlete", "0", "events"],
      "oldest=2026-12-06&newest=2026-12-31",
    );
    const events = payload?.events as CalendarEventSummary[];
    expect(events.some((event) => event.category === "RACE_A")).toBe(true);
    expect(events.some((event) => event.category === "NOTE")).toBe(true);
    const race = events.find((event) => event.category === "RACE_A");
    expect(race?.name).toBe("Riverside 10K");
    expect(race?.startDateLocal?.startsWith("2026-12-29")).toBe(true);
    expect(events.some((event) => event.category === "WORKOUT")).toBe(true);
  });

  it("pairs recent activities with compliance events", () => {
    const activities = demoActivities("2026-12-06", TODAY, TODAY);
    const paired = activities.find(
      (activity) => activity.pairedEventId !== null,
    );
    expect(paired).toBeDefined();
    const events = demoEvents("2026-12-01", TODAY, TODAY);
    expect(
      events.some((event) => event.id === paired?.pairedEventId),
    ).toBe(true);
    expect(paired?.compliance).toBe(100);
  });

  it("serves wellness records and ranges", () => {
    const day = proxyPayload(["athlete", "0", "wellness", "2026-12-18"])
      ?.wellness as WellnessDay;
    expect(day.date).toBe("2026-12-18");
    expect(day.restingHeartRate).toBeGreaterThan(40);

    const range = proxyPayload(
      ["athlete", "0", "wellness"],
      "oldest=2026-12-12&newest=2026-12-19",
    )?.wellness as WellnessDay[];
    expect(range).toHaveLength(8);
    expect(range[range.length - 1]?.date).toBe(TODAY);
  });

  it("serves sport settings with run and ride zones", () => {
    const settings = proxyPayload(["athlete", "0", "sport-settings"])
      ?.sportSettings as SportZoneGroup[];
    expect(settings.length).toBeGreaterThanOrEqual(3);
    const run = settings.find((group) => group.label === "Run");
    expect(run?.thresholdPaceMps).toBeGreaterThan(0);
    expect(run?.paceZones.length).toBeGreaterThan(0);
    const ride = settings.find((group) => group.label === "Ride");
    expect(ride?.ftpWatts).toBe(245);
    expect(ride?.powerZones.length).toBeGreaterThan(0);
  });

  it("serves power and pace curves for the requested specs", () => {
    const power = proxyPayload(
      ["athlete", "0", "curves", "power"],
      "curves=all",
    )?.curves as AthleteCurve[];
    expect(power).toHaveLength(1);
    expect(power[0]?.points.length).toBeGreaterThan(5);

    const pace = proxyPayload(
      ["athlete", "0", "curves", "pace"],
      "curves=r.2026-11-07.2026-12-19,r.2026-09-20.2026-12-19",
    )?.curves as AthleteCurve[];
    expect(pace).toHaveLength(2);
    expect(pace[1]?.points.length).toBeGreaterThan(5);
  });

  it("serves per-activity zone summaries", () => {
    const summaries = proxyPayload(
      ["athlete", "0", "activity-zones"],
      "oldest=2026-11-19&newest=2026-12-19",
    )?.activities as Array<{ id: string; zoneSets: unknown[] }>;
    expect(summaries.length).toBeGreaterThan(5);
    expect(summaries.every((item) => item.zoneSets.length > 0)).toBe(true);
  });

  it("serves activity detail, intervals, streams, and neighbours", () => {
    const run = demoActivities("2026-11-19", TODAY, TODAY).find(
      (activity) => activity.type === "Run",
    );
    expect(run).toBeDefined();
    const id = run?.id ?? "";

    const detail = proxyPayload(["activity", id])?.activity as ActivityDetail;
    expect(detail.id).toBe(id);
    expect(detail.distanceMeters).toBeGreaterThan(0);
    expect(detail.zoneSets.length).toBeGreaterThan(0);
    expect(detail.limited).toBe(false);

    const intervals = proxyPayload(["activity", id, "intervals"])
      ?.intervals as ActivityInterval[];
    expect(intervals.length).toBeGreaterThanOrEqual(2);
    expect(intervals[0]?.startIndex).not.toBeNull();

    const streams = proxyPayload(["activity", id, "streams"])
      ?.streams as ActivityStreams;
    expect(streams.originalLength).toBe(streams.time.length);
    expect(streams.latitude.some((value) => value !== null)).toBe(true);
    expect(streams.time[streams.time.length - 1]).toBeGreaterThan(0);

    const around = proxyPayload(
      ["athlete", "0", "activities-around", id],
    )?.activities as ActivitySummary[];
    expect(around.length).toBeGreaterThan(0);
    expect(around.some((activity) => activity.id === id)).toBe(false);

    expect(proxyPayload(["activity", "demo-run-20200101"])).toBeNull();
  });
});

describe("demo Garmin and AI helpers", () => {
  it("builds Garmin recovery days and activities for a range", () => {
    const insights = buildDemoGarminInsights("2026-12-13", TODAY);
    expect(insights.days).toHaveLength(7);
    expect(insights.days[6]?.date).toBe(TODAY);
    expect(insights.days[0]?.steps).toBeGreaterThan(0);
    expect(insights.days[0]?.sleepScore).toBeGreaterThan(0);
    expect(insights.activities.length).toBeGreaterThan(0);
    expect(insights.profile?.displayName).toBe("Alex Morgan");
  });

  it("answers demo chat messages without network calls", () => {
    const reply = buildDemoChatReply([
      { role: "user", content: "How was my training this week?" },
    ]);
    expect(reply.reply.toLowerCase()).toContain("sample");
    expect(reply.actions).toEqual([]);
  });

  it("builds demo automation previews that follow the rule toggles", () => {
    const nameTemplate = AUTOMATION_TEMPLATES.find(
      (template) => template.id === "name-runs",
    );
    expect(nameTemplate).toBeDefined();
    const rule = createRuleFromTemplate(
      nameTemplate!,
      "rule-demo",
    ) as AutomationRule;
    const result = buildDemoAutomationResult(
      rule,
      {
        activity: {
          id: "demo-run-1",
          name: "Intervals",
          type: "Run",
          date: "2026-12-17",
          startedAt: "2026-12-17T17:30:00",
          distanceMeters: 8000,
          movingTimeSeconds: 2040,
          averageSpeedMps: 3.92,
          averageHeartRate: 162,
          trainingLoad: 72,
        },
      },
      "metric",
    );
    expect(result.demo).toBe(true);
    expect(result.name).toContain("8 km");
    expect(result.description).toBeNull();

    const tagTemplate = AUTOMATION_TEMPLATES.find(
      (template) => template.id === "tag-intervals",
    );
    const tagRule = createRuleFromTemplate(tagTemplate!, "rule-tag");
    const tagged = buildDemoAutomationResult(
      tagRule,
      {
        activity: {
          id: "demo-run-2",
          name: "Morning Run",
          type: "Run",
          date: "2026-12-15",
          startedAt: "2026-12-15T07:00:00",
          distanceMeters: 6000,
          movingTimeSeconds: 1800,
          averageSpeedMps: 3.33,
          averageHeartRate: 147,
          trainingLoad: 48,
        },
      },
      "metric",
    );
    expect(tagged.tag).toBe("intervals");
    expect(tagged.name).toBeNull();
  });

  it("builds a repeat recap from the activities in the period", () => {
    const recapTemplate = AUTOMATION_TEMPLATES.find(
      (template) => template.id === "weekly-recap",
    );
    expect(recapTemplate).toBeDefined();
    const recapRule = createRuleFromTemplate(recapTemplate!, "rule-recap");
    const base = {
      date: "2026-12-15",
      startedAt: "2026-12-15T07:00:00",
      movingTimeSeconds: 1800,
      averageSpeedMps: 3.33,
      averageHeartRate: 147,
    };
    const result = buildDemoAutomationResult(
      recapRule,
      {
        activities: [
          {
            ...base,
            id: "a1",
            name: "Morning Run",
            type: "Run",
            distanceMeters: 8000,
            trainingLoad: 48,
          },
          {
            ...base,
            id: "a2",
            name: "Long Ride",
            type: "Ride",
            distanceMeters: 45000,
            trainingLoad: 98,
          },
          {
            ...base,
            id: "a3",
            name: "Evening Run",
            type: "Run",
            distanceMeters: 6000,
            trainingLoad: 72,
          },
        ],
        periodStart: "2026-12-12",
        periodEnd: "2026-12-18",
      },
      "metric",
    );
    expect(result.demo).toBe(true);
    expect(result.name).toBeNull();
    expect(result.recap).toContain("Last week: 3 sessions");
    expect(result.recap).toContain("59 km total");
    expect(result.recap).toContain("2 runs, 1 ride");
    expect(result.recap).toContain("load 218");
    expect(result.recap).toContain("Highlight: Long Ride (45 km)");
  });
});

