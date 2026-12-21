"use client";

import { useMemo, useState } from "react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { CollapsibleSection } from "@/components/settings/collapsible-section";
import {
  DEFAULT_HR_ZONE_SETTINGS,
  HrZoneEditor,
  type HrZoneFeedback,
} from "@/components/tools/hr-zone-editor";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useSportSettings } from "@/hooks/use-tools-data";
import {
  suggestHrZonesForSport,
  type HrZonePreferences,
  type HrZoneSettings,
} from "@/lib/hr-zones";
import {
  SPORT_GROUPS,
  SPORT_GROUP_IDS,
  type SportGroupId,
} from "@/lib/sports";

export function HrZonesSettings({
  intervalsConnected,
}: {
  intervalsConnected: boolean;
}) {
  const { preferences, setPreference } = usePreferences();
  const groupsQuery = useSportSettings(intervalsConnected);
  const groups = useMemo(() => groupsQuery.data ?? [], [groupsQuery.data]);
  const [sport, setSport] = useState<SportGroupId>("run");
  const [feedback, setFeedback] = useState<HrZoneFeedback | null>(null);
  const sportLabel = SPORT_GROUPS[sport].label;
  const sportCustom = preferences.sportHrZones[sport] ?? null;
  const hrPreferences = useMemo<HrZonePreferences>(
    () => ({
      hrZones: preferences.hrZones,
      sportHrZones: preferences.sportHrZones,
    }),
    [preferences.hrZones, preferences.sportHrZones],
  );

  const suggestion = useMemo<{
    settings: HrZoneSettings;
    source: "custom" | "profile" | "all-sports" | "standard";
  }>(() => {
    if (sportCustom) return { settings: sportCustom, source: "custom" };
    const fromProfile = suggestHrZonesForSport(groups, sport);
    if (fromProfile) return { settings: fromProfile, source: "profile" };
    const allSports = hrPreferences.hrZones;
    if (allSports) return { settings: allSports, source: "all-sports" };
    return {
      settings: DEFAULT_HR_ZONE_SETTINGS,
      source: "standard",
    };
  }, [groups, hrPreferences.hrZones, sport, sportCustom]);

  const suggestionKey = `${sport}:${JSON.stringify(suggestion.settings)}`;

  function handleSportChange(next: SportGroupId) {
    setSport(next);
    setFeedback(null);
  }

  function handleSave(settings: HrZoneSettings) {
    setPreference({
      sportHrZones: { ...preferences.sportHrZones, [sport]: settings },
    });
    setFeedback({
      tone: "success",
      text: `${sportLabel} heart-rate zones saved. They now replace the intervals.icu zones for ${sportLabel}.`,
    });
  }

  function handleReset() {
    const next = { ...preferences.sportHrZones };
    delete next[sport];
    setPreference({ sportHrZones: next });
    setFeedback({
      tone: "success",
      text: `Custom ${sportLabel} zones removed. ${sportLabel} uses the default zones again.`,
    });
  }

  const sourceText =
    suggestion.source === "custom"
      ? `Custom ${sportLabel} zones are active. They replace the intervals.icu heart-rate zones for ${sportLabel} in the Zones tool and on ${sportLabel} activity zone charts.`
      : suggestion.source === "profile"
        ? `These ${sportLabel} values come from your intervals.icu sport settings. Change them and save to use your own ${sportLabel} zones.`
        : suggestion.source === "all-sports"
          ? `These starting ${sportLabel} zones come from your all-sports heart-rate zones. Change them and save to use your own ${sportLabel} zones.`
          : `These starting ${sportLabel} zones use 60 to 90 percent of max HR. Change them and save to set your own ${sportLabel} zones.`;

  return (
    <CollapsibleSection
      title="Heart rate zones"
      description="Set heart-rate zones for each sport in beats per minute. Saved zones apply to that sport in the Zones tool and on activity zone charts."
    >
      <div className="px-5 py-5 sm:px-6">
        <div>
          <span
            id="hr-zones-sport-label"
            className="block text-xs font-medium text-muted"
          >
            Sport
          </span>
          <SegmentedControl<SportGroupId>
            name="hr-zones-sport"
            value={sport}
            options={SPORT_GROUP_IDS.map((id) => ({
              value: id,
              label: SPORT_GROUPS[id].label,
            }))}
            onChange={handleSportChange}
            labelledBy="hr-zones-sport-label"
            className="mt-2"
          />
        </div>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">
          {sourceText}
        </p>
      </div>

      <HrZoneEditor
        key={suggestionKey}
        settings={suggestion.settings}
        customActive={sportCustom !== null}
        feedback={feedback}
        onFeedback={setFeedback}
        onSave={handleSave}
        onReset={handleReset}
        className="space-y-4 border-t border-outline px-5 py-5 sm:px-6"
      />
    </CollapsibleSection>
  );
}
