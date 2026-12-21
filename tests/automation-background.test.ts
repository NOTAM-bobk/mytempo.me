import { describe, expect, it } from "vitest";
import {
  AUTOMATION_TEMPLATES,
  automationRuleSchema,
  createBlankRule,
  createRuleFromTemplate,
  formatRuleActions,
  type AutomationRule,
} from "@/lib/automation";
import {
  buildManualActivityTcx,
  stravaUploadTypeForFile,
} from "@/lib/activity-upload";
import {
  composeStravaUpdate,
  mergeActivityRuleOutputs,
  ruleHasIntervalsActions,
  ruleHasWritableActions,
} from "@/lib/strava/automation";
import { parseStravaWebhookEvent } from "@/lib/strava/webhook";

function templateRule(id: string): AutomationRule {
  const template = AUTOMATION_TEMPLATES.find((item) => item.id === id);
  if (!template) throw new Error(`Missing template: ${id}`);
  return createRuleFromTemplate(template, `rule-${id}`);
}

describe("automation flag and type actions", () => {
  it("accepts a commute-only rule with no instruction or AI key need", () => {
    const rule = templateRule("mark-commutes");
    expect(rule.instruction).toBe("");
    expect(ruleHasWritableActions(rule.actions)).toBe(true);
    expect(ruleHasIntervalsActions(rule.actions)).toBe(true);
    expect(formatRuleActions(rule)).toEqual(["Mark as commute"]);
    expect(automationRuleSchema.safeParse(rule).success).toBe(true);
  });

  it("requires a valid activity type when Change activity type is on", () => {
    const base = templateRule("set-trail-type");
    expect(base.actions.sportType).toBe("TrailRun");
    expect(formatRuleActions(base)).toEqual(["Set type to Trail run"]);

    const missing = automationRuleSchema.safeParse({
      ...base,
      actions: { ...base.actions, sportType: "" },
    });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]?.message).toBe(
      "Choose the activity type to set.",
    );

    const badType = automationRuleSchema.safeParse({
      ...base,
      actions: { ...base.actions, sportType: "NotASport" },
    });
    expect(badType.success).toBe(false);
  });

  it("still rejects a rule with no action at all", () => {
    const rule = createBlankRule("rule-empty");
    expect(automationRuleSchema.safeParse(rule).success).toBe(false);
  });

  it("merges commute, trainer, and type flags from several rules", () => {
    const commute = templateRule("mark-commutes");
    const type = templateRule("set-trail-type");
    const name = templateRule("name-rides");
    const merged = mergeActivityRuleOutputs([
      { rule: { name: "Commute", actions: commute.actions }, result: null },
      { rule: { name: "Trail", actions: type.actions }, result: null },
      { rule: { name: "Name", actions: name.actions }, result: null, error: "AI failed" },
    ]);
    expect(merged.patch).toEqual({
      tags: [],
      commute: true,
      sportType: "TrailRun",
    });
    expect(merged.messages).toContain("Name: AI failed");
  });

  it("builds the smallest Strava update for flags and type", () => {
    expect(
      composeStravaUpdate({
        tags: [],
        commute: true,
        trainer: true,
        sportType: "Ride",
      }),
    ).toEqual({ commute: true, trainer: true, sportType: "Ride" });
    expect(
      composeStravaUpdate({ tags: [], sportType: "NotASport" }),
    ).toEqual({});
    expect(composeStravaUpdate({ tags: [] })).toEqual({});
  });
});

describe("manual activity TCX for Strava", () => {
  const input = {
    name: "Morning <run> & co",
    type: "Run",
    startDateLocal: "2026-12-21T07:30:00",
    movingTimeSeconds: 3600,
    distanceMeters: 10000,
    trainingLoad: 50,
    description: null,
  };

  it("converts local start time to UTC with the timezone offset", () => {
    const tcx = buildManualActivityTcx(input, -60);
    expect(tcx).toContain("<Id>2026-12-21T06:30:00Z</Id>");
    expect(tcx).toContain("<TotalTimeSeconds>3600</TotalTimeSeconds>");
    expect(tcx).toContain("<DistanceMeters>10000.00</DistanceMeters>");
    expect(tcx).toContain("<Activity Sport=\"Running\">");
    expect(tcx).toContain("<Notes>Morning &lt;run&gt; &amp; co</Notes>");
    expect(tcx).toContain("<Time>2026-12-21T07:30:00Z</Time>");
  });

  it("returns null when the manual session has no duration", () => {
    expect(
      buildManualActivityTcx({ ...input, movingTimeSeconds: null }, 0),
    ).toBeNull();
  });

  it("maps file names to Strava upload formats", () => {
    expect(stravaUploadTypeForFile("ride.fit")).toBe("fit");
    expect(stravaUploadTypeForFile("RIDE.FIT.GZ")).toBe("fit.gz");
    expect(stravaUploadTypeForFile("run.tcx")).toBe("tcx");
    expect(stravaUploadTypeForFile("walk.gpx.gz")).toBe("gpx.gz");
    expect(stravaUploadTypeForFile("bundle.zip")).toBeNull();
    expect(stravaUploadTypeForFile("notes.txt")).toBeNull();
  });
});

describe("Strava webhook events", () => {
  it("parses activity create and update events", () => {
    expect(
      parseStravaWebhookEvent({
        object_type: "activity",
        aspect_type: "create",
        object_id: 123,
        owner_id: 456,
      }),
    ).toEqual({
      objectType: "activity",
      aspectType: "create",
      objectId: "123",
      ownerId: "456",
    });
    expect(
      parseStravaWebhookEvent({
        object_type: "activity",
        aspect_type: "update",
        object_id: "789",
        owner_id: 456,
      })?.aspectType,
    ).toBe("update");
  });

  it("ignores other objects, deletes, and bad input", () => {
    expect(parseStravaWebhookEvent(null)).toBeNull();
    expect(
      parseStravaWebhookEvent({
        object_type: "athlete",
        aspect_type: "update",
        object_id: 1,
        owner_id: 1,
      }),
    ).toBeNull();
    expect(
      parseStravaWebhookEvent({
        object_type: "activity",
        aspect_type: "delete",
        object_id: 1,
        owner_id: 1,
      }),
    ).toBeNull();
    expect(
      parseStravaWebhookEvent({
        object_type: "activity",
        aspect_type: "create",
        object_id: "abc",
        owner_id: 1,
      }),
    ).toBeNull();
  });
});
