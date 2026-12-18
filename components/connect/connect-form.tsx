"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { ApiClientError, apiJson } from "@/lib/api-client";
import { SESSION_CONFIG_MESSAGE } from "@/lib/session";
import {
  apiKeySchema,
  athleteIdSchema,
  connectRequestSchema,
} from "@/lib/validation";

type FieldErrors = {
  apiKey?: string;
  athleteId?: string;
};

export function ConnectForm({ serverReady }: { serverReady: boolean }) {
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
    if (isSubmitting || !serverReady) return;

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
      className="mt-6"
      aria-label="Connect intervals.icu"
    >
      {!serverReady ? (
        <InlineAlert tone="error" className="mb-5">
          <p className="font-semibold">Set up is not finished</p>
          <p className="mt-0.5">{SESSION_CONFIG_MESSAGE}</p>
        </InlineAlert>
      ) : null}

      <div className="space-y-4">
        <div>
          <label
            htmlFor="apiKey"
            className="block text-sm font-semibold text-on-surface"
          >
            API key
          </label>
          <div className="relative mt-2">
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
              disabled={!serverReady || isSubmitting}
              aria-invalid={fieldErrors.apiKey ? true : undefined}
              aria-describedby={
                fieldErrors.apiKey ? "apiKey-error" : "apiKey-hint"
              }
              className={`h-12 w-full rounded-2xl border bg-background px-4 pr-12 text-[0.95rem] text-on-surface placeholder:text-muted/70 transition-[border-color,box-shadow] duration-150 focus:outline-none focus:ring-4 disabled:opacity-60 ${
                fieldErrors.apiKey
                  ? "border-error focus:border-error focus:ring-error/15"
                  : "border-outline-strong focus:border-primary focus:ring-primary/15"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowKey((current) => !current)}
              aria-label={showKey ? "Hide API key" : "Show API key"}
              aria-pressed={showKey}
              disabled={!serverReady || isSubmitting}
              className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-50"
            >
              {showKey ? (
                <EyeOff aria-hidden="true" className="size-[1.1rem]" />
              ) : (
                <Eye aria-hidden="true" className="size-[1.1rem]" />
              )}
            </button>
          </div>
          {fieldErrors.apiKey ? (
            <p
              id="apiKey-error"
              className="mt-1.5 text-sm text-error"
            >
              {fieldErrors.apiKey}
            </p>
          ) : (
            <p id="apiKey-hint" className="mt-1.5 text-xs text-muted">
              Find it in intervals.icu under Settings, then Developer
              Settings.
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="athleteId"
            className="block text-sm font-semibold text-on-surface"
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
            disabled={!serverReady || isSubmitting}
            aria-invalid={fieldErrors.athleteId ? true : undefined}
            aria-describedby={
              fieldErrors.athleteId ? "athleteId-error" : "athleteId-hint"
            }
            className={`mt-2 h-12 w-full rounded-2xl border bg-background px-4 text-[0.95rem] text-on-surface placeholder:text-muted/70 transition-[border-color,box-shadow] duration-150 focus:outline-none focus:ring-4 disabled:opacity-60 ${
              fieldErrors.athleteId
                ? "border-error focus:border-error focus:ring-error/15"
                : "border-outline-strong focus:border-primary focus:ring-primary/15"
            }`}
          />
          {fieldErrors.athleteId ? (
            <p
              id="athleteId-error"
              className="mt-1.5 text-sm text-error"
            >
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

      <Button
        type="submit"
        size="lg"
        disabled={!serverReady || isSubmitting}
        className="mt-5 h-12 w-full rounded-2xl"
      >
        {isSubmitting ? (
          <>
            <LoaderCircle
              aria-hidden="true"
              className="size-[1.1rem] animate-spin"
            />
            Checking your account...
          </>
        ) : (
          "Connect account"
        )}
      </Button>
    </form>
  );
}
