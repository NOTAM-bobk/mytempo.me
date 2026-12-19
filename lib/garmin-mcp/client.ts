export type GarminMcpFailureKind =
  | "invalid_url"
  | "blocked_url"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "upstream"
  | "network"
  | "invalid_response"
  | "protocol"
  | "rpc";

export class GarminMcpError extends Error {
  readonly kind: GarminMcpFailureKind;
  readonly status?: number;
  readonly detail?: string;

  constructor(kind: GarminMcpFailureKind, status?: number, detail?: string) {
    super(`Garmin MCP request failed: ${kind}`);
    this.name = "GarminMcpError";
    this.kind = kind;
    this.status = status;
    this.detail = detail;
  }
}

export type GarminMcpConfig = { url: string; token?: string };

export type McpToolAnnotations = {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
};

export type McpTool = {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  annotations?: McpToolAnnotations;
};

export type McpToolResult = {
  text: string;
  structured: unknown;
  isError: boolean;
};

export type McpOptions = {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
};

const PROTOCOL_VERSION = "2025-06-18";
const CLIENT_INFO = { name: "splitline", version: "1.0.0" };
const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_BODY_BYTES = 512 * 1024;
const MAX_TOOL_TEXT_CHARS = 20_000;
const MAX_TOOL_PAGES = 10;
const MAX_TOOLS = 200;

function allowLocalMcp(): boolean {
  const raw = process.env.GARMIN_MCP_ALLOW_LOCAL?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  if (host.includes(":")) {
    if (host === "::1" || host === "::") return true;
    if (/^f[cd][0-9a-f]{2}:/i.test(host)) return true;
    if (/^fe[89ab][0-9a-f]:/i.test(host)) return true;
    return false;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split(".").map(Number);
    if (parts.some((part) => part > 255)) return true;
    const [a = 0, b = 0] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    return false;
  }
  return false;
}

/**
 * Validate and normalize a Garmin MCP server URL. Production only allows
 * public HTTPS addresses so a stored URL cannot make the server call its own
 * network. Local preview and tests can set GARMIN_MCP_ALLOW_LOCAL=1.
 */
export function normalizeGarminMcpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300) {
    throw new GarminMcpError("invalid_url");
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new GarminMcpError("invalid_url");
  }
  if (url.username || url.password || url.hash) {
    throw new GarminMcpError("invalid_url");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new GarminMcpError("invalid_url");
  }
  const local = allowLocalMcp();
  if (url.protocol === "http:" && !local) {
    throw new GarminMcpError("invalid_url");
  }
  if (isPrivateHost(url.hostname) && !local) {
    throw new GarminMcpError("blocked_url");
  }
  return url.href;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  outerSignal: AbortSignal | undefined,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) controller.abort();
    else outerSignal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch {
    throw new GarminMcpError("network");
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener("abort", onAbort);
  }
}

async function readTextLimited(response: Response): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        throw new GarminMcpError("invalid_response", response.status, "Response too large");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof GarminMcpError) throw error;
    throw new GarminMcpError("invalid_response", response.status);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function statusError(status: number): GarminMcpError {
  if (status === 401) return new GarminMcpError("unauthorized", status);
  if (status === 403) return new GarminMcpError("forbidden", status);
  if (status === 404) return new GarminMcpError("not_found", status);
  if (status === 429) return new GarminMcpError("rate_limited", status);
  return new GarminMcpError("upstream", status);
}

type RpcReply = {
  id?: number | string | null;
  result?: unknown;
  error?: { code?: number; message?: string };
};

function parseSseMessages(text: string): RpcReply[] {
  const messages: RpcReply[] = [];
  for (const event of text.split(/\r?\n\r?\n/)) {
    const dataLines: string[] = [];
    for (const line of event.split(/\r?\n/)) {
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).replace(/^ /, ""));
      }
    }
    if (dataLines.length === 0) continue;
    const payload = dataLines.join("\n").trim();
    if (!payload || payload === "[DONE]") continue;
    try {
      const parsed: unknown = JSON.parse(payload);
      if (Array.isArray(parsed)) messages.push(...(parsed as RpcReply[]));
      else if (parsed && typeof parsed === "object") {
        messages.push(parsed as RpcReply);
      }
    } catch {
      // Ignore malformed keep-alive events; the matching reply still parses.
    }
  }
  return messages;
}

