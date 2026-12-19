import { redirect } from "next/navigation";
import "uplot/dist/uPlot.min.css";
import "leaflet/dist/leaflet.css";
import { AppShell } from "@/components/app/app-shell";
import { AppProviders } from "@/components/providers/app-providers";
import { providersFromSession } from "@/lib/providers";
import { readSessionFromCookies } from "@/lib/session-server";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await readSessionFromCookies();
  if (!session) redirect("/");

  return (
    <AppProviders>
      <AppShell providers={providersFromSession(session)}>{children}</AppShell>
    </AppProviders>
  );
}
