"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  ExternalLink,
  LifeBuoy,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type { AppUpdateStatus } from "@/lib/app-updates";
import { SITE_CONTACT } from "@/lib/content/site";
import { cn } from "@/lib/utils";

const REPO_URL = "https://github.com/NOTAM-bobk/mytempo.me";
const ISSUES_URL = `${REPO_URL}/issues/new`;
const GUIDE_URL = `${REPO_URL}#get-started`;

type UpdateCheckResponse = AppUpdateStatus & { ok: boolean };

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  } catch {
    return null;
  }
}

function formatDateTime(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return null;
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** Drop the offline shell cache and ask the service worker for a fresh copy. */
async function refreshLocalAppFiles(): Promise<void> {
  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map((registration) =>
          registration.update().catch(() => undefined),
        ),
      );
    }
  } catch {
    // Reloading still fetches fresh files.
  }
  try {
    if (typeof caches !== "undefined") {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("zone2-"))
          .map((key) => caches.delete(key)),
      );
    }
  } catch {
    // Cache Storage can be unavailable in private windows.
  }
}

/**
 * Support details and the app update check, shown above the source code
 * section in Settings. The check compares this build with the newest commit
 * on GitHub. "Update now" starts the host deploy hook when configured, then
 * reloads the app with fresh files.
 */
