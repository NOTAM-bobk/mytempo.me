"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Check, LoaderCircle, RefreshCw } from "lucide-react";
import { useAccountSync } from "@/components/account/account-sync-provider";
import { CopyPublicIdButton } from "@/components/account/copy-public-id";
import { CollapsibleSection } from "@/components/settings/collapsible-section";
import { SettingRow } from "@/components/settings/setting-row";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { DISPLAY_NAME_MAX, type AccountInfo } from "@/lib/account/rules";
import { ApiClientError, apiJson } from "@/lib/api-client";

function SyncStatusLine() {
  const sync = useAccountSync();
  if (!sync.enabled) {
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
          className="inline-flex items-center gap-1 rounded-md text-xs font-medium text-secondary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
              Share this ID so people can find you in Messages. It never
              changes.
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
      </div>
    </CollapsibleSection>
  );
}
