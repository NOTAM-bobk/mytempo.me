import { redirect } from "next/navigation";
import { AppShell } from "@/components/app/app-shell";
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
    <AppShell providers={providersFromSession(session)}>{children}</AppShell>
  );
}
