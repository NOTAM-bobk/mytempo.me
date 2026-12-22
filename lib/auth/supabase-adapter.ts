import { createAdapterFactory } from "better-auth/adapters";

/**
 * Better Auth database adapter for zone2.fyi that talks to Supabase through
 * the PostgREST API (fetch). HTTP requests work the same on Vercel and
 * Cloudflare Workers, need no database password or Postgres connection pool,
 * and use the same server-only service role key as the rest of the app.
 *
 * Tables live in the public schema with row level security on and no public
 * policies. Better Auth model names are mapped to mytempo_auth_* tables in
 * lib/auth.ts.
 */

const AUTH_TABLE_PATTERN =
  /^mytempo_auth_(users|sessions|accounts|verifications)$/;
const FIELD_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const REQUEST_TIMEOUT_MS = 10_000;

type AuthStoreConfig = { url: string; key: string };

function storeConfig(): AuthStoreConfig | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!rawUrl || !key) return null;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return { url: rawUrl.replace(/\/+$/, ""), key };
  } catch {
    return null;
  }
}

type AdapterWhere = {
  field: string;
  value?: unknown;
  operator?: string;
  connector?: "AND" | "OR";
  mode?: "sensitive" | "insensitive";
};

type RestResult = {
  rows: Record<string, unknown>[];
  contentRange: string | null;
};

function tablePath(model: string): string {
  if (!AUTH_TABLE_PATTERN.test(model)) {
    throw new Error("Account storage received an unknown auth table.");
  }
  return model;
}

function fieldName(field: string): string {
  if (!FIELD_PATTERN.test(field)) {
    throw new Error("Account storage received an invalid field name.");
  }
  return field;
}

/**
 * Columns Better Auth may read from each auth table. Selecting these named
 * columns instead of * keeps every auth query to the fields that table holds.
 */
const AUTH_MODEL_COLUMNS: Record<string, readonly string[]> = {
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
};

/**
 * Build the PostgREST select list. Better Auth may ask for certain fields;
 * those are honored, and anything outside the table's columns is dropped.
 * camelCase columns keep their case only when double-quoted in PostgREST.
 */
function selectColumns(model: string, select?: readonly string[]): string {
  const allowed = AUTH_MODEL_COLUMNS[model];
  if (!allowed) return "*";
  const requested =
    select && select.length > 0
      ? select.filter((field) => allowed.includes(field))
      : allowed;
  const fields = requested.length > 0 ? requested : allowed;
  return fields
    .map((field) => {
      const name = fieldName(field);
      return /^[a-z_][a-z0-9_]*$/.test(name) ? name : `"${name}"`;
    })
    .join(",");
}