function parseRpcMessages(text: string, contentType: string): RpcReply[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (contentType.toLowerCase().includes("text/event-stream")) {
    return parseSseMessages(trimmed);
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed as RpcReply[];
    if (parsed && typeof parsed === "object") return [parsed as RpcReply];
  } catch {
    // Fall through to the protocol error below.
  }
  throw new GarminMcpError("invalid_response");
}

type McpSession = {
  url: string;
  token?: string;
  fetchImpl: typeof fetch;
  timeoutMs: number;
  signal?: AbortSignal;
  sessionId: string | null;
  protocolVersion: string;
  initialized: boolean;
  nextId: number;
};

async function rpcRequest(
  session: McpSession,
  method: string,
  params?: unknown,
  notification = false,
): Promise<unknown> {
  const id = notification ? undefined : session.nextId++;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (session.initialized) {
    headers["MCP-Protocol-Version"] = session.protocolVersion;
  }
  if (session.token) headers.Authorization = `Bearer ${session.token}`;
  if (session.sessionId) headers["Mcp-Session-Id"] = session.sessionId;

  const body = JSON.stringify({
    jsonrpc: "2.0",
    ...(id !== undefined ? { id } : {}),
    method,
    ...(params !== undefined ? { params } : {}),
  });

  const response = await fetchWithTimeout(
    session.fetchImpl,
    session.url,
    {
      method: "POST",
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
    },
    session.timeoutMs,
    session.signal,
  );

  const responseSession = response.headers.get("mcp-session-id");
  if (responseSession) session.sessionId = responseSession;

  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw statusError(response.status);
  }
  if (notification) {
    await response.body?.cancel().catch(() => {});
    return null;
  }

  const contentType = response.headers.get("content-type") ?? "";
  const text = await readTextLimited(response);
  if (!text.trim()) {
    throw new GarminMcpError("protocol", response.status, "Empty MCP response");
  }
  const messages = parseRpcMessages(text, contentType);
  const reply = messages.find((message) => message.id === id);
  if (!reply) {
    throw new GarminMcpError(
      "protocol",
      response.status,
      "MCP response did not match the request",
    );
  }
  if (reply.error) {
    const detail =
      typeof reply.error.message === "string"
        ? reply.error.message.slice(0, 200)
        : undefined;
    throw new GarminMcpError("rpc", response.status, detail);
  }
  return reply.result;
}

type OpenedSession = {
  session: McpSession;
  serverName: string | null;
  protocolVersion: string;
};

async function openSession(
  config: GarminMcpConfig,
  options: McpOptions,
): Promise<OpenedSession> {
  const url = normalizeGarminMcpUrl(config.url);
  const session: McpSession = {
    url,
    token: config.token?.trim() || undefined,
    fetchImpl: options.fetchImpl ?? fetch,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    signal: options.signal,
    sessionId: null,
    protocolVersion: PROTOCOL_VERSION,
    initialized: false,
    nextId: 1,
  };

  const init = await rpcRequest(session, "initialize", {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: CLIENT_INFO,
  });
  if (!init || typeof init !== "object" || Array.isArray(init)) {
    throw new GarminMcpError("protocol");
  }
  const info = init as {
    protocolVersion?: unknown;
    serverInfo?: { name?: unknown };
  };
  if (
    typeof info.protocolVersion === "string" &&
    info.protocolVersion.trim().length > 0
  ) {
    session.protocolVersion = info.protocolVersion.trim().slice(0, 40);
  }
  session.initialized = true;
  await rpcRequest(session, "notifications/initialized", undefined, true);

  return {
    session,
    serverName:
      info.serverInfo && typeof info.serverInfo.name === "string"
        ? info.serverInfo.name.slice(0, 80)
        : null,
    protocolVersion: session.protocolVersion,
  };
}