export function AppSupportSettings({ readOnly = false }: { readOnly?: boolean }) {
  const updateQuery = useQuery<UpdateCheckResponse, Error>({
    queryKey: ["app-update"],
    queryFn: () => apiJson<UpdateCheckResponse>("/api/app-update"),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const [applying, setApplying] = useState(false);
  const [applyMessage, setApplyMessage] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  const status = updateQuery.data;
  const checking = updateQuery.isFetching;
  const latestDate = formatDate(status?.latest?.date ?? null);
  const deployCooldown = status?.deployCooldown;
  const deployBlocked = Boolean(deployCooldown?.active);
  const cooldownUntil = formatDateTime(deployCooldown?.nextAllowedAt ?? null);

  function checkAgain() {
    setApplyMessage(null);
    setApplyError(null);
    void updateQuery.refetch();
  }

  async function applyUpdate() {
    if (!status) return;
    setApplying(true);
    setApplyMessage(null);
    setApplyError(null);
    try {
      if (status.updateAvailable && status.canTriggerDeploy) {
        await apiJson<{ triggered: boolean }>("/api/app-update", {
          method: "POST",
        });
        setApplyMessage("Update started. Waiting for the new version...");
        const deadline = Date.now() + 150_000;
        let ready = false;
        while (Date.now() < deadline) {
          await wait(10_000);
          try {
            const next = await apiJson<UpdateCheckResponse>("/api/app-update");
            if (next.updateAvailable === false) {
              ready = true;
              break;
            }
          } catch {
            // Keep waiting while the deployment finishes.
          }
        }
        if (!ready) {
          setApplyMessage(
            "The update is still deploying. Reload this page in a minute to use it.",
          );
          return;
        }
        setApplyMessage("Update ready. Reloading...");
      }
      await refreshLocalAppFiles();
      window.location.reload();
    } catch (error) {
      setApplyError(
        error instanceof ApiClientError
          ? error.message
          : "Could not start the update. Try again.",
      );
    } finally {
      setApplying(false);
    }
  }

  return (
    <>
      <section
        aria-labelledby="app-updates-heading"
        className="rounded-2xl surface-3d p-5 shadow-panel sm:px-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 max-w-2xl">
            <h2
              id="app-updates-heading"
              className="text-base font-semibold text-on-surface"
            >
              Updates
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Check whether this build is the newest version of zone2.fyi. If
              GitHub has a newer version, update the app from here.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={checkAgain}
            disabled={checking || applying}
            className="mt-0.5"
          >
            <RefreshCw
              aria-hidden="true"
              className={cn(
                "size-3.5",
                checking && "animate-spin motion-reduce:animate-none",
              )}
              strokeWidth={1.9}
            />
            {checking ? "Checking..." : status ? "Check again" : "Check for updates"}
          </Button>
        </div>

        {checking && !status ? (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 text-sm text-muted"
          >
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin motion-reduce:animate-none"
              strokeWidth={1.9}
            />
            Checking GitHub for the newest version...
          </p>
        ) : null}

        {updateQuery.isError && !checking ? (
          <InlineAlert tone="error" role="alert" className="mt-4 text-xs">
            {updateQuery.error instanceof ApiClientError
              ? updateQuery.error.message
              : "Could not check for updates. Try again."}
          </InlineAlert>
        ) : null}

        {status ? (
          <div className="mt-4 rounded-xl border border-outline bg-surface-muted/35 p-3.5">
            <p className="tnum text-xs text-muted">
              This build: version {status.current.version}
              {status.current.shortCommit
                ? ` · ${status.current.shortCommit}`
                : ""}
            </p>

            {status.latest ? (
              <p className="mt-1 text-sm leading-relaxed text-on-surface">
                {status.updateAvailable === false ? (
                  <span className="mr-1 inline-flex items-center gap-1 font-medium text-secondary">
                    <Check
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={2.2}
                    />
                    You are on the latest version.
                  </span>
                ) : status.updateAvailable === true ? (
                  <span className="mr-1 font-medium">
                    A newer version is available.
                  </span>
                ) : (
                  <span className="mr-1 font-medium">
                    Latest version on GitHub:
                  </span>
                )}
                <a
                  href={status.latest.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
                >
                  {status.latest.shortSha}
                </a>
                {latestDate ? ` · ${latestDate}` : ""}
                {status.latest.message ? ` — ${status.latest.message}` : ""}
              </p>
            ) : (
              <p className="mt-1 text-sm leading-relaxed text-muted">
                Could not read the newest version from GitHub. Try again in a
                moment.
              </p>
            )}

            {status.updateAvailable === null && status.current.commit === "" && status.latest ? (
              <p className="mt-2 text-xs leading-relaxed text-muted">
                This build does not report a commit, so it cannot be compared
                with GitHub.
              </p>
            ) : null}

            {status.updateAvailable === true ? (
              <div className="mt-3">
                <Button
                  onClick={() => void applyUpdate()}
                  disabled={
                    applying ||
                    readOnly ||
                    (status.canTriggerDeploy && deployBlocked)
                  }
                >
                  {applying ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-3.5 animate-spin motion-reduce:animate-none"
                      strokeWidth={1.9}
                    />
                  ) : (
                    <RefreshCw
                      aria-hidden="true"
                      className="size-3.5"
                      strokeWidth={1.9}
                    />
                  )}
                  {applying ? "Updating..." : "Update now"}
                </Button>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {readOnly
                    ? "Demo mode is read-only. Sign in with a zone2 account to update."
                    : status.canTriggerDeploy && deployBlocked
                      ? `A new deployment was started recently. Update now is available again${cooldownUntil ? ` at ${cooldownUntil}` : " in 5 hours"}.`
                      : status.canTriggerDeploy
                        ? "Update now starts a new deployment and reloads the app when the new version is ready. You can start one deployment every 5 hours."
                        : "Update now reloads the app with fresh files. If the newest version is not live yet, deploy it from your host. Set APP_UPDATE_DEPLOY_HOOK_URL to start deployments from here."}
                </p>
              </div>
            ) : null}

            {applyMessage ? (
              <p
                role="status"
                className="mt-2 text-xs leading-relaxed text-muted"
              >
                {applyMessage}
              </p>
            ) : null}
            {applyError ? (
              <InlineAlert tone="error" role="alert" className="mt-2 text-xs">
                {applyError}
              </InlineAlert>
            ) : null}
          </div>
        ) : null}
      </section>

      <section
        aria-labelledby="support-heading"
        className="rounded-2xl surface-3d p-5 shadow-panel sm:px-6"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
          >
            <LifeBuoy className="size-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2
              id="support-heading"
              className="text-base font-semibold text-on-surface"
            >
              Support
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              Need help, found a problem, or want a new feature? Contact the
              owner of zone2.fyi, or open an issue on GitHub. GitHub issues are
              public, so never include API keys, passwords, or health data.
            </p>
          </div>
        </div>

        <dl className="mt-4 space-y-2 border-t border-outline pt-4 text-sm">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <dt className="font-medium text-on-surface">Email</dt>
            <dd className="text-muted">
              <a
                href={`mailto:${SITE_CONTACT.email}`}
                className="font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
              >
                {SITE_CONTACT.email}
              </a>
            </dd>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <dt className="font-medium text-on-surface">Phone</dt>
            <dd className="text-muted">
              <a
                href={SITE_CONTACT.phoneHref}
                className="font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
              >
                {SITE_CONTACT.phone}
              </a>
            </dd>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <dt className="font-medium text-on-surface">Location</dt>
            <dd className="text-muted">{SITE_CONTACT.location}</dd>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <dt className="font-medium text-on-surface">GitHub Issues</dt>
            <dd className="text-muted">
              <a
                href={ISSUES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
              >
                Open a new issue
                <ExternalLink
                  aria-hidden="true"
                  className="size-3"
                  strokeWidth={1.9}
                />
              </a>{" "}
              for bugs and feature requests.
            </dd>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <dt className="font-medium text-on-surface">Setup guide</dt>
            <dd className="text-muted">
              <a
                href={GUIDE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
              >
                Read the setup guide
              </a>{" "}
              for local use and hosting.
            </dd>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <dt className="font-medium text-on-surface">Source</dt>
            <dd className="text-muted">
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
              >
                github.com/NOTAM-bobk/mytempo.me
              </a>
            </dd>
          </div>
        </dl>
      </section>
    </>
  );
}