async function restRequest(
  model: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    params?: URLSearchParams;
    body?: unknown;
    prefer?: string;
  } = {},
): Promise<RestResult> {
  const config = storeConfig();
  if (!config) {
    throw new Error(
      "Account storage is not set up on this server. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }
  const table = tablePath(model);
  const query = options.params?.toString() ?? "";
  const url = `${config.url}/rest/v1/${table}${query ? `?${query}` : ""}`;
  const headers: Record<string, string> = {
    apikey: config.key,
    Authorization: `Bearer ${config.key}`,
    Accept: "application/json",
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.prefer) headers.Prefer = options.prefer;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    throw new Error("Account storage could not be reached. Try again.");
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text().catch(() => "");
  if (!response.ok) {
    if (
      response.status === 404 ||
      /PGRST205|42P01|does not exist/i.test(text)
    ) {
      throw new Error(
        "Account storage is not ready. Run the latest Supabase migration, then try again.",
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        "Account storage rejected the server key. Check SUPABASE_SERVICE_ROLE_KEY.",
      );
    }
    if (response.status === 409) {
      throw new Error("That account record already exists.");
    }
    throw new Error("Account storage returned an error. Try again.");
  }

  let rows: Record<string, unknown>[] = [];
  if (text) {
    try {
      const parsed: unknown = JSON.parse(text);
      rows = Array.isArray(parsed)
        ? (parsed as Record<string, unknown>[])
        : parsed && typeof parsed === "object"
          ? [parsed as Record<string, unknown>]
          : [];
    } catch {
      throw new Error("Account storage returned an unreadable answer.");
    }
  }
  return { rows, contentRange: response.headers.get("content-range") };
}

/* -------------------------------------------------------------------------- */
/* PostgREST filters                                                          */
/* -------------------------------------------------------------------------- */

/** Quote a value for use inside and=(...) / or=(...) logic trees. */
function quoted(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "null";
  }
  return JSON.stringify(String(value));
}

function patternValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

type ClauseResult =
  | { kind: "clause"; text: string }
  | { kind: "always" }
  | { kind: "never" };

/**
 * Build one condition for a PostgREST logic tree. Syntax follows PostgREST:
 * column.operator.value, with "not." after the column to negate, and double
 * quotes around values so commas, parentheses, and colons stay inside them.
 */
function logicClause(clause: AdapterWhere): ClauseResult {
  const field = fieldName(clause.field);
  const value = clause.value;
  const operator = clause.operator ?? "eq";
  const insensitive = clause.mode === "insensitive";

  switch (operator) {
    case "eq":
      if (value === null || value === undefined) {
        return { kind: "clause", text: `${field}.is.null` };
      }
      return {
        kind: "clause",
        text: `${field}.${insensitive ? "ilike" : "eq"}.${quoted(value)}`,
      };
    case "ne":
      if (value === null || value === undefined) {
        return { kind: "clause", text: `${field}.not.is.null` };
      }
      return {
        kind: "clause",
        text: insensitive
          ? `${field}.not.ilike.${quoted(value)}`
          : `${field}.neq.${quoted(value)}`,
      };
    case "lt":
    case "lte":
    case "gt":
    case "gte":
      if (value === null || value === undefined) return { kind: "never" };
      return {
        kind: "clause",
        text: `${field}.${operator}.${quoted(value)}`,
      };
    case "in":
    case "not_in": {
      if (!Array.isArray(value)) {
        throw new Error("Account storage received an invalid list filter.");
      }
      if (value.length === 0) {
        return { kind: operator === "in" ? "never" : "always" };
      }
      const list = value.map((item) => quoted(item)).join(",");
      return {
        kind: "clause",
        text:
          operator === "in"
            ? `${field}.in.(${list})`
            : `${field}.not.in.(${list})`,
      };
    }
    case "contains":
      return {
        kind: "clause",
        text: `${field}.${insensitive ? "ilike" : "like"}.${quoted(`*${patternValue(value)}*`)}`,
      };
    case "starts_with":
      return {
        kind: "clause",
        text: `${field}.${insensitive ? "ilike" : "like"}.${quoted(`${patternValue(value)}*`)}`,
      };
    case "ends_with":
      return {
        kind: "clause",
        text: `${field}.${insensitive ? "ilike" : "like"}.${quoted(`*${patternValue(value)}`)}`,
      };
    default:
      throw new Error("Account storage received an unsupported filter.");
  }
}

/**
 * Add Better Auth where clauses to the query. Returns false when no row can
 * match, so callers skip the request entirely.
 */
function applyWhere(
  params: URLSearchParams,
  where: readonly AdapterWhere[] | undefined,
): boolean {
  if (!where || where.length === 0) return true;

  const andClauses: AdapterWhere[] = [];
  const orClauses: AdapterWhere[] = [];
  for (const clause of where) {
    if (clause.connector === "OR") orClauses.push(clause);
    else andClauses.push(clause);
  }

  const andParts: string[] = [];
  for (const clause of andClauses) {
    const result = logicClause(clause);
    if (result.kind === "never") return false;
    if (result.kind === "always") continue;
    andParts.push(result.text);
  }

  let orPart: string | null = null;
  if (orClauses.length > 0) {
    const orParts: string[] = [];
    let alwaysTrue = false;
    for (const clause of orClauses) {
      const result = logicClause(clause);
      if (result.kind === "never") continue;
      if (result.kind === "always") {
        alwaysTrue = true;
        break;
      }
      orParts.push(result.text);
    }
    if (!alwaysTrue) {
      if (orParts.length === 0) return false;
      orPart = `or(${orParts.join(",")})`;
    }
  }

  const parts = [...andParts, ...(orPart ? [orPart] : [])];
  if (parts.length > 0) params.append("and", `(${parts.join(",")})`);
  return true;
}

function parseCount(contentRange: string | null): number {
  if (!contentRange) return 0;
  const match = /\/(\d+)\s*$/.exec(contentRange);
  if (!match) return 0;
  const total = Number(match[1]);
  return Number.isFinite(total) && total >= 0 ? total : 0;
}

/* -------------------------------------------------------------------------- */
/* Adapter                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Dates are exchanged as ISO strings (supportsDates: false), booleans as
 * JSON booleans, and IDs are UUIDs generated by Better Auth
 * (advanced.database.generateId: "uuid"). PostgREST has no multi-statement
 * transactions here, so Better Auth runs steps in order.
 */
export const supabaseAuthAdapter = createAdapterFactory({
  config: {
    adapterId: "zone2-supabase-rest",
    adapterName: "Supabase REST",
    usePlural: false,
    supportsDates: false,
    supportsJSON: false,
    supportsArrays: false,
    supportsBooleans: true,
    supportsNumericIds: false,
    supportsUUIDs: false,
    transaction: false,
  },
  adapter: () => ({
    create: async <T extends Record<string, unknown>>({
      model,
      data,
      select,
    }: {
      model: string;
      data: T;
      select?: string[];
    }): Promise<T> => {
      const { rows } = await restRequest(model, {
        method: "POST",
        params: new URLSearchParams({
          select: selectColumns(model, select),
        }),
        body: data,
        prefer: "return=representation",
      });
      const row = rows[0];
      if (!row) {
        throw new Error("Account storage did not create the record.");
      }
      return row as unknown as T;
    },

    findOne: async <T>({
      model,
      where,
      select,
    }: {
      model: string;
      where: AdapterWhere[];
      select?: string[];
    }): Promise<T | null> => {
      const params = new URLSearchParams({
        select: selectColumns(model, select),
        limit: "1",
      });
      if (!applyWhere(params, where)) return null;
      const { rows } = await restRequest(model, { params });
      return (rows[0] ?? null) as unknown as T | null;
    },

    findMany: async <T>({
      model,
      where,
      limit,
      select,
      sortBy,
      offset,
    }: {
      model: string;
      where?: AdapterWhere[];
      limit: number;
      select?: string[];
      sortBy?: { field: string; direction: "asc" | "desc" };
      offset?: number;
    }): Promise<T[]> => {
      const params = new URLSearchParams({
        select: selectColumns(model, select),
      });
      if (!applyWhere(params, where)) return [];
      if (typeof limit === "number" && limit >= 0) {
        params.set("limit", String(Math.floor(limit)));
      }
      if (typeof offset === "number" && offset > 0) {
        params.set("offset", String(Math.floor(offset)));
      }
      if (sortBy?.field) {
        const direction = sortBy.direction === "desc" ? "desc" : "asc";
        params.set("order", `${fieldName(sortBy.field)}.${direction}`);
      }
      const { rows } = await restRequest(model, { params });
      return rows as unknown as T[];
    },

    count: async ({ model, where }) => {
      const params = new URLSearchParams({ select: "id", limit: "1" });
      if (!applyWhere(params, where)) return 0;
      const { contentRange } = await restRequest(model, {
        params,
        prefer: "count=exact",
      });
      return parseCount(contentRange);
    },

    update: async <T>({
      model,
      where,
      update,
    }: {
      model: string;
      where: AdapterWhere[];
      update: T;
    }): Promise<T | null> => {
      const params = new URLSearchParams({ select: selectColumns(model) });
      if (!applyWhere(params, where)) return null;
      if (!params.has("and") && where.length > 0) return null;
      const { rows } = await restRequest(model, {
        method: "PATCH",
        params,
        body: update,
        prefer: "return=representation",
      });
      return (rows[0] ?? null) as unknown as T | null;
    },

    updateMany: async ({ model, where, update }) => {
      const params = new URLSearchParams({ select: "id" });
      if (!applyWhere(params, where)) return 0;
      if (!params.has("and") && where.length > 0) return 0;
      const { rows } = await restRequest(model, {
        method: "PATCH",
        params,
        body: update,
        prefer: "return=representation",
      });
      return rows.length;
    },

    delete: async ({ model, where }) => {
      const params = new URLSearchParams({ select: "id" });
      if (!applyWhere(params, where)) return;
      if (!params.has("and") && where.length > 0) return;
      await restRequest(model, {
        method: "DELETE",
        params,
        prefer: "return=minimal",
      });
    },

    deleteMany: async ({ model, where }) => {
      const params = new URLSearchParams({ select: "id" });
      if (!applyWhere(params, where)) return 0;
      const { rows } = await restRequest(model, {
        method: "DELETE",
        params,
        prefer: "return=representation",
      });
      return rows.length;
    },
  }),
});
