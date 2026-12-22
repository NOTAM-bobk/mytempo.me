import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  deleteConnectionKeysInTest,
  getConnectionKeysCalls,
  installSupabaseStore,
  resetConnectionStore,
  seedConnectionKeys,
} from "./helpers/connection-store";
import {
  hasConnectionKeys,
  keysFromSession,
  mergeConnectionKeys,
  openConnectionKeys,
  persistConnectionKeys,
  sealConnectionKeys,
  withoutConnectionKeys,
} from "@/lib/account/connections";
import { POST as keysPost } from "@/app/api/auth/keys/route";
import { DELETE as accountDelete } from "@/app/api/account/route";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  readSessionToken,
  sessionCredentials,
  type SessionPayload,
} from "@/lib/session";

const ACCOUNT_ID = "44444444-4444-4444-8444-444444444444";
const PUBLIC_ID = "Z2-KEYS2345";
const ORIGIN = "http://localhost:3000";
const GARMIN_KEY = "garmin-key-1234567890";
const INTERVALS_KEY = "intervals-key-1234567890";

const deleteUserMock = vi.hoisted(() =>
  vi.fn(async () => ({ headers: new Headers() })),
);

vi.mock("@/lib/auth", () => ({
  getAuth: () => ({
    api: {
      updateUser: vi.fn(async () => ({ status: true })),
      deleteUser: deleteUserMock,
    },
  }),
}));

let mockSession: SessionPayload | null = null;

vi.mock("@/lib/session-server", () => ({
  readSessionFromCookies: vi.fn(async () => mockSession),
  requireSession: vi.fn(async () => mockSession),
}));

function accountSession(overrides: Partial<SessionPayload> = {}): SessionPayload {
  return {
    v: 1,
    sid: "session-id-1234567890",
    iat: 1_700_000_000,
    exp: 1_900_000_000,
    account: {
      id: ACCOUNT_ID,
      email: "sam@example.com",
      publicId: PUBLIC_ID,
      displayName: "Sam Lee",
      namePublic: true,
    },
    ...overrides,
  };
}

