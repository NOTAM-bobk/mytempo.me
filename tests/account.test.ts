import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as login } from "@/app/api/auth/login/route";
import { GET as getAccount, PATCH as patchAccount } from "@/app/api/account/route";
import { PUT as putAccountData } from "@/app/api/account/data/route";
import { GET as getMytempo } from "@/app/api/messages/mytempo/route";
import { GET as searchPeople } from "@/app/api/messages/mytempo/people/route";
import { POST as postMytempo } from "@/app/api/messages/mytempo/route";
import { POST as createIntervalsEvent, DELETE as deleteIntervalsEvent } from "@/app/api/intervals/[...path]/route";
import {
  publicDisplayName,
  PUBLIC_ID_PATTERN,
  accountDisplayNameSchema,
  accountEmailSchema,
  accountLoginSchema,
  accountPasswordSchema,
  accountProfileSchema,
  accountSignupSchema,
  isPublicId,
} from "@/lib/account/rules";
import { generatePublicId } from "@/lib/account/public-id";
import { hashPassword, verifyDummyPassword, verifyPassword } from "@/lib/account/password";
import {
  AccountDataValidationError,
  defaultAccountData,
  normalizeAccountSection,
} from "@/lib/account/server-data";
import {
  resolvePublicAccountByText,
  searchPublicAccounts,
  AccountStoreError,
} from "@/lib/account/supabase";
import { DEFAULT_PREFERENCES } from "@/lib/prefs";
import { providersFromSession, sessionHomePath } from "@/lib/providers";
import { readSessionToken, createSessionToken, SESSION_COOKIE_NAME, type SessionPayload } from "@/lib/session";

const ORIGIN = "http://localhost:3000";
const SUPABASE_URL = "https://db.example.test";
const INTERVALS_BASE = "https://intervals.test/api/v1";
const ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";
const PUBLIC_ID = "Z2-ME234567";
const OTHER_PUBLIC_ID = "Z2-MAYA2345";
const GROUP_ID = "7c1f5e4a-2b1d-4f0a-9d63-6a1b2c3d4e5f";
const NOW_ISO = "2026-12-22T09:00:00.000Z";
const PASSWORD = "correct horse battery";

let mockSession: SessionPayload | null = null;

vi.mock("@/lib/session-server", () => ({
  readSessionFromCookies: vi.fn(async () => mockSession),
  requireSession: vi.fn(async () => mockSession),
}));

type AccountInfo = {
  id: string;
  email: string;
  publicId: string;
  displayName: string;
  namePublic: boolean;
};

const ACCOUNT: AccountInfo = {
  id: ACCOUNT_ID,
  email: "sam@example.com",
  publicId: PUBLIC_ID,
  displayName: "Sam Lee",
  namePublic: true,
};

type FetchCall = {
  url: URL;
  method: string;
  headers: Record<string, string>;
  bodyText: string | null;
  body: unknown;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function installFetch(
  handler: (call: FetchCall) => Response | Promise<Response>,
) {
  const calls: FetchCall[] = [];
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url,
      );
      const headers: Record<string, string> = {};
      if (init?.headers instanceof Headers) {
        init.headers.forEach((value, key) => {
          headers[key.toLowerCase()] = value;
        });
      } else if (Array.isArray(init?.headers)) {
        for (const [key, value] of init.headers) {
          headers[key.toLowerCase()] = value;
        }
      } else if (init?.headers) {
        for (const [key, value] of Object.entries(init.headers)) {
          headers[key.toLowerCase()] = String(value);
        }
      }
      const bodyText = typeof init?.body === "string" ? init.body : null;
      const call: FetchCall = {
        url,
        method: (init?.method ?? "GET").toUpperCase(),
        headers,
        bodyText,
        body: bodyText ? JSON.parse(bodyText) : null,
      };
      calls.push(call);
      return handler(call);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, calls };
}

function accountRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ACCOUNT_ID,
    email: "sam@example.com",
    password_hash: "scrypt$32768$8$1$c2FsdA$aGFzaA",
    public_id: PUBLIC_ID,
    display_name: "Sam Lee",
    name_is_public: true,
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
    ...overrides,
  };
}

