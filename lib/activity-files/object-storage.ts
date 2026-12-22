/**
 * Object storage adapter for activity files (server-only).
 *
 * Originals and compressed stream blobs live in a private Supabase Storage
 * bucket reached through its REST API with the server service role key. The
 * bucket is created on first use when it is missing. No public policies or
 * signed URLs are needed: files only leave the server through the app's own
 * account-checked routes.
 */

export const ACTIVITY_FILES_BUCKET = "mytempo-activity-files";
const STORAGE_TIMEOUT_MS = 25_000;
const BUCKET_FILE_SIZE_LIMIT = 64 * 1024 * 1024;

export class ActivityStorageError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ActivityStorageError";
  }
}

const NOT_CONFIGURED_MESSAGE =
  "Activity file storage is not set up on this deployment. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then redeploy.";
const UNREACHABLE_MESSAGE =
  "File storage could not be reached. Check the connection and try again.";

type StorageConfig = { url: string; key: string };

function storageConfig(): StorageConfig | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!rawUrl || !key) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  } catch {
    return null;
  }
  return { url: rawUrl.replace(/\/+$/, ""), key };
}

export function isActivityStorageConfigured(): boolean {
  return storageConfig() !== null;
}

function notConfigured(): ActivityStorageError {
  return new ActivityStorageError(
    503,
    "storage_not_configured",
    NOT_CONFIGURED_MESSAGE,
  );
}

function authHeaders(config: StorageConfig): Record<string, string> {
  return {
    apikey: config.key,
    Authorization: `Bearer ${config.key}`,
  };
}

async function storageFetch(
  config: StorageConfig,
  path: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), STORAGE_TIMEOUT_MS);
  try {
    return await fetch(`${config.url}${path}`, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    throw new ActivityStorageError(502, "storage_unreachable", UNREACHABLE_MESSAGE);
  } finally {
    clearTimeout(timer);
  }
}

function encodeObjectPath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function toArrayBufferView(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

let bucketReady = false;
let bucketUrl = "";

/** Clear the in-process bucket check (tests only). */
export function resetActivityBucketCache(): void {
  bucketReady = false;
  bucketUrl = "";
}

/**
 * Make sure the private activity files bucket exists. Safe to call before
 * every write; the positive answer is cached per process.
 */
export async function ensureActivityBucket(): Promise<void> {
  const config = storageConfig();
  if (!config) throw notConfigured();
  if (bucketReady && bucketUrl === config.url) return;

  const lookup = await storageFetch(
    config,
    `/storage/v1/bucket/${ACTIVITY_FILES_BUCKET}`,
    { method: "GET", headers: authHeaders(config) },
  );
  if (lookup.ok) {
    await lookup.body?.cancel().catch(() => undefined);
    bucketReady = true;
    bucketUrl = config.url;
    return;
  }
  await lookup.body?.cancel().catch(() => undefined);
  if (lookup.status !== 404 && lookup.status !== 400) {
    throw new ActivityStorageError(
      502,
      "storage_error",
      "The activity file bucket could not be checked. Check the Supabase Storage settings.",
    );
  }

  const created = await storageFetch(config, "/storage/v1/bucket", {
    method: "POST",
    headers: { ...authHeaders(config), "Content-Type": "application/json" },
    body: JSON.stringify({
      id: ACTIVITY_FILES_BUCKET,
      name: ACTIVITY_FILES_BUCKET,
      public: false,
      file_size_limit: BUCKET_FILE_SIZE_LIMIT,
    }),
  });
  if (!created.ok && created.status !== 409) {
    const text = await created.text().catch(() => "");
    if (!/already exists|duplicate/i.test(text)) {
      throw new ActivityStorageError(
        502,
        "storage_error",
        `The activity file bucket could not be created. Create a private bucket named ${ACTIVITY_FILES_BUCKET} in Supabase Storage, then try again.`,
      );
    }
  } else {
    await created.body?.cancel().catch(() => undefined);
  }
  bucketReady = true;
  bucketUrl = config.url;
}

/** Save one object. Overwrites an object at the same path. */
export async function putStorageObject(input: {
  path: string;
  bytes: Uint8Array;
  contentType: string;
}): Promise<void> {
  const config = storageConfig();
  if (!config) throw notConfigured();
  const response = await storageFetch(
    config,
    `/storage/v1/object/${ACTIVITY_FILES_BUCKET}/${encodeObjectPath(input.path)}`,
    {
      method: "POST",
      headers: {
        ...authHeaders(config),
        "Content-Type": input.contentType,
        "Cache-Control": "3600",
        "x-upsert": "true",
      },
      body: toArrayBufferView(input.bytes),
    },
  );
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new ActivityStorageError(
      502,
      "storage_error",
      "The file could not be saved to object storage. Try again.",
    );
  }
  await response.body?.cancel().catch(() => undefined);
}

