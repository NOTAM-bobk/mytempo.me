"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Check, LoaderCircle, RefreshCw, Trash2, X } from "lucide-react";
import { useAccountSync } from "@/components/account/account-sync-provider";
import { CopyPublicIdButton } from "@/components/account/copy-public-id";
import { CollapsibleSection } from "@/components/settings/collapsible-section";
import { SettingRow } from "@/components/settings/setting-row";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { DISPLAY_NAME_MAX, type AccountInfo } from "@/lib/account/rules";
import { clearAccountLocalData } from "@/lib/account/local";
import { ApiClientError, apiJson } from "@/lib/api-client";

function SyncStatusLine() {
  const sync = useAccountSync();
  if (!sync.enabled) {
    if (sync.loading) {
      return (
        <p
          role="status"
          className="inline-flex items-center gap-1.5 text-xs text-muted"
        >
          <LoaderCircle
            aria-hidden="true"
            className="size-3.5 animate-spin motion-reduce:animate-none"
          />
          Loading your account data...
        </p>
      );
    }
    if (sync.loadFailed) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-xs leading-relaxed text-error">
            Could not load your account data.
          </p>
          <button
            type="button"
            onClick={sync.retry}
            className="inline-flex items-center gap-1 rounded-md text-xs font-medium text-secondary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <RefreshCw aria-hidden="true" className="size-3" />
            Try again
          </button>
        </div>
      );
    }
    return (
      <p className="text-xs leading-relaxed text-muted">
        Backend sync is not set up on this deployment. Add Supabase storage and
        run the accounts migration to save Progress, Athlete Brain, Automation,
        settings, and calendar events to your account.
      </p>
    );
  }
  if (sync.status === "error") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p role="alert" className="text-xs leading-relaxed text-error">
          {sync.error ?? "Could not save to your account."}
        </p>
        <button
          type="button"
          onClick={sync.retry}
          className="inline-flex items-center gap-1 rounded-md text-xs font-medium text-secondary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <RefreshCw aria-hidden="true" className="size-3" />
          Try again
        </button>
      </div>
    );
  }
  if (sync.status === "saving") {
    return (
      <p role="status" className="inline-flex items-center gap-1.5 text-xs text-muted">
        <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin motion-reduce:animate-none" />
        Saving to your account...
      </p>
    );
  }
  if (sync.status === "saved") {
    return (
      <p role="status" className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary">
        <Check aria-hidden="true" className="size-3.5" strokeWidth={2.2} />
        Progress, Athlete Brain, Automation, settings, and calendar events save to your account.
      </p>
    );
  }
  return (
    <p className="text-xs leading-relaxed text-muted">
      Progress, Athlete Brain, Automation, settings, and calendar events sync to
      your account.
    </p>
  );
}

/**
 * Account card in Settings: public ID with copy, sign-in email, display name,
 * and the opt-in for finding the account by name in Messages.
 */
