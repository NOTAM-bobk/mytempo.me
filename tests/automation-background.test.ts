import { afterEach, describe, expect, it, vi } from "vitest";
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
import {
  checkStravaWebhookSubscription,
  ensureStravaWebhookSubscription,
  parseStravaWebhookEvent,
  processStravaWebhookEvent,
} from "@/lib/strava/webhook";
import { createSessionToken } from "@/lib/session";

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
      composeStravaUpdate({
        tags: [],
        commute: true,
        existingDescription: "Old note",
      }),
    ).toEqual({
      commute: true,
      description: "Old note\n\nedited by zone2.fyi",
    });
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

describe("Strava webhook subscription", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("creates one push subscription for this host's webhook URL", async () => {
    vi.stubEnv("STRAVA_CLIENT_ID", "12345");
    vi.stubEnv("STRAVA_CLIENT_SECRET", "secret-123456");
    vi.stubEnv("STRAVA_WEBHOOK_VERIFY_TOKEN", "verify-token-123");
    const calls: Array<{ url: string; method: string; body: string | null }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        calls.push({
          url,
          method,
          body: typeof init?.body === "string" ? init.body : null,
        });
        if (method === "GET") {
          return new Response("[]", { status: 200 });
        }
        return new Response(JSON.stringify({ id: 1 }), { status: 201 });
      }),
    );

    const request = new Request("https://zone2.fyi/api/automations/config", {
      method: "POST",
    });
    expect(await ensureStravaWebhookSubscription(request)).toEqual({
      ok: true,
      status: "created",
    });
    const post = calls.find((call) => call.method === "POST");
    expect(post?.url).toBe(
      "https://www.strava.com/api/v3/push_subscriptions",
    );
    const form = new URLSearchParams(post?.body ?? "");
    expect(form.get("callback_url")).toBe(
      "https://zone2.fyi/api/strava/webhook",
    );
    expect(form.get("verify_token")).toBe("verify-token-123");
  });

  it("reports a missing verify token and a missing subscription", async () => {
    vi.stubEnv("STRAVA_CLIENT_ID", "12345");
    vi.stubEnv("STRAVA_CLIENT_SECRET", "secret-123456");
    vi.stubEnv("STRAVA_WEBHOOK_VERIFY_TOKEN", "");
    const request = new Request("https://zone2.fyi/api/automations/config");
    expect(await checkStravaWebhookSubscription(request)).toEqual({
      ok: false,
      reason: "no_verify_token",
    });

    vi.stubEnv("STRAVA_WEBHOOK_VERIFY_TOKEN", "verify-token-123");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("[]", { status: 200 })),
    );
    expect(await checkStravaWebhookSubscription(request)).toEqual({
      ok: false,
      reason: "not_subscribed",
    });
  });
});

describe("Strava webhook background run", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("runs stored rules for a new upload and adds the zone2.fyi credit", async () => {
    const now = Math.floor(Date.now() / 1_000);
    vi.stubEnv("STRAVA_CLIENT_ID", "12345");
    vi.stubEnv("STRAVA_CLIENT_SECRET", "strava-client-secret-1234567890");
    vi.stubEnv("SUPABASE_URL", "https://supabase.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-key-1234567890");

    const token = await createSessionToken({
      stravaAccessToken: "strava-access-token-1234567890",
      stravaRefreshToken: "strava-refresh-token-1234567890",
      stravaExpiresAt: now + 3_600,
      stravaAthleteId: "555",
      stravaConnectedAt: now - 86_400,
      stravaScope: "read,profile:read_all,activity:read_all,activity:write",
    });
    const rule = templateRule("mark-commutes");
    const row = {
      id: "row-1",
      strava_athlete_id: "555",
      intervals_athlete_id: null,
      session_token: token,
      rules: [rule],
      units: "metric",
      state: {
        stravaProcessedIds: [],
        ruleActivatedAt: {},
      },
      updated_at: "2026-12-23T00:00:00.000Z",
    };
    const activity = {
      id: 777,
      name: "Morning Ride",
      description: "Easy spin.",
      sport_type: "Ride",
      type: "Ride",
      start_date: "2026-12-23T06:00:00Z",
      start_date_local: "2026-12-23T07:00:00",
      distance: 5000,
      moving_time: 1800,
    };
    const calls: Array<{ url: string; method: string; body: string | null }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        const body = typeof init?.body === "string" ? init.body : null;
        calls.push({ url, method, body });
        if (url.startsWith("https://supabase.test/rest/v1/mytempo_automation_accounts")) {
          if (method === "PATCH") return new Response("[]", { status: 200 });
          return new Response(JSON.stringify([row]), { status: 200 });
        }
        if (
          url === "https://www.strava.com/api/v3/activities/777" &&
          method === "GET"
        ) {
          return new Response(JSON.stringify(activity), { status: 200 });
        }
        if (
          url === "https://www.strava.com/api/v3/activities/777" &&
          method === "PUT"
        ) {
          return new Response(
            JSON.stringify({ ...activity, ...JSON.parse(body ?? "{}") }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ message: "unexpected" }), {
          status: 500,
        });
      }),
    );

    const event = parseStravaWebhookEvent({
      object_type: "activity",
      aspect_type: "create",
      object_id: 777,
      owner_id: 555,
    });
    expect(event).not.toBeNull();
    expect(await processStravaWebhookEvent(event!)).toEqual({
      ran: true,
      updated: 1,
    });

    const put = calls.find((call) => call.method === "PUT");
    expect(JSON.parse(put?.body ?? "{}")).toEqual({
      commute: true,
      description: "Easy spin.\n\nedited by zone2.fyi",
    });
    const patch = calls.find(
      (call) => call.method === "PATCH" && call.url.includes("supabase.test"),
    );
    const saved = JSON.parse(patch?.body ?? "{}") as {
      state?: { stravaProcessedIds?: string[] };
    };
    expect(saved.state?.stravaProcessedIds).toContain("777");
  });
});
