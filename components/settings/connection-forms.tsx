"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import {
  SecretInput,
  inputClassName,
} from "@/components/ui/secret-input";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type { ProviderId } from "@/lib/providers";
import {
  aiApiKeySchema,
  aiBaseUrlSchema,
  aiModelSchema,
  apiKeySchema,
  athleteIdSchema,
  garminApiKeySchema,
  garminMcpTokenSchema,
  garminMcpUrlSchema,
} from "@/lib/validation";

const DEFAULT_MCP_URL = "https://mcp.garmincommunitymcp.com/mcp";

type FieldName =
  | "apiKey"
  | "athleteId"
  | "garminApiKey"
  | "url"
  | "token"
  | "aiApiKey"
  | "aiBaseUrl"
  | "aiModel";
type FieldErrors = Partial<Record<FieldName, string>>;

const PROVIDER_LABELS: Record<ProviderId, string> = {
  intervals: "intervals.icu",
  garmin: "Garmin",
  garminMcp: "Garmin MCP",
  ai: "AI",
};

const SUBMIT_LABELS: Record<ProviderId, string> = {
  intervals: "Add intervals.icu",
  garmin: "Add Garmin",
  garminMcp: "Connect Garmin MCP",
  ai: "Save AI key",
};

const PENDING_LABELS: Record<ProviderId, string> = {
  intervals: "Checking key...",
  garmin: "Checking key...",
  garminMcp: "Checking server...",
  ai: "Checking key...",
};

function serverFieldToLocal(
  provider: ProviderId,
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
  if (field === "apiKey" || field === "athleteId") return field;
  return null;
}

