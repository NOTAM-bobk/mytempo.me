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
  apiKeySchema,
  athleteIdSchema,
  garminApiKeySchema,
} from "@/lib/validation";

type FieldName = "apiKey" | "athleteId" | "garminApiKey";
type FieldErrors = Partial<Record<FieldName, string>>;

export function AddConnectionForm({ provider }: { provider: ProviderId }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isGarmin = provider === "garmin";

  const [apiKey, setApiKey] = useState("");
  const [athleteId, setAthleteId] = useState("");
  const [garminApiKey, setGarminApiKey] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const athleteIdRef = useRef<HTMLInputElement>(null);
  const garminApiKeyRef = useRef<HTMLInputElement>(null);

  function clearError(field: FieldName) {
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  useEffect(() => {
    if (isSubmitting) return;
    if (fieldErrors.athleteId) athleteIdRef.current?.focus();
    else if (fieldErrors.garminApiKey) garminApiKeyRef.current?.focus();
  }, [fieldErrors, isSubmitting]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    const nextErrors: FieldErrors = {};
    let payload: Record<string, string>;

    if (isGarmin) {
      const result = garminApiKeySchema.safeParse(garminApiKey);
      if (!result.success) {
        nextErrors.garminApiKey =
          result.error.issues[0]?.message ?? "Check your Garmin API key.";
        setFieldErrors(nextErrors);
        return;
      }
      payload = { provider: "garmin", garminApiKey: result.data };
    } else {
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
        if (
          error.field === "apiKey" ||
          error.field === "athleteId" ||
          error.field === "garminApiKey"
        ) {
          setFieldErrors({ [error.field]: error.message });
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
      onSubmit={handleSubmit}
      noValidate
      className="mt-4"
      aria-label={`Add ${isGarmin ? "Garmin" : "intervals.icu"} connection`}
    >
      {isGarmin ? (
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
      ) : (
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
              ref={athleteIdRef}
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
      )}

      {formError ? (
        <InlineAlert tone="error" className="mt-4">
          {formError}
        </InlineAlert>
      ) : null}

      <Button type="submit" disabled={isSubmitting} className="mt-4">
        {isSubmitting ? (
          <>
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            Checking key...
          </>
        ) : (
          <>
            {isGarmin ? "Add Garmin" : "Add intervals.icu"}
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
