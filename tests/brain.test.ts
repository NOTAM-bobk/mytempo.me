import { describe, expect, it } from "vitest";
import {
  describePreferencePatch,
  describeToolCall,
} from "@/lib/ai/chat-events";
import {
  executeConfirmedAppAction,
  parsePreferencesPatch,
  prepareAppWriteAction,
} from "@/lib/ai/app-tools";
import { buildDemoChatReply } from "@/lib/demo/ai";
import {
  BRAIN_FACT_PREFIX,
  BRAIN_STORAGE_KEY,
  DEFAULT_BRAIN_STATE,
  addBrainEntry,
  buildBrainLinks,
  buildBrainNodes,
  clampBrainCoordinate,
  collectBrainFacts,
  createBrainEntry,
  defaultBrainPosition,
  parseBrainState,
  removeBrainEntry,
  setBrainPosition,
  updateBrainEntry,
  type BrainState,
} from "@/lib/brain";
import type { ActivitySummary } from "@/lib/intervals/types";

function activity(overrides: Partial<ActivitySummary>): ActivitySummary {
  return {
    id: "a1",
    name: "Morning run",
    startDateLocal: "2026-12-01T07:00:00",
    startDate: null,
    type: "Run",
    distanceMeters: 10_000,
    movingTimeSeconds: 3000,
    elevationGainMeters: 80,
    averageSpeedMps: null,
    averageHeartRate: null,
    averageWatts: null,
    trainingLoad: 50,
    limited: false,
    ...overrides,
  };
}

function note(
  id: string,
  overrides: Partial<{
    title: string;
    detail: string;
    category: "profile" | "training" | "health" | "goals" | "preferences" | "other";
    source: "activity" | "ai" | "you";
  }> = {},
) {
  return createBrainEntry(
    {
      title: overrides.title ?? `Note ${id}`,
      detail: overrides.detail ?? "Something to remember.",
      category: overrides.category ?? "profile",
      source: overrides.source ?? "you",
    },
    { id, now: "2026-12-21T10:00:00.000Z" },
  );
}

describe("athlete brain state", () => {
  it("returns an empty brain for missing or bad data", () => {
    expect(parseBrainState(null)).toEqual(DEFAULT_BRAIN_STATE);
    expect(parseBrainState("")).toEqual(DEFAULT_BRAIN_STATE);
    expect(parseBrainState("{not json")).toEqual(DEFAULT_BRAIN_STATE);
    expect(
      parseBrainState(JSON.stringify({ entries: [{ id: "x" }] })),
    ).toEqual(DEFAULT_BRAIN_STATE);
    expect(BRAIN_STORAGE_KEY).toBe("splitline:athlete-brain:v1");
  });

  it("round-trips saved notes, hidden facts, and positions", () => {
    let state: BrainState = { ...DEFAULT_BRAIN_STATE };
    const entry = note("note:one", {
      title: "Left knee niggle",
      detail: "Feels tight after long downhills.",
      category: "health",
      source: "ai",
    });
    state = addBrainEntry(state, entry);
    state = setBrainPosition(state, entry.id, { x: 5, y: -0.5, z: 0.25 });
    state = removeBrainEntry(state, `${BRAIN_FACT_PREFIX}volume`);
    const parsed = parseBrainState(JSON.stringify(state));
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]).toMatchObject({
      id: "note:one",
      title: "Left knee niggle",
      category: "health",
      source: "ai",
    });
    expect(parsed.positions[entry.id]).toEqual({
      x: 1.35,
      y: -0.5,
      z: 0.25,
    });
    expect(parsed.hiddenFactIds).toEqual([`${BRAIN_FACT_PREFIX}volume`]);
  });

  it("adds, updates, and removes notes without mutating the old state", () => {
    const base: BrainState = { ...DEFAULT_BRAIN_STATE };
    const entry = note("note:a", { title: "Old", detail: "Old detail" });
    const added = addBrainEntry(base, entry);
    expect(base.entries).toHaveLength(0);
    expect(added.entries).toHaveLength(1);

    const updated = updateBrainEntry(
      added,
      "note:a",
      { title: "New title", detail: "New detail", category: "goals" },
      "2026-12-21T11:00:00.000Z",
    );
    expect(updated.entries[0]).toMatchObject({
      title: "New title",
      detail: "New detail",
      category: "goals",
      updatedAt: "2026-12-21T11:00:00.000Z",
    });
    expect(added.entries[0]?.title).toBe("Old");

    const removed = removeBrainEntry(updated, "note:a");
    expect(removed.entries).toEqual([]);
    expect(added.entries).toHaveLength(1);
  });

  it("clamps coordinates and hides removed activity facts", () => {
    expect(clampBrainCoordinate(99)).toBe(1.35);
    expect(clampBrainCoordinate(-99)).toBe(-1.35);
    expect(clampBrainCoordinate(Number.NaN)).toBe(0);

    const facts = collectBrainFacts({
      activities: [
        activity({ id: "a1" }),
        activity({
          id: "a2",
          name: "Long ride",
          type: "Ride",
          startDateLocal: "2026-12-10T08:00:00",
          distanceMeters: 40_000,
          movingTimeSeconds: 4800,
        }),
      ],
      today: "2026-12-21",
      unitSystem: "metric",
    });
    expect(facts.map((fact) => fact.id)).toContain(`${BRAIN_FACT_PREFIX}volume`);
    expect(facts.every((fact) => fact.source === "activity")).toBe(true);

    const hidden = removeBrainEntry(
      { ...DEFAULT_BRAIN_STATE, hiddenFactIds: [] },
      `${BRAIN_FACT_PREFIX}volume`,
    );
    const nodes = buildBrainNodes(hidden, facts);
    expect(nodes.some((node) => node.id === `${BRAIN_FACT_PREFIX}volume`)).toBe(
      false,
    );
    expect(nodes.some((node) => node.id === `${BRAIN_FACT_PREFIX}time`)).toBe(
      true,
    );
    expect(nodes.find((node) => node.isFact)?.source).toBe("activity");
  });

  it("places notes at stable positions inside the brain", () => {
    const first = defaultBrainPosition("note:stable");
    const second = defaultBrainPosition("note:stable");
    expect(first).toEqual(second);
    expect(Math.abs(first.x)).toBeLessThanOrEqual(1.35);
    expect(Math.abs(first.y)).toBeLessThanOrEqual(1.35);
    expect(Math.abs(first.z)).toBeLessThanOrEqual(1.35);
    expect(defaultBrainPosition("note:other")).not.toEqual(first);
  });
});

