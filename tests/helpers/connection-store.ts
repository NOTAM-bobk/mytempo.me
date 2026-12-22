import { vi } from "vitest";
/**
 * In-memory Supabase PostgREST stand-in for connection key tests. Handles the
 * small subset of tables the key storage and account deletion routes touch.
 */
type StoredCall = {
  method: string;
  path: string;
  query: URLSearchParams;
  bodyText: string | null;
};

const state = {
  keys: new Map<string, string>(),
  saved: [] as { accountId: string; ciphertext: string }[],
  deleted: 0,
  requests: [] as StoredCall[],
};

export function resetConnectionStore(): void {
  state.keys.clear();
  state.saved = [];
  state.deleted = 0;
  state.requests = [];
}

export function installSupabaseStore(): void {
  vi.stubEnv("SUPABASE_URL", "https://db.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key-1234567890");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url,
      );
      const method = (init?.method ?? "GET").toUpperCase();
      const query = url.searchParams;
      const bodyText = typeof init?.body === "string" ? init.body : null;
      state.requests.push({
        method,
        path: url.pathname.replace(/^\/rest\/v1/, ""),
        query,
        bodyText,
      });
      const table = url.pathname.split("/").filter(Boolean).pop() ?? "";

      if (table === "mytempo_account_connections") {
        if (method === "GET") {
          const filter = query.get("account_id") ?? "";
          const id = filter.startsWith("eq.") ? filter.slice(3) : "";
          const ciphertext = state.keys.get(id);
          return json(ciphertext ? [{ ciphertext }] : []);
        }
        if (method === "POST" || method === "PATCH") {
          const body = bodyText ? (JSON.parse(bodyText) as Record<string, unknown>) : {};
          const accountId = String(body.account_id ?? "");
          const ciphertext = String(body.ciphertext ?? "");
          state.keys.set(accountId, ciphertext);
          state.saved.push({ accountId, ciphertext });
          return new Response(null, { status: 204 });
        }
        if (method === "DELETE") {
          const filter = query.get("account_id") ?? "";
          const id = filter.startsWith("eq.") ? filter.slice(3) : "";
          state.keys.delete(id);
          state.deleted += 1;
          return new Response(null, { status: 204 });
        }
      }

      if (method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      return json([]);
    }),
  );
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export async function seedConnectionKeys(
  accountId: string,
  keys: Parameters<typeof import("@/lib/account/connections").sealConnectionKeys>[0],
): Promise<void> {
  const { sealConnectionKeys } = await import("@/lib/account/connections");
  state.keys.set(accountId, await sealConnectionKeys(keys));
}

export function deleteConnectionKeysInTest(accountId: string): boolean {
  return !state.keys.has(accountId);
}

export async function getConnectionKeysCalls(): Promise<{
  saved: { accountId: string; ciphertext: string }[];
  deleted: number;
  requests: StoredCall[];
}> {
  return {
    saved: [...state.saved],
    deleted: state.deleted,
    requests: [...state.requests],
  };
}
