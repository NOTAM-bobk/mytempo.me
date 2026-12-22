import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "@/lib/account/password";
import { PUBLIC_ID_PATTERN } from "@/lib/account/rules";
import { accountInfoFromAuthUser } from "@/lib/auth/provision";
import {
  getGoogleAuthConfig,
  isGoogleAuthConfigured,
} from "@/lib/auth/google-config";

/**
 * Better Auth integration tests over a small in-memory PostgREST stand-in.
 * They exercise the real Better Auth instance (lib/auth.ts), the Supabase
 * REST adapter, the scrypt password hooks, provisioning, cookie cache,
 * profile updates, sign-out, and the Google OAuth redirect URL.
 */

const SUPABASE_URL = "https://db.example.test";
const ORIGIN = "https://zone2.fyi";
const PASSWORD = "correct horse battery";
const PLACEHOLDER_HASH = "better-auth-managed-account";

type Row = Record<string, unknown>;
type MockCall = {
  method: string;
  table: string;
  params: URLSearchParams;
  body: unknown;
  headers: Record<string, string>;
};

const COLUMNS: Record<string, string[]> = {
  mytempo_auth_users: [
    "id",
    "name",
    "email",
    "emailVerified",
    "image",
    "publicId",
    "displayName",
    "namePublic",
    "createdAt",
    "updatedAt",
  ],
  mytempo_auth_sessions: [
    "id",
    "expiresAt",
    "token",
    "createdAt",
    "updatedAt",
    "ipAddress",
    "userAgent",
    "userId",
  ],
  mytempo_auth_accounts: [
    "id",
    "accountId",
    "providerId",
    "userId",
    "accessToken",
    "refreshToken",
    "idToken",
    "accessTokenExpiresAt",
    "refreshTokenExpiresAt",
    "scope",
    "password",
    "createdAt",
    "updatedAt",
  ],
  mytempo_auth_verifications: [
    "id",
    "identifier",
    "value",
    "expiresAt",
    "createdAt",
    "updatedAt",
  ],
  mytempo_accounts: [
    "id",
    "email",
    "password_hash",
    "public_id",
    "display_name",
    "name_is_public",
    "created_at",
    "updated_at",
  ],
  mytempo_account_data: [
    "account_id",
    "settings",
    "progress",
    "brain",
    "automation",
    "updated_at",
  ],
};

const UNIQUE_KEYS: Record<string, string[][]> = {
  mytempo_auth_users: [["id"], ["email"], ["publicId"]],
  mytempo_auth_sessions: [["id"], ["token"]],
  mytempo_auth_accounts: [["id"], ["providerId", "accountId"]],
  mytempo_auth_verifications: [["id"]],
  mytempo_accounts: [["id"], ["email"], ["public_id"]],
  mytempo_account_data: [["account_id"]],
};

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

/* ---------------------------- filter evaluation ---------------------------- */

function splitTop(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inQuotes = false;
  let current = "";
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (inQuotes) {
      current += char;
      if (char === "\\") {
        current += text[index + 1] ?? "";
        index += 1;
      } else if (char === '"') {
        inQuotes = false;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      current += char;
      continue;
    }
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current);
  return parts;
}

