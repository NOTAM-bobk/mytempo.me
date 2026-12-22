import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  DELETE as deleteFile,
  GET as getFile,
} from "@/app/api/activity-files/[fileId]/route";
import { GET as getOriginal } from "@/app/api/activity-files/[fileId]/original/route";
import { GET as getStreams } from "@/app/api/activity-files/[fileId]/streams/route";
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

const ORIGIN = "http://localhost:3000";
const SUPABASE_URL = "https://db.example.test";
const ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ACCOUNT_ID = "22222222-2222-4222-8222-222222222222";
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
  calls: string[];
};

let state: FakeState;

function installFakeSupabase() {
  state = {
    bucketExists: false,
    objects: new Map(),
    files: new Map(),
    daily: [],
    tablesMissing: false,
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
            const accountFilter = url.searchParams.get("account_id") ?? "";
            const accountId = accountFilter.replace(/^eq\./, "");
            const idFilter = url.searchParams.get("id");
            const wantedId = idFilter?.replace(/^eq\./, "");
            const loadFilter = url.searchParams.get("training_load") ?? "";
            let rows = [...state.files.values()].filter(
              (row) => row.account_id === accountId,
            );
            if (wantedId) rows = rows.filter((row) => row.id === wantedId);
            if (loadFilter === "not.is.null") {
              rows = rows.filter((row) => row.training_load !== null);
            }
            rows.sort((a, b) =>
              String(b.started_at).localeCompare(String(a.started_at)),
            );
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
            const prefer = init?.headers
              ? new Headers(init.headers as HeadersInit).get("prefer")
              : null;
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
            state.daily = state.daily.filter(
              (row) => row.account_id !== accountId,
            );
            return new Response(null, { status: 204 });
          }
          if (method === "POST") {
            const rows = Array.isArray(body) ? body : [body];
            state.daily.push(...(rows as Record<string, unknown>[]));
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

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key-1234567890");
  resetActivityBucketCache();
  mockSession = null;
  installFakeSupabase();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  mockSession = null;
});

describe("activity file library routes", () => {
  it("stores, lists, charts, downloads, and deletes one uploaded file", async () => {
    await signIn();
    const upload = await uploadFile(uploadRequest(fileForm(GPX, "morning-loop.gpx", "Tuesday loop")));
    expect(upload.status).toBe(201);
    expect(upload.headers.get("cache-control")).toBe("no-store");
    const created = (await upload.json()) as {
      file: Record<string, unknown>;
    };
    const file = created.file;
    const fileId = String(file.id);
    expect(fileId).toMatch(/^[0-9a-f-]{36}$/);
    expect(file).toMatchObject({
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
    });
    expect(Number(file.averageHeartRate)).toBe(145);
    expect(Number(file.averagePowerWatts)).toBe(252.5);
    expect(file.trainingLoadSource).toBe("heart_rate");
    expect(Number(file.streamBytes)).toBeGreaterThan(20);
    // Private object paths and sample arrays never reach the browser.
    expect(file.rawObjectPath).toBeUndefined();
    expect(file.streamsObjectPath).toBeUndefined();
    expect(file.streams).toBeUndefined();

    // Layer 1: the untouched original is in object storage.
    expect(state.bucketExists).toBe(true);
    const originalPath = `${ACCOUNT_ID}/${fileId}/original.gpx`;
    const streamsPath = `${ACCOUNT_ID}/${fileId}/streams.json.gz`;
    const storedOriginal = state.objects.get(originalPath);
    expect(storedOriginal).toBeInstanceOf(Uint8Array);
    expect(new TextDecoder().decode(storedOriginal)).toBe(GPX);
    // Layer 3: streams are one gzip blob in object storage.
    const storedStreams = state.objects.get(streamsPath)!;
    expect(storedStreams[0]).toBe(0x1f);
    expect(storedStreams[1]).toBe(0x8b);
    expect(storedStreams.byteLength).toBe(Number(file.streamBytes));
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
    expect(overview.files[0]).toMatchObject({ id: fileId, title: "Tuesday loop" });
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

    // Detail summary.
    const detail = await getFile(
      makeRequest(`/api/activity-files/${fileId}`),
      ctx(fileId),
    );
    expect(detail.status).toBe(200);
    expect((await detail.json()).file.id).toBe(fileId);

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
    const otherFileId = ((await otherUpload.json()) as { file: { id: string } }).file.id;

    await signIn(ACCOUNT_ID);
    const older = await uploadFile(
      uploadRequest(fileForm(GPX, "older.gpx")),
    );
    expect(older.status).toBe(201);
    const newerGpx = GPX.replaceAll("2026-12-20T07:", "2026-12-21T07:");
    const newer = await uploadFile(
      uploadRequest(fileForm(newerGpx, "newer.gpx")),
    );
    expect(newer.status).toBe(201);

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

  it("validates uploads and rejects unauthenticated or cross-site requests", async () => {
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

    const corrupt = await uploadFile(
      uploadRequest(fileForm("not really gpx", "broken.gpx")),
    );
    expect(corrupt.status).toBe(400);
    expect(await corrupt.json()).toMatchObject({
      error: { code: "parse_error", field: "file" },
    });
    expect(state.files.size).toBe(0);
    expect(state.objects.size).toBe(0);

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
  });

  it("reports corrupt or missing stream blobs as storage errors", async () => {
    await signIn();
    const upload = await uploadFile(uploadRequest(fileForm(GPX, "blob.gpx")));
    expect(upload.status).toBe(201);
    const fileId = ((await upload.json()) as { file: { id: string } }).file.id;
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
    expect(state.calls.length).toBe(before);
  });
});
