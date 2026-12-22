import {
  ActivityFileParseError,
  EMPTY_RAW_TOTALS,
  type RawActivity,
  type RawSample,
} from "@/lib/activity-files/normalize";
import {
  firstXmlNumber,
  firstXmlTag,
  parseIsoTimeMs,
  stripXmlNoise,
  xmlAttributeNumber,
} from "@/lib/activity-files/xml";

const PREFIX = "(?:[A-Za-z_][\\w.-]*:)?";

/**
 * Parse a GPX track. Track points provide time, position, elevation, and
 * optional heart rate, cadence, power, speed, and temperature extensions.
 */
export function parseGpxActivity(input: {
  text: string;
  compressed: boolean;
}): RawActivity {
  const xml = stripXmlNoise(input.text);
  if (!new RegExp(`<${PREFIX}gpx\\b`, "i").test(xml)) {
    throw new ActivityFileParseError(
      "invalid_file",
      "This file is not a readable GPX activity file.",
    );
  }

  const trkMatch = new RegExp(
    `<${PREFIX}trk\\b[^>]*>([\\s\\S]*?)<\\/${PREFIX}trk>`,
    "i",
  ).exec(xml);
  const trkBlock = trkMatch?.[1] ?? xml;
  const metadataMatch = new RegExp(
    `<${PREFIX}metadata\\b[^>]*>([\\s\\S]*?)<\\/${PREFIX}metadata>`,
    "i",
  ).exec(xml);
  const metadataBlock = metadataMatch?.[1] ?? "";

  const rawTitle =
    firstXmlTag(metadataBlock, ["name"]) ?? firstXmlTag(trkBlock, ["name"]);
  const title = rawTitle ? rawTitle.replace(/\s+/g, " ").trim().slice(0, 160) : null;
  const sport = firstXmlTag(trkBlock, ["type"]);

  const samples: RawSample[] = [];
  const pointRegex = new RegExp(
    `<${PREFIX}trkpt\\b([^>]*)>([\\s\\S]*?)<\\/${PREFIX}trkpt>`,
    "gi",
  );
  let match: RegExpExecArray | null;
  while ((match = pointRegex.exec(xml)) !== null) {
    const attributes = match[1] ?? "";
    const body = match[2] ?? "";
    const timeText = firstXmlTag(body, ["time"]);
    samples.push({
      t: parseIsoTimeMs(timeText),
      lat: xmlAttributeNumber(attributes, "lat"),
      lon: xmlAttributeNumber(attributes, "lon"),
      distance: null,
      hr: firstXmlNumber(body, ["hr"]),
      power: firstXmlNumber(body, ["power"]),
      speed: firstXmlNumber(body, ["speed"]),
      cadence: firstXmlNumber(body, ["cad"]),
      altitude: firstXmlNumber(body, ["ele"]),
      temp: firstXmlNumber(body, ["atemp", "temp"]),
    });
  }

  return {
    format: "gpx",
    compressed: input.compressed,
    sport,
    title,
    startMs: null,
    localStart: null,
    samples,
    totals: { ...EMPTY_RAW_TOTALS },
  };
}