export function SettingsAccountSection({
  account,
  showWelcome = false,
}: {
  account: AccountInfo;
  showWelcome?: boolean;
}) {
  const router = useRouter();
  const nameId = useId();
  const nameErrorId = useId();
  const publicNameLabelId = useId();
  const [displayName, setDisplayName] = useState(account.displayName);
  const [namePublic, setNamePublic] = useState(account.namePublic);
  const [nameError, setNameError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deleteInputRef = useRef<HTMLInputElement>(null);
  const deleteTitleId = useId();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const cleaned = displayName.replace(/\s+/g, " ").trim();
  const dirty =
    cleaned !== account.displayName || namePublic !== account.namePublic;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setFormError(null);
    setSavedMessage(null);
    setNameError(undefined);

    if (cleaned.length > 0 && cleaned.length < 2) {
      setNameError("Use at least 2 characters for your display name, or leave it blank.");
      return;
    }
    if (cleaned.length > DISPLAY_NAME_MAX) {
      setNameError("Keep your display name to 60 characters or fewer.");
      return;
    }
    if (namePublic && cleaned.length < 2) {
      setNameError("Add a display name before turning on name search.");
      return;
    }

    setSaving(true);
    try {
      const data = await apiJson<{ ok: true; account: AccountInfo }>(
        "/api/account",
        {
          method: "PATCH",
          body: JSON.stringify({ displayName: cleaned, namePublic }),
        },
      );
      setDisplayName(data.account.displayName);
      setNamePublic(data.account.namePublic);
      setSavedMessage("Account profile saved.");
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        if (caught.field === "displayName") setNameError(caught.message);
        else setFormError(caught.message);
      } else {
        setFormError("Could not save your profile. Try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!deleteOpen || !dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    deleteInputRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, [deleteOpen]);

  function closeDeleteDialog() {
    if (deleting) return;
    setDeleteOpen(false);
    setDeleteConfirm("");
    setDeleteError(null);
  }

  async function handleDeleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deleting || deleteConfirm.trim() !== "DELETE") return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiJson<{ ok: true }>("/api/account", {
        method: "DELETE",
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      clearAccountLocalData();
      try {
        window.localStorage.removeItem("zone2:workout-library:v1");
      } catch {
        // Storage may be blocked; the account is already deleted.
      }
      window.location.assign("/");
    } catch (caught) {
      setDeleteError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not delete your account. Try again.",
      );
      setDeleting(false);
    }
  }

  return (
    <CollapsibleSection
      title="Account"
      description="Your public ID, sign-in email, and how people find you in Messages."
      defaultOpen
      headingId="account-heading"
    >
      <div className="divide-y divide-outline">
        {showWelcome ? (
          <div className="px-5 py-4 sm:px-6">
            <InlineAlert tone="success">
              Your zone2 account is ready. Connect a wearable below whenever you
              like. Your public ID is ready to share in Messages.
            </InlineAlert>
          </div>
        ) : null}

        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6">
          <div className="min-w-0">
            <p className="text-sm font-medium text-on-surface">Public ID</p>
            <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted">
              It never changes.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-lg border border-outline bg-surface-muted/50 py-1.5 pl-3 pr-1.5">
            <code
              id="account-public-id"
              className="font-mono text-sm font-semibold tracking-wide text-on-surface"
            >
              {account.publicId}
            </code>
            <CopyPublicIdButton publicId={account.publicId} showLabel />
          </div>
        </div>

        <div className="px-5 py-4 sm:px-6">
          <dl className="grid gap-1 text-sm sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-baseline sm:gap-4">
            <dt className="text-muted">Sign-in email</dt>
            <dd className="min-w-0 break-words font-medium text-on-surface">
              {account.email}
            </dd>
          </dl>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="space-y-4 px-5 py-4 sm:px-6">
            <div>
              <label
                htmlFor={nameId}
                className="block text-sm font-medium text-on-surface"
              >
                Display name
              </label>
              <input
                id={nameId}
                name="displayName"
                type="text"
                value={displayName}
                onChange={(event) => {
                  setDisplayName(event.target.value);
                  setNameError(undefined);
                  setSavedMessage(null);
                }}
                maxLength={DISPLAY_NAME_MAX}
                autoComplete="nickname"
                placeholder="How people see you in Messages"
                disabled={saving}
                aria-invalid={nameError ? true : undefined}
                aria-describedby={nameError ? nameErrorId : undefined}
                className={inputClassName(Boolean(nameError), "mt-1.5 sm:max-w-md")}
              />
              {nameError ? (
                <p id={nameErrorId} role="alert" className="mt-1.5 text-sm text-error">
                  {nameError}
                </p>
              ) : (
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  Optional. Group members see this name beside your messages.
                </p>
              )}
            </div>

            <SettingRow
              labelId={publicNameLabelId}
              title="Let people find me by name in Messages"
              description="When on, people can search for your display name and add you to groups. When off, they can add you only with your public ID."
              control={
                <ToggleSwitch
                  labelledBy={publicNameLabelId}
                  checked={namePublic}
                  disabled={saving}
                  onChange={(next) => {
                    setNamePublic(next);
                    setSavedMessage(null);
                    setFormError(null);
                  }}
                />
              }
            />

            {formError ? <InlineAlert tone="error">{formError}</InlineAlert> : null}
            {savedMessage ? (
              <p role="status" className="text-sm font-medium text-secondary">
                {savedMessage}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={saving || !dirty}>
                {saving ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                  />
                ) : null}
                {saving ? "Saving..." : "Save profile"}
              </Button>
              <span className="text-xs text-muted">
                {dirty ? "You have unsaved profile changes." : "Profile is up to date."}
              </span>
            </div>
          </div>
        </form>

        <div className="px-5 py-3.5 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            Backend sync
          </p>
          <div className="mt-1.5">
            <SyncStatusLine />
          </div>
        </div>

        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6">
          <div className="min-w-0">
            <p className="text-sm font-medium text-on-surface">Delete account</p>
            <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted">
              Permanently deletes your profile, saved connection keys, synced
              data, added calendar events, and Zone2 Group chats you created.
              Your data at intervals.icu, Garmin, and Strava is not touched.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-lg border border-error/40 px-3 text-xs font-semibold text-error transition-colors hover:bg-error-container/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:self-auto"
          >
            <Trash2 aria-hidden="true" className="size-3.5" />
            Delete account
          </button>
        </div>
      </div>

      {deleteOpen ? (
        <dialog
          ref={deleteDialogRef}
          className="sheet-dialog"
          aria-labelledby={deleteTitleId}
          onCancel={(event) => {
            event.preventDefault();
            closeDeleteDialog();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeDeleteDialog();
          }}
        >
          <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
            <div className="sheet-panel pointer-events-auto w-full max-w-md overflow-hidden rounded-2xl surface-3d text-on-surface shadow-panel">
              <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
                <div className="min-w-0">
                  <h2
                    id={deleteTitleId}
                    className="display-title text-[1.35rem] text-on-surface"
                  >
                    Delete account
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    This cannot be undone.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeDeleteDialog}
                  disabled={deleting}
                  aria-label="Close delete account dialog"
                  className="grid size-9 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface disabled:opacity-50"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </div>
              <form onSubmit={handleDeleteAccount}>
                <div className="space-y-3 px-5 py-4 sm:px-6">
                  <p className="text-sm leading-relaxed text-muted">
                    Your profile, saved connection keys, synced Progress,
                    Athlete Brain, Automation, settings, added calendar events,
                    and Zone2 Group chats you created are removed. Your
                    intervals.icu, Garmin, and Strava data stays with those
                    services.
                  </p>
                  <div>
                    <label
                      htmlFor={`${deleteTitleId}-confirm`}
                      className="block text-sm font-medium text-on-surface"
                    >
                      Type DELETE to confirm
                    </label>
                    <input
                      ref={deleteInputRef}
                      id={`${deleteTitleId}-confirm`}
                      name="confirm"
                      type="text"
                      value={deleteConfirm}
                      onChange={(event) => {
                        setDeleteConfirm(event.target.value);
                        setDeleteError(null);
                      }}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      placeholder="DELETE"
                      disabled={deleting}
                      className={inputClassName(Boolean(deleteError), "mt-1.5")}
                    />
                  </div>
                  {deleteError ? (
                    <InlineAlert tone="error">{deleteError}</InlineAlert>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-outline bg-surface px-5 py-4 sm:px-6">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={closeDeleteDialog}
                    disabled={deleting}
                  >
                    Cancel
                  </Button>
                  <button
                    type="submit"
                    disabled={deleting || deleteConfirm.trim() !== "DELETE"}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-error px-4 text-sm font-semibold text-on-error transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                  >
                    {deleting ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="size-4 animate-spin motion-reduce:animate-none"
                      />
                    ) : (
                      <Trash2 aria-hidden="true" className="size-4" />
                    )}
                    {deleting ? "Deleting..." : "Delete account forever"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </dialog>
      ) : null}
    </CollapsibleSection>
  );
}
