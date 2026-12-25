import { AppLoadingSkeleton } from "@/components/app/app-loading-skeleton";

/**
 * Route-level loading UI for the signed-in app. The skeleton reads the
 * pathname on the client and mirrors the page being loaded on phones,
 * tablets, and desktops.
 */
export default function AppLoading() {
  return <AppLoadingSkeleton />;
}
