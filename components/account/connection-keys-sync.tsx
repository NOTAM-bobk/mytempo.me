"use client";

import { useEffect, useRef } from "react";
import { apiJson } from "@/lib/api-client";

/**
 * Runs once after sign-in on a browser that does not yet have the account's
 * saved connection keys in its cookie. The server already merged the keys for
 * this render; this call stores them (and the synced marker) in a fresh
 * cookie so later requests skip the Supabase read. It also saves keys that
 * only exist in the old cookie to the account, since account storage is the
 * default.
 */
export function ConnectionKeysSync({ needed }: { needed: boolean }) {
  const ranRef = useRef(false);

  useEffect(() => {
    if (!needed || ranRef.current) return;
    ranRef.current = true;
    void apiJson<{ ok: true }>("/api/auth/keys", {
      method: "POST",
      body: JSON.stringify({ action: "sync" }),
    }).catch(() => {
      // Keys already loaded for this page stay usable. The next page load
      // tries again.
    });
  }, [needed]);

  return null;
}