function parseFilterValue(raw: string): unknown {
  const text = raw.trim();
  if (text.startsWith('"') && text.endsWith('"')) return JSON.parse(text) as string;
  if (text === "null") return null;
  if (text === "true") return true;
  if (text === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  if (text.startsWith("(") && text.endsWith(")")) {
    return splitTop(text.slice(1, -1)).map(parseFilterValue);
  }
  return text;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function likeMatches(cell: unknown, pattern: string, insensitive: boolean): boolean {
  const source = pattern
    .split("*")
    .map((part) => escapeRegex(part))
    .join(".*");
  return new RegExp(`^${source}$`, insensitive ? "i" : "").test(String(cell ?? ""));
}

function compareValues(cell: unknown, value: unknown): number | null {
  if (cell === null || cell === undefined || value === null || value === undefined) {
    return null;
  }
  if (typeof cell === "number" && typeof value === "number") return cell - value;
  const left = String(cell);
  const right = String(value);
  return left < right ? -1 : left > right ? 1 : 0;
}

function matchesNode(node: string, row: Row): boolean {
  const text = node.trim();
  if (text.startsWith("or(") && text.endsWith(")")) {
    return splitTop(text.slice(3, -1)).some((part) => matchesNode(part, row));
  }
  if (text.startsWith("and(") && text.endsWith(")")) {
    return splitTop(text.slice(4, -1)).every((part) => matchesNode(part, row));
  }
  const firstDot = text.indexOf(".");
  if (firstDot < 0) throw new Error(`Bad filter: ${text}`);
  const field = text.slice(0, firstDot);
  let rest = text.slice(firstDot + 1);
  let negate = false;
  if (rest.startsWith("not.")) {
    negate = true;
    rest = rest.slice(4);
  }
  const secondDot = rest.indexOf(".");
  if (secondDot < 0) throw new Error(`Bad filter: ${text}`);
  const operator = rest.slice(0, secondDot);
  const value = parseFilterValue(rest.slice(secondDot + 1));
  const cell = row[field] ?? null;

  let result: boolean;
  switch (operator) {
    case "eq":
      result = cell === value;
      break;
    case "neq":
      result = cell !== value;
      break;
    case "lt":
    case "lte":
    case "gt":
    case "gte": {
      const order = compareValues(cell, value);
      if (order === null) {
        result = false;
      } else if (operator === "lt") result = order < 0;
      else if (operator === "lte") result = order <= 0;
      else if (operator === "gt") result = order > 0;
      else result = order >= 0;
      break;
    }
    case "in":
      result = Array.isArray(value) && value.some((item) => item === cell);
      break;
    case "is":
      result = cell === value;
      break;
    case "like":
      result = likeMatches(cell, String(value), false);
      break;
    case "ilike":
      result = likeMatches(cell, String(value), true);
      break;
    default:
      throw new Error(`Unsupported filter operator in test mock: ${operator}`);
  }
  return negate ? !result : result;
}

function matchesParams(params: URLSearchParams, row: Row): boolean {
  const and = params.get("and");
  if (!and) return true;
  if (!and.startsWith("(") || !and.endsWith(")")) {
    throw new Error(`Unexpected and filter: ${and}`);
  }
  return splitTop(and.slice(1, -1)).every((part) => matchesNode(part, row));
}

/* ------------------------------- mock server ------------------------------- */

function createSupabaseMock() {
  const tables = new Map<string, Row[]>();
  const calls: MockCall[] = [];
  for (const table of Object.keys(COLUMNS)) tables.set(table, []);

  function rows(table: string): Row[] {
    const list = tables.get(table);
    if (!list) throw new Error(`Unknown table ${table}`);
    return list;
  }

  function conflicts(table: string, candidate: Row): boolean {
    for (const key of UNIQUE_KEYS[table] ?? []) {
      const values = key.map((field) => candidate[field]);
      if (values.some((value) => value === null || value === undefined)) continue;
      const clash = rows(table).some((existing) =>
        key.every((field, index) => existing[field] === values[index]),
      );
      if (clash) return true;
    }
    return false;
  }

  function completeRow(table: string, input: Row): Row {
    const now = new Date().toISOString();
    const row: Row = {};
    for (const column of COLUMNS[table] ?? []) {
      row[column] = column in input ? input[column] : null;
    }
    if (table === "mytempo_auth_users") {
      if (row.emailVerified === null) row.emailVerified = false;
      if (row.displayName === null) row.displayName = "";
      if (row.namePublic === null) row.namePublic = false;
    }
    if ("createdAt" in row && row.createdAt === null) row.createdAt = now;
    if ("updatedAt" in row && row.updatedAt === null) row.updatedAt = now;
    if ("created_at" in row && row.created_at === null) row.created_at = now;
    if ("updated_at" in row && row.updated_at === null) row.updated_at = now;
    return row;
  }

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url,
    );
    const headers: Record<string, string> = {};
    if (init?.headers instanceof Headers) {
      init.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });
    } else if (Array.isArray(init?.headers)) {
      for (const [key, value] of init.headers) headers[key.toLowerCase()] = value;
    } else if (init?.headers) {
      for (const [key, value] of Object.entries(init.headers)) {
        headers[key.toLowerCase()] = String(value);
      }
    }
    const method = (init?.method ?? "GET").toUpperCase();
    const table = url.pathname.replace(/^\/rest\/v1\//, "");
    const params = url.searchParams;
    const bodyText = typeof init?.body === "string" ? init.body : null;
    const body: unknown = bodyText ? JSON.parse(bodyText) : null;
    calls.push({ method, table, params, body, headers });

    if (url.hostname !== "db.example.test") {
      throw new Error(`Unexpected network call: ${url}`);
    }
    if (headers.apikey !== "service-role-test-key") {
      return jsonResponse({ message: "missing key" }, 401);
    }
    if (!tables.has(table)) {
      return jsonResponse(
        { code: "PGRST205", message: `Could not find the table 'public.${table}'` },
        404,
      );
    }

    const prefer = headers.prefer ?? "";
    const wantsRepresentation = prefer.includes("return=representation");

    if (method === "GET") {
      const all = rows(table).filter((row) => matchesParams(params, row));
      const total = all.length;
      let result = [...all];
      const order = params.get("order");
      if (order) {
        const [field, direction] = order.split(".");
        result.sort((a, b) => {
          const left = String(a[field ?? ""] ?? "");
          const right = String(b[field ?? ""] ?? "");
          return (left < right ? -1 : left > right ? 1 : 0) * (direction === "desc" ? -1 : 1);
        });
      }
      const offset = Number(params.get("offset") ?? "0");
      if (Number.isFinite(offset) && offset > 0) result = result.slice(offset);
      const limitRaw = params.get("limit");
      if (limitRaw !== null) {
        const limit = Number(limitRaw);
        if (Number.isFinite(limit) && limit >= 0) result = result.slice(0, limit);
      }
      const range =
        result.length > 0 ? `0-${result.length - 1}/${total}` : `*/${total}`;
      return jsonResponse(result, 200, { "Content-Range": range });
    }

    if (method === "POST") {
      const incoming = Array.isArray(body) ? (body as Row[]) : [body as Row];
      const onConflict = params.get("on_conflict")?.split(",") ?? [];
      const ignoreDuplicates = prefer.includes("resolution=ignore-duplicates");
      const inserted: Row[] = [];
      for (const item of incoming) {
        const row = completeRow(table, item ?? {});
        if (
          onConflict.length > 0 &&
          rows(table).some((existing) =>
            onConflict.every((field) => existing[field] === row[field]),
          )
        ) {
          if (ignoreDuplicates) continue;
          return jsonResponse({ code: "23505", message: "duplicate key" }, 409);
        }
        if (conflicts(table, row)) {
          if (ignoreDuplicates) continue;
          return jsonResponse({ code: "23505", message: "duplicate key" }, 409);
        }
        rows(table).push(row);
        inserted.push(row);
      }
      if (!wantsRepresentation) return new Response(null, { status: 201 });
      return jsonResponse(inserted, 201);
    }

    if (method === "PATCH") {
      const updated: Row[] = [];
      for (const row of rows(table)) {
        if (!matchesParams(params, row)) continue;
        Object.assign(row, body as Row);
        updated.push(row);
      }
      if (!wantsRepresentation) return new Response(null, { status: 204 });
      return jsonResponse(updated, 200);
    }

    if (method === "DELETE") {
      const tableRows = rows(table);
      const removed = tableRows.filter((row) => matchesParams(params, row));
      tables.set(
        table,
        tableRows.filter((row) => !matchesParams(params, row)),
      );
      if (!wantsRepresentation) return new Response(null, { status: 204 });
      return jsonResponse(removed, 200);
    }

    throw new Error(`Unexpected method ${method}`);
  });

  return { fetchMock, calls, tables };
}

