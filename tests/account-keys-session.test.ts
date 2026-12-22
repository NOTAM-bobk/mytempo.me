import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ACCOUNT_ID = "44444444-4444-4444-8444-444444444444";
const PUBLIC_ID = "Z2-KEYS2345";
const GARMIN_KEY = "garmin-key-1234567890";
const INTERVALS_KEY = "intervals-key-1234567890";

let cookieToken: string | null = null;
let authSession: unknown = null;

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
  };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "splitline_session" && cookieToken
        ? { value: cookieToken }
        : undefined,
  }),
  headers: async () => new Headers(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  getAuth: () => ({
    api: {
      getSession: vi.fn(async () => authSession),
    },
  }),
}));

import { readSessionFromCookies } from "@/lib/session-server";
import {
  resetConnectionStore,
  installSupabaseStore,
  seedConnectionKeys,
  getConnectionKeysCalls,
} from "./helpers/connection-store";
import {
  createSessionToken,
  sessionCredentials,
  type SessionPayload,
} from "@/lib/session";

function authSessionObject() {
  return {
    user: {
      id: ACCOUNT_ID,
      email: "sam@example.com",
      publicId: PUBLIC_ID,
      displayName: "Sam Lee",
      namePublic: true,
    },
    session: {
      id: "bettersession1234567890",
      createdAt: new Date(Date.now() - 60_000),
      expiresAt: new Date(Date.now() + 86_400_000),
    },
  };
}

async function setCookie(session: Partial<SessionPayload> | null) {
  if (!session) {
    cookieToken = null;
    return;
  }
  const base: SessionPayload = {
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
    ...session,
  };
  cookieToken = await createSessionToken(sessionCredentials(base));
}

describe("readSessionFromCookies with saved account keys", () => {
  beforeEach(() => {
    resetConnectionStore();
    installSupabaseStore();
    cookieToken = null;
    authSession = authSessionObject();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("loads account keys on a new device after sign-in", async () => {
    await seedConnectionKeys(ACCOUNT_ID, { garminApiKey: GARMIN_KEY });
    const session = await readSessionFromCookies();
    expect(session?.garminApiKey).toBe(GARMIN_KEY);
    expect(session?.account?.id).toBe(ACCOUNT_ID);
    // Unsynced marker stays unset so the browser asks the keys route once.
    expect(session?.keysSynced).toBeUndefined();
  });

  it("merges saved keys with local cookie keys, letting the cookie win", async () => {
    await seedConnectionKeys(ACCOUNT_ID, {
      garminApiKey: "saved-garmin-key-123456",
      apiKey: INTERVALS_KEY,
      athleteId: "i12345",
    });
    await setCookie({
      account: {
        id: ACCOUNT_ID,
        email: "sam@example.com",
        publicId: PUBLIC_ID,
        displayName: "Sam Lee",
        namePublic: true,
      },
      garminApiKey: GARMIN_KEY,
    });
    const session = await readSessionFromCookies();
    expect(session?.garminApiKey).toBe(GARMIN_KEY);
    expect(session?.apiKey).toBe(INTERVALS_KEY);
    expect(session?.athleteId).toBe("i12345");
  });

  it("skips the database once the cookie is marked synced", async () => {
    await seedConnectionKeys(ACCOUNT_ID, { garminApiKey: GARMIN_KEY });
    await setCookie({ keysSynced: true });
    const session = await readSessionFromCookies();
    expect(session?.account?.id).toBe(ACCOUNT_ID);
    expect(session?.garminApiKey).toBeUndefined();
    const calls = await getConnectionKeysCalls();
    expect(calls.requests).toHaveLength(0);
  });

  it("skips the database for local-only storage", async () => {
    await seedConnectionKeys(ACCOUNT_ID, { garminApiKey: GARMIN_KEY });
    await setCookie({ keyStore: "local", garminApiKey: "local-garmin-key-1234" });
    const session = await readSessionFromCookies();
    expect(session?.garminApiKey).toBe("local-garmin-key-1234");
    expect(session?.keyStore).toBe("local");
    const calls = await getConnectionKeysCalls();
    expect(calls.requests).toHaveLength(0);
  });
});
