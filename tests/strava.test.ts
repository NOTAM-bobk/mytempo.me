import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AUTOMATION_TEMPLATES,
  createRuleFromTemplate,
  type AutomationActions,
  type AutomationResult,
  type AutomationRule,
} from "@/lib/automation";
import { providersFromSession, sessionHomePath } from "@/lib/providers";
import {
  createSessionToken,
  readSessionToken,
  sessionCredentials,
} from "@/lib/session";
import {
  appendHashtags,
  composeStravaUpdate,
  computeStravaSince,
  STRAVA_MAX_LOOKBACK_SECONDS,
  latestRepeatTime,
  mergeActivityRuleOutputs,
  normalizeHashtag,
  recapPeriodFor,
  ruleActivitySince,
  ruleHasWritableActions,
  ruleMatchesStravaActivity,
  stravaActivityToAutomationActivity,
  stravaAutomationRunRequestSchema,
  type RepeatTrigger,
} from "@/lib/strava/automation";
import {
  buildStravaAuthorizeUrl,
  getStravaConfig,
  hasStravaWriteScope,
  isStravaConfigured,
  resolveStravaRedirectUri,
} from "@/lib/strava/config";
import {
  createStravaOAuthState,
  createStravaOAuthStateToken,
  readStravaOAuthStateToken,
} from "@/lib/strava/oauth-state";
import {
  toStravaActivities,
  toStravaActivity,
  toStravaAthlete,
  toStravaGear,
  toStravaRefreshedTokens,
  toStravaTokenExchange,
} from "@/lib/strava/sanitize";
import type { StravaActivity } from "@/lib/strava/types";

const CLIENT_ID = "123456";
const CLIENT_SECRET = "strava-client-secret-1234567890";