let supabase: ReturnType<typeof createSupabaseMock>;

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key");
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret-that-is-long-enough-1234");
  vi.stubEnv("GOOGLE_CLIENT_ID", "");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
  supabase = createSupabaseMock();
  vi.stubGlobal("fetch", supabase.fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/* --------------------------------- helpers --------------------------------- */

function baseHeaders(extra: Record<string, string> = {}): Headers {
  return new Headers({
    host: "zone2.fyi",
    origin: ORIGIN,
    "x-forwarded-proto": "https",
    "cf-connecting-ip": "203.0.113.9",
    "user-agent": "vitest-browser",
    ...extra,
  });
}

function applySetCookies(jar: Map<string, string>, headers: Headers): void {
  const values =
    typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : [headers.get("set-cookie") ?? ""].filter(Boolean);
  for (const value of values) {
    const [pair, ...attributes] = value.split(";");
    const name = pair?.split("=")[0]?.trim();
    if (!name) continue;
    const cookieValue = pair!.slice(pair!.indexOf("=") + 1).trim();
    const expires = attributes.some((part) =>
      /expires=thu,\s*01 jan 1970/i.test(part.trim()),
    );
    if (!cookieValue || expires) jar.delete(name);
    else jar.set(name, cookieValue);
  }
}

function cookieHeader(jar: Map<string, string>): string {
  return [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
}

function dbCalls() {
  return supabase.calls.filter((call) => call.table.startsWith("mytempo_auth_"));
}

async function signupSam(jar: Map<string, string>) {
  const { getAuth } = await import("@/lib/auth");
  const auth = getAuth();
  const result = await auth.api.signUpEmail({
    body: { name: "Sam", email: "Sam@Example.COM", password: PASSWORD },
    headers: baseHeaders(),
    returnHeaders: true,
  });
  applySetCookies(jar, result.headers);
  return { auth, result };
}

/* ---------------------------------- tests ---------------------------------- */

describe("Better Auth account info helpers", () => {
  it("maps Better Auth users only when id, email, and public ID are valid", () => {
    expect(
      accountInfoFromAuthUser({
        id: "11111111-1111-4111-8111-111111111111",
        email: " Sam@Example.COM ",
        publicId: "z2-me234567",
        displayName: "  Sam   Lee ",
        namePublic: true,
      }),
    ).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      email: "sam@example.com",
      publicId: "Z2-ME234567",
      displayName: "Sam Lee",
      namePublic: true,
    });
    expect(accountInfoFromAuthUser(null)).toBeNull();
    expect(
      accountInfoFromAuthUser({
        id: "not-a-uuid",
        email: "sam@example.com",
        publicId: "Z2-ME234567",
      }),
    ).toBeNull();
    expect(
      accountInfoFromAuthUser({
        id: "11111111-1111-4111-8111-111111111111",
        email: "sam@example.com",
        publicId: "bad",
      }),
    ).toBeNull();
  });

  it("reads Google OAuth settings only when both values look valid", () => {
    expect(isGoogleAuthConfigured()).toBe(false);
    expect(getGoogleAuthConfig()).toBeNull();
    vi.stubEnv("GOOGLE_CLIENT_ID", "1234567890-abc123.apps.googleusercontent.com");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "GOCSPX-test-secret-value");
    expect(isGoogleAuthConfigured()).toBe(true);
    expect(getGoogleAuthConfig()).toEqual({
      clientId: "1234567890-abc123.apps.googleusercontent.com",
      clientSecret: "GOCSPX-test-secret-value",
    });
    vi.stubEnv("GOOGLE_CLIENT_ID", "bad id with spaces");
    expect(isGoogleAuthConfigured()).toBe(false);
  });
});