function makeRequest(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    origin?: string;
  } = {},
): NextRequest {
  const method = options.method ?? "POST";
  const headers = new Headers({
    host: "localhost:3000",
    "cf-connecting-ip": "198.51.100.20",
  });
  if (method !== "GET") headers.set("origin", options.origin ?? ORIGIN);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

async function cookieFrom(response: Response) {
  const setCookie = response.headers.get("set-cookie") ?? "";
  const match = new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`).exec(setCookie);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

describe("connection key encryption", () => {
  it("round-trips only provider keys and never stores plaintext", async () => {
    const keys = {
      apiKey: INTERVALS_KEY,
      athleteId: "i12345",
      garminApiKey: GARMIN_KEY,
    };
    const sealed = await sealConnectionKeys(keys);
    expect(sealed.startsWith("ck1.")).toBe(true);
    expect(sealed).not.toContain(GARMIN_KEY);
    expect(sealed).not.toContain(INTERVALS_KEY);
    await expect(openConnectionKeys(sealed)).resolves.toEqual(keys);

    const tampered = `${sealed.slice(0, -2)}AA`;
    await expect(openConnectionKeys(tampered)).resolves.toBeNull();
    await expect(openConnectionKeys("not-a-sealed-value")).resolves.toBeNull();
  });

  it("copies keys, merges local keys over saved keys, and strips keys", () => {
    const source = accountSession({
      garminApiKey: GARMIN_KEY,
      account: accountSession().account,
      apiKey: INTERVALS_KEY,
    });
    expect(keysFromSession(source)).toEqual({
      garminApiKey: GARMIN_KEY,
      apiKey: INTERVALS_KEY,
    });
    expect(
      mergeConnectionKeys(
        { garminApiKey: "saved-garmin-key-1234", apiKey: "saved-intervals-key" },
        { garminApiKey: GARMIN_KEY },
      ),
    ).toEqual({
      garminApiKey: GARMIN_KEY,
      apiKey: "saved-intervals-key",
    });
    expect(hasConnectionKeys({ garminApiKey: GARMIN_KEY })).toBe(true);
    expect(hasConnectionKeys({ apiKey: INTERVALS_KEY })).toBe(false);
    expect(hasConnectionKeys({})).toBe(false);

    const cleared = withoutConnectionKeys(
      sessionCredentials(
        accountSession({ garminApiKey: GARMIN_KEY, keyStore: "local" }),
      ),
    );
    expect(cleared.garminApiKey).toBeUndefined();
    expect(cleared.keyStore).toBeUndefined();
    expect(cleared.keysSynced).toBe(true);
  });
});

describe("persistConnectionKeys", () => {
  beforeEach(() => {
    resetConnectionStore();
    installSupabaseStore();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("saves keys to the account by default", async () => {
    const session = accountSession();
    const next = { ...sessionCredentials(session), garminApiKey: GARMIN_KEY };
    const mode = await persistConnectionKeys(session, next);
    expect(mode).toBe("account");
    expect(next.keysSynced).toBe(true);
    expect(next.keyStore).toBeUndefined();
    const stored = await getConnectionKeysCalls();
    expect(stored.saved).toHaveLength(1);
    expect(stored.saved[0]?.ciphertext).not.toContain(GARMIN_KEY);
  });

  it("keeps keys local when the person chose this device only", async () => {
    const session = accountSession({ keyStore: "local" });
    const next = { ...sessionCredentials(session), garminApiKey: GARMIN_KEY };
    const mode = await persistConnectionKeys(session, next);
    expect(mode).toBe("local");
    expect(next.keyStore).toBe("local");
    expect(next.keysSynced).toBeUndefined();
    const calls = await getConnectionKeysCalls();
    expect(calls.saved).toHaveLength(0);
    expect(calls.deleted).toBeGreaterThan(0);
  });

  it("keeps the cookie usable when the account store fails", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    const session = accountSession();
    const next = { ...sessionCredentials(session), garminApiKey: GARMIN_KEY };
    const mode = await persistConnectionKeys(session, next);
    expect(mode).toBe("account");
    expect(next.garminApiKey).toBe(GARMIN_KEY);
    expect(next.keysSynced).toBeUndefined();
  });
});

describe("POST /api/auth/keys", () => {
  beforeEach(() => {
    resetConnectionStore();
    installSupabaseStore();
    mockSession = accountSession();
  });
  afterEach(() => {
    mockSession = null;
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sync saves cookie-only keys to the account and marks the cookie synced", async () => {
    mockSession = accountSession({ garminApiKey: GARMIN_KEY });
    const response = await keysPost(
      makeRequest("/api/auth/keys", { body: { action: "sync" } }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      keyStorage: string;
      providers: { garmin: boolean };
    };
    expect(body.ok).toBe(true);
    expect(body.keyStorage).toBe("account");
    expect(body.providers.garmin).toBe(true);

    const token = await cookieFrom(response);
    const parsed = await readSessionToken(token);
    expect(parsed?.garminApiKey).toBe(GARMIN_KEY);
    expect(parsed?.keysSynced).toBe(true);
    expect(parsed?.account?.id).toBe(ACCOUNT_ID);

    const calls = await getConnectionKeysCalls();
    expect(calls.saved).toHaveLength(1);
    const savedKeys = await openConnectionKeys(calls.saved[0]!.ciphertext);
    expect(savedKeys).toEqual({ garminApiKey: GARMIN_KEY });
  });

  it("sync on a new device loads saved keys into the cookie without rewriting them", async () => {
    await seedConnectionKeys(ACCOUNT_ID, { garminApiKey: GARMIN_KEY });
    const response = await keysPost(
      makeRequest("/api/auth/keys", { body: { action: "sync" } }),
    );
    expect(response.status).toBe(200);
    const parsed = await readSessionToken(await cookieFrom(response));
    expect(parsed?.garminApiKey).toBe(GARMIN_KEY);
    expect(parsed?.keysSynced).toBe(true);
    const calls = await getConnectionKeysCalls();
    expect(calls.saved).toHaveLength(0);
  });

  it("sync keeps local-only storage local", async () => {
    mockSession = accountSession({ keyStore: "local", garminApiKey: GARMIN_KEY });
    const response = await keysPost(
      makeRequest("/api/auth/keys", { body: { action: "sync" } }),
    );
    expect(response.status).toBe(200);
    expect((await response.json()).keyStorage).toBe("local");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("setStorage local deletes the account copy and marks the cookie local", async () => {
    await seedConnectionKeys(ACCOUNT_ID, { garminApiKey: GARMIN_KEY });
    mockSession = accountSession({ garminApiKey: GARMIN_KEY, keysSynced: true });
    const response = await keysPost(
      makeRequest("/api/auth/keys", {
        body: { action: "setStorage", storage: "local" },
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ keyStorage: "local" });
    const parsed = await readSessionToken(await cookieFrom(response));
    expect(parsed?.keyStore).toBe("local");
    expect(parsed?.garminApiKey).toBe(GARMIN_KEY);
    expect(parsed?.keysSynced).toBeUndefined();
    const calls = await getConnectionKeysCalls();
    expect(calls.deleted).toBeGreaterThan(0);
    expect(deleteConnectionKeysInTest(ACCOUNT_ID)).toBe(true);
  });

  it("setStorage account uploads local keys and clears the local marker", async () => {
    mockSession = accountSession({ keyStore: "local", garminApiKey: GARMIN_KEY });
    const response = await keysPost(
      makeRequest("/api/auth/keys", {
        body: { action: "setStorage", storage: "account" },
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ keyStorage: "account" });
    const parsed = await readSessionToken(await cookieFrom(response));
    expect(parsed?.keyStore).toBeUndefined();
    expect(parsed?.keysSynced).toBe(true);
    const calls = await getConnectionKeysCalls();
    expect(calls.saved).toHaveLength(1);
  });

  it("delete removes saved keys and every key from the cookie but keeps the account", async () => {
    await seedConnectionKeys(ACCOUNT_ID, {
      garminApiKey: GARMIN_KEY,
      apiKey: INTERVALS_KEY,
      athleteId: "i12345",
    });
    mockSession = accountSession({
      garminApiKey: GARMIN_KEY,
      apiKey: INTERVALS_KEY,
      athleteId: "i12345",
      keysSynced: true,
    });
    const response = await keysPost(
      makeRequest("/api/auth/keys", { body: { action: "delete" } }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      keyStorage: string;
      hasSavedKeys: boolean;
    };
    expect(body.keyStorage).toBe("account");
    expect(body.hasSavedKeys).toBe(false);
    const parsed = await readSessionToken(await cookieFrom(response));
    expect(parsed?.garminApiKey).toBeUndefined();
    expect(parsed?.apiKey).toBeUndefined();
    expect(parsed?.athleteId).toBeUndefined();
    expect(parsed?.account?.id).toBe(ACCOUNT_ID);
    expect(parsed?.keysSynced).toBe(true);
    expect(deleteConnectionKeysInTest(ACCOUNT_ID)).toBe(true);
  });

  it("rejects cross-site requests and signed-out callers", async () => {
    const crossSite = await keysPost(
      makeRequest("/api/auth/keys", {
        body: { action: "sync" },
        origin: "https://evil.example",
      }),
    );
    expect(crossSite.status).toBe(403);
    mockSession = null;
    const signedOut = await keysPost(
      makeRequest("/api/auth/keys", { body: { action: "sync" } }),
    );
    expect(signedOut.status).toBe(401);
  });
});

describe("DELETE /api/account", () => {
  beforeEach(() => {
    resetConnectionStore();
    installSupabaseStore();
    deleteUserMock.mockClear();
    mockSession = accountSession({
      garminApiKey: GARMIN_KEY,
      stravaAthleteId: "98765",
      athleteId: "i12345",
    });
  });
  afterEach(() => {
    mockSession = null;
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("requires the DELETE confirmation and same-origin request", async () => {
    const missing = await accountDelete(
      makeRequest("/api/account", { method: "DELETE", body: {} }),
    );
    expect(missing.status).toBe(400);
    expect(deleteUserMock).not.toHaveBeenCalled();

    const crossSite = await accountDelete(
      makeRequest("/api/account", {
        method: "DELETE",
        body: { confirm: "DELETE" },
        origin: "https://evil.example",
      }),
    );
    expect(crossSite.status).toBe(403);
    expect(deleteUserMock).not.toHaveBeenCalled();
  });

  it("deletes the auth user, app rows, keys, chat data, and clears the session cookie", async () => {
    await seedConnectionKeys(ACCOUNT_ID, { garminApiKey: GARMIN_KEY });
    const authHeaders = new Headers();
    authHeaders.append(
      "set-cookie",
      "better-auth.session_token=; Path=/; Max-Age=0; HttpOnly",
    );
    deleteUserMock.mockResolvedValueOnce({ headers: authHeaders });

    const response = await accountDelete(
      makeRequest("/api/account", {
        method: "DELETE",
        body: { confirm: "DELETE" },
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(deleteUserMock).toHaveBeenCalledTimes(1);
    const setCookies = response.headers.getSetCookie().join("\n");
    expect(setCookies).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(setCookies).toContain("better-auth.session_token=");

    const calls = await getConnectionKeysCalls();
    const paths = calls.requests.map((call) => `${call.method} ${call.path}`);
    expect(paths).toContain("DELETE /mytempo_accounts");
    expect(paths).toContain("DELETE /mytempo_account_connections");
    expect(paths).toContain("DELETE /mytempo_chat_messages");
    expect(paths).toContain("DELETE /mytempo_chat_members");
    expect(paths).toContain("DELETE /mytempo_chat_groups");
    // Deleting the owner's groups removes every message in those groups too.
    const groupDelete = calls.requests.find(
      (call) =>
        call.method === "DELETE" && call.path === "/mytempo_chat_groups",
    );
    expect(groupDelete?.query.get("created_by")).toBe(`eq.${PUBLIC_ID}`);
  });
});