function makeRequest(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    cookie?: string | null;
    origin?: string;
    ip?: string;
  } = {},
): NextRequest {
  const method = options.method ?? "GET";
  const headers = new Headers({
    host: "localhost:3000",
    "cf-connecting-ip": options.ip ?? "198.51.100.20",
  });
  if (options.cookie !== null && options.cookie !== undefined) {
    headers.set("cookie", options.cookie);
  }
  if (method !== "GET") headers.set("origin", options.origin ?? ORIGIN);
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  return new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

async function accountCookie(
  input: Record<string, unknown> = { account: ACCOUNT },
): Promise<string> {
  const token = await createSessionToken(input);
  return `${SESSION_COOKIE_NAME}=${token}`;
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key");
  mockSession = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  mockSession = null;
});

describe("account password, public ID, and validation rules", () => {
  it("hashes passwords with scrypt and verifies them", async () => {
    const first = await hashPassword(PASSWORD);
    const second = await hashPassword(PASSWORD);
    expect(first.startsWith("scrypt$32768$8$1$")).toBe(true);
    expect(first).not.toContain(PASSWORD);
    expect(first).not.toBe(second);
    await expect(verifyPassword(PASSWORD, first)).resolves.toBe(true);
    await expect(verifyPassword("wrong password", first)).resolves.toBe(false);
    await expect(verifyPassword(PASSWORD, "not-a-hash")).resolves.toBe(false);
    await expect(verifyDummyPassword("anything")).resolves.toBeUndefined();
  });

  it("creates readable public IDs", () => {
    const seen = new Set<string>();
    for (let index = 0; index < 30; index += 1) {
      const id = generatePublicId();
      expect(id).toMatch(PUBLIC_ID_PATTERN);
      expect(id).toMatch(/^Z2-[2-9A-HJ-NP-Z]{8}$/);
      expect(isPublicId(id)).toBe(true);
      expect(id).not.toMatch(/[01OI]/);
      seen.add(id);
    }
    expect(seen.size).toBeGreaterThan(25);
    expect(isPublicId("z2-abcdefgh")).toBe(true);
    expect(isPublicId("Z2-0BCDEFGH")).toBe(false);
    expect(isPublicId("Z2-abc")).toBe(false);
  });

  it("normalizes emails, checks passwords, and gates name search", () => {
    expect(accountEmailSchema.parse("  Sam@Example.COM ")).toBe("sam@example.com");
    expect(accountEmailSchema.safeParse("not-an-email").success).toBe(false);
    expect(accountPasswordSchema.safeParse("short").success).toBe(false);
    expect(accountPasswordSchema.safeParse("12345678").success).toBe(true);
    expect(accountSignupSchema.safeParse({ email: "sam@example.com", password: "12345678" }).success).toBe(true);
    expect(accountLoginSchema.safeParse({ email: "sam@example.com", password: "" }).success).toBe(false);
    expect(accountDisplayNameSchema.parse("  Sam   Lee ")).toBe("Sam Lee");
    expect(accountDisplayNameSchema.safeParse("   ").success).toBe(true);
    expect(accountDisplayNameSchema.safeParse(" A ").success).toBe(false);
    expect(accountProfileSchema.safeParse({ displayName: "", namePublic: true }).success).toBe(false);
    expect(accountProfileSchema.safeParse({ displayName: "Sam Lee", namePublic: true }).success).toBe(true);
    expect(publicDisplayName("")).toBe("Zone2 athlete");
    expect(publicDisplayName("  Sam   Lee ")).toBe("Sam Lee");
  });

  it("normalizes account sections before saving", () => {
    const defaults = defaultAccountData();
    expect(Object.keys(defaults).sort()).toEqual(["automation", "brain", "progress", "settings"]);
    expect(defaults.automation).toEqual([]);
    expect(() => normalizeAccountSection("progress", defaults.progress)).not.toThrow();
    expect(() => normalizeAccountSection("brain", defaults.brain)).not.toThrow();
    expect(() => normalizeAccountSection("settings", { ...DEFAULT_PREFERENCES, theme: "dark" })).not.toThrow();
    expect(() => normalizeAccountSection("automation", {})).toThrow(AccountDataValidationError);
  });
});

