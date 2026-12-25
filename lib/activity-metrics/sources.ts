import { getActivityFileStreams, getActivityFileSummary } from "@/lib/activity-files/service";
import { isValidActivityFileId } from "@/lib/activity-files/upload-rules";
import { activityDetailMetricSummary, activityFileMetricSummary } from "@/lib/activity-sources";
import { isValidActivityId } from "@/lib/activity-id";
import { buildDemoProxyPayload, demoTodayKey } from "@/lib/demo/data";
import { buildGarminProxyPayload } from "@/lib/garmin/proxy";
import { REQUESTED_ACTIVITY_STREAM_TYPES, resolveProxyTarget } from "@/lib/intervals/proxy-policy";
import { toPublicActivityDetail, toPublicActivityStreams } from "@/lib/intervals/sanitize";
import { intervalsGet } from "@/lib/intervals/server";
import type { ActivityDetail, ActivityStreams } from "@/lib/intervals/types";
import type { SessionPayload } from "@/lib/session";
import type { MetricSourceKind } from "@/lib/activity-metrics/store";

/**
 * Server-side stream and summary loading for custom metric runs.
 * The browser sends only a source reference; streams stay on the server.
 */

export type MetricSourceRef = {
  kind: MetricSourceKind;
  id: string;
};

export type MetricSourceData = {
  /** Chart-ready streams, the same arrays the charts draw. */
  streams: ActivityStreams;
  summary: Record<string, unknown>;
};

export class MetricSourceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "MetricSourceError";
  }
}

const NO_STREAMS_MESSAGE = "This activity has no stream data to run metrics on.";

type NumberList = (number | null)[];

/** Read the arrays a formula needs from a built-in stream payload. */
function streamsFromPayload(payload: Record<string, unknown> | null): ActivityStreams | null {
  const raw = payload?.streams;
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.time)) return null;
  const time = (record.time as unknown[]).map((value) =>
    typeof value === "number" && Number.isFinite(value) ? value : 0,
  );
  const list = (key: string): NumberList =>
    Array.isArray(record[key])
      ? (record[key] as unknown[]).map((value) =>
          typeof value === "number" && Number.isFinite(value) ? value : null,
        )
      : [];
  return {
    originalLength:
      typeof record.originalLength === "number" && record.originalLength >= time.length
        ? record.originalLength
        : time.length,
    time,
    distance: list("distance"),
    heartrate: list("heartrate"),
    watts: list("watts"),
    speed: list("speed"),
    cadence: list("cadence"),
    altitude: list("altitude"),
    temp: list("temp"),
    latitude: list("latitude"),
    longitude: list("longitude"),
  };
}

function detailFromPayload(payload: Record<string, unknown> | null): ActivityDetail | null {
  const raw = payload?.activity;
  if (!raw || typeof raw !== "object") return null;
  return raw as ActivityDetail;
}

/** Load the streams and summary for one metric run on the server. */
export async function loadMetricSource(
  session: SessionPayload,
  source: MetricSourceRef,
): Promise<MetricSourceData> {
  if (source.kind === "file") {
    return loadFileSource(session, source.id);
  }
  return loadActivitySource(session, source.id);
}

async function loadFileSource(
  session: SessionPayload,
  fileId: string,
): Promise<MetricSourceData> {
  if (session.demo) {
    throw new MetricSourceError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Sign in to a zone2 account to run metrics on uploaded files.",
    );
  }
  if (!session.account) {
    throw new MetricSourceError(
      403,
      "account_required",
      "Sign in to a zone2 account to run metrics on uploaded files.",
    );
  }
  if (!isValidActivityFileId(fileId)) {
    throw new MetricSourceError(404, "not_found", "Activity file not found.");
  }
  const [streamsPayload, summary] = await Promise.all([
    getActivityFileStreams(session.account.id, fileId),
    getActivityFileSummary(session.account.id, fileId),
  ]);
  if (!streamsPayload || !summary) {
    throw new MetricSourceError(404, "not_found", "Activity file not found.");
  }
  return {
    streams: streamsPayload.streams,
    summary: activityFileMetricSummary(summary),
  };
}

async function loadActivitySource(
  session: SessionPayload,
  activityId: string,
): Promise<MetricSourceData> {
  if (!isValidActivityId(activityId)) {
    throw new MetricSourceError(404, "not_found", "Activity not found.");
  }

  // Demo sessions read the same generated sample data as the charts.
  if (session.demo) {
    const today = session.demoDate ?? demoTodayKey();
    const detailTarget = resolveProxyTarget("GET", ["activity", activityId], {
      athleteId: "i0",
    });
    const streamsTarget = resolveProxyTarget(
      "GET",
      ["activity", activityId, "streams"],
      { athleteId: "i0" },
    );
    if (!detailTarget || !streamsTarget) {
      throw new MetricSourceError(404, "not_found", "Activity not found.");
    }
    const streams = streamsFromPayload(
      buildDemoProxyPayload(streamsTarget, today),
    );
    if (!streams) {
      throw new MetricSourceError(404, "not_found", NO_STREAMS_MESSAGE);
    }
    const detail = detailFromPayload(buildDemoProxyPayload(detailTarget, today));
    return {
      streams,
      summary: detail ? activityDetailMetricSummary(detail) : {},
    };
  }

  // intervals.icu connection: read the detail and streams payloads directly.
  if (session.apiKey && session.athleteId) {
    const path = `/activity/${encodeURIComponent(activityId)}`;
    const [rawDetail, rawStreams] = await Promise.all([
      intervalsGet(path, session.apiKey),
      intervalsGet(`${path}/streams.json`, session.apiKey, {
        query: { types: REQUESTED_ACTIVITY_STREAM_TYPES.join(",") },
      }),
    ]);
    const streams = toPublicActivityStreams(rawStreams);
    if (!streams) {
      throw new MetricSourceError(404, "not_found", NO_STREAMS_MESSAGE);
    }
    const detail = toPublicActivityDetail(rawDetail);
    return {
      streams,
      summary: detail ? activityDetailMetricSummary(detail) : {},
    };
  }

  // Garmin-only connection: reuse the Garmin proxy builders.
  if (session.garminApiKey) {
    const detailTarget = resolveProxyTarget("GET", ["activity", activityId], {
      athleteId: "garmin",
    });
    const streamsTarget = resolveProxyTarget(
      "GET",
      ["activity", activityId, "streams"],
      { athleteId: "garmin" },
    );
    if (!detailTarget || !streamsTarget) {
      throw new MetricSourceError(404, "not_found", "Activity not found.");
    }
    const context = {
      apiKey: session.garminApiKey,
      accountName: session.account?.displayName ?? null,
    };
    const [detailPayload, streamsPayload] = await Promise.all([
      buildGarminProxyPayload(detailTarget, ["activity", activityId], context),
      buildGarminProxyPayload(
        streamsTarget,
        ["activity", activityId, "streams"],
        context,
      ),
    ]);
    const streams = streamsFromPayload(streamsPayload);
    if (!streams) {
      throw new MetricSourceError(404, "not_found", NO_STREAMS_MESSAGE);
    }
    const detail = detailFromPayload(detailPayload);
    return {
      streams,
      summary: detail ? activityDetailMetricSummary(detail) : {},
    };
  }

  throw new MetricSourceError(
    409,
    "intervals_not_connected",
    "Connect intervals.icu or Garmin to run custom metrics on activities.",
  );
}
