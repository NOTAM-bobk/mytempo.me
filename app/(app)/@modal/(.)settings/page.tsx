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
  const params = await searchParams;
  const props = await loadSettingsPanelProps(params);
  const direct =
    params.direct === "1" ||
    (Array.isArray(params.direct) && params.direct[0] === "1");
  return (
    <SettingsModal direct={direct}>
      <SettingsPanel {...props} />
    </SettingsModal>
  );
}
