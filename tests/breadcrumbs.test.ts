import { describe, expect, it } from "vitest";
import { getBreadcrumbs, getPageTitle } from "@/lib/breadcrumbs";

describe("getBreadcrumbs", () => {
  it("maps each app tab to its top bar name", () => {
    expect(getPageTitle("/calendar")).toBe("Calendar");
    expect(getPageTitle("/activities")).toBe("Activities");
    expect(getPageTitle("/fitness")).toBe("Fitness & wellness");
    expect(getPageTitle("/wellness")).toBe("Fitness & wellness");
    expect(getPageTitle("/tools")).toBe("Tools");
    expect(getPageTitle("/progress")).toBe("Progress");
    expect(getPageTitle("/insights")).toBe("Recovery");
    expect(getPageTitle("/ai")).toBe("AI");
    expect(getPageTitle("/automation")).toBe("Automation");
    expect(getPageTitle("/planning")).toBe("Planning");
    expect(getPageTitle("/settings")).toBe("Settings");
  });

  it("ignores trailing slashes and query strings", () => {
    expect(getPageTitle("/calendar/")).toBe("Calendar");
    expect(getPageTitle("/fitness?range=3m")).toBe("Fitness & wellness");
  });

  it("adds a trailing crumb on activity detail pages", () => {
    expect(getBreadcrumbs("/activities/a1")).toEqual([
      { href: "/activities", label: "Activities" },
      { href: null, label: "Activity" },
    ]);
  });

  it("returns no crumbs for the landing page", () => {
    expect(getBreadcrumbs("/")).toEqual([]);
    expect(getPageTitle("/")).toBe("");
  });
});