/** Read one object, or null when it does not exist. */
export async function getStorageObject(
  path: string,
): Promise<Uint8Array | null> {
  const config = storageConfig();
  if (!config) throw notConfigured();
  const response = await storageFetch(
    config,
    `/storage/v1/object/${ACTIVITY_FILES_BUCKET}/${encodeObjectPath(path)}`,
    { method: "GET", headers: authHeaders(config) },
  );
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    if (
      response.status === 404 ||
      (response.status === 400 && /not found/i.test(text))
    ) {
      return null;
    }
    throw new ActivityStorageError(
      502,
      "storage_error",
      "The stored file could not be read from object storage. Try again.",
    );
  }
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

/** Remove objects. Missing objects and failures are ignored (best effort). */
export async function deleteStorageObjects(
  paths: readonly string[],
): Promise<void> {
  const config = storageConfig();
  if (!config || paths.length === 0) return;
  await Promise.allSettled(
    paths.map(async (path) => {
      const response = await storageFetch(
        config,
        `/storage/v1/object/${ACTIVITY_FILES_BUCKET}/${encodeObjectPath(path)}`,
        { method: "DELETE", headers: authHeaders(config) },
      );
      await response.body?.cancel().catch(() => undefined);
    }),
  );
}

type ListedStorageEntry = { id?: unknown; name?: unknown };

async function listStorageFolder(
  config: StorageConfig,
  prefix: string,
): Promise<{ files: string[]; folders: string[] }> {
  const files: string[] = [];
  const folders: string[] = [];
  const pageSize = 100;
  for (let page = 0; page < 20; page += 1) {
    const response = await storageFetch(
      config,
      `/storage/v1/object/list/${ACTIVITY_FILES_BUCKET}`,
      {
        method: "POST",
        headers: { ...authHeaders(config), "Content-Type": "application/json" },
        body: JSON.stringify({
          prefix,
          limit: pageSize,
          offset: page * pageSize,
          sortBy: { column: "name", order: "asc" },
        }),
      },
    );
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return { files, folders };
    }
    const entries = (await response.json().catch(() => null)) as unknown;
    if (!Array.isArray(entries) || entries.length === 0) break;
    for (const entry of entries) {
      if (!entry || typeof entry !== "object") continue;
      const record = entry as ListedStorageEntry;
      const name = typeof record.name === "string" ? record.name : "";
      if (
        name.length === 0 ||
        name.includes("/") ||
        name === "." ||
        name === ".."
      ) {
        continue;
      }
      if (record.id === null || record.id === undefined) {
        folders.push(`${prefix}${name}/`);
      } else {
        files.push(`${prefix}${name}`);
      }
    }
    if (entries.length < pageSize) break;
  }
  return { files, folders };
}

async function collectStoragePaths(
  config: StorageConfig,
  prefix: string,
  depth: number,
  out: string[],
): Promise<void> {
  if (depth > 4) return;
  const { files, folders } = await listStorageFolder(config, prefix);
  out.push(...files);
  for (const folder of folders) {
    await collectStoragePaths(config, folder, depth + 1, out);
  }
}

/**
 * Remove every stored object under one account's prefix. Used when an account
 * is deleted so originals and stream blobs do not outlive it. Best effort:
 * after the account is gone there is nothing left to retry against.
 */
export async function deleteAccountActivityObjects(
  accountId: string,
): Promise<void> {
  const config = storageConfig();
  if (!config) return;
  if (!/^[A-Za-z0-9-]{8,64}$/.test(accountId)) return;
  const paths: string[] = [];
  await collectStoragePaths(config, `${accountId}/`, 0, paths);
  for (let start = 0; start < paths.length; start += 100) {
    await deleteStorageObjects(paths.slice(start, start + 100));
  }
}
