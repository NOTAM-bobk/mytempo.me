"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Sends a full-page /settings visit to the home page with the Settings
 * marker. The section hash never reaches the server, so it is read in the
 * browser and added to the destination before the launcher opens the popup.
 */
export function SettingsRedirect({ destination }: { destination: string }) {
  const router = useRouter();

  useEffect(() => {
    router.replace(`${destination}${window.location.hash}`);
  }, [destination, router]);

  return null;
}
