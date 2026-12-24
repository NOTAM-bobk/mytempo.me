/**
 * OpenAI-compatible AI providers Splitline can talk to.
 *
 * This module is safe to import in client components: it holds labels, base
 * URLs, default models, key links, short setup steps, and the pure env
 * resolution used by the server for deployment keys.
 */

export const AI_PROVIDER_IDS = [
  "openai",
  "google",
  "groq",
  "openrouter",
  "xai",
  "mistral",
  "deepseek",
  "together",
  "cerebras",
  "custom",
] as const;

export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

export type AiProviderOption = {
  id: AiProviderId;
  label: string;
  /** Short label for hints, like "OpenAI" or "Google AI Studio". */
  shortLabel: string;
  /** OpenAI-compatible API base URL. Empty for a custom provider. */
  baseUrl: string;
  defaultModel: string;
  /** Empty for providers that need no key. */
  keyUrl: string;
  /** Deployment env vars that hold this provider's key. */
  envKeys: readonly string[];
  /** Extra models to try when the selected model is retired or missing. */
  fallbackModels?: readonly string[];
  steps: readonly string[];
};

export const AI_OPENAI_BASE_URL = "https://api.openai.com/v1";
export const AI_OPENAI_MODEL = "gpt-4.1-mini";

export const AI_PROVIDER_OPTIONS: readonly AiProviderOption[] = [
  {
    id: "openai",
    label: "OpenAI",
    shortLabel: "OpenAI",
    baseUrl: AI_OPENAI_BASE_URL,
    defaultModel: AI_OPENAI_MODEL,
    fallbackModels: ["gpt-4o-mini", "gpt-4.1"],
    keyUrl: "https://platform.openai.com/api-keys",
    envKeys: ["OPENAI_API_KEY"],
    steps: [
      "Open the OpenAI API keys page and sign in.",
      "Select Create new secret key and copy it.",
      "Paste the key here. The base URL and model are filled in.",
    ],
  },
  {
    id: "google",
    label: "Google AI Studio (Gemini)",
    shortLabel: "Google AI Studio",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
    fallbackModels: ["gemini-flash-latest", "gemini-2.0-flash"],
    keyUrl: "https://aistudio.google.com/apikey",
    envKeys: ["GEMINI_API_KEY", "GOOGLE_AI_API_KEY", "GOOGLE_API_KEY"],
    steps: [
      "Open Google AI Studio and sign in with a Google account.",
      "Select Get API key, then Create API key.",
      "Copy the key and paste it here. Gemini uses the OpenAI-compatible endpoint.",
    ],
  },
  {
    id: "groq",
    label: "Groq",
    shortLabel: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "openai/gpt-oss-120b",
    keyUrl: "https://console.groq.com/keys",
    envKeys: ["GROQ_API_KEY"],
    steps: [
      "Open the Groq console and sign in.",
      "Select API Keys, then Create API Key.",
      "Copy the key and paste it here.",
    ],
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    shortLabel: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "openai/gpt-4.1-mini",
    fallbackModels: ["openai/gpt-4o-mini"],
    keyUrl: "https://openrouter.ai/keys",
    envKeys: ["OPENROUTER_API_KEY"],
    steps: [
      "Open OpenRouter and sign in.",
      "Select Keys, then Create Key.",
      "Copy the key and paste it here. You can change the model name if you like.",
    ],
  },
  {
    id: "xai",
    label: "xAI (Grok)",
    shortLabel: "xAI",
    baseUrl: "https://api.x.ai/v1",
    defaultModel: "grok-4-fast-non-reasoning",
    keyUrl: "https://console.x.ai",
    envKeys: ["XAI_API_KEY"],
    steps: [
      "Open the xAI console and sign in.",
      "Create an API key and copy it.",
      "Paste the key here.",
    ],
  },
  {
    id: "mistral",
    label: "Mistral AI",
    shortLabel: "Mistral",
    baseUrl: "https://api.mistral.ai/v1",
    defaultModel: "mistral-small-latest",
    keyUrl: "https://console.mistral.ai/api-keys",
    envKeys: ["MISTRAL_API_KEY"],
    steps: [
      "Open the Mistral console and sign in.",
      "Select API Keys, then create a new key.",
      "Copy the key and paste it here.",
    ],
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    shortLabel: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    keyUrl: "https://platform.deepseek.com/api_keys",
    envKeys: ["DEEPSEEK_API_KEY"],
    steps: [
      "Open the DeepSeek platform and sign in.",
      "Select API keys, then Create new API key.",
      "Copy the key and paste it here.",
    ],
  },
  {
    id: "together",
    label: "Together AI",
    shortLabel: "Together",
    baseUrl: "https://api.together.xyz/v1",
    defaultModel: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    keyUrl: "https://api.together.xyz/settings/api-keys",
    envKeys: ["TOGETHER_API_KEY"],
    steps: [
      "Open Together AI and sign in.",
      "Open your account settings and create an API key.",
      "Copy the key and paste it here.",
    ],
  },
  {
    id: "cerebras",
    label: "Cerebras",
    shortLabel: "Cerebras",
    baseUrl: "https://api.cerebras.ai/v1",
    defaultModel: "gpt-oss-120b",
    keyUrl: "https://cloud.cerebras.ai",
    envKeys: ["CEREBRAS_API_KEY"],
    steps: [
      "Open Cerebras Cloud and sign in.",
      "Select API Keys, then create a new key.",
      "Copy the key and paste it here.",
    ],
  },
  {
    id: "custom",
    label: "Other (OpenAI-compatible)",
    shortLabel: "custom provider",
    baseUrl: "",
    defaultModel: "",
    keyUrl: "",
    envKeys: [],
    steps: [
      "Enter the base URL of an OpenAI-compatible API, like https://api.example.com/v1.",
      "Enter the model name that provider uses.",
      "Paste the key for that provider.",
    ],
  },
];

