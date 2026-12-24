import { z } from "zod";
import {
  deleteAccountConnections,
  getAccountConnections,
  isAccountStoreConfigured,
  saveAccountConnections,
} from "@/lib/account/supabase";
import {
  getKeyMaterial,
  sessionCredentials,
  type SessionInput,
  type SessionPayload,
} from "@/lib/session";

/**
 * Backend storage for connection keys.
 *
 * Only provider keys and tokens live here: intervals.icu, Garmin, Strava,
 * Garmin MCP, and AI settings. Activities, wellness, streams, and other
 * fitness data are never uploaded or stored. Keys are encrypted with AES-GCM
 * using the deployment session secret before they reach Supabase, so the
 * database holds ciphertext only.
 *
 * The browser's encrypted session cookie keeps a copy as a cache. Account
 * storage is the default; people can switch to this-device-only storage in
 * Settings, which removes the backend copy.
 */

const ENVELOPE_VERSION = "ck1";
const ENVELOPE_AAD = new TextEncoder().encode("zone2.connections.v1");
const HKDF_SALT = new TextEncoder().encode("zone2.connections.salt.v1");
const HKDF_INFO = new TextEncoder().encode("zone2.connections.key.v1");
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const INTERVALS_KEY_PATTERN = /^[\x21-\x7E]{8,256}$/;
const GARMIN_KEY_PATTERN = /^[\x21-\x7E]{8,512}$/;
const GARMIN_MCP_URL_PATTERN = /^https?:\/\/[\x21-\x7E]{1,290}$/;
const GARMIN_MCP_TOKEN_PATTERN = /^[\x21-\x7E]{8,2048}$/;
const AI_API_KEY_PATTERN = /^[\x21-\x7E]{8,300}$/;
const AI_BASE_URL_PATTERN = /^https?:\/\/[\x21-\x7E]{1,190}$/;
const AI_MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:\/-]{0,79}$/;
const ATHLETE_ID_PATTERN = /^i\d{1,12}$/;
const STRAVA_TOKEN_PATTERN = /^[\x21-\x7E]{8,512}$/;
const STRAVA_ATHLETE_ID_PATTERN = /^\d{1,20}$/;
const STRAVA_ATHLETE_NAME_PATTERN = /^[\x20-\x7E]{1,120}$/;
const STRAVA_SCOPE_PATTERN = /^[A-Za-z0-9_:, ]{0,200}$/;
const TODOIST_TOKEN_PATTERN = /^[\x21-\x7E]{8,512}$/;
const GOOGLE_TOKEN_PATTERN = /^[\x21-\x7E]{8,4096}$/;
const GOOGLE_CALENDAR_ID_PATTERN = /^[\x21-\x7E]{1,256}$/;
const GOOGLE_TASK_LIST_ID_PATTERN = /^[\x21-\x7E]{1,1024}$/;
const GOOGLE_TIME_ZONE_PATTERN = /^[A-Za-z0-9_+\-/]{1,64}$/;

export type ConnectionKeys = {
  apiKey?: string;
  athleteId?: string;
  garminApiKey?: string;
  garminMcpUrl?: string;
  garminMcpToken?: string;
  stravaAccessToken?: string;
  stravaRefreshToken?: string;
  stravaExpiresAt?: number;
  stravaAthleteId?: string;
  stravaAthleteName?: string;
  stravaConnectedAt?: number;
  stravaScope?: string;
  aiApiKey?: string;
  aiBaseUrl?: string;
  aiModel?: string;
  todoistApiKey?: string;
  googleTasksAccessToken?: string;
  googleTasksRefreshToken?: string;
  googleTasksExpiresAt?: number;
  googleTasksConnectedAt?: number;
  googleCalendarAccessToken?: string;
  googleCalendarRefreshToken?: string;
  googleCalendarExpiresAt?: number;
  googleCalendarConnectedAt?: number;
  googleCalendarId?: string;
  googleTaskListId?: string;
  googleTimeZone?: string;
};

