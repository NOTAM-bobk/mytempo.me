import { describe, expect, it } from "vitest";
import {
  googleDesiredDigest,
  googleOwnerKey,
  siteEventToGoogleBody,
  withGoogleEventDigest,
} from "@/lib/google/calendar";
import {
  recordGoogleSyncFailure,
  syncPlannedTrainingToGoogle,
  type GoogleSyncStore,
} from "@/lib/google/sync";
import {
  emptyGoogleSyncState,
  parseGoogleSyncState,
  type GoogleSyncState,
} from "@/lib/google/sync-state";
import type { CalendarEventSummary } from "@/lib/intervals/types";

const ACCOUNT = "account-a";
const RANGE = { from: "2026-12-20", to: "2027-01-10" };
const NOW = 1_800_000_000_000;

function plannedEvent(
  overrides: Partial<CalendarEventSummary> = {},
): CalendarEventSummary {
  return {
    id: "plan-1",
    startDateLocal: "2026-12-24",
    endDateLocal: null,
    category: "WORKOUT",
    type: "Run",
    name: "Easy zone 2",
    description: "Keep it relaxed.",
    plannedTimeSeconds: 3_600,
    plannedDistanceMeters: 10_000,
    plannedLoad: 45,
    canEdit: true,
    ...overrides,
  };
}

function memoryStore(initial: GoogleSyncState | null = null) {
  let state = initial;
  const store: GoogleSyncStore = {
    loadState: async () => state,
    saveState: async (_accountId, next) => {
      state = next;
    },
  };
  return { store, get: () => state };
}

type RequestRecord = {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
};

