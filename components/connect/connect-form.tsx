"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { ApiClientError, apiJson } from "@/lib/api-client";
import {
  apiKeySchema,
  athleteIdSchema,
  connectRequestSchema,
} from "@/lib/validation";

type FieldErrors = {
  apiKey?: string;
  athleteId?: string;
};

const inputClass =
  "h-11 w-full rounded-xl border bg-surface px-3.5 text-sm text-on-surface placeholder:text-faint transition-[border-color,box-shadow] duration-150 focus:outline-none focus:ring-2 disabled:opacity-60";

export function ConnectForm() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [apiKey, setApiKey] = useState("");
  const [athleteId, setAthleteId] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const apiKeyRef = useRef<HTMLInputElement>(null);
  const athleteIdRef = useRef<HTMLInputElement>(null);
  const pendingFocusRef = useRef<"apiKey" | "athleteId" | null>(null);

  function focusField(field?: string) {
    if (field === "apiKey") apiKeyRef.current?.focus();
    else if (field === "athleteId") athleteIdRef.current?.focus();
  }

  // Inputs are disabled while submitting. Focus the invalid field only after
  // the submit state clears and the inputs are interactive again.
  useEffect(() => {
    if (isSubmitting) return;
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;
    if (target === "apiKey") apiKeyRef.current?.focus();
    else athleteIdRef.current?.focus();
  }, [isSubmitting]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);

    const parsed = connectRequestSchema.safeParse({ apiKey, athleteId });
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      let firstInvalid: "apiKey" | "athleteId" | undefined;

      const apiKeyResult = apiKeySchema.safeParse(apiKey);
      if (!apiKeyResult.success) {
        nextErrors.apiKey =
          apiKeyResult.error.issues[0]?.message ?? "Check your API key.";
        firstInvalid = "apiKey";
      }

      const athleteResult = athleteIdSchema.safeParse(athleteId);
      if (!athleteResult.success) {
        nextErrors.athleteId =
          athleteResult.error.issues[0]?.message ?? "Check your athlete ID.";
        firstInvalid ??= "athleteId";
      }

      setFieldErrors(nextErrors);
      focusField(firstInvalid);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setIsSubmitting(true);

    try {
      await apiJson<{ ok: true }>("/api/auth/connect", {
        method: "POST",
        body: JSON.stringify({
          apiKey: parsed.data.apiKey,
          athleteId: parsed.data.athleteId,
        }),
      });

      // Drop any cached data from a previous connection before loading the
      // new athlete through the proxy.
      queryClient.clear();
      router.replace("/calendar");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.field === "apiKey" || error.field === "athleteId") {
          setFieldErrors({ [error.field]: error.message });
          pendingFocusRef.current = error.field;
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
      className="mt-5"
      aria-label="Connect intervals.icu"
    >
      <div className="space-y-4">
        <div>
          <label
            htmlFor="apiKey"
            className="block text-sm font-medium text-on-surface"
          >
            API key
          </label>
          <div className="relative mt-1.5">
            <input
              ref={apiKeyRef}
              id="apiKey"
              name="apiKey"
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(event) => {
                setApiKey(event.target.value);
                if (fieldErrors.apiKey) {
                  setFieldErrors((current) => ({
                    ...current,
                    apiKey: undefined,
                  }));
                }
              }}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Paste your API key"
              disabled={isSubmitting}
              aria-invalid={fieldErrors.apiKey ? true : undefined}
              aria-describedby={
                fieldErrors.apiKey ? "apiKey-error" : "apiKey-hint"
              }
              className={`${inputClass} pr-11 ${
                fieldErrors.apiKey
                  ? "border-error focus:border-error focus:ring-error/20"
                  : "border-outline-strong focus:border-primary focus:ring-primary/25"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowKey((current) => !current)}
              aria-label={showKey ? "Hide API key" : "Show API key"}
              aria-pressed={showKey}
              disabled={isSubmitting}
              className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface disabled:opacity-50"
            >
              {showKey ? (
                <EyeOff aria-hidden="true" className="size-4" strokeWidth={1.75} />
              ) : (
                <Eye aria-hidden="true" className="size-4" strokeWidth={1.75} />
              )}
            </button>
          </div>
          {fieldErrors.apiKey ? (
            <p id="apiKey-error" className="mt-1.5 text-sm text-error">
              {fieldErrors.apiKey}
            </p>
          ) : (
            <p id="apiKey-hint" className="mt-1.5 text-xs text-muted">
              Find it in intervals.icu under Settings, then Developer Settings.
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="athleteId"
            className="block text-sm font-medium text-on-surface"
          >
            Athlete ID
          </label>
          <input
            ref={athleteIdRef}
            id="athleteId"
            name="athleteId"
            type="text"
            value={athleteId}
            onChange={(event) => {
              setAthleteId(event.target.value);
              if (fieldErrors.athleteId) {
                setFieldErrors((current) => ({
                  ...current,
                  athleteId: undefined,
                }));
              }
            }}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="i12345"
            disabled={isSubmitting}
            aria-invalid={fieldErrors.athleteId ? true : undefined}
            aria-describedby={
              fieldErrors.athleteId ? "athleteId-error" : "athleteId-hint"
            }
            className={`mt-1.5 ${inputClass} ${
              fieldErrors.athleteId
                ? "border-error focus:border-error focus:ring-error/20"
                : "border-outline-strong focus:border-primary focus:ring-primary/25"
            }`}
          />
          {fieldErrors.athleteId ? (
            <p id="athleteId-error" className="mt-1.5 text-sm text-error">
              {fieldErrors.athleteId}
            </p>
          ) : (
            <p id="athleteId-hint" className="mt-1.5 text-xs text-muted">
              Your intervals.icu ID, like i12345.
            </p>
          )}
        </div>
      </div>

      {formError ? (
        <InlineAlert tone="error" className="mt-4">
          {formError}
        </InlineAlert>
      ) : null}

      <Button type="submit" size="lg" disabled={isSubmitting} className="mt-5 w-full">
        {isSubmitting ? (
          <>
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin"
            />
            Checking your account...
          </>
        ) : (
          <>
            Connect account
            <ArrowRight aria-hidden="true" className="size-4" strokeWidth={1.9} />
          </>
        )}
      </Button>
    </form>
  );
}