const PROVIDER_BY_ID = new Map<AiProviderId, AiProviderOption>(
  AI_PROVIDER_OPTIONS.map((option) => [option.id, option]),
);

const PROVIDER_ALIASES: Record<string, AiProviderId> = {
  openai: "openai",
  google: "google",
  gemini: "google",
  "google-ai-studio": "google",
  googleaistudio: "google",
  "google-gemini": "google",
  aistudio: "google",
  groq: "groq",
  openrouter: "openrouter",
  "open-router": "openrouter",
  xai: "xai",
  "x-ai": "xai",
  grok: "xai",
  mistral: "mistral",
  mistralai: "mistral",
  deepseek: "deepseek",
  together: "together",
  togetherai: "together",
  "together-ai": "together",
  cerebras: "cerebras",
  custom: "custom",
  other: "custom",
  "openai-compatible": "custom",
};

export function getAiProviderOption(id: AiProviderId): AiProviderOption {
  return PROVIDER_BY_ID.get(id) ?? AI_PROVIDER_OPTIONS[0]!;
}

export function parseAiProviderId(value: string | undefined): AiProviderId | null {
  const key = value?.trim().toLowerCase() ?? "";
  if (!key) return null;
  return PROVIDER_ALIASES[key] ?? null;
}

/**
 * Guess the provider from well-known API key prefixes. Returns null when the
 * key could belong to more than one provider (for example plain "sk-" keys).
 */
export function detectAiProviderFromKey(
  apiKey: string | undefined,
): AiProviderId | null {
  const key = apiKey?.trim() ?? "";
  if (!key) return null;
  if (key.startsWith("AIza")) return "google";
  if (key.startsWith("gsk_")) return "groq";
  if (key.startsWith("sk-or-")) return "openrouter";
  if (key.startsWith("xai-")) return "xai";
  if (key.startsWith("csk-") || key.startsWith("csk_")) return "cerebras";
  return null;
}

/**
 * Ordered model names to try for one config: the chosen model first, then
the provider preset default and its known fallbacks when the base URL
 * matches a built-in provider. Unknown or custom endpoints keep one model.
 */
export function aiModelCandidates(config: {
  baseUrl: string;
  model: string;
}): string[] {
  const candidates = [config.model];
  const normalized = config.baseUrl.trim().replace(/\/+$/, "").toLowerCase();
  const option = AI_PROVIDER_OPTIONS.find(
    (item) => item.baseUrl && item.baseUrl.toLowerCase() === normalized,
  );
  if (!option) return candidates;
  for (const name of [option.defaultModel, ...(option.fallbackModels ?? [])]) {
    if (name && !candidates.includes(name)) candidates.push(name);
  }
  return candidates;
}

/** True when a provider error means the model name is missing or retired. */
export function isAiModelUnavailable(
  status: number,
  detail?: string,
): boolean {
  if (status === 404) return true;
  if (status !== 400 && status !== 422) return false;
  const text = (detail ?? "").toLowerCase();
  if (!text.includes("model")) return false;
  return /(not found|does not exist|invalid|unknown|unsupported|unavailable|no endpoints|not available|decommission|deprecat|not supported|does not support)/.test(
    text,
  );
}

function envValue(
  env: Record<string, string | undefined>,
  name: string,
): string {
  return env[name]?.trim() ?? "";
}

function firstEnv(
  env: Record<string, string | undefined>,
  names: readonly string[],
): string {
  for (const name of names) {
    const value = envValue(env, name);
    if (value) return value;
  }
  return "";
}

/**
 * Resolve the deployment AI settings from env vars.
 *
 * - `AI_PROVIDER` picks a provider preset (google, groq, openai, ...).
 * - `AI_API_KEY` works with any provider; `AI_PROVIDER_API_KEY` also works.
 * - Provider keys like `GROQ_API_KEY` or `GEMINI_API_KEY` are used when
 *   `AI_PROVIDER` is unset. The first provider with a key wins.
 * - `AI_BASE_URL` and `AI_MODEL` override the preset values when set.
 * - `AI_API_KEY` / `OPENAI_API_KEY` keep the original OpenAI defaults.
 */
