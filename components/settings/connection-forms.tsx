"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, ChevronDown, LoaderCircle } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import {
  SecretInput,
  inputClassName,
} from "@/components/ui/secret-input";
import { ApiClientError, apiJson } from "@/lib/api-client";
import {
  AI_PROVIDER_OPTIONS,
  detectAiProviderFromKey,
  getAiProviderOption,
  type AiProviderId,
} from "@/lib/ai/providers";
import {
  GARMIN_MCP_PRESETS,
  getGarminMcpPreset,
  isOAuthGarminMcpUrl,
  type GarminMcpPresetId,
} from "@/lib/garmin-mcp/presets";
import type { ProviderId } from "@/lib/providers";
import { cn } from "@/lib/utils";
import {
  aiApiKeySchema,
  aiBaseUrlSchema,
  aiModelSchema,
  apiKeySchema,
  athleteIdSchema,
  garminApiKeySchema,
  garminMcpTokenSchema,
  garminMcpUrlSchema,
  todoistApiKeySchema,
} from "@/lib/validation";

const DEFAULT_MCP_PRESET = getGarminMcpPreset("community");
const DEFAULT_MCP_URL = DEFAULT_MCP_PRESET.placeholderUrl;

type FieldName =
  | "apiKey"
  | "athleteId"
  | "garminApiKey"
  | "url"
  | "token"
  | "aiApiKey"
  | "aiBaseUrl"
  | "aiModel"
  | "todoistToken";
type FieldErrors = Partial<Record<FieldName, string>>;

/** Strava and the Google connections use browser sign-in, so they have no key form here. */
type AddableProviderId = Exclude<
  ProviderId,
  "strava" | "googleTasks" | "googleCalendar"
>;

const PROVIDER_LABELS: Record<AddableProviderId, string> = {
  intervals: "intervals.icu",
  garmin: "Garmin",
  garminMcp: "Garmin MCP",
  todoist: "Todoist",
  ai: "AI Coach",
};

const SUBMIT_LABELS: Record<AddableProviderId, string> = {
  intervals: "Add intervals.icu",
  garmin: "Add Garmin",
  garminMcp: "Connect Garmin MCP",
  todoist: "Add Todoist",
  ai: "Save AI key",
};

const PENDING_LABELS: Record<AddableProviderId, string> = {
  intervals: "Checking key...",
  garmin: "Checking key...",
  garminMcp: "Checking server...",
  todoist: "Checking token...",
  ai: "Checking key...",
};

function serverFieldToLocal(
  provider: AddableProviderId,
  field: string | undefined,
): FieldName | null {
  if (provider === "ai") {
    if (field === "apiKey") return "aiApiKey";
    if (field === "baseUrl") return "aiBaseUrl";
    if (field === "model") return "aiModel";
    return null;
  }
  if (provider === "garminMcp") {
    if (field === "url") return "url";
    if (field === "token") return "token";
    return null;
  }
  if (provider === "garmin") {
    return field === "garminApiKey" ? "garminApiKey" : null;
  }
  if (provider === "todoist") {
    return field === "apiKey" ? "todoistToken" : null;
  }
  if (field === "apiKey" || field === "athleteId") return field;
  return null;
}