describe("collected athlete facts", () => {
  it("returns no facts without usable activities", () => {
    expect(
      collectBrainFacts({
        activities: [],
        today: "2026-12-21",
        unitSystem: "metric",
      }),
    ).toEqual([]);
    expect(
      collectBrainFacts({
        activities: [activity({ limited: true })],
        today: "2026-12-21",
        unitSystem: "metric",
      }),
    ).toEqual([]);
  });

  it("summarises volume, favourite sport, and the latest session", () => {
    const facts = collectBrainFacts({
      activities: [
        activity({ id: "a1" }),
        activity({
          id: "a2",
          name: "Sunday long run",
          startDateLocal: "2026-12-20T08:00:00",
          distanceMeters: 21_000,
          movingTimeSeconds: 6600,
        }),
        activity({
          id: "a3",
          name: "Evening swim",
          type: "Swim",
          startDateLocal: "2026-12-18T18:00:00",
          distanceMeters: 1_500,
          movingTimeSeconds: 1800,
        }),
      ],
      today: "2026-12-21",
      unitSystem: "metric",
    });
    const byId = Object.fromEntries(
      facts.map((fact) => [fact.id.slice(BRAIN_FACT_PREFIX.length), fact]),
    );
    expect(byId.volume?.detail).toContain("32.5 km");
    expect(byId.volume?.detail).toContain("3 activities");
    expect(byId["favourite-sport"]?.detail).toContain("Run: 2 of 3");
    expect(byId["longest-distance"]?.detail).toContain("Sunday long run");
    expect(byId.latest?.detail).toContain("Sunday long run");
    expect(byId.since?.category).toBe("profile");
  });
});

describe("brain connections", () => {
  it("links notes so every note is connected to the network", () => {
    const entries = ["a", "b", "c", "d", "e"].map((id) => note(`note:${id}`));
    const nodes = buildBrainNodes(
      { ...DEFAULT_BRAIN_STATE, entries },
      [],
    );
    const links = buildBrainLinks(nodes);
    expect(links.length).toBeGreaterThanOrEqual(nodes.length - 1);
    const keys = links.map((link) => [link.a, link.b].sort().join("|"));
    expect(new Set(keys).size).toBe(links.length);
    const seen = new Set<string>([nodes[0]!.id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const link of links) {
        if (seen.has(link.a) && !seen.has(link.b)) {
          seen.add(link.b);
          grew = true;
        } else if (seen.has(link.b) && !seen.has(link.a)) {
          seen.add(link.a);
          grew = true;
        }
      }
    }
    expect(seen.size).toBe(nodes.length);
    expect(buildBrainLinks([])).toEqual([]);
    expect(buildBrainLinks([nodes[0]!])).toEqual([]);
  });
});

