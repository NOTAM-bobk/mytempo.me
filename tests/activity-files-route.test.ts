import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  DELETE as deleteFile,
  GET as getFile,
} from "@/app/api/activity-files/[fileId]/route";
import { GET as getOriginal } from "@/app/api/activity-files/[fileId]/original/route";
import { POST as retryFile } from "@/app/api/activity-files/[fileId]/retry/route";
import { GET as getStreams } from "@/app/api/activity-files/[fileId]/streams/route";
import {
  GET as cronActivityFiles,
  POST as postActivityFileCron,
} from "@/app/api/activity-files/cron/route";
import {
  GET as listFiles,
  POST as uploadFile,
} from "@/app/api/activity-files/route";
import {
  deleteAccountActivityObjects,
  resetActivityBucketCache,
} from "@/lib/activity-files/object-storage";
import { dateKeyFromLocalDate } from "@/lib/date-keys";
import {
  createSessionToken,
  readSessionToken,
  type SessionPayload,
} from "@/lib/session";

let mockSession: SessionPayload | null = null;

vi.mock("@/lib/session-server", () => ({
  readSessionFromCookies: vi.fn(async () => mockSession),
  requireSession: vi.fn(async () => mockSession),
  readTrainingDataSession: vi.fn(async () => mockSession),
}));

// Next.js runs `after()` tasks after the response is sent. In tests, collect
// them and run them on purpose so the upload response can be checked first.
const afterMock = vi.hoisted(() => ({
  tasks: [] as Array<() => void | Promise<void>>,
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: (task: () => void | Promise<void>) => {
      afterMock.tasks.push(task);
    },
  };
});

async function flushBackgroundJobs(): Promise<void> {
  while (afterMock.tasks.length > 0) {
    const task = afterMock.tasks.shift()!;
    await task();
  }
}

const ORIGIN = "http://localhost:3000";
const SUPABASE_URL = "https://db.example.test";
const ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ACCOUNT_ID = "22222222-2222-4222-8222-222222222222";
const CRON_SECRET = "cron-secret-test-1234567890";
const BUCKET = "mytempo-activity-files";

const GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="unit-test" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
  <trk><name>Uploaded loop</name><type>running</type><trkseg>
    ${Array.from({ length: 6 }, (_, index) => `<trkpt lat="${(40 + index * 0.0001).toFixed(4)}" lon="${(-105 - index * 0.0001).toFixed(4)}"><ele>${1600 + index}</ele><time>2026-12-20T07:${String(index * 10).padStart(2, "0")}:00Z</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${140 + index * 2}</gpxtpx:hr></gpxtpx:TrackPointExtension><power>${240 + index * 5}</power></extensions></trkpt>`).join("\n    ")}
  </trkseg></trk>
