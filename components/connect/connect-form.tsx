"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  LoaderCircle,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Mascot } from "@/components/ui/mascot";
import {
  SecretInput,
  inputClassName,
} from "@/components/ui/secret-input";
import { ApiClientError, apiJson } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  apiKeySchema,
  athleteIdSchema,
  connectRequestSchema,
  garminApiKeySchema,
} from "@/lib/validation";

type ProviderMode = "intervals" | "garmin" | "both";
type FieldName = "apiKey" | "athleteId" | "garminApiKey";
type FieldErrors = Partial<Record<FieldName, string>>;

const MODES: readonly { value: ProviderMode; label: string }[] = [
  { value: "intervals", label: "Intervals.icu" },
  { value: "garmin", label: "Garmin" },
  { value: "both", label: "Both" },
];

const GARMIN_KEY_URL =
  "https://connect.garmin.com/app/settings/personalApiToken";

export function ConnectForm() {
  const router = useRouter();

  const [mode, setMode] = useState<ProviderMode>("intervals");
  const [apiKey, setApiKey] = useState("");
  const [athleteId, setAthleteId] = useState("");
  const [garminApiKey, setGarminApiKey] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDemoLoading, setIsDemoLoading] = useState(false);

  const apiKeyRef = useRef<HTMLInputElement>(null);
  const athleteIdRef = useRef<HTMLInputElement>(null);
  const garminApiKeyRef = useRef<HTMLInputElement>(null);
  const pendingFocusRef = useRef<FieldName | null>(null);

  const needsIntervals = mode !== "garmin";
  const needsGarmin = mode !== "intervals";

  function focusField(field: FieldName | undefined) {
    if (field === "apiKey") apiKeyRef.current?.focus();
    else if (field === "athleteId") athleteIdRef.current?.focus();
    else if (field === "garminApiKey") garminApiKeyRef.current?.focus();
  }

  // Inputs are disabled while submitting. Focus the invalid field only after
  // the submit state clears and the inputs are interactive again.
  useEffect(() => {
    if (isSubmitting) return;
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;
    focusField(target);
  }, [isSubmitting]);

  function clearError(field: FieldName) {
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  function changeMode(next: ProviderMode) {
    if (next === mode) return;
    setMode(next);
    setFieldErrors({});
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);

    const nextErrors: FieldErrors = {};
    let firstInvalid: FieldName | undefined;
    const markInvalid = (field: FieldName, message: string) => {
      nextErrors[field] = message;
      firstInvalid ??= field;
    };

    if (needsIntervals) {
      const keyResult = apiKeySchema.safeParse(apiKey);
      if (!keyResult.success) {
        markInvalid(
          "apiKey",
          keyResult.error.issues[0]?.message ?? "Check your API key.",
        );
      }
      const athleteResult = athleteIdSchema.safeParse(athleteId);
      if (!athleteResult.success) {
        markInvalid(
          "athleteId",
          athleteResult.error.issues[0]?.message ?? "Check your athlete ID.",
        );
      }
    }
    if (needsGarmin) {
      const garminResult = garminApiKeySchema.safeParse(garminApiKey);
      if (!garminResult.success) {
        markInvalid(
          "garminApiKey",
          garminResult.error.issues[0]?.message ?? "Check your Garmin API key.",
        );
      }
    }

    if (firstInvalid) {
      setFieldErrors(nextErrors);
      focusField(firstInvalid);
      return;
    }

    const payload = {
      ...(needsIntervals ? { apiKey, athleteId } : {}),
      ...(needsGarmin ? { garminApiKey } : {}),
    };
    const parsed = connectRequestSchema.safeParse(payload);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path[0];
      if (field === "apiKey" || field === "athleteId" || field === "garminApiKey") {
        setFieldErrors({ [field]: issue?.message ?? "Check this field." });
        focusField(field);
      } else {
        setFormError("Check the form and try again.");
      }
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      await apiJson<{ ok: true }>("/api/auth/connect", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });

      router.replace(parsed.data.apiKey ? "/calendar" : "/insights");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (
          error.field === "apiKey" ||
          error.field === "athleteId" ||
          error.field === "garminApiKey"
        ) {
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

  async function handleDemo() {
    if (isSubmitting || isDemoLoading) return;
    setFormError(null);
    setIsDemoLoading(true);
    try {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      await apiJson<{ ok: true; home: string }>("/api/auth/demo", {
        method: "POST",
        body: JSON.stringify({ today }),
      });
      router.replace("/calendar");
      router.refresh();
    } catch (error) {
      setFormError(
        error instanceof ApiClientError
          ? error.message
          : "Could not start the demo. Try again.",
      );
      setIsDemoLoading(false);
    }
  }

  const submitLabel =
    mode === "intervals"
      ? "Connect intervals.icu"
      : mode === "garmin"
        ? "Connect Garmin"
        : "Connect both";

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-5" aria-label="Connect training accounts">
      <div
        role="radiogroup"
        aria-label="Choose accounts"
        className="grid grid-cols-3 gap-1 rounded-lg border border-outline bg-surface-muted p-1"
      >
        {MODES.map((option) => {
          const checked = option.value === mode;
          return (
            <label
              key={option.value}
              className="relative cursor-pointer select-none"
            >
              <input
                type="radio"
                name="providerMode"
                value={option.value}
                checked={checked}
                onChange={() => changeMode(option.value)}
                disabled={isSubmitting}
                className="peer sr-only"
              />
              <span
                className={cn(
                  "block rounded-md px-2 py-2 text-center text-[13px] font-medium leading-none transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary",
                  checked
                    ? "bg-surface text-on-surface shadow-panel"
                    : "text-muted hover:text-on-surface",
                )}
              >
                {option.label}
              </span>
            </label>
          );
        })}
      </div>

      <div className="mt-4 space-y-4">
        {needsIntervals ? (
          <>
            <div>
              <label
                htmlFor="apiKey"
                className="block text-sm font-medium text-on-surface"
              >
                intervals.icu API key
              </label>
              <SecretInput
                id="apiKey"
                name="apiKey"
                value={apiKey}
                onChange={(value) => {
                  setApiKey(value);
                  clearError("apiKey");
                }}
                placeholder="Paste your API key"
                disabled={isSubmitting}
                invalid={Boolean(fieldErrors.apiKey)}
                describedBy={fieldErrors.apiKey ? "apiKey-error" : "apiKey-hint"}
                className="mt-1.5"
              />
              {fieldErrors.apiKey ? (
                <p id="apiKey-error" className="mt-1.5 text-sm text-error">
                  {fieldErrors.apiKey}
                </p>
              ) : (
                <p id="apiKey-hint" className="mt-1.5 text-xs text-muted">
                  intervals.icu → Settings → Developer Settings.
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
                  fieldErrors.athleteId ? "athleteId-error" : "athleteId-hint"
                }
                className={inputClassName(Boolean(fieldErrors.athleteId), "mt-1.5")}
              />
              {fieldErrors.athleteId ? (
                <p id="athleteId-error" className="mt-1.5 text-sm text-error">
                  {fieldErrors.athleteId}
                </p>
              ) : (
                <p id="athleteId-hint" className="mt-1.5 text-xs text-muted">
                  Starts with i, like i12345.
                </p>
              )}
            </div>
          </>
        ) : null}

        {needsGarmin ? (
          <div>
            <label
              htmlFor="garminApiKey"
              className="block text-sm font-medium text-on-surface"
            >
              Garmin Personal API key
            </label>
            <SecretInput
              id="garminApiKey"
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
                fieldErrors.garminApiKey ? "garminApiKey-error" : "garminApiKey-hint"
              }
              className="mt-1.5"
            />
            {fieldErrors.garminApiKey ? (
              <p id="garminApiKey-error" className="mt-1.5 text-sm text-error">
                {fieldErrors.garminApiKey}
              </p>
            ) : (
              <p id="garminApiKey-hint" className="mt-1.5 text-xs text-muted">
                Garmin Connect → Settings →{" "}
                <a
                  href={GARMIN_KEY_URL}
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
      </div>

      {formError ? (
        <InlineAlert tone="error" className="mt-4">
          {formError}
        </InlineAlert>
      ) : null}

      <Button
        type="submit"
        size="lg"
        disabled={isSubmitting || isDemoLoading}
        className="mt-5 w-full"
      >
        {isSubmitting ? (
          <>
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            Checking keys...
          </>
        ) : (
          <>
            {submitLabel}
            <ArrowRight aria-hidden="true" className="size-4" strokeWidth={1.9} />
          </>
        )}
      </Button>

      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={() => void handleDemo()}
        disabled={isSubmitting || isDemoLoading}
        className="mt-3 w-full"
      >
        {isDemoLoading ? (
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <Sparkles aria-hidden="true" className="size-4" strokeWidth={1.8} />
        )}
        {isDemoLoading ? "Loading demo..." : "Explore with demo data"}
      </Button>
      <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted">
        <Mascot pose="wave" size={18} className="rounded-md" />
        See the app with a sample athlete. No keys needed.
      </p>

      <details className="group mt-4 rounded-lg border border-outline">
        <summary className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3.5 py-2.5 text-[13px] font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted">
          Where to find your keys
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180"
            strokeWidth={1.75}
          />
        </summary>
        <div className="space-y-3 border-t border-outline px-3.5 py-3 text-xs leading-relaxed text-muted">
          {needsIntervals ? (
            <div>
              <p className="font-medium text-on-surface">intervals.icu</p>
              <ol className="mt-1 list-decimal space-y-1 pl-4">
                <li>
                  Sign in at intervals.icu and open Settings, then Developer
                  Settings.
                </li>
                <li>Copy the API key and your athlete ID (like i12345).</li>
              </ol>
            </div>
          ) : null}
          {needsGarmin ? (
            <div>
              <p className="font-medium text-on-surface">Garmin Connect</p>
              <ol className="mt-1 list-decimal space-y-1 pl-4">
                <li>
                  Sign in at Garmin Connect and open Settings, then Personal
                  API Tokens.
                </li>
                <li>Create a key and copy it now. Garmin shows it once.</li>
              </ol>
            </div>
          ) : null}
        </div>
      </details>
    </form>
  );
}