const connectionKeysSchema = z
  .object({
    apiKey: z.string().regex(INTERVALS_KEY_PATTERN).optional(),
    athleteId: z.string().regex(ATHLETE_ID_PATTERN).optional(),
    garminApiKey: z.string().regex(GARMIN_KEY_PATTERN).optional(),
    garminMcpUrl: z.string().regex(GARMIN_MCP_URL_PATTERN).optional(),
    garminMcpToken: z.string().regex(GARMIN_MCP_TOKEN_PATTERN).optional(),
    stravaAccessToken: z.string().regex(STRAVA_TOKEN_PATTERN).optional(),
    stravaRefreshToken: z.string().regex(STRAVA_TOKEN_PATTERN).optional(),
    stravaExpiresAt: z.number().int().positive().optional(),
    stravaAthleteId: z.string().regex(STRAVA_ATHLETE_ID_PATTERN).optional(),
    stravaAthleteName: z.string().regex(STRAVA_ATHLETE_NAME_PATTERN).optional(),
    stravaConnectedAt: z.number().int().positive().optional(),
    stravaScope: z.string().regex(STRAVA_SCOPE_PATTERN).optional(),
    aiApiKey: z.string().regex(AI_API_KEY_PATTERN).optional(),
    aiBaseUrl: z.string().regex(AI_BASE_URL_PATTERN).optional(),
    aiModel: z.string().regex(AI_MODEL_PATTERN).optional(),
    todoistApiKey: z.string().regex(TODOIST_TOKEN_PATTERN).optional(),
    googleTasksAccessToken: z.string().regex(GOOGLE_TOKEN_PATTERN).optional(),
    googleTasksRefreshToken: z.string().regex(GOOGLE_TOKEN_PATTERN).optional(),
    googleTasksExpiresAt: z.number().int().positive().optional(),
    googleTasksConnectedAt: z.number().int().positive().optional(),
    googleCalendarAccessToken: z.string().regex(GOOGLE_TOKEN_PATTERN).optional(),
    googleCalendarRefreshToken: z.string().regex(GOOGLE_TOKEN_PATTERN).optional(),
    googleCalendarExpiresAt: z.number().int().positive().optional(),
    googleCalendarConnectedAt: z.number().int().positive().optional(),
    googleCalendarId: z.string().regex(GOOGLE_CALENDAR_ID_PATTERN).optional(),
    googleTaskListId: z.string().regex(GOOGLE_TASK_LIST_ID_PATTERN).optional(),
    googleTimeZone: z.string().regex(GOOGLE_TIME_ZONE_PATTERN).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if ((value.apiKey !== undefined) !== (value.athleteId !== undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["apiKey"],
        message: "Both intervals.icu key fields are required together.",
      });
    }
    if (value.garminMcpToken !== undefined && value.garminMcpUrl === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["garminMcpUrl"],
        message: "A Garmin MCP token needs a server URL.",
      });
    }
    if (
      (value.aiBaseUrl !== undefined || value.aiModel !== undefined) &&
      value.aiApiKey === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["aiApiKey"],
        message: "AI settings need an API key.",
      });
    }
    const stravaCore = [
      value.stravaAccessToken,
      value.stravaRefreshToken,
      value.stravaExpiresAt,
      value.stravaAthleteId,
      value.stravaConnectedAt,
    ];
    const hasStravaAny =
      stravaCore.some((item) => item !== undefined) ||
      value.stravaAthleteName !== undefined ||
      value.stravaScope !== undefined;
    if (hasStravaAny && !stravaCore.every((item) => item !== undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["stravaAccessToken"],
        message: "Strava connection details are incomplete.",
      });
    }
    const googleTasksCore = [
      value.googleTasksAccessToken,
      value.googleTasksRefreshToken,
      value.googleTasksExpiresAt,
      value.googleTasksConnectedAt,
    ];
    if (
      googleTasksCore.some((item) => item !== undefined) &&
      !googleTasksCore.every((item) => item !== undefined)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["googleTasksAccessToken"],
        message: "Google Tasks connection details are incomplete.",
      });
    }
    const googleCalendarCore = [
      value.googleCalendarAccessToken,
      value.googleCalendarRefreshToken,
      value.googleCalendarExpiresAt,
      value.googleCalendarConnectedAt,
    ];
    if (
      googleCalendarCore.some((item) => item !== undefined) &&
      !googleCalendarCore.every((item) => item !== undefined)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["googleCalendarAccessToken"],
        message: "Google Calendar connection details are incomplete.",
      });
    }
  });