describe("account storage privacy and lookup", () => {
  it("resolves public IDs without selecting email or password columns", async () => {
    const { calls } = installFetch((call) => {
      expect(call.url.pathname).toMatch(/\/mytempo_accounts$/);
      expect(call.url.searchParams.get("select")).toBe("public_id,display_name,name_is_public");
      expect(call.url.searchParams.get("select")).not.toMatch(/email|password/);
      return json([
        {
          public_id: OTHER_PUBLIC_ID,
          display_name: "Maya Chen",
          name_is_public: false,
          email: "secret@example.com",
          password_hash: "leak",
        },
      ]);
    });

    const result = await resolvePublicAccountByText(" z2-maya2345 ");
    expect(result).toEqual({
      ok: true,
      account: {
        publicId: OTHER_PUBLIC_ID,
        displayName: "Maya Chen",
        namePublic: false,
      },
    });
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain("secret@example.com");
    expect(JSON.stringify(result)).not.toContain("leak");
  });

  it("resolves a display name only when name search is on", async () => {
    installFetch(() => json([{ public_id: OTHER_PUBLIC_ID, display_name: "Maya Chen", name_is_public: false }]));
    await expect(resolvePublicAccountByText("Maya Chen")).resolves.toEqual({
      ok: false,
      reason: "not_found",
    });

    installFetch(() => json([{ public_id: OTHER_PUBLIC_ID, display_name: "Maya Chen", name_is_public: true }]));
    await expect(resolvePublicAccountByText("Maya Chen")).resolves.toEqual({
      ok: true,
      account: { publicId: OTHER_PUBLIC_ID, displayName: "Maya Chen", namePublic: true },
    });

    installFetch(() =>
      json([
        { public_id: OTHER_PUBLIC_ID, display_name: "Maya Chen", name_is_public: true },
        { public_id: "Z2-MAYA9999", display_name: "Maya Chen", name_is_public: true },
      ]),
    );
    await expect(resolvePublicAccountByText("Maya Chen")).resolves.toEqual({
      ok: false,
      reason: "ambiguous",
    });
  });

  it("searches only public columns and filters private names", async () => {
    const { calls } = installFetch((call) => {
      const select = call.url.searchParams.get("select") ?? "";
      expect(select).toBe("public_id,display_name,name_is_public");
      expect(select).not.toMatch(/email|password/);
      if (call.url.searchParams.has("public_id")) {
        return json([]);
      }
      expect(call.url.searchParams.get("name_is_public")).toBe("eq.true");
      return json([
        { public_id: OTHER_PUBLIC_ID, display_name: "Maya Chen", name_is_public: true },
        { public_id: "Z2-PRIV2345", display_name: "Maya Private", name_is_public: false },
      ]);
    });

    const results = await searchPublicAccounts("Maya", PUBLIC_ID);
    expect(results).toEqual([
      { publicId: OTHER_PUBLIC_ID, displayName: "Maya Chen", namePublic: true },
    ]);
    expect(calls.length).toBeGreaterThanOrEqual(1);
  });

  it("hides private names in public ID prefix search but allows an exact public ID", async () => {
    const idRow = {
      public_id: "Z2-PRIV2345",
      display_name: "Maya Private",
      name_is_public: false,
    };
    installFetch((call) => {
      if (call.url.searchParams.has("public_id")) return json([idRow]);
      return json([]);
    });
    await expect(searchPublicAccounts("Z2-PRI", PUBLIC_ID)).resolves.toEqual([
      { publicId: "Z2-PRIV2345", displayName: "", namePublic: false },
    ]);

    installFetch((call) => {
      if (call.url.searchParams.has("public_id")) return json([idRow]);
      return json([]);
    });
    await expect(searchPublicAccounts("z2-priv2345", PUBLIC_ID)).resolves.toEqual([
      {
        publicId: "Z2-PRIV2345",
        displayName: "Maya Private",
        namePublic: false,
      },
    ]);
  });
});

