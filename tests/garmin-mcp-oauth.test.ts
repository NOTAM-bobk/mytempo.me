import { describe, expect, it } from "vitest";
import {
  buildGarminMcpAuthorizeUrl,
  createPkcePair,
  discoverGarminMcpOAuth,
  exchangeGarminMcpOAuthCode,
  GarminMcpOAuthError,
  normalizeOAuthUrl,
  registerGarminMcpOAuthClient,
} from "@/lib/garmin-mcp/oauth";
import {
  createOAuthStateToken,
  readOAuthStateToken,
} from "@/lib/garmin-mcp/oauth-state";
import {
  getGarminMcpPreset,
  GARMIN_MCP_PRESETS,
  isOAuthGarminMcpUrl,
  MISSING_MCP_URL,
  GARMIN_COMMUNITY_MCP_URL,
} from "@/lib/garmin-mcp/presets";

const MCP_URL = "https://missing.example.com/garmin/mcp";
const CALLBACK = "https://splitline.example.com/api/garmin-mcp/oauth/callback";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function makeOAuthFetch() {
  const requests: { url: string; method: string; body: string | null; auth: string | null }[] =
    [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    requests.push({
      url,
      method: init?.method ?? "GET",
      body: typeof init?.body === "string" ? init.body : null,
      auth: new Headers(init?.headers).get("authorization"),
    });
    if (url.endsWith("/.well-known/oauth-protected-resource/garmin/mcp")) {
      return json({
        resource: MCP_URL,
        authorization_servers: ["https://missing.example.com/garmin"],
      });
    }
    if (
      url ===
      "https://missing.example.com/.well-known/oauth-authorization-server/garmin"
    ) {
      return json({
        issuer: "https://missing.example.com/garmin",
        authorization_endpoint: "https://missing.example.com/garmin/oauth/authorize",
        token_endpoint: "https://missing.example.com/garmin/oauth/token",
        registration_endpoint: "https://missing.example.com/garmin/oauth/register",
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["client_secret_post"],
      });
    }
    if (url.endsWith("/oauth/register")) {
      return json(
        { client_id: "client-123", client_secret: "secret-456" },
        201,
      );
    }
    if (url.endsWith("/oauth/token")) {
      return json({ access_token: "access-token-123456", token_type: "Bearer" });
    }
    return json({ error: "not_found" }, 404);
  }) as typeof fetch;
  return { fetchImpl, requests };
}

describe("Garmin MCP presets", () => {
  it("offers Garmin Community MCP, MissingMCP, Garmin MCP, and a custom server", () => {
    const ids = GARMIN_MCP_PRESETS.map((preset) => preset.id);
    expect(ids).toEqual(["community", "missing", "garmin", "custom"]);
    expect(getGarminMcpPreset("community").url).toBe(GARMIN_COMMUNITY_MCP_URL);
    expect(getGarminMcpPreset("missing")).toMatchObject({
      url: "https://missingmcp.com/garmin/mcp",
      auth: "oauth",
      writeAccess: true,
    });
    expect(getGarminMcpPreset("garmin")).toMatchObject({
      url: null,
      auth: "url",
      writeAccess: false,
    });
    expect(getGarminMcpPreset("garmin").placeholderUrl).toContain(
      "https://garminmcp.com/u/",
    );
    for (const preset of GARMIN_MCP_PRESETS) {
      expect(preset.name.length).toBeGreaterThan(0);
      expect(preset.steps.length).toBeGreaterThanOrEqual(3);
      if (preset.linkUrl) {
        expect(new URL(preset.linkUrl).protocol).toBe("https:");
      }
    }
  });

  it("detects MissingMCP hosts for browser sign-in", () => {
    expect(isOAuthGarminMcpUrl(MISSING_MCP_URL)).toBe(true);
    expect(isOAuthGarminMcpUrl("https://mcp.garmincommunitymcp.com/mcp")).toBe(
      false,
    );
    expect(isOAuthGarminMcpUrl("not a url")).toBe(false);
  });
});

