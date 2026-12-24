import { SettingsModal } from "@/components/settings/settings-modal";
import { SettingsPanel } from "@/components/settings/settings-panel";
import {
  loadSettingsPanelProps,
  type SettingsSearchParams,
} from "../../settings/settings-data";

// Opening Settings from inside the app shows it as a popup over the page.
export default async function SettingsModalPage({
  searchParams,
}: {
  searchParams: Promise<SettingsSearchParams>;
}) {
  const props = await loadSettingsPanelProps(await searchParams);
  return (
    <SettingsModal>
      <SettingsPanel {...props} />
    </SettingsModal>
  );
}
