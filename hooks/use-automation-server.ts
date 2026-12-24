"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AutomationRule } from "@/lib/automation";
import type { AutomationServerState } from "@/lib/automation-store";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type { UnitSystem } from "@/lib/units";

export type AutomationWebhookStatus = {
  active: boolean;
  reason: string | null;
};

export type AutomationServerConfig = {
  ok: true;
  configured: boolean;
  active: boolean;
  state: AutomationServerState;
  updatedAt: string | null;
  /** Strava push subscription status for upload-triggered runs. */
  webhook?: AutomationWebhookStatus | null;
};

/**
 * Keep the server copy of the rules in step with this browser, so Strava
 * webhooks, the hourly check, and the upload follow-up can run rules when the
 * site is closed. The server stores an encrypted session token; without
 * Supabase configured the server answers `configured: false` and the browser
 * runner stays the only runner.
 */
export function useAutomationServer(input: {
  rules: AutomationRule[];
  units: UnitSystem;
  enabled: boolean;
}) {
  const { rules, units, enabled } = input;
  const [config, setConfig] = useState<AutomationServerConfig | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastSaved = useRef<string | null>(null);
  const requestSeq = useRef(0);
  const [resyncNonce, setResyncNonce] = useState(0);

  const resync = useCallback(() => {
    lastSaved.current = null;
    setResyncNonce((value) => value + 1);
  }, []);

  const payload = useMemo(
    () => JSON.stringify({ rules, units }),
    [rules, units],
  );

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const data = await apiJson<AutomationServerConfig>(
        "/api/automations/config",
      );
      setConfig(data);
    } catch (caught) {
      if (
        caught instanceof ApiClientError &&
        (caught.status === 401 || caught.status === 403)
      ) {
        return;
      }
      // Keep the last known status when the server cannot be reached.
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void apiJson<AutomationServerConfig>("/api/automations/config")
      .then((data) => {
        if (!cancelled) setConfig(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    if (payload === lastSaved.current) return;
    const seq = ++requestSeq.current;
    const timer = window.setTimeout(() => {
      setSyncing(true);
      void (async () => {
        try {
          const data = await apiJson<AutomationServerConfig>(
            "/api/automations/config",
            { method: "POST", body: payload },
          );
          if (seq !== requestSeq.current) return;
          lastSaved.current = payload;
          setConfig(data);
          setError(null);
        } catch (caught) {
          if (seq !== requestSeq.current) return;
          setError(
            caught instanceof ApiClientError
              ? caught.message
              : "Could not save rules for background runs.",
          );
        } finally {
          if (seq === requestSeq.current) setSyncing(false);
        }
      })();
    }, 500);
    return () => window.clearTimeout(timer);
  }, [payload, enabled, resyncNonce]);

  return {
    config: enabled ? config : null,
    syncing: enabled ? syncing : false,
    error: enabled ? error : null,
    refresh,
    resync,
  };
}