describe("Garmin MCP OAuth discovery and registration", () => {
  it("discovers MissingMCP-style metadata and registers a client", async () => {
    const { fetchImpl, requests } = makeOAuthFetch();
    const server = await discoverGarminMcpOAuth(MCP_URL, { fetchImpl });
    expect(server).toMatchObject({
      issuer: "https://missing.example.com/garmin",
      authorizationEndpoint: "https://missing.example.com/garmin/oauth/authorize",
      tokenEndpoint: "https://missing.example.com/garmin/oauth/token",
      registrationEndpoint: "https://missing.example.com/garmin/oauth/register",
      resource: MCP_URL,
    });

    const client = await registerGarminMcpOAuthClient(server, CALLBACK, {
      fetchImpl,
    });
    expect(client).toEqual({
      clientId: "client-123",
      clientSecret: "secret-456",
      tokenAuthMethod: "client_secret_post",
    });
    const registerRequest = requests.find((request) =>
      request.url.endsWith("/oauth/register"),
    );
    expect(registerRequest?.method).toBe("POST");
    expect(JSON.parse(registerRequest?.body ?? "{}")).toEqual({
      client_name: "mytempo.me",
      redirect_uris: [CALLBACK],
      grant_types: ["authorization_code"],
      response_types: ["code"],
      token_endpoint_auth_method: "client_secret_post",
    });
  });

  it("builds an authorization URL with PKCE S256, state, and resource", async () => {
    const { fetchImpl } = makeOAuthFetch();
    const server = await discoverGarminMcpOAuth(MCP_URL, { fetchImpl });
    const pkce = await createPkcePair();
    expect(pkce.verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    expect(pkce.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(pkce.state).toMatch(/^[A-Za-z0-9_-]{16,}$/);

    const url = new URL(
      buildGarminMcpAuthorizeUrl({
        server,
        clientId: "client-123",
        redirectUri: CALLBACK,
        state: pkce.state,
        codeChallenge: pkce.challenge,
      }),
    );
    expect(url.origin + url.pathname).toBe(
      "https://missing.example.com/garmin/oauth/authorize",
    );
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe("client-123");
    expect(url.searchParams.get("redirect_uri")).toBe(CALLBACK);
    expect(url.searchParams.get("code_challenge")).toBe(pkce.challenge);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("state")).toBe(pkce.state);
    expect(url.searchParams.get("resource")).toBe(MCP_URL);
  });

  it("fails cleanly when metadata is missing or unsafe", async () => {
    const missing = (async () => json({}, 404)) as unknown as typeof fetch;
    await expect(
      discoverGarminMcpOAuth(MCP_URL, { fetchImpl: missing }),
    ).rejects.toMatchObject({ kind: "discovery" });

    const unsafe = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("oauth-protected-resource")) {
        return json({
          resource: MCP_URL,
          authorization_servers: ["http://127.0.0.1:9999"],
        });
      }
      return json({}, 404);
    }) as unknown as typeof fetch;
    await expect(
      discoverGarminMcpOAuth(MCP_URL, { fetchImpl: unsafe }),
    ).rejects.toBeInstanceOf(GarminMcpOAuthError);
  });

  it("blocks private OAuth endpoints before any request", () => {
    expect(() => normalizeOAuthUrl("http://127.0.0.1/oauth")).toThrow(
      GarminMcpOAuthError,
    );
    expect(() => normalizeOAuthUrl("https://10.0.0.4/oauth")).toThrow(
      GarminMcpOAuthError,
    );
    expect(normalizeOAuthUrl("https://missing.example.com/oauth")).toBe(
      "https://missing.example.com/oauth",
    );
  });
});

describe("Garmin MCP OAuth token exchange", () => {
  it("posts the code and verifier with the client credentials", async () => {
    const { fetchImpl, requests } = makeOAuthFetch();
    const result = await exchangeGarminMcpOAuthCode(
      {
        tokenEndpoint: "https://missing.example.com/garmin/oauth/token",
        clientId: "client-123",
        clientSecret: "secret-456",
        code: "auth-code",
        redirectUri: CALLBACK,
        codeVerifier: "verifier-abcdefghijklmnopqrstuvwxyz0123456789",
        resource: MCP_URL,
      },
      { fetchImpl },
    );
    expect(result.accessToken).toBe("access-token-123456");
    const tokenRequest = requests.find((request) =>
      request.url.endsWith("/oauth/token"),
    );
    const form = new URLSearchParams(tokenRequest?.body ?? "");
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(form.get("code")).toBe("auth-code");
    expect(form.get("client_id")).toBe("client-123");
    expect(form.get("client_secret")).toBe("secret-456");
    expect(form.get("redirect_uri")).toBe(CALLBACK);
    expect(form.get("resource")).toBe(MCP_URL);
    expect(form.get("code_verifier")).toBeTruthy();
  });

  it("throws a token error when the exchange is rejected", async () => {
    const rejected = (async () =>
      json({ error: "invalid_grant" }, 400)) as unknown as typeof fetch;
    await expect(
      exchangeGarminMcpOAuthCode(
        {
          tokenEndpoint: "https://missing.example.com/oauth/token",
          clientId: "client-123",
          code: "bad",
          redirectUri: CALLBACK,
          codeVerifier: "verifier-abcdefghijklmnopqrstuvwxyz0123456789",
        },
        { fetchImpl: rejected },
      ),
    ).rejects.toMatchObject({ kind: "token" });
  });
});

describe("Garmin MCP OAuth state cookie token", () => {
  const baseState = {
    state: "state-1234567890abcdef",
    verifier: "verifier-abcdefghijklmnopqrstuvwxyz0123456789",
    mcpUrl: MCP_URL,
    redirectUri: CALLBACK,
    tokenEndpoint: "https://missing.example.com/garmin/oauth/token",
    clientId: "client-123",
    clientSecret: "secret-456",
    tokenAuthMethod: "client_secret_post" as const,
    resource: MCP_URL,
  };

  it("round-trips the pending sign-in and rejects expired or tampered tokens", async () => {
    const now = 1_800_000_000_000;
    const sealed = await createOAuthStateToken(baseState, now);
    expect(sealed.startsWith("v1.")).toBe(true);
    const opened = await readOAuthStateToken(sealed, now + 1_000);
    expect(opened).toMatchObject(baseState);
    expect(await readOAuthStateToken(sealed, now + 11 * 60 * 1000)).toBeNull();
    expect(await readOAuthStateToken(`${sealed}x`, now)).toBeNull();
    expect(await readOAuthStateToken("garbage", now)).toBeNull();
  });
});