export function AddConnectionForm({
  provider,
  onConnected,
}: {
  provider: AddableProviderId;
  /** Called after the server saves the connection and the session is updated. */
  onConnected?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);

  const [apiKey, setApiKey] = useState("");
  const [athleteId, setAthleteId] = useState("");
  const [garminApiKey, setGarminApiKey] = useState("");
  const [mcpPresetId, setMcpPresetId] = useState<GarminMcpPresetId>("community");
  const [mcpUrl, setMcpUrl] = useState(
    DEFAULT_MCP_PRESET.url ?? DEFAULT_MCP_PRESET.placeholderUrl,
  );
  const [mcpToken, setMcpToken] = useState("");
  const [aiProvider, setAiProvider] = useState<AiProviderId>("openai");
  const [aiApiKey, setAiApiKey] = useState("");
  const [aiBaseUrl, setAiBaseUrl] = useState("");
  const [aiModel, setAiModel] = useState("");
  const [todoistToken, setTodoistToken] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const mcpPreset = getGarminMcpPreset(mcpPresetId);
  const customOAuthUrl =
    mcpPreset.auth === "custom" && isOAuthGarminMcpUrl(mcpUrl);
  const mcpUsesOAuth = mcpPreset.auth === "oauth" || customOAuthUrl;
  const mcpUrlReadOnly =
    mcpPreset.auth !== "custom" && mcpPreset.url !== null;
  const showMcpToken =
    (mcpPreset.auth === "token" || mcpPreset.auth === "custom") &&
    !customOAuthUrl;
  const aiOption = getAiProviderOption(aiProvider);

  function clearError(field: FieldName) {
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  function selectMcpPreset(id: GarminMcpPresetId) {
    const next = getGarminMcpPreset(id);
    setMcpPresetId(id);
    setMcpUrl(next.url ?? "");
    setMcpToken("");
    setFieldErrors({});
    setFormError(null);
  }

  function applyAiProvider(id: AiProviderId) {
    const next = getAiProviderOption(id);
    setAiProvider(id);
    setAiBaseUrl(next.baseUrl);
    setAiModel(next.defaultModel);
    setFieldErrors((current) => ({
      ...current,
      aiBaseUrl: undefined,
      aiModel: undefined,
    }));
    setFormError(null);
  }

  function selectAiProvider(id: AiProviderId) {
    applyAiProvider(id);
  }

  function handleAiKeyChange(value: string) {
    setAiApiKey(value);
    clearError("aiApiKey");
    // Pasting a Google, Groq, OpenRouter, xAI, or Cerebras key picks the
    // matching provider so the key and endpoint always agree.
    const detected = detectAiProviderFromKey(value);
    if (detected && detected !== aiProvider) {
      applyAiProvider(detected);
    }
  }

  useEffect(() => {
    if (isSubmitting) return;
    const first = (Object.keys(fieldErrors) as FieldName[]).find(
      (field) => fieldErrors[field],
    );
    if (!first) return;
    const input = formRef.current?.querySelector<HTMLElement>(
      `[name="${first}"]`,
    );
    input?.focus();
  }, [fieldErrors, isSubmitting]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    const nextErrors: FieldErrors = {};
    let payload: Record<string, string>;

    if (provider === "garmin") {
      const result = garminApiKeySchema.safeParse(garminApiKey);
      if (!result.success) {
        nextErrors.garminApiKey =
          result.error.issues[0]?.message ?? "Check your Garmin API key.";
        setFieldErrors(nextErrors);
        return;
      }
      payload = { provider: "garmin", garminApiKey: result.data };
    } else if (provider === "intervals") {
      const keyResult = apiKeySchema.safeParse(apiKey);
      const athleteResult = athleteIdSchema.safeParse(athleteId);
      if (!keyResult.success) {
        nextErrors.apiKey =
          keyResult.error.issues[0]?.message ?? "Check your API key.";
      }
      if (!athleteResult.success) {
        nextErrors.athleteId =
          athleteResult.error.issues[0]?.message ?? "Check your athlete ID.";
      }
      if (!keyResult.success || !athleteResult.success) {
        setFieldErrors(nextErrors);
        return;
      }
      payload = {
        provider: "intervals",
        apiKey: keyResult.data,
        athleteId: athleteResult.data,
      };
    } else if (provider === "garminMcp") {
      const urlResult = garminMcpUrlSchema.safeParse(mcpUrl);
      const tokenResult = garminMcpTokenSchema.safeParse(
        mcpToken.trim() ? mcpToken : undefined,
      );
      if (!urlResult.success) {
        nextErrors.url =
          urlResult.error.issues[0]?.message ?? "Check the server URL.";
      }
      if (!tokenResult.success) {
        nextErrors.token =
          tokenResult.error.issues[0]?.message ?? "Check the access key.";
      } else if (mcpPreset.auth === "token" && !tokenResult.data) {
        nextErrors.token = "Paste the access key from Garmin Community MCP.";
      }
      if (!urlResult.success || nextErrors.url || nextErrors.token) {
        setFieldErrors(nextErrors);
        return;
      }
      if (mcpUsesOAuth) {
        // Browser sign-in uses the link styled as the submit button below.
        return;
      }
      payload = { provider: "garminMcp", url: urlResult.data };
      if (showMcpToken && tokenResult.data) payload.token = tokenResult.data;
    } else if (provider === "todoist") {
      const tokenResult = todoistApiKeySchema.safeParse(todoistToken);
      if (!tokenResult.success) {
        nextErrors.todoistToken =
          tokenResult.error.issues[0]?.message ?? "Check your Todoist API token.";
        setFieldErrors(nextErrors);
        return;
      }
      payload = { provider: "todoist", apiKey: tokenResult.data };
    } else {
      const keyResult = aiApiKeySchema.safeParse(aiApiKey);
      const isCustom = aiProvider === "custom";
      if (!keyResult.success) {
        nextErrors.aiApiKey =
          keyResult.error.issues[0]?.message ?? "Check your AI API key.";
      }
      let baseData: string | undefined;
      if (aiBaseUrl.trim()) {
        const baseResult = aiBaseUrlSchema.safeParse(aiBaseUrl);
        if (!baseResult.success) {
          nextErrors.aiBaseUrl =
            baseResult.error.issues[0]?.message ?? "Check the base URL.";
        } else {
          baseData = baseResult.data;
        }
      } else if (isCustom) {
        nextErrors.aiBaseUrl = "Enter the API base URL for this provider.";
      }
      let modelData: string | undefined;
      if (aiModel.trim()) {
        const modelResult = aiModelSchema.safeParse(aiModel);
        if (!modelResult.success) {
          nextErrors.aiModel =
            modelResult.error.issues[0]?.message ?? "Check the model name.";
        } else {
          modelData = modelResult.data;
        }
      } else if (isCustom) {
        nextErrors.aiModel = "Enter the model name for this provider.";
      }
      if (!keyResult.success || nextErrors.aiApiKey || nextErrors.aiBaseUrl || nextErrors.aiModel) {
        setFieldErrors(nextErrors);
        return;
      }
      payload = { provider: "ai", apiKey: keyResult.data };
      if (baseData) payload.baseUrl = baseData;
      if (modelData) payload.model = modelData;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      await apiJson<{ ok: true }>("/api/auth/connections", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      queryClient.clear();
      router.refresh();
      onConnected?.();
    } catch (error) {
      if (error instanceof ApiClientError) {
        const localField = serverFieldToLocal(provider, error.field);
        if (
          localField === "token" &&
          (mcpPreset.auth === "url" || mcpUsesOAuth)
        ) {
          setFormError(error.message);
        } else if (localField) {
          setFieldErrors({ [localField]: error.message });
        } else {
          setFormError(error.message);
        }
      } else {
        setFormError("Something went wrong. Try again.");
      }
      setIsSubmitting(false);
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      className="mt-4"
      aria-label={`Add ${PROVIDER_LABELS[provider]} connection`}
    >
      {provider === "garmin" ? (
        <div>
          <label
            htmlFor="addGarminApiKey"
            className="block text-sm font-medium text-on-surface"
          >
            Garmin Personal API key
          </label>
          <SecretInput
            id="addGarminApiKey"
            name="garminApiKey"
            value={garminApiKey}
            onChange={(value) => {
              setGarminApiKey(value);
              clearError("garminApiKey");
            }}
            placeholder="Paste your Garmin key"
            disabled={isSubmitting}
            invalid={Boolean(fieldErrors.garminApiKey)}
            describedBy={
              fieldErrors.garminApiKey
                ? "addGarminApiKey-error"
                : "addGarminApiKey-hint"
            }
            className="mt-1.5"
          />
          {fieldErrors.garminApiKey ? (
            <p id="addGarminApiKey-error" className="mt-1.5 text-sm text-error">
              {fieldErrors.garminApiKey}
            </p>
          ) : (
            <p id="addGarminApiKey-hint" className="mt-1.5 text-xs text-muted">
              Create it in Garmin Connect under Settings, then{" "}
              <a
                href="https://connect.garmin.com/app/settings/personalApiToken"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
              >
                Personal API Tokens
              </a>
              .
            </p>
          )}
        </div>
      ) : null}

      {provider === "intervals" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="addIntervalsApiKey"
              className="block text-sm font-medium text-on-surface"
            >
              intervals.icu API key
            </label>
            <SecretInput
              id="addIntervalsApiKey"
              name="apiKey"
              value={apiKey}
              onChange={(value) => {
                setApiKey(value);
                clearError("apiKey");
              }}
              placeholder="Paste your API key"
              disabled={isSubmitting}
              invalid={Boolean(fieldErrors.apiKey)}
              describedBy={
                fieldErrors.apiKey ? "addApiKey-error" : "addApiKey-hint"
              }
              className="mt-1.5"
            />
            {fieldErrors.apiKey ? (
              <p id="addApiKey-error" className="mt-1.5 text-sm text-error">
                {fieldErrors.apiKey}
              </p>
            ) : (
              <p id="addApiKey-hint" className="mt-1.5 text-xs leading-relaxed text-muted">
                Open intervals.icu{" "}
                <a
                  href="https://intervals.icu/settings"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
                >
                  Settings → Developer Settings
                </a>{" "}
                and copy your API key.
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="addAthleteId"
              className="block text-sm font-medium text-on-surface"
            >
              Athlete ID
            </label>
            <input
              id="addAthleteId"
              name="athleteId"
              type="text"
              value={athleteId}
              onChange={(event) => {
                setAthleteId(event.target.value);
                clearError("athleteId");
              }}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="i12345"
              disabled={isSubmitting}
              aria-invalid={fieldErrors.athleteId ? true : undefined}
              aria-describedby={
                fieldErrors.athleteId ? "addAthleteId-error" : "addAthleteId-hint"
              }
              className={inputClassName(Boolean(fieldErrors.athleteId), "mt-1.5")}
            />
            {fieldErrors.athleteId ? (
              <p id="addAthleteId-error" className="mt-1.5 text-sm text-error">
                {fieldErrors.athleteId}
              </p>
            ) : (
              <p id="addAthleteId-hint" className="mt-1.5 text-xs leading-relaxed text-muted">
                Shown on the same Developer Settings page. Starts with i, like
                i12345.
              </p>
            )}
          </div>
        </div>
      ) : null}

      {provider === "todoist" ? (
        <div>
          <label
            htmlFor="addTodoistToken"
            className="block text-sm font-medium text-on-surface"
          >
            Todoist API token
          </label>
          <SecretInput
            id="addTodoistToken"
            name="todoistToken"
            value={todoistToken}
            onChange={(value) => {
              setTodoistToken(value);
              clearError("todoistToken");
            }}
            placeholder="Paste your Todoist API token"
            disabled={isSubmitting}
            invalid={Boolean(fieldErrors.todoistToken)}
            describedBy={
              fieldErrors.todoistToken
                ? "addTodoistToken-error"
                : "addTodoistToken-hint"
            }
            className="mt-1.5"
          />
          {fieldErrors.todoistToken ? (
            <p id="addTodoistToken-error" className="mt-1.5 text-sm text-error">
              {fieldErrors.todoistToken}
            </p>
          ) : (
            <p id="addTodoistToken-hint" className="mt-1.5 text-xs leading-relaxed text-muted">
              Open Todoist, go to{" "}
              <a
                href="https://app.todoist.com/app/settings/integrations/developer"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
              >
                Settings → Integrations → Developer
              </a>
              , and copy your API token.
            </p>
          )}
        </div>
      ) : null}

      {provider === "garminMcp" ? (
        <div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="addGarminMcpPreset"
                className="block text-sm font-medium text-on-surface"
              >
                Server
              </label>
              <select
                id="addGarminMcpPreset"
                value={mcpPresetId}
                onChange={(event) =>
                  selectMcpPreset(event.target.value as GarminMcpPresetId)
                }
                disabled={isSubmitting}
                className={cn(inputClassName(), "mt-1.5")}
              >
                {GARMIN_MCP_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:pt-[1.65rem]">
              <p className="text-xs leading-relaxed text-muted">
                {mcpPreset.description}
              </p>
            </div>
          </div>

          <details className="group mt-3 rounded-lg border border-outline bg-surface-muted/40 px-3.5 py-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-on-surface [&::-webkit-details-marker]:hidden">
              <span>How to connect {mcpPreset.name}</span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180"
                strokeWidth={1.75}
              />
            </summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-muted marker:text-muted">
              {mcpPreset.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {mcpPreset.linkUrl ? (
              <a
                href={mcpPreset.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1 rounded-md text-xs font-medium text-secondary underline decoration-secondary/30 underline-offset-2 transition-colors hover:decoration-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {mcpPreset.linkLabel ?? "Open server page"}
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                  strokeWidth={1.75}
                />
              </a>
            ) : null}
            {customOAuthUrl ? (
              <p className="mt-3 rounded-md bg-surface px-2.5 py-2 text-xs leading-relaxed text-muted">
                This URL is a MissingMCP server. It signs in with a browser
                page, so zone2.fyi opens the MissingMCP sign-in when you
                connect.
              </p>
            ) : null}
            {mcpPreset.note ? (
              <p className="mt-3 rounded-md bg-surface px-2.5 py-2 text-xs leading-relaxed text-muted">
                {mcpPreset.note}
              </p>
            ) : null}
          </details>

          <div
            className={cn(
              "mt-3 grid gap-3",
              showMcpToken && "sm:grid-cols-2",
            )}
          >
            <div>
              <label
                htmlFor="addGarminMcpUrl"
                className="block text-sm font-medium text-on-surface"
              >
                Server URL
              </label>
              <input
                id="addGarminMcpUrl"
                name="url"
                type="url"
                inputMode="url"
                value={mcpUrl}
                onChange={(event) => {
                  setMcpUrl(event.target.value);
                  clearError("url");
                }}
                readOnly={mcpUrlReadOnly}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={mcpPreset.placeholderUrl || DEFAULT_MCP_URL}
                disabled={isSubmitting}
                aria-invalid={fieldErrors.url ? true : undefined}
                aria-describedby={
                  fieldErrors.url
                    ? "addGarminMcpUrl-error"
                    : "addGarminMcpUrl-hint"
                }
                className={inputClassName(
                  Boolean(fieldErrors.url),
                  cn(
                    "mt-1.5",
                    mcpUrlReadOnly && "bg-surface-muted/60 text-muted",
                  ),
                )}
              />
              {fieldErrors.url ? (
                <p id="addGarminMcpUrl-error" className="mt-1.5 text-sm text-error">
                  {fieldErrors.url}
                </p>
              ) : (
                <p id="addGarminMcpUrl-hint" className="mt-1.5 text-xs text-muted">
                  {mcpPreset.auth === "oauth"
                    ? "MissingMCP signs in with OAuth. Select the button below to open the sign-in page."
                    : mcpPreset.auth === "url"
                      ? "Paste the private link from garminmcp.com. It works like a key, so keep it private. This server is read-only."
                      : mcpPreset.auth === "custom"
                        ? "Public HTTPS address of an MCP server. Read-only servers work for AI questions."
                        : "Hosted Garmin MCP server. Add the access key next to it."}
                </p>
              )}
            </div>
            {showMcpToken ? (
              <div>
                <label
                  htmlFor="addGarminMcpToken"
                  className="block text-sm font-medium text-on-surface"
                >
                  {mcpPreset.auth === "token"
                    ? "Access key"
                    : "Access token (optional)"}
                </label>
                <SecretInput
                  id="addGarminMcpToken"
                  name="token"
                  value={mcpToken}
                  onChange={(value) => {
                    setMcpToken(value);
                    clearError("token");
                  }}
                  placeholder={
                    mcpPreset.auth === "token"
                      ? "gm_live_..."
                      : "Optional access token"
                  }
                  disabled={isSubmitting}
                  invalid={Boolean(fieldErrors.token)}
                  describedBy={
                    fieldErrors.token
                      ? "addGarminMcpToken-error"
                      : "addGarminMcpToken-hint"
                  }
                  className="mt-1.5"
                />
                {fieldErrors.token ? (
                  <p
                    id="addGarminMcpToken-error"
                    className="mt-1.5 text-sm text-error"
                  >
                    {fieldErrors.token}
                  </p>
                ) : (
                  <p
                    id="addGarminMcpToken-hint"
                    className="mt-1.5 text-xs text-muted"
                  >
                    {mcpPreset.auth === "token"
                      ? "Create a key at garmincommunitymcp.com. It stays in the encrypted session."
                      : "Only if your server needs one. It stays in the encrypted session."}
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {provider === "ai" ? (
        <div>
          <div>
            <label
              htmlFor="addAiProvider"
              className="block text-sm font-medium text-on-surface"
            >
              Provider
            </label>
            <select
              id="addAiProvider"
              value={aiProvider}
              onChange={(event) =>
                selectAiProvider(event.target.value as AiProviderId)
              }
              disabled={isSubmitting}
              className={cn(inputClassName(), "mt-1.5")}
            >
              {AI_PROVIDER_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <details className="group mt-3 rounded-lg border border-outline bg-surface-muted/40 px-3.5 py-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-on-surface [&::-webkit-details-marker]:hidden">
              <span>
                How to get a key
                {aiProvider === "custom" ? " and base URL" : "."}
              </span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180"
                strokeWidth={1.75}
              />
            </summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-muted marker:text-muted">
              {aiOption.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {aiOption.keyUrl ? (
              <a
                href={aiOption.keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1 rounded-md text-xs font-medium text-secondary underline decoration-secondary/30 underline-offset-2 transition-colors hover:decoration-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Open {aiOption.shortLabel} API keys
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                  strokeWidth={1.75}
                />
              </a>
            ) : null}
            <p className="mt-3 rounded-md bg-surface px-2.5 py-2 text-xs leading-relaxed text-muted">
              The key stays in this encrypted session. It is sent only to the
              API base URL you enter.
            </p>
          </details>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="addAiApiKey"
                className="block text-sm font-medium text-on-surface"
              >
                API key
              </label>
              <SecretInput
                id="addAiApiKey"
                name="aiApiKey"
                value={aiApiKey}
                onChange={handleAiKeyChange}
                placeholder={`Paste your ${aiOption.shortLabel} API key`}
                disabled={isSubmitting}
                invalid={Boolean(fieldErrors.aiApiKey)}
                describedBy={
                  fieldErrors.aiApiKey ? "addAiApiKey-error" : "addAiApiKey-hint"
                }
                className="mt-1.5"
              />
              {fieldErrors.aiApiKey ? (
                <p id="addAiApiKey-error" className="mt-1.5 text-sm text-error">
                  {fieldErrors.aiApiKey}
                </p>
              ) : (
                <p id="addAiApiKey-hint" className="mt-1.5 text-xs text-muted">
                  Use a key from {aiOption.shortLabel}. It stays in this
                  session.
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="addAiBaseUrl"
                className="block text-sm font-medium text-on-surface"
              >
                API base URL
              </label>
              <input
                id="addAiBaseUrl"
                name="aiBaseUrl"
                type="url"
                inputMode="url"
                value={aiBaseUrl}
                onChange={(event) => {
                  setAiBaseUrl(event.target.value);
                  clearError("aiBaseUrl");
                }}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={aiOption.baseUrl || "https://api.example.com/v1"}
                disabled={isSubmitting}
                aria-invalid={fieldErrors.aiBaseUrl ? true : undefined}
                aria-describedby={
                  fieldErrors.aiBaseUrl
                    ? "addAiBaseUrl-error"
                    : "addAiBaseUrl-hint"
                }
                className={inputClassName(
                  Boolean(fieldErrors.aiBaseUrl),
                  "mt-1.5",
                )}
              />
              {fieldErrors.aiBaseUrl ? (
                <p id="addAiBaseUrl-error" className="mt-1.5 text-sm text-error">
                  {fieldErrors.aiBaseUrl}
                </p>
              ) : (
                <p id="addAiBaseUrl-hint" className="mt-1.5 text-xs text-muted">
                  {aiProvider === "custom"
                    ? "The OpenAI-compatible base URL for this provider."
                    : `Filled for ${aiOption.shortLabel}. You can change it.`}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="addAiModel"
                className="block text-sm font-medium text-on-surface"
              >
                Model
              </label>
              <input
                id="addAiModel"
                name="aiModel"
                type="text"
                value={aiModel}
                onChange={(event) => {
                  setAiModel(event.target.value);
                  clearError("aiModel");
                }}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={aiOption.defaultModel || "gpt-4o-mini"}
                disabled={isSubmitting}
                aria-invalid={fieldErrors.aiModel ? true : undefined}
                aria-describedby={
                  fieldErrors.aiModel ? "addAiModel-error" : "addAiModel-hint"
                }
                className={inputClassName(
                  Boolean(fieldErrors.aiModel),
                  "mt-1.5",
                )}
              />
              {fieldErrors.aiModel ? (
                <p id="addAiModel-error" className="mt-1.5 text-sm text-error">
                  {fieldErrors.aiModel}
                </p>
              ) : (
                <p id="addAiModel-hint" className="mt-1.5 text-xs text-muted">
                  {aiProvider === "custom"
                    ? "The model name that this provider uses."
                    : `Defaults to ${aiOption.defaultModel}.`}
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {formError ? (
        <InlineAlert tone="error" className="mt-4">
          {formError}
        </InlineAlert>
      ) : null}

      {provider === "garminMcp" && mcpUsesOAuth ? (
        <a
          href={`/api/garmin-mcp/oauth/start?url=${encodeURIComponent(
            mcpUrl.trim(),
          )}`}
          className={buttonClassName({ className: "mt-4" })}
        >
          {customOAuthUrl
            ? "Continue to MissingMCP sign-in"
            : `Connect with ${mcpPreset.name}`}
          <ArrowRight aria-hidden="true" className="size-4" strokeWidth={1.9} />
        </a>
      ) : (
        <Button type="submit" disabled={isSubmitting} className="mt-4">
          {isSubmitting ? (
            <>
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
              {PENDING_LABELS[provider]}
            </>
          ) : (
            <>
              {SUBMIT_LABELS[provider]}
              <ArrowRight
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.9}
              />
            </>
          )}
        </Button>
      )}
    </form>
  );
}

export function RemoveConnectionButton({ provider }: { provider: ProviderId }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRemove() {
    if (isPending) return;
    setIsPending(true);
    setError(null);
    try {
      await apiJson<{ ok: true }>("/api/auth/connections", {
        method: "DELETE",
        body: JSON.stringify({ provider }),
      });
      queryClient.clear();
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not remove this connection. Try again.",
      );
      setIsPending(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      {error ? (
        <span role="alert" className="text-xs text-error">
          {error}
        </span>
      ) : null}
      <button
        type="button"
        onClick={handleRemove}
        disabled={isPending}
        className="rounded-md px-1.5 py-1 text-xs font-medium text-muted underline-offset-2 transition-colors hover:text-error hover:underline disabled:opacity-50"
      >
        {isPending ? "Removing..." : "Remove"}
      </button>
    </span>
  );
}
