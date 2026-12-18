import type { AthleteProfile } from "./types";

function asText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asBoolean(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

/**
 * Build a fresh object from an explicit allowlist of fields. Anything else
 * on the upstream athlete object (including `icu_api_key`, email, tokens, or
 * fields added in the future) is dropped here.
 */
export function toPublicAthlete(raw: unknown): AthleteProfile | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

  const record = raw as Record<string, unknown>;
  const id = asText(record.id);
  if (!id) return null;

  const firstName = asText(record.firstname);
  const lastName = asText(record.lastname);
  const combinedName = [firstName, lastName].filter(Boolean).join(" ");
  const name = asText(record.name) ?? (combinedName || "Athlete");
  const weight = asNumber(record.weight);

  return {
    id,
    name,
    firstName,
    lastName,
    measurementPreference: asText(record.measurement_preference),
    weightKg: weight !== null && weight > 0 ? weight : null,
    weightPrefLb: asBoolean(record.weight_pref_lb),
    fahrenheit: asBoolean(record.fahrenheit),
    timezone: asText(record.timezone),
  };
}