const KEY_FIELDS = [
  "apiKey",
  "athleteId",
  "garminApiKey",
  "garminMcpUrl",
  "garminMcpToken",
  "stravaAccessToken",
  "stravaRefreshToken",
  "stravaExpiresAt",
  "stravaAthleteId",
  "stravaAthleteName",
  "stravaConnectedAt",
  "stravaScope",
  "aiApiKey",
  "aiBaseUrl",
  "aiModel",
  "todoistApiKey",
  "googleTasksAccessToken",
  "googleTasksRefreshToken",
  "googleTasksExpiresAt",
  "googleTasksConnectedAt",
  "googleCalendarAccessToken",
  "googleCalendarRefreshToken",
  "googleCalendarExpiresAt",
  "googleCalendarConnectedAt",
  "googleCalendarId",
  "googleTaskListId",
  "googleTimeZone",
] as const satisfies readonly (keyof ConnectionKeys)[];

/** Copy only provider keys and tokens out of a session-shaped object. */
export function keysFromSession(
  session: Partial<SessionInput> | SessionPayload | null | undefined,
): ConnectionKeys {
  const keys: ConnectionKeys = {};
  if (!session) return keys;
  const source = session as Record<string, unknown>;
  for (const field of KEY_FIELDS) {
    const value = source[field];
    if (value !== undefined) {
      (keys as Record<string, unknown>)[field] = value;
    }
  }
  return keys;
}

/** Copy credentials without any provider keys, marked synced with an empty account. */
export function withoutConnectionKeys(input: SessionInput): SessionInput {
  const next: SessionInput = { ...input };
  for (const field of KEY_FIELDS) {
    delete (next as Record<string, unknown>)[field];
  }
  delete next.keyStore;
  next.keysSynced = true;
  return next;
}

export function hasConnectionKeys(keys: ConnectionKeys): boolean {
  const providers = keys as {
    garminApiKey?: string;
    garminMcpUrl?: string;
    aiApiKey?: string;
    stravaRefreshToken?: string;
    todoistApiKey?: string;
    googleTasksRefreshToken?: string;
    googleCalendarRefreshToken?: string;
  };
  return Boolean(
    (keys.apiKey && keys.athleteId) ||
      providers.garminApiKey ||
      providers.garminMcpUrl ||
      providers.aiApiKey ||
      providers.stravaRefreshToken ||
      providers.todoistApiKey ||
      providers.googleTasksRefreshToken ||
      providers.googleCalendarRefreshToken,
  );
}

