import { describe, expect, it } from "vitest";
import {
  getActivityIdFromPath,
  getBreadcrumbs,
  getPageTitle,
} from "@/lib/breadcrumbs";

describe("getBreadcrumbs", () => {
  it("maps each app tab to its top bar name", () => {
    expect(getPageTitle("/calendar")).toBe("Calendar");
    expect(getPageTitle("/activities")).toBe("Activities");
    expect(getPageTitle("/fitness")).toBe("Fitness & wellness");
    expect(getPageTitle("/wellness")).toBe("Fitness & wellness");
    expect(getPageTitle("/tools")).toBe("Tools");
    expect(getPageTitle("/progress")).toBe("Progress");
    expect(getPageTitle("/insights")).toBe("Fitness & wellness");
    expect(getPageTitle("/messages")).toBe("Messages");
    expect(getPageTitle("/ai")).toBe("AI Coach");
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

  it("uses the activity name for the trailing crumb when it is loaded", () => {
    expect(
      getBreadcrumbs("/activities/a1", { activityName: "Evening Run" }),
    ).toEqual([
      { href: "/activities", label: "Activities" },
      { href: null, label: "Evening Run" },
    ]);
    expect(
      getBreadcrumbs("/activities/a1", { activityName: "   " }),
    ).toEqual([
      { href: "/activities", label: "Activities" },
      { href: null, label: "Activity" },
    ]);
  });

  it("adds crumbs for the activity file library", () => {
    expect(getBreadcrumbs("/activities/files")).toEqual([
      { href: "/activities", label: "Activities" },
      { href: null, label: "Activity files" },
    ]);
    expect(getBreadcrumbs("/activities/files/abc-123")).toEqual([
      { href: "/activities", label: "Activities" },
      { href: "/activities/files", label: "Activity files" },
      { href: null, label: "Activity file" },
    ]);
    expect(getPageTitle("/activities/files")).toBe("Activity files");
    expect(getPageTitle("/activities/files/abc-123")).toBe("Activity file");
  });

  it("reads and decodes the activity id from detail paths", () => {
    expect(getActivityIdFromPath("/activities/demo-run-1")).toBe("demo-run-1");
    expect(getActivityIdFromPath("/activities/a%2Fb")).toBe("a/b");
    expect(getActivityIdFromPath("/activities")).toBeNull();
    expect(getActivityIdFromPath("/activities/files")).toBeNull();
    expect(getActivityIdFromPath("/activities/files/abc-123")).toBeNull();
    expect(getActivityIdFromPath("/calendar")).toBeNull();
  });

  it("names the coach home and coach calendar", () => {
    expect(getBreadcrumbs("/coach")).toEqual([
      { href: "/coach", label: "Today" },
    ]);
    expect(getBreadcrumbs("/coach/calendar")).toEqual([
      { href: "/coach/calendar", label: "Calendar" },
    ]);
  });

  it("returns no crumbs for the landing page", () => {
    expect(getBreadcrumbs("/")).toEqual([]);
    expect(getPageTitle("/")).toBe("");
  });
});