function googleFetch(initialItems: Record<string, unknown>[] = []) {
  const items = new Map<string, Record<string, unknown>>();
  for (const item of initialItems) {
    if (typeof item.id === "string") items.set(item.id, { ...item });
  }
  const requests: RequestRecord[] = [];
  let created = 0;
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : null;
    requests.push({ method, url, body });
    if (method === "GET" && url.includes("/calendar/v3/calendars/primary/events")) {
      return new Response(JSON.stringify({ items: Array.from(items.values()) }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (method === "POST") {
      const id = `g-new-${++created}`;
      items.set(id, { id, ...(body ?? {}) });
      return new Response(JSON.stringify({ id }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (method === "PATCH") {
      const match = /\/events\/([^?]+)/.exec(url);
      const id = decodeURIComponent(match?.[1] ?? "");
      items.set(id, { id, ...(body ?? {}) });
      return new Response(JSON.stringify({ id }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (method === "DELETE") {
      const match = /\/events\/([^?]+)/.exec(url);
      items.delete(decodeURIComponent(match?.[1] ?? ""));
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected request: ${method} ${url}`);
  }) as typeof fetch;
  return { fetchImpl, requests, items };
}

async function storedCopy(
  event: CalendarEventSummary,
  id: string,
  timeZone = "Europe/Berlin",
) {
  const owner = await googleOwnerKey(ACCOUNT);
  const base = siteEventToGoogleBody(event, timeZone, owner);
  if (!base) throw new Error("Could not build test event.");
  const digest = await googleDesiredDigest(base);
  const body = withGoogleEventDigest(base, digest);
  return { id, ...body, digest };
}

describe("Google Calendar sync core", () => {
  it("adds new copies, then reports no changes on a second sync", async () => {
    const memory = memoryStore();
    const google = googleFetch();
    const base = {
      accountId: ACCOUNT,
      accessToken: "token",
      range: RANGE,
      timeZone: "Europe/Berlin",
      fetchImpl: google.fetchImpl,
      store: memory.store,
    };

    const first = await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent()],
      nowMs: NOW,
    });
    expect(first).toEqual({
      pushed: 1,
      updated: 0,
      removed: 0,
      kept: 0,
      skipped: 0,
      unchanged: 0,
    });
    expect(google.requests.filter((r) => r.method === "POST")).toHaveLength(1);

    const second = await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent()],
      nowMs: NOW + 100_000,
    });
    expect(second).toEqual({
      pushed: 0,
      updated: 0,
      removed: 0,
      kept: 0,
      skipped: 0,
      unchanged: 1,
    });
    expect(google.requests.filter((r) => r.method === "POST")).toHaveLength(1);
    expect(google.requests.filter((r) => r.method === "PATCH")).toHaveLength(0);

    const saved = memory.get();
    expect(saved?.lastSyncedAt).toBe(new Date(NOW + 100_000).toISOString());
    expect(saved?.lastResult).toEqual(second);
    expect(saved?.lastTrigger).toBe("browser");
    expect(Object.keys(saved?.pushed ?? {})).toHaveLength(1);
  });

  it("updates a copy when the plan changes and nothing was edited in Google", async () => {
    const memory = memoryStore();
    const google = googleFetch();
    const base = {
      accountId: ACCOUNT,
      accessToken: "token",
      range: RANGE,
      timeZone: "Europe/Berlin",
      fetchImpl: google.fetchImpl,
      store: memory.store,
      nowMs: NOW,
    };
    await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent()],
    });
    const result = await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent({ name: "Easy zone 2 longer" })],
    });
    expect(result).toMatchObject({ updated: 1, pushed: 0, kept: 0 });
    expect(google.requests.filter((r) => r.method === "PATCH")).toHaveLength(1);
    const body = google.requests.find((r) => r.method === "PATCH")?.body;
    expect(body?.summary).toBe("Easy zone 2 longer");
  });

  it("keeps a copy that was edited in Google Calendar", async () => {
    const memory = memoryStore();
    const google = googleFetch();
    const base = {
      accountId: ACCOUNT,
      accessToken: "token",
      range: RANGE,
      timeZone: "Europe/Berlin",
      fetchImpl: google.fetchImpl,
      store: memory.store,
      nowMs: NOW,
    };
    await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent()],
    });
    const original = google.items.get("g-new-1");
    expect(original).toBeTruthy();
    google.items.set("g-new-1", { ...original, summary: "My own title" });

    const second = await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent()],
      nowMs: NOW + 1_000,
    });
    expect(second).toMatchObject({ kept: 1, updated: 0, pushed: 0, unchanged: 0 });
    expect(google.requests.filter((r) => r.method === "PATCH")).toHaveLength(0);
    expect(google.items.get("g-new-1")?.summary).toBe("My own title");

    // Removing the plan must not delete the edited copy.
    const removed = await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [],
      nowMs: NOW + 2_000,
    });
    expect(removed).toMatchObject({ kept: 1, removed: 0 });
    expect(google.requests.filter((r) => r.method === "DELETE")).toHaveLength(0);
    expect(google.items.has("g-new-1")).toBe(true);
  });

  it("removes clean copies for plans that are gone", async () => {
    const event = plannedEvent();
    const copy = await storedCopy(event, "g-clean");
    const memory = memoryStore();
    const google = googleFetch([copy]);
    const result = await syncPlannedTrainingToGoogle({
      accountId: ACCOUNT,
      accessToken: "token",
      range: RANGE,
      timeZone: "Europe/Berlin",
      fetchImpl: google.fetchImpl,
      store: memory.store,
      nowMs: NOW,
      sourceEvents: [],
    });
    expect(result).toMatchObject({ removed: 1, kept: 0 });
    expect(google.items.has("g-clean")).toBe(false);
    expect(google.requests.filter((r) => r.method === "DELETE")).toHaveLength(1);
  });

  it("does not add back a copy removed in Google until the plan changes", async () => {
    const memory = memoryStore();
    const google = googleFetch();
    const base = {
      accountId: ACCOUNT,
      accessToken: "token",
      range: RANGE,
      timeZone: "Europe/Berlin",
      fetchImpl: google.fetchImpl,
      store: memory.store,
      nowMs: NOW,
    };
    await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent()],
    });
    expect(google.items.has("g-new-1")).toBe(true);

    // The person deletes the copy in Google Calendar.
    google.items.clear();

    const second = await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent()],
      nowMs: NOW + 1_000,
    });
    expect(second).toMatchObject({ skipped: 1, pushed: 0 });
    expect(google.requests.filter((r) => r.method === "POST")).toHaveLength(1);
    expect(google.items.size).toBe(0);
    expect(Object.keys(memory.get()?.dismissed ?? {})).toHaveLength(1);
    expect(Object.keys(memory.get()?.pushed ?? {})).toHaveLength(0);

    const third = await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent()],
      nowMs: NOW + 2_000,
    });
    expect(third).toMatchObject({ skipped: 1, pushed: 0 });
    expect(google.requests.filter((r) => r.method === "POST")).toHaveLength(1);

    // When the planned session changes, a fresh copy is added again.
    const changed = await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent({ name: "Easy zone 2 longer" })],
      nowMs: NOW + 3_000,
    });
    expect(changed).toMatchObject({ pushed: 1, skipped: 0 });
    expect(google.requests.filter((r) => r.method === "POST")).toHaveLength(2);
    expect(google.items.has("g-new-2")).toBe(true);
    expect(Object.keys(memory.get()?.dismissed ?? {})).toHaveLength(0);
  });

  it("adds a fresh copy when the plan changes and the copy was removed in Google", async () => {
    const memory = memoryStore();
    const google = googleFetch();
    const base = {
      accountId: ACCOUNT,
      accessToken: "token",
      range: RANGE,
      timeZone: "Europe/Berlin",
      fetchImpl: google.fetchImpl,
      store: memory.store,
    };
    await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent()],
      nowMs: NOW,
    });
    google.items.clear();

    const changed = await syncPlannedTrainingToGoogle({
      ...base,
      sourceEvents: [plannedEvent({ name: "Changed before next sync" })],
      nowMs: NOW + 1_000,
    });
    expect(changed).toMatchObject({ pushed: 1, skipped: 0, kept: 0 });
    expect(google.requests.filter((r) => r.method === "POST")).toHaveLength(2);
    expect(google.items.has("g-new-2")).toBe(true);
    expect(Object.keys(memory.get()?.dismissed ?? {})).toHaveLength(0);
  });

  it("adds a fresh copy when a plan moves to another month", async () => {
    const memory = memoryStore();
    const google = googleFetch();
    await syncPlannedTrainingToGoogle({
      accountId: ACCOUNT,
      accessToken: "token",
      range: RANGE,
      timeZone: "Europe/Berlin",
      fetchImpl: google.fetchImpl,
      store: memory.store,
      nowMs: NOW,
      sourceEvents: [plannedEvent()],
    });
    google.items.clear();

    const moved = await syncPlannedTrainingToGoogle({
      accountId: ACCOUNT,
      accessToken: "token",
      range: { from: "2027-02-01", to: "2027-02-28" },
      timeZone: "Europe/Berlin",
      fetchImpl: google.fetchImpl,
      store: memory.store,
      nowMs: NOW + 1_000,
      sourceEvents: [plannedEvent({ startDateLocal: "2027-02-10" })],
    });
    expect(moved).toMatchObject({ pushed: 1, skipped: 0, kept: 0 });
    expect(google.requests.filter((r) => r.method === "POST")).toHaveLength(2);
    expect(google.items.has("g-new-2")).toBe(true);
  });

  it("attaches a fingerprint to an older matching copy without an update", async () => {
    const event = plannedEvent();
    const owner = await googleOwnerKey(ACCOUNT);
    const base = siteEventToGoogleBody(event, "Europe/Berlin", owner);
    if (!base) throw new Error("Could not build test event.");
    const legacy = { id: "g-legacy", ...base };
    const memory = memoryStore();
    const google = googleFetch([legacy]);
    const params = {
      accountId: ACCOUNT,
      accessToken: "token",
      range: RANGE,
      timeZone: "Europe/Berlin",
      fetchImpl: google.fetchImpl,
      store: memory.store,
      nowMs: NOW,
      sourceEvents: [event],
    };

    const first = await syncPlannedTrainingToGoogle(params);
    expect(first).toMatchObject({ unchanged: 1, updated: 0, pushed: 0 });
    expect(google.requests.filter((r) => r.method === "PATCH")).toHaveLength(1);
    const digest = await googleDesiredDigest(base);
    const patchBody = google.requests.find((r) => r.method === "PATCH")?.body;
    expect(patchBody?.extendedProperties).toMatchObject({
      private: { zone2Digest: digest },
    });

    const second = await syncPlannedTrainingToGoogle({
      ...params,
      nowMs: NOW + 1_000,
    });
    expect(second).toMatchObject({ unchanged: 1 });
    expect(google.requests.filter((r) => r.method === "PATCH")).toHaveLength(1);
  });

  it("records failed attempts without clearing the last success", async () => {
    const memory = memoryStore();
    const success = withGoogleSyncStateForTest();
    await memory.store.saveState(ACCOUNT, success);
    await recordGoogleSyncFailure(ACCOUNT, "Google did not answer.", {
      at: NOW + 5_000,
      store: memory.store,
    });
    const saved = memory.get();
    expect(saved?.lastResult).toEqual(success.lastResult);
    expect(saved?.lastSyncedAt).toBe(success.lastSyncedAt);
    expect(saved?.lastError).toBe("Google did not answer.");
    expect(saved?.lastAttemptAt).toBe(new Date(NOW + 5_000).toISOString());
  });
});

function withGoogleSyncStateForTest(): GoogleSyncState {
  return parseGoogleSyncState({
    ...emptyGoogleSyncState(),
    lastSyncedAt: new Date(NOW).toISOString(),
    lastAttemptAt: new Date(NOW).toISOString(),
    lastTrigger: "browser",
    lastResult: {
      pushed: 1,
      updated: 0,
      removed: 0,
      kept: 0,
      skipped: 0,
      unchanged: 0,
    },
  });
}