function normalizeAnnotations(value: unknown): McpToolAnnotations | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const annotations: McpToolAnnotations = {};
  if (typeof record.readOnlyHint === "boolean") {
    annotations.readOnlyHint = record.readOnlyHint;
  }
  if (typeof record.destructiveHint === "boolean") {
    annotations.destructiveHint = record.destructiveHint;
  }
  if (typeof record.idempotentHint === "boolean") {
    annotations.idempotentHint = record.idempotentHint;
  }
  if (typeof record.openWorldHint === "boolean") {
    annotations.openWorldHint = record.openWorldHint;
  }
  return Object.keys(annotations).length > 0 ? annotations : undefined;
}

function normalizeTool(raw: unknown): McpTool | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.name !== "string") return null;
  const name = record.name.trim();
  if (!name || name.length > 128) return null;
  const tool: McpTool = { name };
  if (typeof record.description === "string" && record.description.trim()) {
    tool.description = record.description.trim().slice(0, 2_000);
  }
  if (
    record.inputSchema &&
    typeof record.inputSchema === "object" &&
    !Array.isArray(record.inputSchema)
  ) {
    tool.inputSchema = record.inputSchema as Record<string, unknown>;
  }
  const annotations = normalizeAnnotations(record.annotations);
  if (annotations) tool.annotations = annotations;
  return tool;
}

export type McpToolList = {
  serverName: string | null;
  protocolVersion: string;
  tools: McpTool[];
};

/** Connect, initialize, and read every tool the server lists. */
export async function listGarminMcpTools(
  config: GarminMcpConfig,
  options: McpOptions = {},
): Promise<McpToolList> {
  const { session, serverName, protocolVersion } = await openSession(
    config,
    options,
  );
  const tools: McpTool[] = [];
  let cursor: string | undefined;

  for (let page = 0; page < MAX_TOOL_PAGES; page += 1) {
    const result = await rpcRequest(
      session,
      "tools/list",
      cursor ? { cursor } : {},
    );
    if (!result || typeof result !== "object" || Array.isArray(result)) {
      throw new GarminMcpError("protocol");
    }
    const record = result as { tools?: unknown; nextCursor?: unknown };
    if (!Array.isArray(record.tools)) {
      throw new GarminMcpError("protocol");
    }
    for (const entry of record.tools) {
      const tool = normalizeTool(entry);
      if (tool && !tools.some((existing) => existing.name === tool.name)) {
        tools.push(tool);
      }
      if (tools.length >= MAX_TOOLS) break;
    }
    cursor =
      typeof record.nextCursor === "string" && record.nextCursor.length > 0
        ? record.nextCursor
        : undefined;
    if (!cursor || tools.length >= MAX_TOOLS) break;
  }

  return { serverName, protocolVersion, tools };
}

/** Run one tool on the server. A tool-level failure returns isError: true. */
export async function callGarminMcpTool(
  config: GarminMcpConfig,
  name: string,
  args: Record<string, unknown>,
  options: McpOptions = {},
): Promise<McpToolResult> {
  const { session } = await openSession(config, options);
  const result = await rpcRequest(session, "tools/call", {
    name,
    arguments: args,
  });
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    throw new GarminMcpError("protocol");
  }
  const record = result as {
    content?: unknown;
    structuredContent?: unknown;
    isError?: unknown;
  };
  const texts: string[] = [];
  if (Array.isArray(record.content)) {
    for (const item of record.content) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const entry = item as { type?: unknown; text?: unknown };
      if (entry.type === "text" && typeof entry.text === "string") {
        texts.push(entry.text);
      }
    }
  }
  const structured = record.structuredContent ?? null;
  let text = texts.join("\n");
  if (!text && structured !== null && structured !== undefined) {
    try {
      text = JSON.stringify(structured);
    } catch {
      text = String(structured);
    }
  }
  return {
    text: text.slice(0, MAX_TOOL_TEXT_CHARS),
    structured,
    isError: record.isError === true,
  };
}