describe("athlete brain AI tools", () => {
  it("validates brain notes before confirmation", () => {
    const prepared = prepareAppWriteAction("mytempo_save_brain_entry", {
      title: "  Marathon goal ",
      detail: " Sub-3:30 at the May marathon. ",
      category: "goals",
    });
    expect(prepared).toEqual({
      ok: true,
      tool: "mytempo_save_brain_entry",
      label: "Save to Athlete Brain: Marathon goal",
      arguments: {
        title: "Marathon goal",
        detail: "Sub-3:30 at the May marathon.",
        category: "goals",
      },
    });
    const defaulted = prepareAppWriteAction("mytempo_save_brain_entry", {
      title: "Likes morning runs",
      detail: "Prefers to run before work.",
    });
    expect(defaulted.ok).toBe(true);
    if (defaulted.ok) {
      expect(defaulted.arguments.category).toBe("other");
    }
    expect(
      prepareAppWriteAction("mytempo_save_brain_entry", {
        title: "",
        detail: "x",
      }).ok,
    ).toBe(false);
    expect(
      prepareAppWriteAction("mytempo_save_brain_entry", {
        title: "x",
        detail: "y",
        extra: true,
      }).ok,
    ).toBe(false);
    expect(
      describeToolCall("mytempo_save_brain_entry", { title: "Shoe size" }),
    ).toBe("Save to Athlete Brain: Shoe size");
  });

  it("returns the brain note for the browser to save on confirmation", async () => {
    const result = await executeConfirmedAppAction(
      { sid: "test-session" },
      {
        tool: "mytempo_save_brain_entry",
        arguments: {
          title: "Left knee niggle",
          detail: "Keep long runs flat for now.",
          category: "health",
        },
      },
    );
    expect(result).toEqual({
      tool: "mytempo_save_brain_entry",
      label: "Save to Athlete Brain: Left knee niggle",
      ok: true,
      detail: "Saved to your Athlete Brain.",
      brain: {
        title: "Left knee niggle",
        detail: "Keep long runs flat for now.",
        category: "health",
      },
    });
    const invalid = await executeConfirmedAppAction(
      { sid: "test-session" },
      { tool: "mytempo_save_brain_entry", arguments: { title: "x" } },
    );
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.brain).toBeUndefined();
  });

  it("supports background colour changes in preference tools", () => {
    expect(parsePreferencesPatch({ background: "sand" })).toEqual({
      ok: true,
      patch: { background: "sand" },
    });
    expect(parsePreferencesPatch({ background: "neon" }).ok).toBe(false);
    expect(describePreferencePatch({ background: "lavender" })).toBe(
      "background color set to lavender",
    );
    expect(
      describePreferencePatch({ hiddenNavItems: ["brain", "messages"] }),
    ).toBe("hide in sidebar: Athlete Brain, Messages");
  });

  it("plans a pending brain note and reads brain notes in demo chat", () => {
    const remember = buildDemoChatReply(
      [{ role: "user", content: "Remember that I have a marathon in May" }],
      { today: "2026-12-21" },
    );
    expect(remember.actions).toEqual([]);
    expect(remember.pending).toHaveLength(1);
    expect(remember.pending[0]).toMatchObject({
      tool: "mytempo_save_brain_entry",
      label: "Save to Athlete Brain: I have a marathon in May",
      arguments: {
        title: "I have a marathon in May",
        detail: "I have a marathon in May",
        category: "goals",
      },
    });

    const listing = buildDemoChatReply(
      [{ role: "user", content: "What is in my Athlete Brain?" }],
      {
        today: "2026-12-21",
        brain: [
          {
            id: "note:1",
            title: "Marathon goal",
            detail: "Sub-3:30 in May",
            category: "goals",
            source: "you",
          },
        ],
      },
    );
    expect(listing.pending).toEqual([]);
    expect(listing.reply).toContain("Marathon goal");
    expect(listing.reply).toContain("Sub-3:30 in May");

    const empty = buildDemoChatReply(
      [{ role: "user", content: "What is in my brain?" }],
      { today: "2026-12-21" },
    );
    expect(empty.reply).toContain("no notes yet");

    const background = buildDemoChatReply(
      [{ role: "user", content: "Change the background to sage" }],
      { today: "2026-12-21" },
    );
    expect(background.pending[0]).toMatchObject({
      tool: "mytempo_update_preferences",
      arguments: { background: "sage" },
    });
  });
});
