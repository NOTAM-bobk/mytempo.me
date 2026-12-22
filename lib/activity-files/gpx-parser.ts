import {
  ActivityFileParseError,
  EMPTY_RAW_TOTALS,
  type RawActivity,
  type RawSample,
} from "@/lib/activity-files/normalize";
import {
  firstXmlElement,
  firstXmlNumber,
  firstXmlTag,
  parseIsoTimeMs,
  scanXmlElements,
  stripXmlNoise,
  xmlAttributeNumber,
} from "@/lib/activity-files/xml";

/**
 * Parse a GPX track. Track points provide time, position, elevation, and
 * optional heart rate, cadence, power, speed, and temperature extensions.
 */
export function parseGpxActivity(input: {
  text: string;
  compressed: boolean;
}): RawActivity {
  const xml = stripXmlNoise(input.text);
  if (!firstXmlElement(xml, "gpx")) {
    throw new ActivityFileParseError(
      "invalid_file",
      "This file is not a readable GPX activity file.",
    );
  }

  const trkBlock = firstXmlElement(xml, "trk")?.body ?? xml;
  const metadataBlock = firstXmlElement(xml, "metadata")?.body ?? "";

  const rawTitle =
    firstXmlTag(metadataBlock, ["name"]) ?? firstXmlTag(trkBlock, ["name"]);
  const title = rawTitle ? rawTitle.replace(/\s+/g, " ").trim().slice(0, 160) : null;
  const sport = firstXmlTag(trkBlock, ["type"]);

  const samples: RawSample[] = [];
  for (const point of scanXmlElements(xml, "trkpt")) {
    const attributes = point.attributes;
    const body = point.body;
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