export function AddConnectionForm({ provider }: { provider: ProviderId }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);

  const [apiKey, setApiKey] = useState("");
  const [athleteId, setAthleteId] = useState("");
  const [garminApiKey, setGarminApiKey] = useState("");
  const [mcpUrl, setMcpUrl] = useState(DEFAULT_MCP_URL);
  const [mcpToken, setMcpToken] = useState("");
  const [aiApiKey, setAiApiKey] = useState("");
  const [aiBaseUrl, setAiBaseUrl] = useState("");
  const [aiModel, setAiModel] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function clearError(field: FieldName) {
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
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
          tokenResult.error.issues[0]?.message ?? "Check the access token.";
      }
      if (!urlResult.success || !tokenResult.success) {
        setFieldErrors(nextErrors);
        return;
      }
      payload = { provider: "garminMcp", url: urlResult.data };
      if (tokenResult.data) payload.token = tokenResult.data;
    } else {
      const keyResult = aiApiKeySchema.safeParse(aiApiKey);
      const baseResult = aiBaseUrl.trim()
        ? aiBaseUrlSchema.safeParse(aiBaseUrl)
        : { success: true as const, data: undefined };
      const modelResult = aiModel.trim()
        ? aiModelSchema.safeParse(aiModel)
        : { success: true as const, data: undefined };
      if (!keyResult.success) {
        nextErrors.aiApiKey =
          keyResult.error.issues[0]?.message ?? "Check your AI API key.";
      }
      if (!baseResult.success) {
        nextErrors.aiBaseUrl =
          baseResult.error.issues[0]?.message ?? "Check the base URL.";
      }
      if (!modelResult.success) {
        nextErrors.aiModel =
          modelResult.error.issues[0]?.message ?? "Check the model name.";
      }
      if (!keyResult.success || !baseResult.success || !modelResult.success) {
        setFieldErrors(nextErrors);
        return;
      }
      payload = { provider: "ai", apiKey: keyResult.data };
      if (baseResult.data) payload.baseUrl = baseResult.data;
      if (modelResult.data) payload.model = modelResult.data;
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
    } catch (error) {
      if (error instanceof ApiClientError) {
        const localField = serverFieldToLocal(provider, error.field);
        if (localField) {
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
              <p id="addApiKey-hint" className="mt-1.5 text-xs text-muted">
                Settings → Developer Settings.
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
              <p id="addAthleteId-hint" className="mt-1.5 text-xs text-muted">
                Starts with i, like i12345.
              </p>
            )}
          </div>
        </div>
      ) : null}

      {provider === "garminMcp" ? (
        <div className="grid gap-3 sm:grid-cols-2">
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
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder={DEFAULT_MCP_URL}
              disabled={isSubmitting}
              aria-invalid={fieldErrors.url ? true : undefined}
              aria-describedby={
                fieldErrors.url ? "addGarminMcpUrl-error" : "addGarminMcpUrl-hint"
              }
              className={inputClassName(Boolean(fieldErrors.url), "mt-1.5")}
            />
            {fieldErrors.url ? (
              <p id="addGarminMcpUrl-error" className="mt-1.5 text-sm text-error">
                {fieldErrors.url}
              </p>
            ) : (
              <p id="addGarminMcpUrl-hint" className="mt-1.5 text-xs text-muted">
                Garmin Community MCP is one option. The server must offer a
                workout create tool.
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="addGarminMcpToken"
              className="block text-sm font-medium text-on-surface"
            >
              Access token (optional)
            </label>
            <SecretInput
              id="addGarminMcpToken"
              name="token"
              value={mcpToken}
              onChange={(value) => {
                setMcpToken(value);
                clearError("token");
              }}
              placeholder="gm_live_..."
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
              <p id="addGarminMcpToken-error" className="mt-1.5 text-sm text-error">
                {fieldErrors.token}
              </p>
            ) : (
              <p id="addGarminMcpToken-hint" className="mt-1.5 text-xs text-muted">
                Only if your server needs one. It stays in the encrypted
                session.
              </p>
            )}
          </div>
        </div>
      ) : null}

      {provider === "ai" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="addAiApiKey"
              className="block text-sm font-medium text-on-surface"
            >
              AI API key
            </label>
            <SecretInput
              id="addAiApiKey"
              name="aiApiKey"
              value={aiApiKey}
              onChange={(value) => {
                setAiApiKey(value);
                clearError("aiApiKey");
              }}
              placeholder="Paste your API key"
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
                Use an OpenAI or OpenAI-compatible key. It stays in this
                session.
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="addAiBaseUrl"
              className="block text-sm font-medium text-on-surface"
            >
              API base URL (optional)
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
              placeholder="https://api.openai.com/v1"
              disabled={isSubmitting}
              aria-invalid={fieldErrors.aiBaseUrl ? true : undefined}
              aria-describedby={
                fieldErrors.aiBaseUrl ? "addAiBaseUrl-error" : "addAiBaseUrl-hint"
              }
              className={inputClassName(Boolean(fieldErrors.aiBaseUrl), "mt-1.5")}
            />
            {fieldErrors.aiBaseUrl ? (
              <p id="addAiBaseUrl-error" className="mt-1.5 text-sm text-error">
                {fieldErrors.aiBaseUrl}
              </p>
            ) : (
              <p id="addAiBaseUrl-hint" className="mt-1.5 text-xs text-muted">
                For another OpenAI-compatible provider.
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="addAiModel"
              className="block text-sm font-medium text-on-surface"
            >
              Model (optional)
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
              placeholder="gpt-4o-mini"
              disabled={isSubmitting}
              aria-invalid={fieldErrors.aiModel ? true : undefined}
              aria-describedby={
                fieldErrors.aiModel ? "addAiModel-error" : "addAiModel-hint"
              }
              className={inputClassName(Boolean(fieldErrors.aiModel), "mt-1.5")}
            />
            {fieldErrors.aiModel ? (
              <p id="addAiModel-error" className="mt-1.5 text-sm text-error">
                {fieldErrors.aiModel}
              </p>
            ) : (
              <p id="addAiModel-hint" className="mt-1.5 text-xs text-muted">
                Defaults to gpt-4o-mini.
              </p>
            )}
          </div>
        </div>
      ) : null}

      {formError ? (
        <InlineAlert tone="error" className="mt-4">
          {formError}
        </InlineAlert>
      ) : null}

      <Button type="submit" disabled={isSubmitting} className="mt-4">
        {isSubmitting ? (
          <>
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            {PENDING_LABELS[provider]}
          </>
        ) : (
          <>
            {SUBMIT_LABELS[provider]}
            <ArrowRight aria-hidden="true" className="size-4" strokeWidth={1.9} />
          </>
        )}
      </Button>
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
