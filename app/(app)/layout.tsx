import { redirect } from "next/navigation";
import { AppShell } from "@/components/app/app-shell";
import { readSessionFromCookies } from "@/lib/session-server";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await readSessionFromCookies();
  if (!session) redirect("/");

  return <AppShell>{children}</AppShell>;
}
