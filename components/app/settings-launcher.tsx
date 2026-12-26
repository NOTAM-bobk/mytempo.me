"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  SETTINGS_OPEN_PARAM,
  SETTINGS_OPEN_VALUE,
  SETTINGS_PATH,
} from "@/lib/settings-route";

/**
 * Opens Settings as a popup after a full page load. The /settings route
 * redirects to the home page with an open marker (a direct visit, refresh, or
 * OAuth return). The router then replaces the address with /settings, which
 * the app shell intercepts and shows as the popup over the page already on
 * screen.
 */
export function SettingsLauncher() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get(SETTINGS_OPEN_PARAM) !== SETTINGS_OPEN_VALUE) {
      return;
    }
    url.searchParams.delete(SETTINGS_OPEN_PARAM);
    const query = url.searchParams.toString();
    router.replace(`${SETTINGS_PATH}${query ? `?${query}` : ""}${url.hash}`);
  }, [pathname, router]);

  return null;
}