</gpx>`;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

type FakeState = {
  bucketExists: boolean;
  objects: Map<string, Uint8Array>;
  files: Map<string, Record<string, unknown>>;
  daily: Record<string, unknown>[];
  tablesMissing: boolean;
  failNextFilePatch: boolean;
  calls: string[];
};

let state: FakeState;

/** Evaluate PostgREST-style filters used by the activity file queries. */
function rowMatchesQuery(
  row: Record<string, unknown>,
  url: URL,
): boolean {
  for (const [key, filter] of url.searchParams.entries()) {
    if (
      key === "select" ||
      key === "order" ||
      key === "limit" ||
      key === "offset"
    ) {
      continue;
    }
    const value = row[key];
    if (filter.startsWith("eq.")) {
      if (String(value ?? "") !== filter.slice(3)) return false;
    } else if (filter === "not.is.null") {
      if (value === null || value === undefined) return false;
    } else if (filter.startsWith("lt.")) {
      if (typeof value !== "string" || value >= filter.slice(3)) return false;
    } else if (filter.startsWith("in.(") && filter.endsWith(")")) {
      const allowed = filter
        .slice(4, -1)
        .split(",")
        .map((part) => part.trim());
      if (!allowed.includes(String(value ?? ""))) return false;
    } else {
      throw new Error(`Unsupported filter: ${key}=${filter}`);
    }
  }
  return true;
}

/** List order: newest started_at first with null (pending) rows first. */
function compareListRows(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): number {
  const aStart = typeof a.started_at === "string" ? a.started_at : null;
  const bStart = typeof b.started_at === "string" ? b.started_at : null;
  if (aStart === null && bStart !== null) return -1;
  if (aStart !== null && bStart === null) return 1;
  if (aStart !== null && bStart !== null && aStart !== bStart) {
    return bStart.localeCompare(aStart);
  }
  return String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""));
}

function installFakeSupabase() {
  state = {
    bucketExists: false,
    objects: new Map(),
    files: new Map(),
    daily: [],
    tablesMissing: false,
    failNextFilePatch: false,
    calls: [],
  };
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url,
      );
      const method = (init?.method ?? "GET").toUpperCase();
      state.calls.push(`${method} ${url.pathname}${url.search}`);

      /* ------------------------------ storage ---------------------------- */
      if (url.pathname === "/storage/v1/bucket" && method === "POST") {
        state.bucketExists = true;
        return json({ name: BUCKET });
      }
      if (url.pathname === `/storage/v1/bucket/${BUCKET}` && method === "GET") {
        return state.bucketExists
          ? json({ id: BUCKET, name: BUCKET, public: false })
          : json({ statusCode: "404", message: "Bucket not found" }, 404);
      }
      if (
        url.pathname === `/storage/v1/object/list/${BUCKET}` &&
        method === "POST"
      ) {
        const body = (
          typeof init?.body === "string" ? JSON.parse(init.body) : {}
        ) as { prefix?: string; limit?: number; offset?: number };
        const prefix = body.prefix ?? "";
        const folders = new Set<string>();
        const files: { name: string; id: string }[] = [];
        for (const key of state.objects.keys()) {
          if (!key.startsWith(prefix)) continue;
          const remainder = key.slice(prefix.length);
          if (remainder.length === 0) continue;
          const slash = remainder.indexOf("/");
          if (slash >= 0) folders.add(remainder.slice(0, slash));
          else files.push({ name: remainder, id: "object-id" });
        }
        const entries = [
          ...[...folders].map((name) => ({ name, id: null })),
          ...files.sort((a, b) => a.name.localeCompare(b.name)),
        ];
        const offset = body.offset ?? 0;
        const limit = body.limit ?? 100;
        return json(entries.slice(offset, offset + limit));
      }
      const objectPrefix = `/storage/v1/object/${BUCKET}/`;
      if (url.pathname.startsWith(objectPrefix)) {
        const path = decodeURIComponent(url.pathname.slice(objectPrefix.length));
        if (method === "POST") {
          const body = init?.body;
          let bytes: Uint8Array;
          if (body instanceof Uint8Array) bytes = new Uint8Array(body);
          else if (body instanceof ArrayBuffer) bytes = new Uint8Array(body);
          else if (body instanceof Blob) bytes = new Uint8Array(await body.arrayBuffer());
          else throw new Error("Unexpected storage body");
          state.objects.set(path, bytes);
          return json({ Key: `${BUCKET}/${path}` });
        }
        if (method === "GET") {
          const bytes = state.objects.get(path);
          if (!bytes) return json({ message: "Object not found" }, 404);
          return new Response(new Uint8Array(bytes), { status: 200 });
        }
        if (method === "DELETE") {
          state.objects.delete(path);
          return new Response(null, { status: 204 });
        }
      }

      /* ------------------------------- rest ------------------------------ */
      if (url.pathname.startsWith("/rest/v1/")) {
        if (state.tablesMissing) {
          return json(
            { code: "PGRST205", message: "Could not find the table in the schema cache" },
            404,
          );
        }
        const table = url.pathname.slice("/rest/v1/".length);
        const body =
          typeof init?.body === "string"
            ? (JSON.parse(init.body) as unknown)
            : null;
        const prefer = init?.headers
          ? new Headers(init.headers as HeadersInit).get("prefer")
          : null;

        if (table === "mytempo_activity_files") {
          if (method === "POST") {
            const row = body as Record<string, unknown>;
            if (state.files.has(String(row.id))) {
              return json({ code: "23505", message: "duplicate key" }, 409);
            }
            state.files.set(String(row.id), row);
            return new Response(null, { status: 201 });
          }
          if (method === "GET") {
            let rows = [...state.files.values()].filter((row) =>
              rowMatchesQuery(row, url),
            );
            const order = url.searchParams.get("order") ?? "";
            if (order.startsWith("created_at.asc")) {
              rows.sort((a, b) =>
                String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")),
              );
            } else if (order.startsWith("processing_started_at.asc")) {
              rows.sort((a, b) =>
                String(a.processing_started_at ?? "").localeCompare(
                  String(b.processing_started_at ?? ""),
                ),
              );
            } else {
              rows.sort(compareListRows);
            }
            const limit = Number(url.searchParams.get("limit") ?? "1000");
            rows = rows.slice(0, limit);
            if (url.searchParams.get("select") === "started_at_local,training_load") {
              return json(
                rows.map((row) => ({
                  started_at_local: row.started_at_local,
                  training_load: row.training_load,
                })),
              );
            }
            return json(rows);
          }
          if (method === "PATCH") {
            if (state.failNextFilePatch) {
              state.failNextFilePatch = false;
              return json({ message: "simulated write failure" }, 500);
            }
            const patch = body as Record<string, unknown>;
            const updated: Record<string, unknown>[] = [];
            for (const row of state.files.values()) {
              if (!rowMatchesQuery(row, url)) continue;
              Object.assign(row, patch);
              updated.push({ ...row });
            }
            if (prefer?.includes("representation")) return json(updated);
            return new Response(null, { status: 204 });
          }
          if (method === "DELETE") {
            const accountId = (
              url.searchParams.get("account_id") ?? ""
            ).replace(/^eq\./, "");
            const fileId = (url.searchParams.get("id") ?? "").replace(
              /^eq\./,
              "",
            );
            const row = state.files.get(fileId);
            const matched = row && row.account_id === accountId;
            if (matched) state.files.delete(fileId);
            if (prefer?.includes("representation")) {
              return json(matched ? [{ id: fileId }] : []);
            }
            return new Response(null, { status: 204 });
          }
        }

        if (table === "mytempo_activity_daily") {
          const accountId = (
            url.searchParams.get("account_id") ?? ""
          ).replace(/^eq\./, "");
          if (method === "DELETE") {
            const dayFilter = url.searchParams.get("day") ?? "";
            const beforeDay = dayFilter.startsWith("lt.")
              ? dayFilter.slice(3)
              : null;
            state.daily = state.daily.filter((row) => {
              if (row.account_id !== accountId) return true;
              if (beforeDay === null) return false;
              return !(typeof row.day === "string" && row.day < beforeDay);
            });
            return new Response(null, { status: 204 });
          }
          if (method === "POST") {
            const rows = Array.isArray(body) ? body : [body];
            for (const row of rows as Record<string, unknown>[]) {
              const existing = prefer?.includes("merge-duplicates")
                ? state.daily.findIndex(
                    (item) =>
                      item.account_id === row.account_id && item.day === row.day,
                  )
                : -1;
              if (existing >= 0) state.daily[existing] = row;
              else state.daily.push(row);
            }
            return new Response(null, { status: 201 });
          }
          if (method === "GET") {
            const rows = state.daily
              .filter((row) => row.account_id === accountId)
              .sort((a, b) => String(b.day).localeCompare(String(a.day)));
            const limit = Number(url.searchParams.get("limit") ?? "1000");
            return json(rows.slice(0, limit));
          }
        }
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
}

function makeRequest(
  path: string,
  options: {
    method?: string;
    body?: BodyInit | FormData | null;
    headers?: Record<string, string>;
  } = {},
): NextRequest {
  const method = options.method ?? "GET";
  const headers = new Headers({
    host: "localhost:3000",
    "cf-connecting-ip": "203.0.113.7",
    ...(options.headers ?? {}),
  });
  return new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers,
    body: options.body ?? undefined,
  });
}

function uploadRequest(form: FormData, origin = ORIGIN): NextRequest {
  return makeRequest("/api/activity-files", {
    method: "POST",
    body: form,
    headers: { origin },
  });
}

function retryRequest(fileId: string, origin = ORIGIN): NextRequest {
  return makeRequest(`/api/activity-files/${fileId}/retry`, {
    method: "POST",
    headers: { origin },
  });
}

function fileForm(content: string, name: string, title?: string): FormData {
  const form = new FormData();
  form.append("file", new File([content], name, { type: "application/octet-stream" }));
  if (title !== undefined) form.append("title", title);
  return form;
}

function ctx(fileId: string) {
  return { params: Promise.resolve({ fileId }) };
}

async function signIn(
  accountId = ACCOUNT_ID,
): Promise<void> {
  mockSession = await readSessionToken(
    await createSessionToken({
      account: {
        id: accountId,
        email: "sam@example.com",
        publicId: "Z2-ME234567",
        displayName: "Sam Lee",
        namePublic: true,
      },
    }),
  );
}

async function signInDemo(): Promise<void> {
  mockSession = await readSessionToken(
    await createSessionToken({ demo: true, demoDate: "2026-12-20" }),
  );
}

async function signInProviderOnly(): Promise<void> {
  mockSession = await readSessionToken(
    await createSessionToken({
      apiKey: "test-api-key-123456",
      athleteId: "i12345",
    }),
  );
}

/** Insert a queued row directly, as if the upload job was never started. */
function seedFileRow(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const id = String(overrides.id ?? "33333333-3333-4333-8333-333333333333");
  const rawObjectPath = `${ACCOUNT_ID}/${id}/original.gpx`;
  const row: Record<string, unknown> = {
    id,
    account_id: ACCOUNT_ID,
    status: "pending",
    title: null,
    error_message: null,
    processing_started_at: null,
    sport: null,
    file_format: "gpx",
    file_name: "queue.gpx",
    file_size: GPX.length,
    gzip: false,
    started_at: null,
    started_at_local: null,
    duration_seconds: null,
    moving_time_seconds: null,
    distance_meters: null,
    average_heart_rate: null,
    max_heart_rate: null,
    average_power_watts: null,
    max_power_watts: null,
    average_speed_mps: null,
    elevation_gain_meters: null,
    calories: null,
    training_load: null,
    training_load_source: null,
    sample_count: null,
    stream_bytes: null,
    raw_object_path: rawObjectPath,
    streams_object_path: `${ACCOUNT_ID}/${id}/streams.json.gz`,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
  state.files.set(id, row);
  const rawPath = String(row.raw_object_path);
  if (!state.objects.has(rawPath)) {
    state.objects.set(rawPath, new TextEncoder().encode(GPX));
  }
  return row;
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key-1234567890");
  resetActivityBucketCache();
  mockSession = null;
  afterMock.tasks.length = 0;
  installFakeSupabase();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  mockSession = null;
  afterMock.tasks.length = 0;
});

describe("activity file library routes", () => {
  it("stores, lists, charts, downloads, and deletes one uploaded file", async () => {
    await signIn();
    const upload = await uploadFile(uploadRequest(fileForm(GPX, "morning-loop.gpx", "Tuesday loop")));
    // The upload response returns at once with a job in flight.
    expect(upload.status).toBe(202);
    expect(upload.headers.get("cache-control")).toBe("no-store");
    const created = (await upload.json()) as {
      file: Record<string, unknown>;
    };
    const file = created.file;
    const fileId = String(file.id);
    expect(fileId).toMatch(/^[0-9a-f-]{36}$/);
    expect(file).toMatchObject({
      status: "processing",
      title: "Tuesday loop",
      sport: null,
      format: "gpx",
      fileName: "morning-loop.gpx",
      fileSizeBytes: GPX.length,
      gzip: false,
      startedAt: null,
      startedAtLocal: null,
      durationSeconds: null,
      movingTimeSeconds: null,
      sampleCount: null,
      streamBytes: null,
      errorMessage: null,
    });
    // Private object paths and sample arrays never reach the browser.
    expect(file.rawObjectPath).toBeUndefined();
    expect(file.streamsObjectPath).toBeUndefined();
    expect(file.submittedTitle).toBeUndefined();
    expect(file.processingStartedAt).toBeUndefined();
    expect(file.streams).toBeUndefined();

    // Until the job runs: row is processing, only the original is stored.
    const originalPath = `${ACCOUNT_ID}/${fileId}/original.gpx`;
    const streamsPath = `${ACCOUNT_ID}/${fileId}/streams.json.gz`;
    const pendingRow = state.files.get(fileId)!;
    expect(pendingRow.status).toBe("processing");
    expect(pendingRow.raw_object_path).toBe(originalPath);
    expect(pendingRow.streams_object_path).toBe(streamsPath);
    expect(state.objects.has(originalPath)).toBe(true);
    expect(state.objects.has(streamsPath)).toBe(false);
    expect(state.daily).toEqual([]);
    const pendingList = await listFiles();
    expect(
      ((await pendingList.json()) as { files: { status: string }[] }).files[0]!.status,
    ).toBe("processing");
    const pendingStreams = await getStreams(
      makeRequest(`/api/activity-files/${fileId}/streams`),
      ctx(fileId),
    );
    expect(pendingStreams.status).toBe(409);
    expect((await pendingStreams.json()).error.code).toBe("file_not_ready");

    // Background job: parse the file, write streams, fill in the summary.
    await flushBackgroundJobs();
    expect(afterMock.tasks).toHaveLength(0);

    const detail = await getFile(
      makeRequest(`/api/activity-files/${fileId}`),
      ctx(fileId),
    );
    expect(detail.status).toBe(200);
    const readyFile = ((await detail.json()) as { file: Record<string, unknown> }).file;
    expect(readyFile.id).toBe(fileId);
    expect(readyFile).toMatchObject({
      status: "ready",
      title: "Tuesday loop",
      sport: "Run",
      format: "gpx",
      fileName: "morning-loop.gpx",
      fileSizeBytes: GPX.length,
      gzip: false,
      startedAt: "2026-12-20T07:00:00.000Z",
      startedAtLocal: "2026-12-20T07:00:00",
      durationSeconds: 3_000,
      movingTimeSeconds: 3_000,
      sampleCount: 6,
      errorMessage: null,
    });
    expect(Number(readyFile.averageHeartRate)).toBe(145);
    expect(Number(readyFile.averagePowerWatts)).toBe(252.5);
    expect(readyFile.trainingLoadSource).toBe("heart_rate");
    expect(Number(readyFile.streamBytes)).toBeGreaterThan(20);

    // Layer 1: the untouched original is in object storage.
    expect(state.bucketExists).toBe(true);
    const storedOriginal = state.objects.get(originalPath);
    expect(storedOriginal).toBeInstanceOf(Uint8Array);
    expect(new TextDecoder().decode(storedOriginal)).toBe(GPX);
    // Layer 3: streams are one gzip blob in object storage.
    const storedStreams = state.objects.get(streamsPath)!;
    expect(storedStreams[0]).toBe(0x1f);
    expect(storedStreams[1]).toBe(0x8b);
    expect(storedStreams.byteLength).toBe(Number(readyFile.streamBytes));
    // Layer 2: the summary and daily fitness scores are in Postgres.
    const row = state.files.get(fileId)!;
    expect(row.account_id).toBe(ACCOUNT_ID);
    expect(row.raw_object_path).toBe(originalPath);
    expect(row.streams_object_path).toBe(streamsPath);
    expect(row.samples).toBeUndefined();
    expect(state.daily.length).toBeGreaterThan(0);
    expect(state.daily[0]).toMatchObject({ account_id: ACCOUNT_ID, day: "2026-12-20" });
    // 50 minutes at 145 bpm: about 68 load, so fitness starts near 1.6.
    expect(Number(state.daily[0]!.training_load)).toBeCloseTo(68.4, 0);
    expect(Number(state.daily[0]!.fitness)).toBeCloseTo(1.6, 0);
    expect(Number(state.daily[0]!.fatigue)).toBeCloseTo(9.4, 0);

    // List + daily scores read only Postgres.
    const list = await listFiles();
    expect(list.status).toBe(200);
    const overview = (await list.json()) as {
      available: boolean;
      files: Record<string, unknown>[];
      daily: Record<string, unknown>[];
    };
    expect(overview.available).toBe(true);
    expect(overview.files).toHaveLength(1);
    expect(overview.files[0]).toMatchObject({ id: fileId, title: "Tuesday loop", status: "ready" });
    expect(overview.daily[0]).toMatchObject({ day: "2026-12-20" });
    // Daily scores continue as rest days through today even without a new upload.
    expect(
      overview.daily[overview.daily.length - 1]!.day,
    ).toBe(dateKeyFromLocalDate(new Date()));
    expect(JSON.stringify(overview)).not.toContain("raw_object_path");
    expect(JSON.stringify(overview)).not.toContain("started_at_local\"");
    expect(
      state.calls.some(
        (call) =>
          call.startsWith("GET /storage/") &&
          call.includes("streams"),
      ),
    ).toBe(false);

    // Streams are fetched from object storage only for the chart request.
    const streamsResponse = await getStreams(
      makeRequest(`/api/activity-files/${fileId}/streams`),
      ctx(fileId),
    );
    expect(streamsResponse.status).toBe(200);
    const streamsPayload = (await streamsResponse.json()) as {
      streams: {
        time: number[];
        heartrate: (number | null)[];
        watts: (number | null)[];
        distance: (number | null)[];
      };
      originalLength: number;
      encoding: string;
      bytes: number;
    };
    expect(streamsPayload.encoding).toBe("gzip+json");
    expect(streamsPayload.originalLength).toBe(6);
    expect(streamsPayload.bytes).toBe(storedStreams.byteLength);
    expect(streamsPayload.streams.time).toEqual([0, 600, 1_200, 1_800, 2_400, 3_000]);
    expect(streamsPayload.streams.heartrate).toEqual([140, 142, 144, 146, 148, 150]);
    expect(streamsPayload.streams.watts).toEqual([240, 245, 250, 255, 260, 265]);
    expect(streamsPayload.streams.distance[0]).toBe(0);

    // Original download.
    const original = await getOriginal(
      makeRequest(`/api/activity-files/${fileId}/original`),
      ctx(fileId),
    );
    expect(original.status).toBe(200);
    expect(original.headers.get("content-type")).toBe("application/gpx+xml");
    expect(original.headers.get("content-disposition")).toContain(
      'attachment; filename="morning-loop.gpx"',
    );
    expect(original.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await original.text()).toBe(GPX);

    // Delete removes the row, both objects, and daily scores.
    const deleted = await deleteFile(
      makeRequest(`/api/activity-files/${fileId}`, {
        method: "DELETE",
        headers: { origin: ORIGIN },
      }),
      ctx(fileId),
    );
    expect(deleted.status).toBe(200);
    expect(await deleted.json()).toEqual({ ok: true });
    expect(state.files.has(fileId)).toBe(false);
    expect(state.objects.has(originalPath)).toBe(false);
    expect(state.objects.has(streamsPath)).toBe(false);
    expect(state.daily).toEqual([]);

    const gone = await getFile(
      makeRequest(`/api/activity-files/${fileId}`),
      ctx(fileId),
    );
    expect(gone.status).toBe(404);
    const goneStreams = await getStreams(
      makeRequest(`/api/activity-files/${fileId}/streams`),
      ctx(fileId),
    );
    expect(goneStreams.status).toBe(404);
  });

  it("keeps each account's files private and returns newest first", async () => {
    await signIn(OTHER_ACCOUNT_ID);
    const otherUpload = await uploadFile(
      uploadRequest(fileForm(GPX.replaceAll("2026-12-20T07:", "2026-12-22T07:"), "other.gpx")),
    );
    expect(otherUpload.status).toBe(202);
    const otherFileId = ((await otherUpload.json()) as { file: { id: string } }).file.id;
    await flushBackgroundJobs();

    await signIn(ACCOUNT_ID);
    const older = await uploadFile(
      uploadRequest(fileForm(GPX, "older.gpx")),
    );
    expect(older.status).toBe(202);
    await flushBackgroundJobs();
    const newerGpx = GPX.replaceAll("2026-12-20T07:", "2026-12-21T07:");
    const newer = await uploadFile(
      uploadRequest(fileForm(newerGpx, "newer.gpx")),
    );
    expect(newer.status).toBe(202);
    await flushBackgroundJobs();

    const list = await listFiles();
    const overview = (await list.json()) as {
      files: { id: string; title: string; startedAt: string }[];
    };
    expect(overview.files).toHaveLength(2);
    expect(overview.files.map((item) => item.title)).toEqual([
      "Uploaded loop",
      "Uploaded loop",
    ]);
    expect(overview.files[0]!.startedAt).toBe("2026-12-21T07:00:00.000Z");
    expect(overview.files[1]!.startedAt).toBe("2026-12-20T07:00:00.000Z");

    // Another account's file is invisible, even with its id.
    for (const response of [
      await getFile(makeRequest(`/api/activity-files/${otherFileId}`), ctx(otherFileId)),
      await getStreams(
        makeRequest(`/api/activity-files/${otherFileId}/streams`),
        ctx(otherFileId),
      ),
      await getOriginal(
        makeRequest(`/api/activity-files/${otherFileId}/original`),
        ctx(otherFileId),
      ),
      await retryFile(
        retryRequest(otherFileId),
        ctx(otherFileId),
      ),
      await deleteFile(
        makeRequest(`/api/activity-files/${otherFileId}`, {
          method: "DELETE",
          headers: { origin: ORIGIN },
        }),
        ctx(otherFileId),
      ),
    ]) {
      expect(response.status).toBe(404);
    }
    expect(state.files.has(otherFileId)).toBe(true);
  });

  it("validates uploads synchronously and fails bad content in the background", async () => {
    const anonymousList = await listFiles();
    expect(anonymousList.status).toBe(401);
    const anonymousUpload = await uploadFile(uploadRequest(fileForm(GPX, "ride.gpx")));
    expect(anonymousUpload.status).toBe(401);

    await signIn();
    const before = state.calls.length;
    const crossSite = await uploadFile(
      uploadRequest(fileForm(GPX, "ride.gpx"), "https://evil.example"),
    );
    expect(crossSite.status).toBe(403);
    expect(state.calls.length).toBe(before);

    const noFile = await uploadFile(uploadRequest(new FormData()));
    expect(noFile.status).toBe(400);
    expect(await noFile.json()).toMatchObject({
      error: { code: "validation_error", field: "file" },
    });

    const zipped = await uploadFile(uploadRequest(fileForm("PK zip", "bundle.zip")));
    expect(zipped.status).toBe(400);
    expect((await zipped.json()).error.message).toContain("Unzip the ZIP file first");

    const wrongType = await uploadFile(uploadRequest(fileForm("hello", "notes.txt")));
    expect(wrongType.status).toBe(400);
    expect((await wrongType.json()).error.field).toBe("file");

    const longTitle = await uploadFile(
      uploadRequest(fileForm(GPX, "ride.gpx", "x".repeat(161))),
    );
    expect(longTitle.status).toBe(400);
    expect((await longTitle.json()).error.field).toBe("title");
    expect(state.files.size).toBe(0);
    expect(state.objects.size).toBe(0);
    expect(afterMock.tasks).toHaveLength(0);

    // Bad file content is accepted for processing, then marked failed.
    const corrupt = await uploadFile(
      uploadRequest(fileForm("not really gpx", "broken.gpx")),
    );
    expect(corrupt.status).toBe(202);
    const corruptFile = ((await corrupt.json()) as {
      file: { id: string; status: string; title: string };
    }).file;
    expect(corruptFile.status).toBe("processing");
    expect(corruptFile.title).toBe("broken");
    await flushBackgroundJobs();
    const failedRow = state.files.get(corruptFile.id)!;
    expect(failedRow.status).toBe("failed");
    expect(failedRow.title).toBeNull();
    expect(String(failedRow.error_message)).toMatch(/GPX|readable|valid|parse/i);
    expect(state.objects.has(`${ACCOUNT_ID}/${corruptFile.id}/original.gpx`)).toBe(true);
    expect(state.objects.has(`${ACCOUNT_ID}/${corruptFile.id}/streams.json.gz`)).toBe(false);
    expect(state.daily).toEqual([]);
    const failedDetail = await getFile(
      makeRequest(`/api/activity-files/${corruptFile.id}`),
      ctx(corruptFile.id),
    );
    const failedBody = ((await failedDetail.json()) as {
      file: { status: string; title: string; errorMessage: string | null };
    }).file;
    expect(failedBody.status).toBe("failed");
    // While failed, the display title falls back to the file name.
    expect(failedBody.title).toBe("broken");
    expect(failedBody.errorMessage).toBeTruthy();
    const failedStreams = await getStreams(
      makeRequest(`/api/activity-files/${corruptFile.id}/streams`),
      ctx(corruptFile.id),
    );
    expect(failedStreams.status).toBe(409);

    const notMultipart = await uploadFile(
      makeRequest("/api/activity-files", {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json" },
        body: JSON.stringify({ file: "nope" }),
      }),
    );
    expect(notMultipart.status).toBe(415);

    const crossSiteDelete = await deleteFile(
      makeRequest(`/api/activity-files/${ACCOUNT_ID}`, {
        method: "DELETE",
        headers: { origin: "https://evil.example" },
      }),
      ctx(ACCOUNT_ID),
    );
    expect(crossSiteDelete.status).toBe(403);
  });

  it("retries a failed file in the background and refuses unsafe retries", async () => {
    await signIn();
    const upload = await uploadFile(
      uploadRequest(fileForm("not really gpx", "broken.gpx", "Broken ride")),
    );
    const fileId = ((await upload.json()) as { file: { id: string } }).file.id;
    await flushBackgroundJobs();
    expect(state.files.get(fileId)!.status).toBe("failed");

    // Fix the stored original, then retry.
    const originalPath = `${ACCOUNT_ID}/${fileId}/original.gpx`;
    state.objects.set(originalPath, new TextEncoder().encode(GPX));

    const crossSiteRetry = await retryFile(
      retryRequest(fileId, "https://evil.example"),
      ctx(fileId),
    );
    expect(crossSiteRetry.status).toBe(403);

    const retried = await retryFile(retryRequest(fileId), ctx(fileId));
    expect(retried.status).toBe(202);
    expect(retried.headers.get("cache-control")).toBe("no-store");
    const retriedFile = ((await retried.json()) as {
      file: { id: string; status: string; errorMessage: string | null };
    }).file;
    expect(retriedFile).toMatchObject({
      id: fileId,
      status: "processing",
      errorMessage: null,
    });
    expect(state.files.get(fileId)!.status).toBe("processing");

    // A running job cannot be claimed again before the stale window.
    const busy = await retryFile(retryRequest(fileId), ctx(fileId));
    expect(busy.status).toBe(409);
    expect((await busy.json()).error.code).toBe("already_processing");

    await flushBackgroundJobs();
    const row = state.files.get(fileId)!;
    expect(row.status).toBe("ready");
    expect(row.title).toBe("Broken ride");
    expect(row.error_message).toBeNull();
    expect(state.objects.has(`${ACCOUNT_ID}/${fileId}/streams.json.gz`)).toBe(true);
    expect(state.daily.length).toBeGreaterThan(0);

    const readyRetry = await retryFile(retryRequest(fileId), ctx(fileId));
    expect(readyRetry.status).toBe(409);
    expect((await readyRetry.json()).error.code).toBe("not_retryable");

    // A stalled processing row can be claimed by retry after the stale window.
    const staleId = "44444444-4444-4444-8444-444444444444";
    seedFileRow({
      id: staleId,
      status: "processing",
      processing_started_at: new Date(Date.now() - 10 * 60_000).toISOString(),
    });
    const staleRetry = await retryFile(retryRequest(staleId), ctx(staleId));
    expect(staleRetry.status).toBe(202);
    await flushBackgroundJobs();
    expect(state.files.get(staleId)!.status).toBe("ready");

    const missing = await retryFile(
      retryRequest("55555555-5555-4555-8555-555555555555"),
      ctx("55555555-5555-4555-8555-555555555555"),
    );
    expect(missing.status).toBe(404);
  });

  it("processes pending and stalled jobs from the cron route", async () => {
    await signIn();
    vi.stubEnv("CRON_SECRET", CRON_SECRET);

    const pendingId = "66666666-6666-4666-8666-666666666666";
    const staleId = "77777777-7777-4777-8777-777777777777";
    const freshId = "88888888-8888-4888-8888-888888888888";
    seedFileRow({ id: pendingId, status: "pending" });
    seedFileRow({
      id: staleId,
      status: "processing",
      processing_started_at: new Date(Date.now() - 15 * 60_000).toISOString(),
    });
    seedFileRow({
      id: freshId,
      status: "processing",
      processing_started_at: new Date().toISOString(),
    });

    const unauthorized = await cronActivityFiles(
      makeRequest("/api/activity-files/cron"),
    );
    expect(unauthorized.status).toBe(401);
    const wrongSecret = await cronActivityFiles(
      makeRequest("/api/activity-files/cron", {
        headers: { authorization: "Bearer wrong-secret" },
      }),
    );
    expect(wrongSecret.status).toBe(401);

    const response = await postActivityFileCron(
      makeRequest("/api/activity-files/cron", {
        method: "POST",
        headers: { authorization: `Bearer ${CRON_SECRET}` },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const summary = (await response.json()) as {
      ok: boolean;
      scanned: number;
      processed: number;
      ready: number;
      failed: number;
      skipped: number;
    };
    expect(summary).toMatchObject({
      ok: true,
      scanned: 2,
      processed: 2,
      ready: 2,
      failed: 0,
    });

    const pendingRow = state.files.get(pendingId)!;
    expect(pendingRow.status).toBe("ready");
    expect(pendingRow.title).toBe("Uploaded loop");
    expect(pendingRow.sport).toBe("Run");
    expect(state.objects.has(`${ACCOUNT_ID}/${pendingId}/streams.json.gz`)).toBe(true);

    const staleRow = state.files.get(staleId)!;
    expect(staleRow.status).toBe("ready");
    expect(staleRow.processing_started_at).toBeNull();

    // A fresh processing job belongs to a live worker and is left alone.
    const freshRow = state.files.get(freshId)!;
    expect(freshRow.status).toBe("processing");

    vi.stubEnv("CRON_SECRET", "");
    const unconfigured = await cronActivityFiles(
      makeRequest("/api/activity-files/cron", {
        headers: { authorization: `Bearer ${CRON_SECRET}` },
      }),
    );
    expect(unconfigured.status).toBe(503);
    expect((await unconfigured.json()).error.code).toBe("config_error");
  });

  it("does not overwrite a row claimed by a newer worker", async () => {
    await signIn();
    const upload = await uploadFile(uploadRequest(fileForm(GPX, "late.gpx")));
    const fileId = ((await upload.json()) as { file: { id: string } }).file.id;
    const row = state.files.get(fileId)!;
    const streamsPath = `${ACCOUNT_ID}/${fileId}/streams.json.gz`;

    // A cron worker reclaims the stalled row while the first job still runs.
    const newerStartedAt = new Date(Date.now() - 60_000).toISOString();
    row.processing_started_at = newerStartedAt;

    await flushBackgroundJobs();

    // The late job's finalize is rejected by the fence, the row stays with
    // the newer worker, and the stream blob is not deleted.
    const current = state.files.get(fileId)!;
    expect(current.status).toBe("processing");
    expect(current.processing_started_at).toBe(newerStartedAt);
    expect(current.started_at).toBeUndefined();
    expect(current.title).toBeNull();
    expect(state.objects.has(streamsPath)).toBe(true);
    expect(state.daily).toEqual([]);
  });

  it("removes the stream blob when a file is deleted while processing", async () => {
    await signIn();
    const upload = await uploadFile(uploadRequest(fileForm(GPX, "racing.gpx")));
    const fileId = ((await upload.json()) as { file: { id: string } }).file.id;
    const streamsPath = `${ACCOUNT_ID}/${fileId}/streams.json.gz`;

    // Simulate the row disappearing after the job read the original.
    state.files.delete(fileId);
    await flushBackgroundJobs();

    expect(state.objects.has(streamsPath)).toBe(false);
    expect(state.daily).toEqual([]);
  });

  it("fails the job cleanly when the original file is missing", async () => {
    await signIn();
    const upload = await uploadFile(uploadRequest(fileForm(GPX, "gone.gpx")));
    const fileId = ((await upload.json()) as { file: { id: string } }).file.id;
    const originalPath = `${ACCOUNT_ID}/${fileId}/original.gpx`;
    state.objects.delete(originalPath);

    await flushBackgroundJobs();

    const row = state.files.get(fileId)!;
    expect(row.status).toBe("failed");
    expect(String(row.error_message)).toContain("missing from object storage");
    expect(state.objects.has(`${ACCOUNT_ID}/${fileId}/streams.json.gz`)).toBe(false);
  });

  it("leaves the row pending when the job cannot start, so cron can run it", async () => {
    await signIn();
    vi.stubEnv("CRON_SECRET", CRON_SECRET);
    state.failNextFilePatch = true;

    const upload = await uploadFile(uploadRequest(fileForm(GPX, "later.gpx")));
    expect(upload.status).toBe(202);
    const created = ((await upload.json()) as {
      file: { id: string; status: string };
    }).file;
    expect(created.status).toBe("pending");
    expect(state.files.get(created.id)!.status).toBe("pending");
    expect(afterMock.tasks).toHaveLength(0);

    const cron = await cronActivityFiles(
      makeRequest("/api/activity-files/cron", {
        headers: { authorization: `Bearer ${CRON_SECRET}` },
      }),
    );
    expect(cron.status).toBe(200);
    expect(await cron.json()).toMatchObject({ processed: 1, ready: 1 });
    expect(state.files.get(created.id)!.status).toBe("ready");
  });

  it("explains demo, provider-only, and unconfigured deployments", async () => {
    await signInDemo();
    const demoList = await listFiles();
    expect(await demoList.json()).toMatchObject({
      available: false,
      reason: "demo",
      files: [],
    });
    const demoUpload = await uploadFile(uploadRequest(fileForm(GPX, "ride.gpx")));
    expect(demoUpload.status).toBe(403);
    expect(await demoUpload.json()).toMatchObject({
      error: { code: "demo_read_only" },
    });
    const demoRetry = await retryFile(
      retryRequest("99999999-9999-4999-8999-999999999999"),
      ctx("99999999-9999-4999-8999-999999999999"),
    );
    expect(demoRetry.status).toBe(403);

    await signInProviderOnly();
    const providerList = await listFiles();
    expect(await providerList.json()).toMatchObject({
      available: false,
      reason: "account_required",
    });
    const providerUpload = await uploadFile(uploadRequest(fileForm(GPX, "ride.gpx")));
    expect(providerUpload.status).toBe(403);
    expect(await providerUpload.json()).toMatchObject({
      error: { code: "account_required" },
    });

    await signIn();
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const unconfiguredList = await listFiles();
    expect(await unconfiguredList.json()).toMatchObject({
      available: false,
      reason: "storage_not_configured",
    });
    const unconfiguredUpload = await uploadFile(
      uploadRequest(fileForm(GPX, "ride.gpx")),
    );
    expect(unconfiguredUpload.status).toBe(503);
    expect(await unconfiguredUpload.json()).toMatchObject({
      error: { code: "storage_not_configured" },
    });
  });

  it("reports a missing migration as setup needed instead of crashing", async () => {
    await signIn();
    state.tablesMissing = true;
    const list = await listFiles();
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({
      available: false,
      reason: "storage_not_ready",
      files: [],
    });

    const upload = await uploadFile(uploadRequest(fileForm(GPX, "ride.gpx")));
    expect(upload.status).toBe(503);
    expect(await upload.json()).toMatchObject({
      error: { code: "activity_store_not_ready" },
    });
    // Failed database writes must not leave orphaned objects behind.
    expect(state.objects.size).toBe(0);
    expect(afterMock.tasks).toHaveLength(0);
  });

  it("reports corrupt or missing stream blobs as storage errors", async () => {
    await signIn();
    const upload = await uploadFile(uploadRequest(fileForm(GPX, "blob.gpx")));
    expect(upload.status).toBe(202);
    const fileId = ((await upload.json()) as { file: { id: string } }).file.id;
    await flushBackgroundJobs();
    const streamsPath = `${ACCOUNT_ID}/${fileId}/streams.json.gz`;

    state.objects.set(streamsPath, new Uint8Array([1, 2, 3, 4]));
    const corrupt = await getStreams(
      makeRequest(`/api/activity-files/${fileId}/streams`),
      ctx(fileId),
    );
    expect(corrupt.status).toBe(502);
    expect(await corrupt.json()).toMatchObject({
      error: { code: "storage_error" },
    });

    state.objects.delete(streamsPath);
    const missing = await getStreams(
      makeRequest(`/api/activity-files/${fileId}/streams`),
      ctx(fileId),
    );
    expect(missing.status).toBe(502);
    expect((await missing.json()).error.code).toBe("storage_error");
  });

  it("removes every stored object under one account on account cleanup", async () => {
    state.objects.set(`${ACCOUNT_ID}/file-a/original.fit`, new Uint8Array([1]));
    state.objects.set(`${ACCOUNT_ID}/file-a/streams.json.gz`, new Uint8Array([2]));
    state.objects.set(`${ACCOUNT_ID}/file-b/original.gpx`, new Uint8Array([3]));
    state.objects.set(`${OTHER_ACCOUNT_ID}/file-c/original.fit`, new Uint8Array([4]));

    await deleteAccountActivityObjects(ACCOUNT_ID);

    expect([...state.objects.keys()]).toEqual([
      `${OTHER_ACCOUNT_ID}/file-c/original.fit`,
    ]);
  });

  it("rejects malformed ids without touching storage", async () => {
    await signIn();
    const before = state.calls.length;
    const bad = await getFile(
      makeRequest("/api/activity-files/not-a-uuid"),
      ctx("not-a-uuid"),
    );
    expect(bad.status).toBe(404);
    const badDelete = await deleteFile(
      makeRequest("/api/activity-files/..%2F..%2Fetc", {
        method: "DELETE",
        headers: { origin: ORIGIN },
      }),
      ctx("..%2F..%2Fetc"),
    );
    expect(badDelete.status).toBe(404);
    const badRetry = await retryFile(
      retryRequest("..%2F..%2Fetc"),
      ctx("..%2F..%2Fetc"),
    );
    expect(badRetry.status).toBe(404);
    expect(state.calls.length).toBe(before);
  });
});
