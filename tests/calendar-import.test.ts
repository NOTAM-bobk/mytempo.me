import { describe, expect, it } from "vitest";
import { getEventCoveredDays } from "@/lib/calendar";
import {
  buildImportedCalendar,
  CalendarImportError,
  parseIcsCalendar,
  parseStoredImportedCalendar,
  toImportedCalendarEvent,
} from "@/lib/calendar-import";
import { isManageableEvent } from "@/lib/planning";

const ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "BEGIN:VEVENT",
  "UID:race-1@example.com",
  "DTSTART;VALUE=DATE:20270410",
  "DTEND;VALUE=DATE:20270412",
  "SUMMARY:Spring camp\\, day one",
  "LOCATION:Base camp",
  "DESCRIPTION:Pack warm clothes\\nBring headlamp",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:call-1@example.com",
  "DTSTART:20270415T163000",
  "DTEND:20270415T173000",
  "SUMMARY:Coach",
  "  call",
  "BEGIN:VALARM",
  "ACTION:DISPLAY",
  "DESCRIPTION:Reminder",
  "TRIGGER:-PT15M",
  "END:VALARM",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:weekly-run@example.com",
  "DTSTART:20270405T070000",
  "DTEND:20270405T074500",
  "RRULE:FREQ=WEEKLY;COUNT=3",
  "SUMMARY:Long run",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:cancelled@example.com",
  "DTSTART:20270405T090000",
  "STATUS:CANCELLED",
  "SUMMARY:Cancelled",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("calendar import", () => {
  it("parses all-day, timed, folded, and repeating entries", () => {
    const events = parseIcsCalendar(ICS);
    expect(events.map((event) => event.startDateLocal)).toEqual([
      "2027-04-05T07:00:00",
      "2027-04-10",
      "2027-04-12T07:00:00",
      "2027-04-15T16:30:00",
      "2027-04-19T07:00:00",
    ]);
    const race = events.find((event) => event.name === "Spring camp, day one");
    expect(race).toMatchObject({
      startDateLocal: "2027-04-10",
      endDateLocal: "2027-04-12",
      description: "Base camp\nPack warm clothes\nBring headlamp",
    });
    const call = events.find((event) => event.name === "Coach call");
    expect(call).toMatchObject({
      startDateLocal: "2027-04-15T16:30:00",
      endDateLocal: null,
    });
    expect(events.some((event) => event.name === "Cancelled")).toBe(false);
    expect(events.some((event) => event.name === "Reminder")).toBe(false);
    expect(new Set(events.map((event) => event.id)).size).toBe(events.length);
  });

  it("stops a repeating event after UNTIL", () => {
    const events = parseIcsCalendar(
      [
        "BEGIN:VCALENDAR",
        "BEGIN:VEVENT",
        "UID:daily@example.com",
        "DTSTART;VALUE=DATE:20270501",
        "RRULE:FREQ=DAILY;UNTIL=20270503",
        "SUMMARY:Stretch",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\n"),
    );
    expect(events.map((event) => event.startDateLocal)).toEqual([
      "2027-05-01",
      "2027-05-02",
      "2027-05-03",
    ]);
  });

  it("rejects files that are not calendars or have no events", () => {
    expect(() => parseIcsCalendar("hello world")).toThrow(CalendarImportError);
    expect(() =>
      parseIcsCalendar("BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR"),
    ).toThrow(/does not contain any calendar events/);
    expect(() =>
      buildImportedCalendar("notes.txt", "not a calendar"),
    ).toThrow(CalendarImportError);
  });

  it("builds and stores an imported calendar", () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const calendar = buildImportedCalendar("spring.ics", ICS, now);
    expect(calendar).toMatchObject({
      fileName: "spring.ics",
      importedAt: "2026-12-20T12:00:00.000Z",
    });
    expect(calendar.events).toHaveLength(5);
    expect(parseStoredImportedCalendar(JSON.stringify(calendar))).toEqual(
      calendar,
    );
    expect(parseStoredImportedCalendar("{not json")).toBeNull();
    expect(
      parseStoredImportedCalendar(
        JSON.stringify({ fileName: "x.ics", importedAt: "now", events: [] }),
      ),
    ).toBeNull();
  });

  it("shows imported entries as read-only calendar events", () => {
    const events = parseIcsCalendar(ICS);
    const race = events.find((event) => event.name === "Spring camp, day one")!;
    const summary = toImportedCalendarEvent(race);
    expect(summary).toMatchObject({
      id: `imported:${race.id}`,
      category: "IMPORTED",
      name: "Spring camp, day one",
    });
    expect(isManageableEvent(summary)).toBe(false);
    expect(getEventCoveredDays(summary)).toEqual([
      "2027-04-10",
      "2027-04-11",
    ]);
  });
});