export type ServerAiEnv = {
  provider: AiProviderId;
  apiKey: string;
  baseUrl: string;
  model: string;
};

export function resolveServerAiEnv(
  env: Record<string, string | undefined> = process.env,
): ServerAiEnv | null {
  const genericKey = firstEnv(env, ["AI_API_KEY", "AI_PROVIDER_API_KEY"]);
  const baseOverride = envValue(env, "AI_BASE_URL");
  const modelOverride = envValue(env, "AI_MODEL");

  const configured = parseAiProviderId(envValue(env, "AI_PROVIDER"));
  let provider: AiProviderId | null = configured;
  let apiKey = "";

  const keyFor = (option: AiProviderOption): string =>
    genericKey || firstEnv(env, option.envKeys);

  if (provider) {
    apiKey = keyFor(getAiProviderOption(provider));
  } else if (genericKey) {
    // A generic AI_API_KEY works with any provider. Detect Google, Groq,
    // OpenRouter, xAI, and Cerebras keys by prefix so one env var is enough.
    provider = detectAiProviderFromKey(genericKey) ?? "openai";
    apiKey = genericKey;
  } else {
    const openaiKey = keyFor(getAiProviderOption("openai"));
    if (openaiKey) {
      provider = "openai";
      apiKey = openaiKey;
    } else {
      for (const option of AI_PROVIDER_OPTIONS) {
        if (option.id === "openai" || option.id === "custom") continue;
        const key = firstEnv(env, option.envKeys);
        if (!key) continue;
        provider = option.id;
        apiKey = key;
        break;
      }
    }
  }

  if (!provider || !apiKey) return null;

  const option = getAiProviderOption(provider);
  const baseUrl = baseOverride || option.baseUrl || AI_OPENAI_BASE_URL;
  const model = modelOverride || option.defaultModel || AI_OPENAI_MODEL;
  return { provider, apiKey, baseUrl, model };
}

type ServerAiCredentials = Pick<ServerAiEnv, "apiKey" | "baseUrl" | "model">;

function sameServerAiConfig(
  first: ServerAiCredentials | null | undefined,
  second: ServerAiCredentials | null | undefined,
): boolean {
  if (!first || !second) return false;
  const normalize = (value: string) => value.trim().replace(/\/+$/, "").toLowerCase();
  return (
    first.apiKey === second.apiKey &&
    first.model === second.model &&
    normalize(first.baseUrl) === normalize(second.baseUrl)
  );
}

/**
 * Resolve the optional backup AI provider from env vars.
 *
 * - `AI_BACKUP_PROVIDER` with `AI_BACKUP_API_KEY` (plus optional
 *   `AI_BACKUP_BASE_URL` and `AI_BACKUP_MODEL`) sets an explicit backup.
 * - `GROQ_API_KEY` is an automatic Groq backup when the primary provider is a
 *   different provider or key, so a Gemini or OpenAI failure can fall back to
 *   Groq without extra setup.
 * - The backup is never identical to the primary (same URL, key, and model).
 */
export function resolveServerAiBackupEnv(
  env: Record<string, string | undefined> = process.env,
  primary?: ServerAiCredentials | null,
): ServerAiEnv | null {
  const backupBaseOverride = envValue(env, "AI_BACKUP_BASE_URL");
  const backupModelOverride = envValue(env, "AI_BACKUP_MODEL");
  const backupKey = firstEnv(env, [
    "AI_BACKUP_API_KEY",
    "AI_BACKUP_PROVIDER_API_KEY",
  ]);
  const configuredProvider = parseAiProviderId(
    envValue(env, "AI_BACKUP_PROVIDER"),
  );

  const build = (provider: AiProviderId, apiKey: string): ServerAiEnv => {
    const option = getAiProviderOption(provider);
    return {
      provider,
      apiKey,
      baseUrl: backupBaseOverride || option.baseUrl || AI_OPENAI_BASE_URL,
      model: backupModelOverride || option.defaultModel || AI_OPENAI_MODEL,
    };
  };

  let backup: ServerAiEnv | null = null;

  if (configuredProvider) {
    const option = getAiProviderOption(configuredProvider);
    const key = backupKey || firstEnv(env, option.envKeys);
    if (key) backup = build(configuredProvider, key);
  } else if (backupKey) {
    const provider = detectAiProviderFromKey(backupKey) ?? "openai";
    backup = build(provider, backupKey);
  }

  if (!backup) {
    const groqKey = firstEnv(env, getAiProviderOption("groq").envKeys);
    if (groqKey) backup = build("groq", groqKey);
  }

  if (!backup || sameServerAiConfig(backup, primary)) return null;
  return backup;
}

/** True when the deployment env has a usable AI key or backup key. */
export function hasServerAiKey(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    resolveServerAiEnv(env) !== null ||
    resolveServerAiBackupEnv(env) !== null
  );
}
