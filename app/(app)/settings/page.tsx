import type { Metadata } from "next";
import { SettingsPanel } from "@/components/settings/settings-panel";
import {
  loadSettingsPanelProps,
  type SettingsSearchParams,
} from "./settings-data";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<SettingsSearchParams>;
}) {
  const props = await loadSettingsPanelProps(await searchParams);
  return <SettingsPanel {...props} />;
}