function stubStravaEnv(overrides: Record<string, string> = {}) {
  vi.stubEnv("STRAVA_CLIENT_ID", CLIENT_ID);
  vi.stubEnv("STRAVA_CLIENT_SECRET", CLIENT_SECRET);
  vi.stubEnv("STRAVA_REDIRECT_URI", "");
  for (const [key, value] of Object.entries(overrides)) {
    vi.stubEnv(key, value);
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

const ALL_OFF: AutomationActions = {
  autoName: false,
  autoDescription: false,
  addTag: false,
  tag: "",
  recap: false,
  autoShoe: false,
  shoeId: "",
  shoeName: "",
  markCommute: false,
  markTrainer: false,
  changeType: false,
  sportType: "",
  addPlanned: false,
  planName: "",
  planSport: "Run",
  planDescription: "",
  planDurationMinutes: 45,
  planDistanceKm: 0,
  planLoad: 0,
  planTime: "07:00",
  planDayOffset: 0,
};

function activityRule(overrides: Partial<AutomationRule> = {}): AutomationRule {
  return {
    ...createRuleFromTemplate(AUTOMATION_TEMPLATES[0]!, "rule-1"),
    trigger: { type: "activity" },
    sports: ["run"],
    enabled: true,
    ...overrides,
  };
}

function makeActivity(
  overrides: Partial<StravaActivity> = {},
): StravaActivity {
  const startMs = Date.parse("2026-12-18T06:30:00Z");
  return {
    id: "9001",
    name: "Lunch Run",
    description: null,
    sportType: "Run",
    type: "Run",
    startDate: "2026-12-18T06:30:00Z",
    startDateLocal: "2026-12-18T07:30:00",
    startEpoch: Math.floor(startMs / 1_000),
    distanceMeters: 6000,
    movingTimeSeconds: 1800,
    elapsedTimeSeconds: 1900,
    averageSpeedMps: 3.33,
    averageHeartRate: 148,
    maxHeartRate: 165,
    averageWatts: null,
    trainingLoad: 44,
    gearId: null,
    manual: false,
    isPrivate: false,
    trainer: false,
    commute: false,
    ...overrides,
  };
}

describe("Strava config", () => {
  it("needs both a valid client id and client secret", () => {
    vi.stubEnv("STRAVA_CLIENT_ID", "");
    vi.stubEnv("STRAVA_CLIENT_SECRET", "");
    expect(getStravaConfig()).toBeNull();
    expect(isStravaConfigured()).toBe(false);

    stubStravaEnv();
    expect(getStravaConfig()).toEqual({
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      redirectUri: null,
    });
    expect(isStravaConfigured()).toBe(true);

    stubStravaEnv({ STRAVA_CLIENT_SECRET: "short" });
    expect(getStravaConfig()).toBeNull();

    stubStravaEnv({ STRAVA_CLIENT_ID: "bad id!" });
    expect(getStravaConfig()).toBeNull();

    stubStravaEnv({ STRAVA_REDIRECT_URI: "https://zone2.fyi/cb" });
    expect(getStravaConfig()?.redirectUri).toBe("https://zone2.fyi/cb");
  });

  it("derives the callback URL from the public request host", () => {
    stubStravaEnv();
    const config = getStravaConfig()!;

    expect(
      resolveStravaRedirectUri(
        new Request("https://zone2.fyi/api/strava/oauth/start"),
        config,
      ),
    ).toBe("https://zone2.fyi/api/strava/oauth/callback");

    expect(
      resolveStravaRedirectUri(
        new Request("http://internal:3000/api/strava/oauth/start", {
          headers: {
            "x-forwarded-host": "zone2.fyi, internal",
            "x-forwarded-proto": "https",
          },
        }),
        config,
      ),
    ).toBe("https://zone2.fyi/api/strava/oauth/callback");
  });

  it("rejects redirect URIs with a different path or protocol", () => {
    const config = {
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      redirectUri: "https://zone2.fyi/other",
    };
    expect(
      resolveStravaRedirectUri(
        new Request("https://zone2.fyi/api/strava/oauth/start"),
        config,
      ),
    ).toBeNull();

    const good = { ...config, redirectUri: "https://zone2.fyi/api/strava/oauth/callback" };
    expect(
      resolveStravaRedirectUri(
        new Request("https://zone2.fyi/api/strava/oauth/start"),
        good,
      ),
    ).toBe("https://zone2.fyi/api/strava/oauth/callback");

    const insecure = { ...config, redirectUri: "http://zone2.fyi/api/strava/oauth/callback" };
    expect(
      resolveStravaRedirectUri(
        new Request("https://zone2.fyi/api/strava/oauth/start"),
        insecure,
      ),
    ).toBeNull();
  });

  it("builds the authorize URL with the required Strava parameters", () => {
    const url = new URL(
      buildStravaAuthorizeUrl({
        clientId: CLIENT_ID,
        redirectUri: "https://zone2.fyi/api/strava/oauth/callback",
        state: "state-value-1234567890",
      }),
    );
    expect(url.origin + url.pathname).toBe(
      "https://www.strava.com/oauth/authorize",
    );
    expect(url.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://zone2.fyi/api/strava/oauth/callback",
    );
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("approval_prompt")).toBe("auto");
    expect(url.searchParams.get("scope")).toBe(
      "read,profile:read_all,activity:read_all,activity:write",
    );
    expect(url.searchParams.get("state")).toBe("state-value-1234567890");
  });

  it("checks the granted scope for activity write access", () => {
    expect(hasStravaWriteScope(null)).toBe(true);
    expect(
      hasStravaWriteScope(
        "read,profile:read_all,activity:read_all,activity:write",
      ),
    ).toBe(true);
    expect(hasStravaWriteScope("read,activity:read,activity:write")).toBe(true);
    expect(hasStravaWriteScope("read,activity:read_all")).toBe(false);
    expect(hasStravaWriteScope("read,activity:write")).toBe(false);
  });
});

describe("Strava response sanitizing", () => {
  it("parses a token exchange with athlete summary", () => {
    const parsed = toStravaTokenExchange({
      access_token: "access-token-1234567890",
      refresh_token: "refresh-token-1234567890",
      expires_at: 1_800_000_000.9,
      scope: "read,activity:write",
      athlete: {
        id: 12345678,
        firstname: " Sam ",
        lastname: "Lee",
        email: "sam@example.com",
        profile: "https://example.com/photo.jpg",
      },
      extra: "drop",
    });
    expect(parsed).toEqual({
      tokens: {
        accessToken: "access-token-1234567890",
        refreshToken: "refresh-token-1234567890",
        expiresAt: 1_800_000_000,
        scope: "read,activity:write",
      },
      athleteId: "12345678",
      athleteName: "Sam Lee",
    });
    expect(JSON.stringify(parsed)).not.toContain("sam@example.com");

    expect(
      toStravaTokenExchange({
        access_token: "access-token-1234567890",
        refresh_token: "refresh-token-1234567890",
        expires_at: 1_800_000_000,
      }),
    ).toBeNull();
    expect(
      toStravaTokenExchange({
        access_token: "short",
        refresh_token: "refresh-token-1234567890",
        expires_at: 1_800_000_000,
        athlete: { id: 1 },
      }),
    ).toBeNull();
  });

  it("keeps the old refresh token when Strava does not rotate it", () => {
    const parsed = toStravaRefreshedTokens(
      {
        access_token: "new-access-token-123456",
        expires_at: 1_900_000_000,
        scope: "read,activity:write",
      },
      "old-refresh-token-123456",
    );
    expect(parsed).toEqual({
      accessToken: "new-access-token-123456",
      refreshToken: "old-refresh-token-123456",
      expiresAt: 1_900_000_000,
      scope: "read,activity:write",
    });
  });

  it("keeps only allowlisted gear fields and sorts the primary gear first", () => {
    const athlete = toStravaAthlete({
      id: 42,
      firstname: "Alex",
      lastname: "Runner",
      username: "alex_r",
      email: "alex@example.com",
      shoes: [
        { id: "g2", name: "Daily Trainer", primary: false, distance: 120000, secret: "x" },
        { id: "g1", name: "Race Shoe", primary: true, distance: 50000 },
        { id: "bad id", name: "Broken" },
      ],
      bikes: [{ id: "b1", name: "Road Bike", primary: false }],
    });
    expect(athlete).toEqual({
      id: "42",
      name: "Alex Runner",
      shoes: [
        { id: "g1", name: "Race Shoe", primary: true, distanceMeters: 50000 },
        { id: "g2", name: "Daily Trainer", primary: false, distanceMeters: 120000 },
      ],
      bikes: [{ id: "b1", name: "Road Bike", primary: false, distanceMeters: null }],
    });
    expect(JSON.stringify(athlete)).not.toContain("alex@example.com");
    expect(toStravaGear({ id: "g1", name: "Shoe" })).not.toBeNull();
    expect(toStravaGear({ id: "bad id", name: "Shoe" })).toBeNull();
  });

  it("builds an allowlisted activity and drops private upstream fields", () => {
    const activity = toStravaActivity({
      id: 555,
      name: "Morning Run",
      description: "  Felt good.  ",
      sport_type: "TrailRun",
      type: "Run",
      start_date: "2026-12-18T06:30:00Z",
      start_date_local: "2026-12-18T07:30:00Z",
      distance: 6000,
      moving_time: 1800,
      elapsed_time: 1900,
      average_speed: 3.33,
      average_heartrate: 148,
      max_heartrate: 165,
      average_watts: 0,
      suffer_score: 44,
      gear_id: "g1234567",
      private: true,
      trainer: false,
      commute: true,
      manual: false,
      athlete: { id: 42, email: "alex@example.com" },
      map: { summary_polyline: "secret-polyline" },
      embed_token: "embed-secret",
    });
    expect(activity).toMatchObject({
      id: "555",
      name: "Morning Run",
      description: "Felt good.",
      sportType: "TrailRun",
      type: "Run",
      startEpoch: Math.floor(Date.parse("2026-12-18T06:30:00Z") / 1_000),
      distanceMeters: 6000,
      movingTimeSeconds: 1800,
      averageHeartRate: 148,
      averageWatts: null,
      trainingLoad: 44,
      gearId: "g1234567",
      isPrivate: true,
      commute: true,
    });
    expect(JSON.stringify(activity)).not.toContain("alex@example.com");
    expect(JSON.stringify(activity)).not.toContain("secret-polyline");
    expect(JSON.stringify(activity)).not.toContain("embed-secret");

    expect(toStravaActivity({ id: "not-an-id" })).toBeNull();
    expect(toStravaActivities({ not: "an array" })).toBeNull();
    expect(toStravaActivities([{ id: 1 }, { id: "bad id" }, null])).toHaveLength(1);
    expect(
      toStravaActivity({ id: 1, gear_id: "bad gear" })?.gearId,
    ).toBeNull();
  });
});

describe("Strava OAuth state cookie", () => {
  it("round-trips state and return path and rejects tampering", async () => {
    const state = createStravaOAuthState();
    expect(state).toMatch(/^[A-Za-z0-9_-]{16,}$/);
    const now = 1_800_000_000_000;
    const token = await createStravaOAuthStateToken(
      { state, returnTo: "/settings" },
      now,
    );
    const parsed = await readStravaOAuthStateToken(token, now + 5_000);
    expect(parsed).toMatchObject({ state, returnTo: "/settings" });

    expect(await readStravaOAuthStateToken(token, now + 601_000)).toBeNull();
    expect(await readStravaOAuthStateToken(`${token}x`, now)).toBeNull();
    expect(await readStravaOAuthStateToken("v1.bad.token", now)).toBeNull();
    expect(await readStravaOAuthStateToken(null, now)).toBeNull();
  });
});

describe("Strava session support", () => {
  const stravaCredentials = {
    stravaAccessToken: "strava-access-token-1234567890",
    stravaRefreshToken: "strava-refresh-token-1234567890",
    stravaExpiresAt: 1_900_000_000,
    stravaAthleteId: "12345678",
    stravaAthleteName: "Sam Lee",
    stravaConnectedAt: 1_800_000_000,
    stravaScope: "read,profile:read_all,activity:read_all,activity:write",
  };

  it("round-trips a Strava-only session and routes it to Automation", async () => {
    const token = await createSessionToken(stravaCredentials, 1_800_000_000_000);
    const session = await readSessionToken(token, 1_800_000_001_000);
    expect(session).not.toBeNull();
    if (!session) return;
    expect(session.stravaAthleteId).toBe("12345678");
    expect(session.stravaAthleteName).toBe("Sam Lee");
    expect(sessionCredentials(session)).toMatchObject(stravaCredentials);

    const providers = providersFromSession(session);
    expect(providers).toMatchObject({ intervals: false, garmin: false, strava: true });
    expect(sessionHomePath(providers)).toBe("/automation");
  });

  it("rejects incomplete Strava fields and demo sessions with Strava", async () => {
    await expect(
      createSessionToken({
        stravaAccessToken: "strava-access-token-1234567890",
        stravaRefreshToken: "strava-refresh-token-1234567890",
        stravaExpiresAt: 1_900_000_000,
        stravaAthleteId: "12345678",
      }),
    ).rejects.toThrow();

    await expect(
      createSessionToken({ demo: true, ...stravaCredentials }),
    ).rejects.toThrow();

    await expect(
      createSessionToken({ stravaAthleteName: "Only a name" }),
    ).rejects.toThrow();
  });

  it("keeps Strava fields when an intervals.icu session is reissued", async () => {
    const token = await createSessionToken(
      {
        apiKey: "test-api-key-123456",
        athleteId: "i12345",
        ...stravaCredentials,
      },
      1_800_000_000_000,
    );
    const session = await readSessionToken(token, 1_800_000_001_000);
    expect(session).not.toBeNull();
    if (!session) return;
    expect(providersFromSession(session)).toMatchObject({
      intervals: true,
      strava: true,
    });
    expect(sessionCredentials(session)).toMatchObject(stravaCredentials);
  });
});

describe("Strava automation matching and merging", () => {
  it("converts a Strava activity into compact automation facts", () => {
    expect(stravaActivityToAutomationActivity(makeActivity())).toEqual({
      id: "9001",
      name: "Lunch Run",
      type: "Run",
      date: "2026-12-18",
      startedAt: "2026-12-18T07:30:00",
      distanceMeters: 6000,
      movingTimeSeconds: 1800,
      averageSpeedMps: 3.33,
      averageHeartRate: 148,
      trainingLoad: 44,
    });
  });

  it("matches rules by sport and writable actions", () => {
    const runOnly = activityRule();
    expect(ruleMatchesStravaActivity(runOnly, makeActivity())).toBe(true);
    expect(
      ruleMatchesStravaActivity(runOnly, makeActivity({ sportType: "Ride", type: "Ride" })),
    ).toBe(false);
    expect(
      ruleMatchesStravaActivity({ ...runOnly, enabled: false }, makeActivity()),
    ).toBe(false);
    expect(
      ruleMatchesStravaActivity(
        activityRule({ trigger: { type: "repeat", frequency: "weekly", weekday: 1, dayOfMonth: 1, time: "07:00" } }),
        makeActivity(),
      ),
    ).toBe(false);

    const allSports = activityRule({ sports: [] });
    expect(
      ruleMatchesStravaActivity(allSports, makeActivity({ sportType: "Ride" })),
    ).toBe(true);

    const shoeOnly = activityRule({
      actions: { ...ALL_OFF, autoShoe: true, shoeId: "g1234567", shoeName: "Pegasus" },
    });
    expect(ruleHasWritableActions(shoeOnly.actions)).toBe(true);
    expect(ruleHasWritableActions(ALL_OFF)).toBe(false);
    expect(
      ruleHasWritableActions({ ...shoeOnly.actions, shoeId: "bad gear" }),
    ).toBe(false);
  });

  it("merges outputs from several matching rules", () => {
    const gearRule = activityRule({
      name: "Shoes",
      actions: { ...ALL_OFF, autoShoe: true, shoeId: "g1234567", shoeName: "Pegasus 41" },
    });
    const nameRule = activityRule({
      name: "Name and describe",
      actions: {
        ...ALL_OFF,
        autoName: true,
        autoDescription: true,
        addTag: true,
        tag: "easy",
      },
    });
    const tagRule = activityRule({
      name: "Second tag",
      actions: { ...ALL_OFF, addTag: true, tag: "morning" },
    });
    const failedRule = activityRule({ name: "Broken rule" });
    const result: AutomationResult = {
      name: "  Sunrise 6K  ",
      description: "  Easy aerobic run.  ",
      tag: "#easy",
      recap: "",
      demo: false,
    };

    const merged = mergeActivityRuleOutputs([
      { rule: gearRule, result: null },
      { rule: nameRule, result },
      {
        rule: tagRule,
        result: { name: "", description: "", tag: "", recap: "", demo: false },
      },
      { rule: failedRule, result: null, error: "AI call limit reached" },
    ]);

    expect(merged.patch).toEqual({
      name: "Sunrise 6K",
      description: "Easy aerobic run.",
      tags: ["easy", "morning"],
      gearId: "g1234567",
      gearName: "Pegasus 41",
    });
    expect(merged.ruleNames).toEqual([
      "Shoes",
      "Name and describe",
      "Second tag",
      "Broken rule",
    ]);
    expect(merged.messages).toEqual(["Broken rule: AI call limit reached"]);

    const noGear = mergeActivityRuleOutputs([
      { rule: nameRule, result },
      { rule: gearRule, result: null },
    ]);
    expect(noGear.patch.gearId).toBe("g1234567");
  });

  it("adds one hashtag without touching existing text", () => {
    expect(normalizeHashtag("  #Easy Run! ")).toBe("#EasyRun");
    expect(normalizeHashtag("###")).toBeNull();
    expect(appendHashtags("", ["easy"])).toBe("#easy");
    expect(appendHashtags("Good run.", ["easy"])).toBe("Good run.\n\n#easy");
    expect(appendHashtags("Good run. #easy", ["easy"])).toBe("Good run. #easy");
    expect(appendHashtags("Good run. #EASY", ["easy"])).toBe("Good run. #EASY");
    expect(appendHashtags("Good run. #easybird", ["easy"])).toBe(
      "Good run. #easybird\n\n#easy",
    );
    expect(appendHashtags("Good run.", ["", "###"])).toBe("Good run.");
  });

  it("composes the smallest Strava update with the zone2.fyi credit", () => {
    expect(
      composeStravaUpdate({
        name: "  Morning Run  ",
        description: "Easy run.",
        tags: ["easy"],
        gearId: "g1234567",
      }),
    ).toEqual({
      name: "Morning Run",
      description: "Easy run.\n\n#easy\n\nedited by zone2.fyi",
      gearId: "g1234567",
    });

    expect(
      composeStravaUpdate({
        tags: ["#commute", "commute"],
        existingDescription: "Old note",
      }),
    ).toEqual({
      description: "Old note\n\n#commute\n\nedited by zone2.fyi",
    });

    // The tag is already there, but the credit line is still added.
    expect(
      composeStravaUpdate({
        tags: ["commute"],
        existingDescription: "Old note #commute",
      }),
    ).toEqual({
      description: "Old note #commute\n\nedited by zone2.fyi",
    });

    // Nothing changes when the tag and the credit are already there.
    expect(
      composeStravaUpdate({
        tags: ["commute"],
        existingDescription: "Old note #commute\n\nedited by zone2.fyi",
      }),
    ).toEqual({});

    expect(
      composeStravaUpdate({ tags: ["commute"], existingDescription: "" }),
    ).toEqual({ description: "#commute\n\nedited by zone2.fyi" });

    expect(
      composeStravaUpdate({ tags: [], existingDescription: "Old note" }),
    ).toEqual({});

    expect(
      composeStravaUpdate({
        name: "Evening Run",
        tags: [],
        existingDescription: "Old note",
      }),
    ).toEqual({
      name: "Evening Run",
      description: "Old note\n\nedited by zone2.fyi",
    });

    expect(
      composeStravaUpdate({
        name: "Evening Run",
        tags: [],
        existingDescription: "Old note\n\nedited by zone2.fyi",
      }),
    ).toEqual({ name: "Evening Run" });

    expect(composeStravaUpdate({ gearId: "bad gear!", tags: [] })).toEqual({});

    expect(
      composeStravaUpdate({ name: `  ${"a".repeat(90)}  `, tags: [] }).name,
    ).toHaveLength(80);
  });

  it("keeps one zone2.fyi credit inside Strava's description limit", () => {
    const long = composeStravaUpdate({
      description: "a".repeat(1200),
      tags: ["easy"],
    });
    expect(long.description?.endsWith("\n\nedited by zone2.fyi")).toBe(true);
    expect(long.description?.length).toBeLessThanOrEqual(1000);
    expect(long.description?.split("edited by zone2.fyi")).toHaveLength(2);

    const existing = "Easy run.\n\nedited by zone2.fyi";
    expect(
      composeStravaUpdate({
        tags: ["easy"],
        existingDescription: existing,
      }),
    ).toEqual({
      description: "Easy run.\n\n#easy\n\nedited by zone2.fyi",
    });
  });

  it("computes the scan window without reaching before the baseline", () => {
    const day = 86_400;
    const now = 1_800_000_000;
    const floor = now - STRAVA_MAX_LOOKBACK_SECONDS;

    expect(
      computeStravaSince({
        lastCheckedAt: null,
        activatedAt: now - 3_600,
        connectedAt: now - 7_200,
        nowSeconds: now,
      }),
    ).toBe(now - 3_600);

    expect(
      computeStravaSince({
        lastCheckedAt: null,
        activatedAt: null,
        connectedAt: now - 3_600,
        nowSeconds: now,
      }),
    ).toBe(now - 3_600);

    expect(
      computeStravaSince({
        lastCheckedAt: null,
        activatedAt: null,
        connectedAt: now - 30 * day,
        nowSeconds: now,
      }),
    ).toBe(now);

    expect(
      computeStravaSince({
        lastCheckedAt: now - 3_600,
        activatedAt: now - day,
        connectedAt: now - 2 * day,
        nowSeconds: now,
      }),
    ).toBe(now - day);

    expect(
      computeStravaSince({
        lastCheckedAt: now - 3_600,
        activatedAt: now - 10 * day,
        connectedAt: now - 12 * day,
        nowSeconds: now,
      }),
    ).toBe(now - 3_600 - day);

    expect(
      computeStravaSince({
        lastCheckedAt: now - 20 * day,
        activatedAt: now - 25 * day,
        connectedAt: now - 25 * day,
        nowSeconds: now,
      }),
    ).toBe(floor);

    expect(
      computeStravaSince({
        lastCheckedAt: now + 500,
        activatedAt: now,
        connectedAt: now,
        nowSeconds: now,
      }),
    ).toBe(now);
  });

  it("keeps a rule from acting on activities older than its activation time", () => {
    const since = 1_000;
    const now = 2_000;
    expect(ruleActivitySince("rule-1", since, now, { "rule-1": 1_500 })).toBe(
      1_500,
    );
    expect(ruleActivitySince("rule-1", since, now, { "rule-1": 500 })).toBe(
      since,
    );
    expect(ruleActivitySince("rule-1", since, now, { "rule-1": 5_000 })).toBe(
      now,
    );
    expect(ruleActivitySince("rule-2", since, now, { "rule-1": 1_500 })).toBe(
      since,
    );
    expect(ruleActivitySince("rule-1", since, now)).toBe(since);
    expect(ruleActivitySince(undefined, since, now, { "rule-1": 1_500 })).toBe(
      since,
    );
  });

  it("finds the latest weekly and monthly recap slot in local time", () => {
    const weekly: RepeatTrigger = {
      type: "repeat",
      frequency: "weekly",
      weekday: 1,
      dayOfMonth: 1,
      time: "07:00",
    };
    // Dec 16, 2026 is a Wednesday; Dec 14 is the Monday before it.
    expect(
      latestRepeatTime(weekly, new Date(2026, 11, 16, 10, 0, 0).getTime()),
    ).toBe(new Date(2026, 11, 14, 7, 0, 0).getTime());
    expect(
      latestRepeatTime(weekly, new Date(2026, 11, 14, 6, 30, 0).getTime()),
    ).toBe(new Date(2026, 11, 7, 7, 0, 0).getTime());

    const monthly: RepeatTrigger = {
      type: "repeat",
      frequency: "monthly",
      weekday: 1,
      dayOfMonth: 20,
      time: "07:00",
    };
    expect(
      latestRepeatTime(monthly, new Date(2026, 11, 20, 8, 0, 0).getTime()),
    ).toBe(new Date(2026, 11, 20, 7, 0, 0).getTime());
    expect(
      latestRepeatTime(monthly, new Date(2026, 11, 20, 6, 0, 0).getTime()),
    ).toBe(new Date(2026, 10, 20, 7, 0, 0).getTime());
    expect(
      latestRepeatTime(monthly, new Date(2026, 2, 15, 12, 0, 0).getTime()),
    ).toBe(new Date(2026, 1, 20, 7, 0, 0).getTime());

    const dueAt = new Date(2026, 11, 14, 7, 0, 0).getTime();
    expect(recapPeriodFor(weekly, dueAt)).toEqual({
      startMs: dueAt - 7 * 86_400_000,
      endMs: dueAt,
      days: 7,
    });
    expect(recapPeriodFor(monthly, dueAt)).toEqual({
      startMs: dueAt - 30 * 86_400_000,
      endMs: dueAt,
      days: 30,
    });
  });

  it("validates the automation run request body", () => {
    const rule = activityRule();
    const valid = {
      rules: [rule],
      since: 1_800_000_000,
      skipActivityIds: ["9001"],
      units: "metric",
    };
    expect(stravaAutomationRunRequestSchema.safeParse(valid).success).toBe(true);
    expect(
      stravaAutomationRunRequestSchema.safeParse({
        ...valid,
        ruleSince: { "rule-1": 1_799_999_000 },
      }).success,
    ).toBe(true);
    expect(
      stravaAutomationRunRequestSchema.safeParse({
        ...valid,
        ruleSince: { "rule-1": -5 },
      }).success,
    ).toBe(false);
    expect(
      stravaAutomationRunRequestSchema.safeParse({ ...valid, units: "miles" })
        .success,
    ).toBe(false);
    expect(
      stravaAutomationRunRequestSchema.safeParse({ ...valid, since: -1 }).success,
    ).toBe(false);
    expect(
      stravaAutomationRunRequestSchema.safeParse({ ...valid, extra: true })
        .success,
    ).toBe(false);
    expect(
      stravaAutomationRunRequestSchema.safeParse({
        ...valid,
        skipActivityIds: ["not-a-number"],
      }).success,
    ).toBe(false);
    expect(
      stravaAutomationRunRequestSchema.safeParse({
        ...valid,
        rules: [{ ...rule, actions: ALL_OFF }],
      }).success,
    ).toBe(false);
  });
});
