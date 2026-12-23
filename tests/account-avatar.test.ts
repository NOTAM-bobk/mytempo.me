import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  DELETE as deleteAvatar,
  GET as getAvatar,
  PUT as putAvatar,
} from "@/app/api/account/avatar/route";
import { loadAccountAvatar } from "@/lib/account/server-data";
import {
  createSessionToken,
  readSessionToken,
  type SessionPayload,
} from "@/lib/session";

let mockSession: SessionPayload | null = null;

vi.mock("@/lib/session-server", () => ({
  readSessionFromCookies: vi.fn(async () => mockSession),
  requireSession: vi.fn(async () => mockSession),
}));

const ORIGIN = "http://localhost:3000";
const ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";
const AVATAR =
  "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

type FetchCall = {
  url: URL;
  method: string;
  body: Record<string, unknown> | null;
};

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
      const bodyText = typeof init?.body === "string" ? init.body : null;
      const call: FetchCall = {
        url,
        method: (init?.method ?? "GET").toUpperCase(),
        body: bodyText
          ? (JSON.parse(bodyText) as Record<string, unknown>)
          : null,
      };
      calls.push(call);
      return handler(call);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, calls };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function signIn(): Promise<void> {
  mockSession = await readSessionToken(
    await createSessionToken({
      account: {
        id: ACCOUNT_ID,
        email: "sam@example.com",
        publicId: "Z2-ME234567",
        displayName: "Sam Lee",
        namePublic: true,
      },
    }),
  );
}

function makeRequest(options: {
  method: string;
  body?: unknown;
  origin?: string;
}): NextRequest {
  const headers = new Headers({
    host: "localhost:3000",
    "cf-connecting-ip": "203.0.113.9",
  });
  if (options.origin !== undefined) headers.set("origin", options.origin);
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  return new NextRequest(`${ORIGIN}/api/account/avatar`, {
    method: options.method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://db.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key-1234567890");
  mockSession = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  mockSession = null;
});

describe("account profile icon route", () => {
  it("saves the icon to the account data row and clears it on delete", async () => {
    const { calls } = installFetch((call) =>
      call.method === "GET"
        ? json([])
        : new Response(null, { status: 204 }),
    );
    await signIn();

    const saved = await putAvatar(
      makeRequest({
        method: "PUT",
        origin: ORIGIN,
        body: { avatar: AVATAR },
      }),
    );
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ ok: true });
    expect(saved.headers.get("cache-control")).toBe("no-store");
    const upsert = calls.find((call) => call.method === "POST");
    expect(upsert?.url.pathname).toBe("/rest/v1/mytempo_account_data");
    expect(upsert?.url.searchParams.get("on_conflict")).toBe("account_id");
    expect(upsert?.body).toMatchObject({
      account_id: ACCOUNT_ID,
      avatar: AVATAR,
    });

    const cleared = await deleteAvatar(
      makeRequest({ method: "DELETE", origin: ORIGIN }),
    );
    expect(cleared.status).toBe(200);
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.url.searchParams.get("account_id")).toBe(`eq.${ACCOUNT_ID}`);
    expect(patch?.body).toMatchObject({ avatar: null });
  });

  it("rejects bad images, missing accounts, and cross-site requests", async () => {
    const { fetchMock } = installFetch(
      () => new Response(null, { status: 204 }),
    );
    await signIn();

    for (const bad of [
      "https://example.com/avatar.png",
      "data:text/html;base64,PHNjcmlwdD4=",
      `data:image/png;base64,${"A".repeat(700_001)}`,
      null,
    ]) {
      const response = await putAvatar(
        makeRequest({
          method: "PUT",
          origin: ORIGIN,
          body: { avatar: bad },
        }),
      );
      expect(response.status).toBe(400);
    }
    const crossSite = await putAvatar(
      makeRequest({
        method: "PUT",
        origin: "https://evil.example",
        body: { avatar: AVATAR },
      }),
    );
    expect(crossSite.status).toBe(403);
    mockSession = null;
    const anonymous = await putAvatar(
      makeRequest({ method: "PUT", origin: ORIGIN, body: { avatar: AVATAR } }),
    );
    expect(anonymous.status).toBe(401);
    const anonymousDelete = await deleteAvatar(
      makeRequest({ method: "DELETE", origin: ORIGIN }),
    );
    expect(anonymousDelete.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the saved icon to the signed-in account only", async () => {
    const { calls } = installFetch(() => json([{ avatar: AVATAR }]));
    const anonymous = await getAvatar();
    expect(anonymous.status).toBe(401);
    expect(calls).toHaveLength(0);

    mockSession = await readSessionToken(
      await createSessionToken({
        account: {
          id: "22222222-2222-4222-8222-222222222222",
          email: "get@example.com",
          publicId: "Z2-GET23456",
          displayName: "Get Tester",
          namePublic: false,
        },
      }),
    );
    const response = await getAvatar();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true, avatar: AVATAR });
    expect(calls[0]?.url.pathname).toBe("/rest/v1/mytempo_account_data");

    installFetch(() =>
      json([{ avatar: "data:text/html;base64,PHNjcmlwdD4=" }]),
    );
    const unsafe = await getAvatar();
    expect(unsafe.status).toBe(200);
    expect(await unsafe.json()).toEqual({ ok: true, avatar: null });
  });

  it("loads only a safe saved icon for server rendering", async () => {
    installFetch(() => json([{ avatar: AVATAR }]));
    await expect(loadAccountAvatar(ACCOUNT_ID)).resolves.toBe(AVATAR);

    installFetch(() =>
      json([{ avatar: "data:text/html;base64,PHNjcmlwdD4=" }]),
    );
    await expect(loadAccountAvatar(ACCOUNT_ID)).resolves.toBeNull();

    installFetch(() => json([]));
    await expect(loadAccountAvatar(ACCOUNT_ID)).resolves.toBeNull();

    installFetch(() => json({ message: "boom" }, 500));
    await expect(loadAccountAvatar(ACCOUNT_ID)).resolves.toBeNull();
  });
});
