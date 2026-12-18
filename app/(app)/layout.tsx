import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app/app-shell";
import {
  SESSION_COOKIE_NAME,
  SessionConfigError,
  getSessionSecret,
  readSessionToken,
  type SessionPayload,
} from "@/lib/session";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  let session: SessionPayload | null = null;
  if (token) {
    try {
      session = await readSessionToken(token, getSessionSecret());
    } catch (error) {
      if (!(error instanceof SessionConfigError)) throw error;
    }
  }

  if (!session) redirect("/");

  return <AppShell>{children}</AppShell>;
}