describe("account signup and login routes", () => {
  it("creates an account with a public ID, password hash, defaults, and session cookie", async () => {
    let createdBody: Record<string, unknown> | null = null;
    let dataBody: Record<string, unknown> | null = null;
    installFetch((call) => {
      if (call.url.pathname.endsWith("/mytempo_accounts") && call.method === "GET") {
        return json([]);
      }
      if (call.url.pathname.endsWith("/mytempo_accounts") && call.method === "POST") {
        createdBody = call.body as Record<string, unknown>;
        return json(
          [
            {
              id: ACCOUNT_ID,
              email: createdBody.email,
              password_hash: createdBody.password_hash,
              public_id: createdBody.public_id,
              display_name: "",
              name_is_public: false,
              created_at: NOW_ISO,
              updated_at: NOW_ISO,
            },
          ],
          201,
        );
      }
      if (call.url.pathname.endsWith("/mytempo_account_data") && call.method === "POST") {
        dataBody = call.body as Record<string, unknown>;
        return new Response("", { status: 201 });
      }
      throw new Error(`Unexpected ${call.method} ${call.url}`);
    });

    const response = await signup(
      makeRequest("/api/auth/signup", {
        method: "POST",
        body: { email: " Sam@Example.COM ", password: PASSWORD },
        ip: "198.51.100.31",
      }),
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload).toMatchObject({
      ok: true,
      home: "/settings?welcome=1",
      account: {
        email: "sam@example.com",
        displayName: "",
        namePublic: false,
      },
    });
    expect(payload.account.publicId).toMatch(PUBLIC_ID_PATTERN);
    expect(createdBody).not.toBeNull();
    expect(createdBody!.email).toBe("sam@example.com");
    expect(createdBody!.public_id).toBe(payload.account.publicId);
    expect(String(createdBody!.password_hash).startsWith("scrypt$32768$8$1$")).toBe(true);
    expect(JSON.stringify(createdBody)).not.toContain(PASSWORD);
    expect(dataBody).not.toBeNull();
    expect(dataBody!.account_id).toBe(ACCOUNT_ID);
    expect(dataBody!.settings).toMatchObject({ theme: DEFAULT_PREFERENCES.theme });
    expect(dataBody!.automation).toEqual([]);
    expect(dataBody!.progress).toBeTruthy();
    expect(dataBody!.brain).toBeTruthy();

    const token = response.cookies.get(SESSION_COOKIE_NAME)?.value;
    expect(token).toBeTruthy();
    const session = await readSessionToken(token);
    expect(session?.account).toMatchObject({
      id: ACCOUNT_ID,
      email: "sam@example.com",
      publicId: payload.account.publicId,
      displayName: "",
      namePublic: false,
    });
    expect(session?.apiKey).toBeUndefined();
    expect(session?.athleteId).toBeUndefined();
  });

  it("rejects duplicate email, bad passwords, cross-origin requests, and missing storage", async () => {
    const duplicateFetch = installFetch((call) => {
      if (call.method === "GET") return json([accountRow()]);
      throw new Error("Should not create a duplicate");
    });
    const duplicate = await signup(
      makeRequest("/api/auth/signup", {
        method: "POST",
        body: { email: "sam@example.com", password: PASSWORD },
        ip: "198.51.100.32",
      }),
    );
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({
      error: { code: "email_taken", field: "email" },
    });
    expect(duplicateFetch.fetchMock).toHaveBeenCalledTimes(1);
    expect(duplicate.cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();

    const noFetch = installFetch(() => {
      throw new Error("Validation should run first");
    });
    const short = await signup(
      makeRequest("/api/auth/signup", {
        method: "POST",
        body: { email: "new@example.com", password: "short" },
        ip: "198.51.100.33",
      }),
    );
    expect(short.status).toBe(400);
    expect(await short.json()).toMatchObject({
      error: { code: "validation_error", field: "password" },
    });

    const crossOrigin = await signup(
      makeRequest("/api/auth/signup", {
        method: "POST",
        body: { email: "new@example.com", password: PASSWORD },
        origin: "https://evil.example",
        ip: "198.51.100.34",
      }),
    );
    expect(crossOrigin.status).toBe(403);
    expect(noFetch.fetchMock).not.toHaveBeenCalled();

    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const unconfiguredFetch = installFetch(() => {
      throw new Error("Storage is not configured");
    });
    const unconfigured = await signup(
      makeRequest("/api/auth/signup", {
        method: "POST",
        body: { email: "new@example.com", password: PASSWORD },
        ip: "198.51.100.35",
      }),
    );
    expect(unconfigured.status).toBe(503);
    expect(await unconfigured.json()).toMatchObject({
      error: { code: "account_store_not_configured" },
    });
    expect(unconfiguredFetch.fetchMock).not.toHaveBeenCalled();
  });

  it("signs in with the right password and hides which field was wrong", async () => {
    const passwordHash = await hashPassword(PASSWORD);
    const fetchState = installFetch((call) => {
      const email = call.url.searchParams.get("email");
      if (call.method !== "GET" || !call.url.pathname.endsWith("/mytempo_accounts")) {
        throw new Error(`Unexpected ${call.method} ${call.url}`);
      }
      if (email === "eq.sam@example.com") {
        return json([accountRow({ password_hash: passwordHash })]);
      }
      return json([]);
    });

    const wrong = await login(
      makeRequest("/api/auth/login", {
        method: "POST",
        body: { email: "sam@example.com", password: "wrong password" },
        ip: "198.51.100.41",
      }),
    );
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual({
      error: { code: "invalid_credentials", message: "Email or password is wrong." },
    });
    expect(wrong.cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();

    const unknown = await login(
      makeRequest("/api/auth/login", {
        method: "POST",
        body: { email: "missing@example.com", password: PASSWORD },
        ip: "198.51.100.42",
      }),
    );
    expect(unknown.status).toBe(401);
    expect(await unknown.json()).toEqual({
      error: { code: "invalid_credentials", message: "Email or password is wrong." },
    });

    const good = await login(
      makeRequest("/api/auth/login", {
        method: "POST",
        body: { email: "SAM@example.com", password: PASSWORD },
        ip: "198.51.100.43",
      }),
    );
    expect(good.status).toBe(200);
    const goodText = await good.text();
    expect(goodText).not.toContain(passwordHash);
    expect(goodText).not.toContain(PASSWORD);
    const payload = JSON.parse(goodText) as {
      ok: boolean;
      home: string;
      account: { publicId: string; email: string };
    };
    expect(payload).toMatchObject({
      ok: true,
      home: "/settings",
      account: { publicId: PUBLIC_ID, email: "sam@example.com" },
    });
    const session = await readSessionToken(good.cookies.get(SESSION_COOKIE_NAME)?.value);
    expect(session?.account).toMatchObject({
      id: ACCOUNT_ID,
      publicId: PUBLIC_ID,
      displayName: "Sam Lee",
      namePublic: true,
    });

    const crossOrigin = await login(
      makeRequest("/api/auth/login", {
        method: "POST",
        body: { email: "sam@example.com", password: PASSWORD },
        origin: "https://evil.example",
        ip: "198.51.100.44",
      }),
    );
    expect(crossOrigin.status).toBe(403);
    expect(fetchState.calls.length).toBe(3);
  });
});

describe("account profile, sync data, and sessions", () => {
  it("updates the profile, reissues the cookie, and keeps providers", async () => {
    mockSession = await readSessionToken(
      await createSessionToken({
        account: { ...ACCOUNT, displayName: "", namePublic: false },
        apiKey: "test-api-key-123456",
        athleteId: "i12345",
      }),
    );
    const { calls } = installFetch((call) => {
      if (call.url.pathname.endsWith("/mytempo_accounts") && call.method === "PATCH") {
        const body = call.body as Record<string, unknown>;
        return json([
          accountRow({
            display_name: body.display_name,
            name_is_public: body.name_is_public,
          }),
        ]);
      }
      throw new Error(`Unexpected ${call.method} ${call.url}`);
    });

    const response = await patchAccount(
      makeRequest("/api/account", {
        method: "PATCH",
        cookie: await accountCookie(),
        body: { displayName: "  Sam   Lee ", namePublic: true },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      account: {
        id: ACCOUNT_ID,
        publicId: PUBLIC_ID,
        displayName: "Sam Lee",
        namePublic: true,
      },
    });
    const patchCall = calls.find((call) => call.method === "PATCH");
    expect(patchCall?.url.searchParams.get("id")).toBe(`eq.${ACCOUNT_ID}`);
    expect(patchCall?.body).toMatchObject({ display_name: "Sam Lee", name_is_public: true });

    const session = await readSessionToken(
      response.cookies.get(SESSION_COOKIE_NAME)?.value,
    );
    expect(session?.account).toMatchObject({
      publicId: PUBLIC_ID,
      displayName: "Sam Lee",
      namePublic: true,
    });
    expect(session?.apiKey).toBe("test-api-key-123456");
    expect(session?.athleteId).toBe("i12345");
  });

  it("rejects name search without a display name before calling storage", async () => {
    mockSession = await readSessionToken(await createSessionToken({ account: ACCOUNT }));
    const { fetchMock } = installFetch(() => {
      throw new Error("Storage should not be called");
    });
    const response = await patchAccount(
      makeRequest("/api/account", {
        method: "PATCH",
        cookie: await accountCookie(),
        body: { displayName: "", namePublic: true },
      }),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "validation_error", field: "displayName" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reads the profile and saves one synced data section", async () => {
    mockSession = await readSessionToken(await createSessionToken({ account: ACCOUNT }));
    const fetchState = installFetch((call) => {
      if (call.method === "GET" && call.url.pathname.endsWith("/mytempo_accounts")) {
        return json([accountRow()]);
      }
      if (call.method === "POST" && call.url.pathname.endsWith("/mytempo_account_data")) {
        return json([{ account_id: ACCOUNT_ID, updated_at: NOW_ISO }], 201);
      }
      throw new Error(`Unexpected ${call.method} ${call.url}`);
    });

    const profile = await getAccount();
    expect(profile.status).toBe(200);
    const profileText = await profile.text();
    expect(profileText).not.toContain("password");
    expect(profileText).not.toContain("scrypt$");
    expect(JSON.parse(profileText)).toMatchObject({
      ok: true,
      account: { email: "sam@example.com", publicId: PUBLIC_ID, displayName: "Sam Lee" },
    });

    const save = await putAccountData(
      makeRequest("/api/account/data", {
        method: "PUT",
        cookie: await accountCookie(),
        body: {
          section: "settings",
          data: { ...DEFAULT_PREFERENCES, theme: "dark" },
        },
      }),
    );
    expect(save.status).toBe(200);
    expect(await save.json()).toMatchObject({ ok: true, section: "settings" });
    const insert = fetchState.calls.find((call) => call.method === "POST");
    expect(insert?.url.searchParams.get("on_conflict")).toBe("account_id");
    expect(insert?.headers.prefer).toContain("resolution=merge-duplicates");
    expect(insert?.body).toMatchObject({
      account_id: ACCOUNT_ID,
      settings: { theme: "dark" },
    });
    expect(typeof (insert?.body as { updated_at?: unknown }).updated_at).toBe("string");

    const badSection = await putAccountData(
      makeRequest("/api/account/data", {
        method: "PUT",
        cookie: await accountCookie(),
        body: { section: "calendar", data: {} },
      }),
    );
    expect(badSection.status).toBe(400);
    expect(await badSection.json()).toMatchObject({
      error: { code: "validation_error", field: "section" },
    });
  });

  it("refuses account data writes for demo and missing accounts", async () => {
    mockSession = await readSessionToken(await createSessionToken({ demo: true }));
    const { fetchMock } = installFetch(() => {
      throw new Error("Should not call storage");
    });
    const demo = await putAccountData(
      makeRequest("/api/account/data", {
        method: "PUT",
        cookie: await accountCookie({ demo: true }),
        body: { section: "automation", data: [] },
      }),
    );
    expect(demo.status).toBe(401);
    expect(await demo.json()).toMatchObject({ error: { code: "account_required" } });

    mockSession = null;
    const anonymous = await putAccountData(
      makeRequest("/api/account/data", {
        method: "PUT",
        body: { section: "automation", data: [] },
      }),
    );
    expect(anonymous.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps account sessions valid and sends account-only users to Settings", async () => {
    const token = await createSessionToken({ account: ACCOUNT });
    const session = await readSessionToken(token);
    expect(session?.account).toMatchObject({
      id: ACCOUNT_ID,
      email: "sam@example.com",
      publicId: PUBLIC_ID,
    });
    expect(session?.apiKey).toBeUndefined();
    expect(providersFromSession(session ?? {})).toEqual({
      intervals: false,
      garmin: false,
      strava: false,
      garminMcp: false,
      ai: false,
    });
    expect(sessionHomePath(providersFromSession(session ?? {}), true)).toBe("/settings");
    expect(sessionHomePath(providersFromSession(session ?? {}))).toBe("/");

    await expect(
      createSessionToken({ demo: true, account: ACCOUNT }),
    ).rejects.toThrow();
  });
});

describe("Zone2 Group with account-only users", () => {
  it("uses the account public ID and display name without intervals.icu", async () => {
    const cookie = await accountCookie({ account: ACCOUNT });
    const { calls } = installFetch((call) => {
      if (call.url.hostname !== "db.example.test") {
        throw new Error(`Should not call intervals.icu: ${call.url}`);
      }
      if (call.method === "GET" && call.url.pathname.endsWith("/mytempo_accounts")) {
        expect(call.url.searchParams.get("id")).toBe(`eq.${ACCOUNT_ID}`);
        return json([accountRow()]);
      }
      if (call.method === "GET" && call.url.pathname.endsWith("/mytempo_chat_members")) {
        expect(call.url.searchParams.get("athlete_id")).toBe(`eq.${PUBLIC_ID}`);
        return json([]);
      }
      throw new Error(`Unexpected ${call.method} ${call.url}`);
    });

    const response = await getMytempo(
      makeRequest("/api/messages/mytempo", { cookie }),
    );
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toMatch(/@|scrypt|password/i);
    expect(JSON.parse(text)).toMatchObject({
      source: "mytempo",
      configured: true,
      demo: false,
      me: { id: PUBLIC_ID, name: "Sam Lee" },
      groups: [],
      people: [],
    });
    expect(calls.some((call) => call.url.hostname === "intervals.test")).toBe(false);
  });

  it("finds people by public ID or public name and never returns email", async () => {
    const cookie = await accountCookie({ account: ACCOUNT });
    const { calls } = installFetch((call) => {
      if (call.url.pathname.endsWith("/mytempo_accounts")) {
        expect(call.url.searchParams.get("select")).toBe("public_id,display_name,name_is_public");
        expect(call.url.searchParams.get("select")).not.toMatch(/email|password/);
        if (call.url.searchParams.has("public_id")) return json([]);
        expect(call.url.searchParams.get("name_is_public")).toBe("eq.true");
        return json([
          {
            public_id: OTHER_PUBLIC_ID,
            display_name: "Maya Chen",
            name_is_public: true,
            email: "maya@secret.test",
          },
        ]);
      }
      throw new Error(`Unexpected ${call.method} ${call.url}`);
    });

    const response = await searchPeople(
      makeRequest("/api/messages/mytempo/people?q=Maya", { cookie }),
    );
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain("maya@secret.test");
    expect(text).not.toContain("email");
    expect(JSON.parse(text)).toEqual({
      people: [{ id: OTHER_PUBLIC_ID, name: "Maya Chen", detail: null }],
    });
    expect(calls.length).toBeGreaterThan(0);
  });

  it("creates a group with a public name resolved on the server", async () => {
    const cookie = await accountCookie({ account: ACCOUNT });
    let membersBody: Array<Record<string, unknown>> | null = null;
    const { calls } = installFetch((call) => {
      if (call.url.pathname.endsWith("/mytempo_accounts") && call.method === "GET") {
        if (call.url.searchParams.get("id") === `eq.${ACCOUNT_ID}`) {
          return json([accountRow()]);
        }
        expect(call.url.searchParams.get("name_is_public")).toBe("eq.true");
        return json([
          {
            public_id: OTHER_PUBLIC_ID,
            display_name: "Maya Chen",
            name_is_public: true,
          },
        ]);
      }
      if (call.url.pathname.endsWith("/mytempo_chat_groups") && call.method === "POST") {
        expect(call.body).toEqual({ name: "Run crew", created_by: PUBLIC_ID });
        return json(
          [
            {
              id: GROUP_ID,
              name: "Run crew",
              created_by: PUBLIC_ID,
              created_at: NOW_ISO,
            },
          ],
          201,
        );
      }
      if (call.url.pathname.endsWith("/mytempo_chat_members") && call.method === "POST") {
        membersBody = call.body as Array<Record<string, unknown>>;
        return new Response("", { status: 201 });
      }
      throw new Error(`Unexpected ${call.method} ${call.url}`);
    });

    const response = await postMytempo(
      makeRequest("/api/messages/mytempo", {
        method: "POST",
        cookie,
        body: {
          action: "create_group",
          name: "Run crew",
          members: [{ id: "Maya Chen", name: "" }],
        },
      }),
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload).toMatchObject({
      ok: true,
      group: {
        id: GROUP_ID,
        name: "Run crew",
        createdBy: PUBLIC_ID,
        members: [
          { id: PUBLIC_ID, name: "Sam Lee" },
          { id: OTHER_PUBLIC_ID, name: "Maya Chen" },
        ],
      },
    });
    expect(membersBody).toEqual([
      { group_id: GROUP_ID, athlete_id: PUBLIC_ID, athlete_name: "Sam Lee" },
      { group_id: GROUP_ID, athlete_id: OTHER_PUBLIC_ID, athlete_name: "Maya Chen" },
    ]);
    expect(JSON.stringify(membersBody)).not.toContain("@");
    expect(calls.some((call) => call.url.hostname === "intervals.test")).toBe(false);
  });

  it("refuses a private display name and unknown public IDs", async () => {
    const cookie = await accountCookie({ account: ACCOUNT });
    const { calls } = installFetch((call) => {
      if (call.url.pathname.endsWith("/mytempo_accounts") && call.method === "GET") {
        if (call.url.searchParams.get("id") === `eq.${ACCOUNT_ID}`) {
          return json([accountRow()]);
        }
        if (call.url.searchParams.has("public_id")) return json([]);
        return json([
          {
            public_id: OTHER_PUBLIC_ID,
            display_name: "Maya Chen",
            name_is_public: false,
          },
        ]);
      }
      throw new Error(`Unexpected ${call.method} ${call.url}`);
    });

    const response = await postMytempo(
      makeRequest("/api/messages/mytempo", {
        method: "POST",
        cookie,
        body: {
          action: "create_group",
          name: "Run crew",
          members: [{ id: "Maya Chen", name: "" }],
        },
      }),
    );
    expect(response.status).toBe(400);
    const payload = await response.json();
    expect(payload.error).toMatchObject({ code: "validation_error", field: "members" });
    expect(payload.error.message).toContain("No public Zone2 account");
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });
});

describe("calendar event mirroring for signed-in accounts", () => {
  const fullSession = {
    account: ACCOUNT,
    apiKey: "test-api-key-123456",
    athleteId: "i12345",
  };
  const validWorkout = {
    category: "WORKOUT",
    type: "Run",
    name: "Easy run",
    description: "Steady.",
    startDateLocal: "2026-12-18T07:30:00",
    endDateLocal: "2026-12-19T00:00:00",
    plannedTimeSeconds: 1800,
    plannedDistanceMeters: 5000,
    plannedLoad: 40,
  };
  const rawEvent = {
    id: 777,
    start_date_local: "2026-12-18T07:30:00",
    end_date_local: "2026-12-19T00:00:00",
    category: "WORKOUT",
    type: "Run",
    name: "Easy run",
    moving_time: 1800,
    time_target: 1800,
    distance: 5000,
    icu_training_load: 40,
    athlete_cannot_edit: false,
    secret: "drop-me",
  };

  function ctx(path: string[]) {
    return { params: Promise.resolve({ path }) };
  }

  it("saves a copy of a created event in the account without private fields", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", INTERVALS_BASE);
    const cookie = await accountCookie(fullSession);
    const { calls } = installFetch((call) => {
      if (call.url.hostname === "intervals.test") {
        return json(rawEvent);
      }
      if (call.url.pathname.endsWith("/mytempo_account_events") && call.method === "POST") {
        return new Response("", { status: 201 });
      }
      throw new Error(`Unexpected ${call.method} ${call.url}`);
    });

    const response = await createIntervalsEvent(
      new NextRequest(`${ORIGIN}/api/intervals/athlete/0/events`, {
        method: "POST",
        headers: {
          host: "localhost:3000",
          origin: ORIGIN,
          cookie,
          "content-type": "application/json",
        },
        body: JSON.stringify(validWorkout),
      }),
      ctx(["athlete", "0", "events"]),
    );

    expect(response.status).toBe(200);
    const mirror = calls.find((call) => call.url.hostname === "db.example.test");
    expect(mirror).toBeTruthy();
    expect(mirror?.url.pathname).toBe("/rest/v1/mytempo_account_events");
    expect(mirror?.url.searchParams.get("on_conflict")).toBe("account_id,event_id");
    expect(mirror?.body).toMatchObject({
      account_id: ACCOUNT_ID,
      event_id: "777",
      payload: {
        id: "777",
        name: "Easy run",
        category: "WORKOUT",
      },
    });
    const mirrorText = mirror?.bodyText ?? "";
    expect(mirrorText).not.toContain("drop-me");
    expect(mirrorText).not.toContain("test-api-key");
    expect(mirrorText).not.toContain("i12345");
  });

  it("removes the account copy when an event is deleted", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", INTERVALS_BASE);
    const cookie = await accountCookie(fullSession);
    const { calls } = installFetch((call) => {
      if (call.url.hostname === "intervals.test") {
        return new Response(null, { status: 204 });
      }
      if (call.url.pathname.endsWith("/mytempo_account_events") && call.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected ${call.method} ${call.url}`);
    });

    const response = await deleteIntervalsEvent(
      new NextRequest(`${ORIGIN}/api/intervals/athlete/0/events/9009`, {
        method: "DELETE",
        headers: { host: "localhost:3000", origin: ORIGIN, cookie },
      }),
      ctx(["athlete", "0", "events", "9009"]),
    );

    expect(response.status).toBe(200);
    const mirror = calls.find((call) => call.url.hostname === "db.example.test");
    expect(mirror).toBeTruthy();
    expect(mirror?.method).toBe("DELETE");
    expect(mirror?.url.pathname).toBe("/rest/v1/mytempo_account_events");
    expect(mirror?.url.searchParams.get("account_id")).toBe(`eq.${ACCOUNT_ID}`);
    expect(mirror?.url.searchParams.get("event_id")).toBe("eq.9009");
  });

  it("reports account storage errors with their status code", () => {
    const error = new AccountStoreError(503, "account_store_not_ready", "Run migration");
    expect(error.status).toBe(503);
    expect(error.code).toBe("account_store_not_ready");
  });
});