/** Merge saved keys with local cookie keys. Local (newer) keys win. */
export function mergeConnectionKeys(
  saved: ConnectionKeys | null | undefined,
  local: ConnectionKeys | null | undefined,
): ConnectionKeys {
  const merged: ConnectionKeys = { ...(saved ?? {}) };
  for (const field of KEY_FIELDS) {
    const value = local?.[field];
    if (value !== undefined) {
      (merged as Record<string, unknown>)[field] = value;
    }
  }
  return merged;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padded =
    value.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (value.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function deriveConnectionsKey(secret: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    "HKDF",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: HKDF_SALT,
      info: HKDF_INFO,
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function sealConnectionKeys(
  keys: ConnectionKeys,
): Promise<string> {
  const key = await deriveConnectionsKey(getKeyMaterial());
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: ENVELOPE_AAD },
    key,
    encoder.encode(JSON.stringify(keys)),
  );
  return `${ENVELOPE_VERSION}.${bytesToBase64Url(iv)}.${bytesToBase64Url(
    new Uint8Array(ciphertext),
  )}`;
}

export async function openConnectionKeys(
  envelope: string,
): Promise<ConnectionKeys | null> {
  const parts = envelope.split(".");
  if (parts.length !== 3 || parts[0] !== ENVELOPE_VERSION) return null;
  const iv = base64UrlToBytes(parts[1] ?? "");
  const ciphertext = base64UrlToBytes(parts[2] ?? "");
  if (!iv || iv.length !== 12 || !ciphertext || ciphertext.length < 17) {
    return null;
  }
  try {
    const key = await deriveConnectionsKey(getKeyMaterial());
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: ENVELOPE_AAD },
      key,
      ciphertext,
    );
    const parsed: unknown = JSON.parse(decoder.decode(plaintext));
    const result = connectionKeysSchema.safeParse(parsed);
    return result.success ? (result.data as ConnectionKeys) : null;
  } catch {
    return null;
  }
}

/** Encrypted keys saved on the account, or null when none are stored. */
export async function loadStoredConnectionKeys(
  accountId: string,
): Promise<ConnectionKeys | null> {
  if (!isAccountStoreConfigured()) return null;
  const envelope = await getAccountConnections(accountId);
  if (!envelope) return null;
  const keys = await openConnectionKeys(envelope);
  if (!keys) return null;
  return hasConnectionKeys(keys) ? keys : null;
}

/** Replace the saved keys for an account. Empty key sets delete the row. */
export async function saveStoredConnectionKeys(
  accountId: string,
  keys: ConnectionKeys,
): Promise<void> {
  const safeKeys = keysFromSession(keys);
  if (!hasConnectionKeys(safeKeys)) {
    await deleteStoredConnectionKeys(accountId);
    return;
  }
  await saveAccountConnections(accountId, await sealConnectionKeys(safeKeys));
}

export async function deleteStoredConnectionKeys(
  accountId: string,
): Promise<void> {
  await deleteAccountConnections(accountId);
}

export type KeyStorageMode = "account" | "local";

/**
 * Persist the next credential set for a signed-in account and update the
 * session markers that tell the cookie cache whether keys live on the
 * account or only on this device. Mutates `next`.
 */
export async function persistConnectionKeys(
  session: SessionPayload,
  next: SessionInput,
  options: { saveToAccount?: boolean } = {},
): Promise<KeyStorageMode> {
  const account = session.account;
  if (!account || session.demo) return "local";

  // A local-only choice sticks until the person switches back to account
  // storage in Settings, unless a route explicitly asks to save to account.
  const wantAccount =
    options.saveToAccount !== undefined
      ? options.saveToAccount
      : session.keyStore !== "local";

  // Remove the keys from `next` before storing so bookkeeping fields are not
  // part of the payload.
  const keys = keysFromSession(next);

  if (!wantAccount) {
    try {
      if (isAccountStoreConfigured()) {
        await deleteStoredConnectionKeys(account.id);
      }
    } catch {
      // The local choice still works when storage is unavailable.
    }
    next.keyStore = "local";
    delete next.keysSynced;
    return "local";
  }

  delete next.keyStore;
  if (!isAccountStoreConfigured()) {
    delete next.keysSynced;
    return "account";
  }

  try {
    await saveStoredConnectionKeys(account.id, keys);
    next.keysSynced = true;
    return "account";
  } catch {
    // Keep the keys in the encrypted cookie so the connection still works.
    // Leaving keysSynced unset lets the next load try the backend again.
    delete next.keysSynced;
    return "account";
  }
}

/** Reissue the cookie credentials with keys loaded from the account merged in. */
export function credentialsWithKeys(
  session: SessionPayload,
  keys: ConnectionKeys,
): SessionInput {
  return { ...sessionCredentials(session), ...keys };
}
