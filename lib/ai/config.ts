import { normalizeOutboundUrl } from "@/lib/security/outbound-url";
import type { SessionPayload } from "@/lib/session";
import { AiRequestError } from "./errors";
import {
  AI_OPENAI_BASE_URL,
  AI_OPENAI_MODEL,
  resolveServerAiBackupEnv,
  resolveServerAiEnv,
} from "./providers";

export const DEFAULT_AI_BASE_URL = AI_OPENAI_BASE_URL;
export const DEFAULT_AI_MODEL = AI_OPENAI_MODEL;

export type AiConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
};

export function normalizeAiBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

/** Local mock providers can be enabled with AI_ALLOW_LOCAL=1 in local runs. */
function allowLocalAi(): boolean {
  const raw = process.env.AI_ALLOW_LOCAL?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}

/** True when the URL is a public HTTPS address (no loopback or private hosts). */
export function isAllowedAiBaseUrl(value: string): boolean {
  const normalized = normalizeAiBaseUrl(value);
  return normalizeOutboundUrl(normalized, {
    allowLocal: allowLocalAi(),
    maxLength: 200,
    allowSearch: false,
  }).ok;
}

/**
 * Deployment-level AI settings. Used when the session has no AI key.
 * Provider presets and provider-specific env keys are resolved in
 * lib/ai/providers.ts; AI_BASE_URL and AI_MODEL override the preset.
 */
export function serverAiConfig(): AiConfig | null {
  const resolved = resolveServerAiEnv(process.env);
  if (!resolved) return null;
  const baseUrl = normalizeAiBaseUrl(resolved.baseUrl);
  if (!isAllowedAiBaseUrl(baseUrl)) return null;
  return { apiKey: resolved.apiKey, baseUrl, model: resolved.model };
}

function sameAiConfig(first: AiConfig, second: AiConfig): boolean {
  return (
    first.apiKey === second.apiKey &&
    first.model === second.model &&
    normalizeAiBaseUrl(first.baseUrl).toLowerCase() ===
      normalizeAiBaseUrl(second.baseUrl).toLowerCase()
  );
}

/** Server-side backup config (Groq by default), validated like a primary. */
function serverAiBackupConfig(primary: AiConfig | null): AiConfig | null {
  const resolved = resolveServerAiBackupEnv(process.env, primary);
  if (!resolved) return null;
  const baseUrl = normalizeAiBaseUrl(resolved.baseUrl);
  if (!isAllowedAiBaseUrl(baseUrl)) return null;
  return { apiKey: resolved.apiKey, baseUrl, model: resolved.model };
}

/**
 * Ordered model configs for one session: the primary (session key first,
 * then the deployment key) followed by an optional server backup provider.
 * Chat and plan requests retry the backup when the primary fails.
 */
export function resolveAiConfigs(
  session: Pick<SessionPayload, "aiApiKey" | "aiBaseUrl" | "aiModel"> | null,
): AiConfig[] {
  let primary: AiConfig | null = null;
  if (session?.aiApiKey) {
    const baseUrl = normalizeAiBaseUrl(session.aiBaseUrl || DEFAULT_AI_BASE_URL);
    if (!isAllowedAiBaseUrl(baseUrl)) {
      throw new AiRequestError("invalid_base_url");
    }
    primary = {
      apiKey: session.aiApiKey,
      baseUrl,
      model: session.aiModel || DEFAULT_AI_MODEL,
    };
  } else {
    primary = serverAiConfig();
  }

  const configs: AiConfig[] = primary ? [primary] : [];
  const backup = serverAiBackupConfig(primary);
  if (backup && (!primary || !sameAiConfig(primary, backup))) {
    configs.push(backup);
  }
  return configs;
}

/** Session settings win; otherwise the deployment key is used. */
export function resolveAiConfig(
  session: Pick<SessionPayload, "aiApiKey" | "aiBaseUrl" | "aiModel"> | null,
): AiConfig | null {
  return resolveAiConfigs(session)[0] ?? null;
}

type FetchLike = typeof fetch;

/** Short error message from a provider response, when the body has one. */
async function readProviderDetail(
  response: Response,
): Promise<string | undefined> {
  let raw = "";
  try {
    raw = await response.text();
  } catch {
    return undefined;
  }
  const fallback = raw.replace(/\s+/g, " ").trim().slice(0, 180);
  try {
    const parsed = JSON.parse(raw) as {
      error?: { message?: unknown } | string;
      message?: unknown;
    };
    const message =
      typeof parsed.error === "string"
        ? parsed.error
        : typeof parsed.error?.message === "string"
          ? parsed.error.message
          : typeof parsed.message === "string"
            ? parsed.message
            : undefined;
    const cleaned = message?.replace(/\s+/g, " ").trim().slice(0, 180);
    return cleaned || fallback || undefined;
  } catch {
    return fallback || undefined;
  }
}

/**
 * Check an OpenAI-compatible API key and base URL with a models request.
 * The key is sent only to the provider the athlete entered.
 */
export async function validateAiConnection(
  input: { apiKey: string; baseUrl?: string; model?: string },
  options: { fetchImpl?: FetchLike; timeoutMs?: number } = {},
): Promise<{ baseUrl: string; model: string }> {
  const baseUrl = normalizeAiBaseUrl(input.baseUrl || DEFAULT_AI_BASE_URL);
  if (!isAllowedAiBaseUrl(baseUrl)) {
    throw new AiRequestError("invalid_base_url");
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10_000);

  let response: Response;
  try {
    response = await fetchImpl(`${baseUrl}/models`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${input.apiKey}`,
      },
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
    });
  } catch {
    throw new AiRequestError("network");
  } finally {
    clearTimeout(timer);
  }

  if (response.ok) {
    await response.body?.cancel().catch(() => {});
  }

  if (response.status === 401 || response.status === 403) {
    throw new AiRequestError(
      "unauthorized",
      response.status,
      await readProviderDetail(response),
    );
  }
  if (response.status === 404) {
    throw new AiRequestError(
      "not_found",
      404,
      await readProviderDetail(response),
    );
  }
  if (response.status === 429) {
    await response.body?.cancel().catch(() => {});
    throw new AiRequestError("rate_limited", 429);
  }
  if (
    response.type === "opaqueredirect" ||
    (response.status >= 300 && response.status < 400)
  ) {
    await response.body?.cancel().catch(() => {});
    throw new AiRequestError("upstream", response.status);
  }
  if (!response.ok) {
    throw new AiRequestError(
      "upstream",
      response.status,
      await readProviderDetail(response),
    );
  }
  return { baseUrl, model: input.model || DEFAULT_AI_MODEL };
}