describe("Better Auth email and password over the Supabase REST adapter", () => {
  it("signs up with a scrypt hash, public ID, cookie cache, and provisioned app rows", async () => {
    const jar = new Map<string, string>();
    const { auth, result } = await signupSam(jar);

    const user = result.response.user as Record<string, unknown>;
    expect(user.email).toBe("sam@example.com");
    expect(user.publicId).toMatch(PUBLIC_ID_PATTERN);
    expect(user.displayName).toBe("");
    expect(user.namePublic).toBe(false);
    expect(typeof user.id).toBe("string");

    // Cookies: signed session token plus compact session data cache.
    expect(jar.has("zone2.session_token")).toBe(true);
    expect(jar.has("zone2.session_data")).toBe(true);
    expect(jar.has("zone2.account_data")).toBe(false);

    // Stored rows: Better Auth user, credential account, session, app rows.
    const users = supabase.tables.get("mytempo_auth_users")!;
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({
      id: user.id,
      email: "sam@example.com",
      publicId: user.publicId,
      displayName: "",
      namePublic: false,
      emailVerified: false,
    });

    const accounts = supabase.tables.get("mytempo_auth_accounts")!;
    expect(accounts).toHaveLength(1);
    const storedHash = String(accounts[0]!.password);
    expect(accounts[0]).toMatchObject({
      userId: user.id,
      providerId: "credential",
      accountId: user.id,
    });
    // Same scrypt format as the old accounts, so migrated hashes keep working.
    expect(storedHash.startsWith("scrypt$32768$8$1$")).toBe(true);
    expect(storedHash).not.toContain(PASSWORD);

    const sessions = supabase.tables.get("mytempo_auth_sessions")!;
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      userId: user.id,
      ipAddress: "203.0.113.9",
      userAgent: "vitest-browser",
    });
    const expiresAt = new Date(String(sessions[0]!.expiresAt)).getTime();
    expect(expiresAt - Date.now()).toBeGreaterThan(29 * 24 * 60 * 60 * 1000);

    const appAccounts = supabase.tables.get("mytempo_accounts")!;
    expect(appAccounts).toHaveLength(1);
    expect(appAccounts[0]).toMatchObject({
      id: user.id,
      email: "sam@example.com",
      public_id: user.publicId,
      password_hash: PLACEHOLDER_HASH,
      display_name: "",
      name_is_public: false,
    });
    expect(JSON.stringify(appAccounts[0])).not.toContain(PASSWORD);

    const appData = supabase.tables.get("mytempo_account_data")!;
    expect(appData).toHaveLength(1);
    expect(appData[0]).toMatchObject({ account_id: user.id, automation: [] });
    expect(appData[0]!.settings).toBeTruthy();
    expect(appData[0]!.progress).toBeTruthy();
    expect(appData[0]!.brain).toBeTruthy();

    // Auth queries select named columns instead of pulling whole rows.
    for (const call of dbCalls()) {
      expect(call.params.get("select") ?? "").not.toBe("*");
      expect(call.params.get("select") ?? "").not.toContain("*, ");
    }

    // Reading the session from the cookie cache costs no Supabase requests.
    const before = dbCalls().length;
    const cached = await auth.api.getSession({
      headers: new Headers({ cookie: cookieHeader(jar) }),
    });
    expect(dbCalls().length).toBe(before);
    expect(cached?.user.email).toBe("sam@example.com");
    expect(accountInfoFromAuthUser(cached?.user)).toMatchObject({
      id: user.id,
      email: "sam@example.com",
      publicId: user.publicId,
      displayName: "",
      namePublic: false,
    });
  });

  it("rejects duplicate emails and wrong passwords without leaking which part failed", async () => {
    const jar = new Map<string, string>();
    const { auth } = await signupSam(jar);

    await expect(
      auth.api.signUpEmail({
        body: { name: "Other", email: "SAM@example.com", password: PASSWORD },
        headers: baseHeaders(),
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      body: { code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" },
    });

    await expect(
      auth.api.signInEmail({
        body: { email: "sam@example.com", password: "wrong password" },
        headers: baseHeaders(),
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      body: { code: "INVALID_EMAIL_OR_PASSWORD" },
    });

    await expect(
      auth.api.signInEmail({
        body: { email: "missing@example.com", password: PASSWORD },
        headers: baseHeaders(),
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      body: { code: "INVALID_EMAIL_OR_PASSWORD" },
    });

    const signInJar = new Map<string, string>();
    const good = await auth.api.signInEmail({
      body: { email: "SAM@example.com", password: PASSWORD },
      headers: baseHeaders(),
      returnHeaders: true,
    });
    applySetCookies(signInJar, good.headers);
    expect(good.response.user.email).toBe("sam@example.com");
    expect(signInJar.has("zone2.session_token")).toBe(true);
    expect(supabase.tables.get("mytempo_auth_sessions")!.length).toBe(2);
  });

  it("verifies migrated scrypt hashes copied from mytempo_accounts", async () => {
    const { getAuth } = await import("@/lib/auth");
    const auth = getAuth();
    const userId = "22222222-2222-4222-8222-222222222222";
    const migratedHash = await hashPassword(PASSWORD);
    // Migration backfill joins mytempo_accounts to mytempo_auth_users on id and
    // copies password_hash as the credential account password.
    supabase.tables.get("mytempo_auth_users")!.push({
      id: userId,
      name: "Legacy Athlete",
      email: "legacy@example.com",
      emailVerified: false,
      image: null,
      publicId: "Z2-LEGACY23",
      displayName: "Legacy Athlete",
      namePublic: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    supabase.tables.get("mytempo_auth_accounts")!.push({
      id: "33333333-3333-4333-8333-333333333333",
      accountId: userId,
      providerId: "credential",
      userId,
      password: migratedHash,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    supabase.tables.get("mytempo_accounts")!.push({
      id: userId,
      email: "legacy@example.com",
      password_hash: migratedHash,
      public_id: "Z2-LEGACY23",
      display_name: "Legacy Athlete",
      name_is_public: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const jar = new Map<string, string>();
    const result = await auth.api.signInEmail({
      body: { email: "legacy@example.com", password: PASSWORD },
      headers: baseHeaders(),
      returnHeaders: true,
    });
    applySetCookies(jar, result.headers);
    expect(result.response.user.id).toBe(userId);
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cookieHeader(jar) }),
    });
    expect(accountInfoFromAuthUser(session?.user)).toEqual({
      id: userId,
      email: "legacy@example.com",
      publicId: "Z2-LEGACY23",
      displayName: "Legacy Athlete",
      namePublic: true,
    });
    // Signing in does not duplicate the linked credential account.
    expect(supabase.tables.get("mytempo_auth_accounts")!.length).toBe(1);
  });

  it("updates the profile through Better Auth and refreshes the cached session", async () => {
    const jar = new Map<string, string>();
    const { auth, result } = await signupSam(jar);
    const userId = result.response.user.id;

    const updateJar = new Map(jar);
    const update = await auth.api.updateUser({
      body: { displayName: "  Sam   Lee ", namePublic: true },
      headers: new Headers({ cookie: cookieHeader(jar) }),
      returnHeaders: true,
    });
    applySetCookies(updateJar, update.headers);

    expect(update.response).toMatchObject({ status: true });
    const before = dbCalls().length;
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cookieHeader(updateJar) }),
    });
    expect(dbCalls().length).toBe(before);
    expect(accountInfoFromAuthUser(session?.user)).toMatchObject({
      id: userId,
      displayName: "Sam Lee",
      namePublic: true,
    });
    expect(supabase.tables.get("mytempo_auth_users")![0]).toMatchObject({
      displayName: "Sam Lee",
      namePublic: true,
    });
  });

  it("signs out by deleting the session row and clearing its cookies", async () => {
    const jar = new Map<string, string>();
    const { auth } = await signupSam(jar);
    const before = dbCalls().length;

    const signOut = await auth.api.signOut({
      headers: new Headers({ cookie: cookieHeader(jar) }),
      returnHeaders: true,
    });
    expect(signOut.response).toMatchObject({ success: true });
    expect(supabase.tables.get("mytempo_auth_sessions")!).toHaveLength(0);
    expect(dbCalls().length).toBeGreaterThan(before);

    const cleared = signOut.headers
      .getSetCookie()
      .join("\n");
    expect(cleared).toContain("zone2.session_token=");
    expect(cleared).toContain("zone2.session_data=");
    expect(cleared).toMatch(/Max-Age=0/i);
  });

  it("keeps Google (Gmail) off until configured, then builds the zone2.fyi callback", async () => {
    const { getAuth } = await import("@/lib/auth");
    const withoutGoogle = getAuth();
    expect(Object.keys(withoutGoogle.options.socialProviders ?? {})).toEqual([]);

    vi.stubEnv("GOOGLE_CLIENT_ID", "1234567890-abc123.apps.googleusercontent.com");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "GOCSPX-test-secret-value");
    const withGoogle = getAuth();
    // Existing email accounts are unverified locally, so Gmail linking on a
    // matching address must stay allowed for the trusted Google provider.
    expect(withGoogle.options.account?.accountLinking).toMatchObject({
      enabled: true,
      trustedProviders: ["google"],
      requireLocalEmailVerified: false,
    });
    expect(withGoogle.options.onAPIError?.errorURL).toBe("/login");

    const jar = new Map<string, string>();
    const started = await withGoogle.api.signInSocial({
      body: { provider: "google", callbackURL: "/onboarding" },
      headers: baseHeaders(),
      returnHeaders: true,
    });
    applySetCookies(jar, started.headers);
    expect(started.response.redirect).toBe(true);
    expect(started.response.url).toBeTruthy();
    const url = new URL(started.response.url ?? "");
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("client_id")).toBe(
      "1234567890-abc123.apps.googleusercontent.com",
    );
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://zone2.fyi/api/auth/callback/google",
    );
    expect(url.searchParams.get("prompt")).toBe("select_account");
    expect(url.searchParams.get("state")).toBeTruthy();
    // OAuth state lives in a cookie, so no verification table row is written.
    expect(supabase.tables.get("mytempo_auth_verifications")!).toHaveLength(0);
  });
});

describe("Better Auth route handler", () => {
  it("serves the session from cookies through the Next.js catch-all route", async () => {
    const jar = new Map<string, string>();
    const { result } = await signupSam(jar);
    const { GET } = await import("@/app/api/auth/[...all]/route");

    const before = dbCalls().length;
    const response = await GET(
      new Request("https://zone2.fyi/api/auth/get-session", {
        headers: { cookie: cookieHeader(jar) },
      }),
    );
    expect(response.status).toBe(200);
    expect(dbCalls().length).toBe(before);
    const body = (await response.json()) as {
      user: { email: string; publicId: string };
      session: { userId: string };
    };
    expect(body.user.email).toBe("sam@example.com");
    expect(body.user.publicId).toBe(result.response.user.publicId);

    const anonymous = await GET(
      new Request("https://zone2.fyi/api/auth/get-session"),
    );
    expect(await anonymous.json()).toBeNull();
  });
});
