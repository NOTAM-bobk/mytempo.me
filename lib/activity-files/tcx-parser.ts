import {
  ActivityFileParseError,
  EMPTY_RAW_TOTALS,
  finiteOrNull,
  type RawActivity,
  type RawSample,
  type RawTotals,
} from "@/lib/activity-files/normalize";
import {
  firstXmlNumber,
  firstXmlTag,
  parseIsoTimeMs,
  stripXmlNoise,
  xmlAttributeText,
} from "@/lib/activity-files/xml";

const PREFIX = "(?:[A-Za-z_][\\w.-]*:)?";

function heartRateValue(block: string, tag: string): number | null {
  const container = firstXmlTag(block, [tag]);
  return container ? firstXmlNumber(container, ["Value"]) : null;
}

function blockText(attributes: string, name: string): string | null {
  return xmlAttributeText(attributes, name);
}

/**
 * Parse a TCX training file. Lap summaries fill the totals; trackpoints fill
 * the second-by-second samples.
 */
export function parseTcxActivity(input: {
  text: string;
  compressed: boolean;
}): RawActivity {
  const xml = stripXmlNoise(input.text);
  if (!new RegExp(`<${PREFIX}TrainingCenterDatabase\\b`, "i").test(xml)) {
    throw new ActivityFileParseError(
      "invalid_file",
      "This file is not a readable TCX activity file.",
    );
  }

  const activityMatch = new RegExp(
    `<${PREFIX}Activity\\b([^>]*)>([\\s\\S]*?)<\\/${PREFIX}Activity>`,
    "i",
  ).exec(xml);
  if (!activityMatch) {
    throw new ActivityFileParseError(
      "invalid_file",
      "This TCX file has no activity inside it.",
    );
  }
  const activityAttributes = activityMatch[1] ?? "";
  const activityBlock = activityMatch[2] ?? "";
  const sport = blockText(activityAttributes, "Sport");

  const idText = firstXmlTag(activityBlock, ["Id"]);
  const idStartMs = parseIsoTimeMs(idText);
  const notes = firstXmlTag(activityBlock, ["Notes"]);
  const title =
    notes && notes.length <= 80 && !notes.includes("\n")
      ? notes.replace(/\s+/g, " ").trim()
      : null;

  /* ------------------------------- laps -------------------------------- */

  const lapRegex = new RegExp(
    `<${PREFIX}Lap\\b([^>]*)>([\\s\\S]*?)<\\/${PREFIX}Lap>`,
    "gi",
  );
  let totalTimeSeconds = 0;
  let totalDistanceMeters = 0;
  let totalCalories = 0;
  let heartRateWeightedSum = 0;
  let heartRateWeight = 0;
  let maxHeartRate: number | null = null;
  let firstLapStartMs: number | null = null;
  let lapMatch: RegExpExecArray | null;
  while ((lapMatch = lapRegex.exec(activityBlock)) !== null) {
    const lapAttributes = lapMatch[1] ?? "";
    const lapBlock = lapMatch[2] ?? "";
    // Summary fields come before the first Track element in each lap.
    const header =
      lapBlock.split(new RegExp(`<${PREFIX}Track\\b`, "i"))[0] ?? lapBlock;
    const lapStart = parseIsoTimeMs(blockText(lapAttributes, "StartTime"));
    if (firstLapStartMs === null && lapStart !== null) firstLapStartMs = lapStart;
    const time = finiteOrNull(firstXmlNumber(header, ["TotalTimeSeconds"]));
    if (time !== null && time > 0) totalTimeSeconds += time;
    const distance = finiteOrNull(firstXmlNumber(header, ["DistanceMeters"]));
    if (distance !== null && distance > 0) totalDistanceMeters += distance;
    const calories = finiteOrNull(firstXmlNumber(header, ["Calories"]));
    if (calories !== null && calories > 0) totalCalories += calories;
    const avgHr = heartRateValue(header, "AverageHeartRateBpm");
    if (avgHr !== null && avgHr > 0) {
      const weight = time !== null && time > 0 ? time : 1;
      heartRateWeightedSum += avgHr * weight;
      heartRateWeight += weight;
    }
    const lapMaxHr = heartRateValue(header, "MaximumHeartRateBpm");
    if (lapMaxHr !== null && lapMaxHr > 0) {
      maxHeartRate = Math.max(maxHeartRate ?? 0, lapMaxHr);
    }
  }

  /* ----------------------------- trackpoints --------------------------- */

  const samples: RawSample[] = [];
  const pointRegex = new RegExp(
    `<${PREFIX}Trackpoint\\b[^>]*>([\\s\\S]*?)<\\/${PREFIX}Trackpoint>`,
    "gi",
  );
  let pointMatch: RegExpExecArray | null;
  while ((pointMatch = pointRegex.exec(activityBlock)) !== null) {
    const body = pointMatch[1] ?? "";
    const position = firstXmlTag(body, ["Position"]);
    const lat = position
      ? finiteOrNull(firstXmlNumber(position, ["LatitudeDegrees"]))
      : null;
    const lon = position
      ? finiteOrNull(firstXmlNumber(position, ["LongitudeDegrees"]))
      : null;
    samples.push({
      t: parseIsoTimeMs(firstXmlTag(body, ["Time"])),
      lat,
      lon,
      distance: firstXmlNumber(body, ["DistanceMeters"]),
      hr: heartRateValue(body, "HeartRateBpm"),
      power: firstXmlNumber(body, ["Watts", "Power"]),
      speed: firstXmlNumber(body, ["Speed"]),
      cadence: firstXmlNumber(body, ["Cadence", "RunCadence"]),
      altitude: firstXmlNumber(body, ["AltitudeMeters"]),
      temp: null,
    });
  }

  const totals: RawTotals = {
    ...EMPTY_RAW_TOTALS,
    elapsedSeconds: totalTimeSeconds > 0 ? totalTimeSeconds : null,
    movingSeconds: totalTimeSeconds > 0 ? totalTimeSeconds : null,
    distanceMeters: totalDistanceMeters > 0 ? totalDistanceMeters : null,
    calories: totalCalories > 0 ? totalCalories : null,
    averageHeartRate:
      heartRateWeight > 0 ? heartRateWeightedSum / heartRateWeight : null,
    maxHeartRate,
  };

  return {
    format: "tcx",
    compressed: input.compressed,
    sport,
    title,
    startMs: firstLapStartMs ?? idStartMs,
    localStart: null,
    samples,
    totals,
  };
}
