"use client";

import { useState, useSyncExternalStore } from "react";
import { LoaderCircle, Send } from "lucide-react";
import { SettingRow } from "@/components/settings/setting-row";
import { usePreferences } from "@/components/providers/preferences-provider";
import { buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { ToggleSwitch } from "@/components/ui/toggle-switch";

type BrowserPermission = NotificationPermission | "unsupported" | "unknown";

type Notice = { tone: "success" | "error" | "info"; text: string };

function getPermissionSnapshot(): BrowserPermission {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

function getPermissionServerSnapshot(): BrowserPermission {
  return "unknown";
}

function subscribePermission(): () => void {
  return () => {};
}

export function NotificationSettings() {
  const { preferences, setPreference } = usePreferences();
  const permission = useSyncExternalStore(
    subscribePermission,
    getPermissionSnapshot,
    getPermissionServerSnapshot,
  );
  const [requesting, setRequesting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  async function requestAndEnable() {
    setNotice(null);
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotice({
        tone: "error",
        text: "This browser does not support notifications.",
      });
      return;
    }
    setRequesting(true);
    try {
      const result =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      if (result === "granted") {
        setPreference({ notificationsEnabled: true });
        setNotice({
          tone: "success",
          text: "Notifications are on for this device.",
        });
      } else if (result === "denied") {
        setPreference({ notificationsEnabled: false });
        setNotice({
          tone: "error",
          text: "Notifications are blocked. Allow notifications for this site in your browser settings, then turn them on again.",
        });
      } else {
        setPreference({ notificationsEnabled: false });
        setNotice({
          tone: "error",
          text: "Permission was not given. Turn notifications on again and choose Allow.",
        });
      }
    } catch {
      setNotice({
        tone: "error",
        text: "Could not ask the browser for permission. Try again.",
      });
    } finally {
      setRequesting(false);
    }
  }

  function handleMasterToggle(next: boolean) {
    if (!next) {
      setNotice(null);
      setPreference({ notificationsEnabled: false });
      return;
    }
    void requestAndEnable();
  }

  function sendTestNotification() {
    if (
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    ) {
      return;
    }
    try {
      new Notification("mytempo.me notifications are on", {
        body: "You will get updates for activities, reminders, notes, and planned sessions.",
        icon: "/icons/icon-192.png",
        tag: "mytempo-test",
      });
      setNotice({
        tone: "success",
        text: "Test notification sent. Check your device notifications.",
      });
    } catch {
      setNotice({
        tone: "error",
        text: "The browser did not show the test notification.",
      });
    }
  }

  const enabled = preferences.notificationsEnabled;
  const subDisabled = !enabled;
  const permissionKnown = permission !== "unknown";
  const showStatus =
    permission === "unsupported" ||
    enabled ||
    permission === "denied" ||
    requesting ||
    notice !== null;

  return (
    <section
      aria-labelledby="notifications-heading"
      className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
    >
      <div className="px-5 pt-5 sm:px-6 sm:pt-6">
        <h2
          id="notifications-heading"
          className="text-base font-semibold text-on-surface"
        >
          Notifications
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          Get browser notifications on this device for new activities, planned
          sessions, notes, and reminders. Turn notifications on, then choose
          Allow when your browser asks. Notifications arrive while mytempo.me is
          open in a tab.
        </p>
      </div>

      <div className="mt-4 divide-y divide-outline border-t border-outline">
        <SettingRow
          labelId="notifications-enabled-label"
          title="Send notifications"
          description="Master switch for browser notifications on this device."
          control={
            <ToggleSwitch
              labelledBy="notifications-enabled-label"
              checked={enabled}
              disabled={permission === "unsupported" || requesting}
              onChange={handleMasterToggle}
            />
          }
        />

        {showStatus ? (
          <div className="space-y-3 px-5 py-4 sm:px-6">
          {permissionKnown && permission === "unsupported" ? (
            <InlineAlert tone="info">
              This browser does not support notifications. Try a newer browser,
              or add mytempo.me to your home screen on a phone.
            </InlineAlert>
          ) : null}

          {enabled && permission === "denied" ? (
            <InlineAlert tone="error">
              Notifications are blocked for this site. Allow notifications in
              your browser settings, then turn Send notifications off and on
              again.
            </InlineAlert>
          ) : null}

          {enabled && permission === "default" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                Your browser has not given permission yet.
              </p>
              <button
                type="button"
                onClick={() => void requestAndEnable()}
                disabled={requesting}
                className={buttonClassName({ variant: "outline", size: "sm" })}
              >
                Allow notifications
              </button>
            </div>
          ) : null}

          {enabled && permission === "granted" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-medium text-secondary">
                Browser notifications are allowed on this device.
              </p>
              <button
                type="button"
                onClick={sendTestNotification}
                className={buttonClassName({ variant: "outline", size: "sm" })}
              >
                <Send aria-hidden="true" className="size-3.5" />
                Send test notification
              </button>
            </div>
          ) : null}

          {!enabled && permission === "denied" ? (
            <InlineAlert tone="info">
              Notifications are blocked for this site in your browser settings.
              Allow them there before you turn notifications on.
            </InlineAlert>
          ) : null}

          {requesting ? (
            <p
              role="status"
              className="inline-flex items-center gap-1.5 text-xs text-muted"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-3.5 animate-spin"
              />
              Asking your browser for permission...
            </p>
          ) : null}

          {notice ? (
            <InlineAlert tone={notice.tone}>{notice.text}</InlineAlert>
          ) : null}
          </div>
        ) : null}

        <SettingRow
          labelId="notify-activities-label"
          title="New activities"
          description="When a new activity is ready to view."
          control={
            <ToggleSwitch
              labelledBy="notify-activities-label"
              checked={preferences.notifyActivities}
              disabled={subDisabled}
              onChange={(value) => setPreference({ notifyActivities: value })}
            />
          }
        />

        <SettingRow
          labelId="notify-planned-label"
          title="Planned sessions"
          description="On the day of a planned workout or race."
          control={
            <ToggleSwitch
              labelledBy="notify-planned-label"
              checked={preferences.notifyPlanned}
              disabled={subDisabled}
              onChange={(value) => setPreference({ notifyPlanned: value })}
            />
          }
        />

        <SettingRow
          labelId="notify-reminders-label"
          title="Reminders"
          description="Up to one hour before a timed session starts."
          control={
            <ToggleSwitch
              labelledBy="notify-reminders-label"
              checked={preferences.notifyReminders}
              disabled={subDisabled}
              onChange={(value) => setPreference({ notifyReminders: value })}
            />
          }
        />

        <SettingRow
          labelId="notify-notes-label"
          title="Notes"
          description="Calendar notes for today."
          control={
            <ToggleSwitch
              labelledBy="notify-notes-label"
              checked={preferences.notifyNotes}
              disabled={subDisabled}
              onChange={(value) => setPreference({ notifyNotes: value })}
            />
          }
        />
      </div>
    </section>
  );
}
