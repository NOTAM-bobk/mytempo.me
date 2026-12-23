"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import {
  ChevronRight,
  Clock,
  LoaderCircle,
  Plus,
  UserPlus,
  Users,
} from "lucide-react";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { PageHeading } from "@/components/app/page-heading";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import { inputClassName } from "@/components/ui/secret-input";
import {
  useCoachOverview,
  useCoachRemoveAthlete,
  useCoachRequestAthlete,
} from "@/hooks/use-coach";
import { ApiClientError } from "@/lib/api-client";
import type { CoachAthlete } from "@/lib/coach/types";
import { cn } from "@/lib/utils";

const COACHING_MIGRATION = "supabase/migrations/20261224000000_zone2_coaching.sql";

function pageError(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}

export function CoachSetupPanel() {
  return (
    <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/40 p-5 sm:p-6">
      <MascotBadge pose="plan" size={52} />
      <h2 className="display-title mt-3 text-xl text-on-surface">
        Coaching storage is not set up yet
      </h2>
      <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
        Athletes, planned activities, and coach workouts are saved on the
        server so your athletes see them on their own calendars. Add shared
        storage once, then add your first athlete.
      </p>
      <ol className="mt-4 space-y-2 text-sm text-on-surface">
        <li className="rounded-xl border border-outline bg-surface px-3.5 py-2.5">
          1. Run{" "}
          <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[0.72rem]">
            {COACHING_MIGRATION}
          </code>{" "}
          in the Supabase SQL editor.
        </li>
        <li className="rounded-xl border border-outline bg-surface px-3.5 py-2.5">
          2. Set{" "}
          <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[0.72rem]">
            SUPABASE_URL
          </code>{" "}
          and{" "}
          <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[0.72rem]">
            SUPABASE_SERVICE_ROLE_KEY
          </code>{" "}
          for this deployment. Keep the key on the server.
        </li>
      </ol>
      <p className="mt-3 text-xs text-muted">
        Reload this page after the migration runs and the environment variables
        are set.
      </p>
    </div>
  );
}

function StatusBadge({ status }: { status: CoachAthlete["status"] }) {
  const pending = status === "pending";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-[0.06em]",
        pending
          ? "border-outline bg-surface-muted text-muted"
          : "border-[color-mix(in_oklab,var(--data)_35%,transparent)] bg-data-soft text-on-surface",
      )}
    >
      {pending ? (
        <Clock aria-hidden="true" className="size-3" strokeWidth={2} />
      ) : (
        <Users aria-hidden="true" className="size-3" strokeWidth={2} />
      )}
      {pending ? "Pending" : "Accepted"}
    </span>
  );
}

function AthleteRow({
  athlete,
  confirming,
  busy,
  onAskRemove,
  onCancelRemove,
  onConfirmRemove,
}: {
  athlete: CoachAthlete;
  confirming: boolean;
  busy: boolean;
  onAskRemove: () => void;
  onCancelRemove: () => void;
  onConfirmRemove: () => void;
}) {
  const pending = athlete.status === "pending";
  return (
    <li className="rounded-2xl border border-outline bg-surface p-3.5 shadow-panel sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <AthleteAvatar name={athlete.name} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {pending ? (
              <span className="truncate text-sm font-semibold text-on-surface">
                {athlete.name}
              </span>
            ) : (
              <Link
                href={`/athletes/${encodeURIComponent(athlete.publicId)}`}
                className="truncate rounded-md text-sm font-semibold text-on-surface underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {athlete.name}
              </Link>
            )}
            <StatusBadge status={athlete.status} />
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
            <code className="font-mono text-[0.7rem] tracking-wide text-muted">
              {athlete.publicId}
            </code>
            {pending ? (
              <span>
                Waiting for them to accept. Planned activities and messages
                unlock after they accept.
              </span>
            ) : (
              <span>Planned activities show on their calendar with your name.</span>
            )}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {pending ? null : (
            <Link
              href={`/athletes/${encodeURIComponent(athlete.publicId)}`}
              className={buttonClassName({ variant: "tonal", size: "sm" })}
            >
              Open
              <ChevronRight
                aria-hidden="true"
                className="size-3.5"
                strokeWidth={2}
              />
            </Link>
          )}
          {confirming ? (
            <>
              <Button
                variant="danger"
                size="sm"
                disabled={busy}
                onClick={onConfirmRemove}
              >
                {pending ? "Cancel request" : "Remove athlete"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={onCancelRemove}
              >
                Keep
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={onAskRemove}
              aria-label={
                pending
                  ? `Cancel coach request to ${athlete.name}`
                  : `Remove ${athlete.name}`
              }
            >
              {pending ? "Cancel request" : "Remove"}
            </Button>
          )}
        </div>
      </div>

      {confirming ? (
        <p
          role="status"
          className="mt-3 rounded-xl border border-outline bg-surface-muted/60 px-3 py-2 text-xs leading-relaxed text-muted"
        >
          {pending
            ? `Cancel the coach request to ${athlete.name}? They will no longer see a pending request.`
            : `Remove ${athlete.name}? Planned activities you added for them are removed from their calendar too.`}
        </p>
      ) : null}
    </li>
  );
}

