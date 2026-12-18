import { describe, expect, it } from "vitest";
import { toPublicAthlete } from "@/lib/intervals/sanitize";

const RAW_ATHLETE = {
  id: " i12345 ",
  name: "Sawyer Schulz",
  firstname: "Sawyer",
  lastname: "Schulz",
  measurement_preference: "feet",
  weight: 72.5,
  weight_pref_lb: true,
  fahrenheit: true,
  timezone: "America/Chicago",
  // Sensitive fields that must never pass through the proxy.
  icu_api_key: "super-secret-api-key",
  email: "athlete@example.com",
  icu_friend_invite_token: "invite-token",
  strava_id: "999999",
  sportSettings: [{ icu_api_key: "nested-secret" }],
};

const ALLOWED_KEYS = [
  "fahrenheit",
  "firstName",
  "id",
  "lastName",
  "measurementPreference",
  "name",
  "timezone",
  "weightKg",
  "weightPrefLb",
];

describe("toPublicAthlete", () => {
  it("returns only allowlisted profile fields", () => {
    const athlete = toPublicAthlete(RAW_ATHLETE);
    expect(athlete).not.toBeNull();
    expect(Object.keys(athlete!).sort()).toEqual(ALLOWED_KEYS);
    expect(athlete).toEqual({
      id: "i12345",
      name: "Sawyer Schulz",
      firstName: "Sawyer",
      lastName: "Schulz",
      measurementPreference: "feet",
      weightKg: 72.5,
      weightPrefLb: true,
      fahrenheit: true,
      timezone: "America/Chicago",
    });
  });

  it("never includes credentials or contact fields in its output", () => {
    const serialized = JSON.stringify(toPublicAthlete(RAW_ATHLETE));
    expect(serialized).not.toContain("super-secret-api-key");
    expect(serialized).not.toContain("nested-secret");
    expect(serialized).not.toContain("athlete@example.com");
    expect(serialized).not.toContain("invite-token");
    expect(serialized).not.toContain("icu_api_key");
    expect(serialized).not.toContain("strava_id");
  });

  it("builds a name from first and last name when name is missing", () => {
    const athlete = toPublicAthlete({
      id: "i9",
      firstname: "  Alex ",
      lastname: "Rivera",
      name: "   ",
    });
    expect(athlete?.name).toBe("Alex Rivera");
    expect(athlete?.weightKg).toBeNull();
    expect(athlete?.measurementPreference).toBeNull();
  });

  it("falls back to a neutral name and tolerates missing or odd fields", () => {
    const athlete = toPublicAthlete({
      id: "i7",
      weight: -4,
      fahrenheit: "yes",
      measurement_preference: 42,
    });
    expect(athlete).toEqual({
      id: "i7",
      name: "Athlete",
      firstName: null,
      lastName: null,
      measurementPreference: null,
      weightKg: null,
      weightPrefLb: null,
      fahrenheit: null,
      timezone: null,
    });
  });

  it("returns null for responses that are not an athlete object with an id", () => {
    expect(toPublicAthlete(null)).toBeNull();
    expect(toPublicAthlete("athlete")).toBeNull();
    expect(toPublicAthlete([])).toBeNull();
    expect(toPublicAthlete({ name: "No id" })).toBeNull();
    expect(toPublicAthlete({ id: "   " })).toBeNull();
  });
});
