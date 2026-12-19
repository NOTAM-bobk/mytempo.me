import type { Metadata } from "next";
import { ProfileView } from "@/components/dashboard/profile-view";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Profile",
};

export default async function ProfilePage() {
  const session = await requireSession();
  return <ProfileView providers={providersFromSession(session)} />;
}