/**
 * Coach-side athlete list: add athletes by public ID or public name, see who
 * has accepted, open an athlete to plan activities, and remove athletes.
 */
export function AthletesView() {
  const overviewQuery = useCoachOverview();
  const requestAthlete = useCoachRequestAthlete();
  const removeAthlete = useCoachRemoveAthlete();

  const inputId = useId();
  const inputErrorId = useId();
  const [addOpen, setAddOpen] = useState(false);
  const [athleteInput, setAthleteInput] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const overview = overviewQuery.data ?? null;
  const athletes = overview?.athletes ?? [];
  const pending = athletes.filter((athlete) => athlete.status === "pending");
  const accepted = athletes.filter((athlete) => athlete.status === "accepted");
  const busyRemoving = removeAthlete.isPending;

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestAthlete.isPending) return;
    const value = athleteInput.trim();
    if (!value) {
      setFieldError("Enter a public ID or public name.");
      return;
    }
    setFieldError(null);
    setFormError(null);
    setNotice(null);
    setActionError(null);
    try {
      const result = await requestAthlete.mutateAsync(value);
      setAthleteInput("");
      setAddOpen(false);
      setNotice(
        result.status === "accepted"
          ? `${result.athlete.name} is already your athlete.`
          : result.created
            ? `Coach request sent to ${result.athlete.name}. It stays pending until they accept.`
            : `A coach request to ${result.athlete.name} is already pending.`,
      );
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.field === "athlete") {
        setFieldError(caught.message);
      } else {
        setFormError(
          pageError(caught, "Could not send the coach request. Try again."),
        );
      }
    }
  }

  async function handleRemove(athlete: CoachAthlete) {
    if (busyRemoving) return;
    setActionError(null);
    setNotice(null);
    try {
      await removeAthlete.mutateAsync({ id: athlete.id });
      setConfirmId(null);
      setNotice(
        athlete.status === "pending"
          ? `Cancelled the coach request to ${athlete.name}.`
          : `Removed ${athlete.name}. Planned activities you added for them were removed too.`,
      );
    } catch (caught) {
      setActionError(
        pageError(caught, "Could not remove the athlete. Try again."),
      );
    }
  }

  return (
    <div className="space-y-5">
      <PageHeading title="Athletes">
        <Button
          onClick={() => {
            setAddOpen((open) => !open);
            setFieldError(null);
            setFormError(null);
          }}
          aria-expanded={addOpen}
          aria-controls="add-athlete-form"
        >
          <Plus aria-hidden="true" className="size-4" strokeWidth={2} />
          Add athlete
        </Button>
      </PageHeading>

      <p className="max-w-2xl text-sm leading-relaxed text-muted">
        Add athletes by public ID or public name. When they accept, you can plan
        activities that show on their calendar with your name, and message them
        directly.
      </p>

      {addOpen ? (
        <form
          id="add-athlete-form"
          onSubmit={handleAdd}
          noValidate
          className="rounded-2xl border border-outline bg-surface p-4 shadow-panel sm:p-5"
        >
          <div className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
            >
              <UserPlus className="size-4" strokeWidth={1.8} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-on-surface">
                Add an athlete
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Enter their Zone2 public ID (like Z2-ABCD2345). If they turned
                on name search, their public display name also works.
              </p>
            </div>
          </div>

          <div className="mt-3.5 sm:flex sm:items-start sm:gap-2.5">
            <div className="min-w-0 flex-1">
              <label htmlFor={inputId} className="sr-only">
                Athlete public ID or public name
              </label>
              <input
                id={inputId}
                name="athlete"
                type="text"
                value={athleteInput}
                onChange={(event) => {
                  setAthleteInput(event.target.value);
                  setFieldError(null);
                  setFormError(null);
                }}
                maxLength={80}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="Z2-ABCD2345 or public name"
                disabled={requestAthlete.isPending}
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={fieldError ? inputErrorId : undefined}
                className={inputClassName(Boolean(fieldError))}
              />
              {fieldError ? (
                <p
                  id={inputErrorId}
                  role="alert"
                  className="mt-1.5 text-xs font-medium text-error"
                >
                  {fieldError}
                </p>
              ) : null}
            </div>
            <Button
              type="submit"
              disabled={requestAthlete.isPending}
              className="mt-2.5 h-11 w-full sm:mt-0 sm:w-auto"
            >
              {requestAthlete.isPending ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin motion-reduce:animate-none"
                />
              ) : null}
              {requestAthlete.isPending ? "Sending..." : "Send request"}
            </Button>
          </div>
          {formError ? (
            <InlineAlert tone="error" className="mt-3 text-xs">
              {formError}
            </InlineAlert>
          ) : null}
        </form>
      ) : null}

      {notice ? (
        <p
          role="status"
          className="rounded-xl border border-[color-mix(in_oklab,var(--data)_30%,transparent)] bg-data-soft px-3.5 py-2.5 text-sm text-on-surface"
        >
          {notice}
        </p>
      ) : null}
      {actionError ? (
        <InlineAlert tone="error">{actionError}</InlineAlert>
      ) : null}

      {overviewQuery.isPending && !overview ? (
        <div aria-busy="true" aria-label="Loading athletes" className="space-y-2.5">
          {[0, 1, 2].map((item) => (
            <span key={item} className="skeleton block h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : overviewQuery.isError && !overview ? (
        <div className="rounded-2xl border border-outline bg-surface p-6 text-center shadow-panel">
          <MascotBadge pose="oops" size={56} className="mx-auto" />
          <h2 className="display-title mt-3 text-xl text-on-surface">
            Could not load your athletes
          </h2>
          <InlineAlert tone="error" className="mt-3 text-left">
            {pageError(
              overviewQuery.error,
              "Could not load your athletes. Try again.",
            )}
          </InlineAlert>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => void overviewQuery.refetch()}
            disabled={overviewQuery.isFetching}
          >
            {overviewQuery.isFetching ? "Trying again..." : "Try again"}
          </Button>
        </div>
      ) : overview && !overview.configured ? (
        <CoachSetupPanel />
      ) : overview ? (
        <div className="space-y-6">
          {pending.length > 0 ? (
            <section aria-labelledby="pending-athletes-heading">
              <div className="flex items-center gap-2 pb-2">
                <h2
                  id="pending-athletes-heading"
                  className="text-sm font-semibold text-on-surface"
                >
                  Pending requests
                </h2>
                <span className="tnum rounded-full bg-surface-container px-2 py-0.5 text-xs font-semibold text-muted">
                  {pending.length}
                </span>
              </div>
              <ul className="space-y-2.5">
                {pending.map((athlete) => (
                  <AthleteRow
                    key={athlete.id}
                    athlete={athlete}
                    confirming={confirmId === athlete.id}
                    busy={busyRemoving}
                    onAskRemove={() => setConfirmId(athlete.id)}
                    onCancelRemove={() => setConfirmId(null)}
                    onConfirmRemove={() => void handleRemove(athlete)}
                  />
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="accepted-athletes-heading">
            <div className="flex items-center gap-2 pb-2">
              <h2
                id="accepted-athletes-heading"
                className="text-sm font-semibold text-on-surface"
              >
                Your athletes
              </h2>
              <span className="tnum rounded-full bg-surface-container px-2 py-0.5 text-xs font-semibold text-muted">
                {accepted.length}
              </span>
            </div>
            {accepted.length > 0 ? (
              <ul className="space-y-2.5">
                {accepted.map((athlete) => (
                  <AthleteRow
                    key={athlete.id}
                    athlete={athlete}
                    confirming={confirmId === athlete.id}
                    busy={busyRemoving}
                    onAskRemove={() => setConfirmId(athlete.id)}
                    onCancelRemove={() => setConfirmId(null)}
                    onConfirmRemove={() => void handleRemove(athlete)}
                  />
                ))}
              </ul>
            ) : (
              <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/40 px-5 py-8 text-center">
                <MascotBadge pose="rest" size={52} className="mx-auto" />
                <p className="mt-3 text-sm font-semibold text-on-surface">
                  {pending.length > 0
                    ? "No accepted athletes yet"
                    : "No athletes yet"}
                </p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
                  {pending.length > 0
                    ? "Your requests are pending. Athletes appear here as soon as they accept."
                    : "Add an athlete with their public ID or public name. They get a request to accept, then you can plan their activities."}
                </p>
                {pending.length === 0 ? (
                  <Button
                    className="mt-3.5"
                    size="sm"
                    onClick={() => setAddOpen(true)}
                  >
                    <Plus aria-hidden="true" className="size-4" strokeWidth={2} />
                    Add athlete
                  </Button>
                ) : null}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
