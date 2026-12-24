import { z } from "zod";
import { normalizeOutboundUrl } from "@/lib/security/outbound-url";
import { TtlCache } from "@/lib/server-cache";

/**
 * Update check for Settings. The running build reports its commit, and the
 * server compares it with the newest commit on the public GitHub repository.
 * A deploy hook is optional: when set, "Update now" can start a new deploy.
 */

const DEFAULT_REPO = "NOTAM-bobk/mytempo.me";
const DEFAULT_BRANCH = "main";
const LATEST_TTL_MS = 5 * 60_000;
const LATEST_FAILURE_TTL_MS = 30_000;

/** "Update now" can start a new deployment at most once every 5 hours. */
export const UPDATE_DEPLOY_COOLDOWN_MS = 5 * 60 * 60_000;
const DEPLOY_STATE_CACHE_TTL_MS = 60_000;
const DEPLOY_STORE_TIMEOUT_MS = 8_000;
const DEPLOY_TABLE = "mytempo_app_update_deploys";

/** Inlined at build time by next.config.ts. */
const BUILT_COMMIT = normalizeCommit(process.env.APP_BUILD_COMMIT);
const BUILT_VERSION = (process.env.APP_BUILD_VERSION ?? "").trim();

function envText(name: string): string {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}

export function updateRepo(): string {
  return envText("APP_UPDATE_REPO") || DEFAULT_REPO;
}

export function updateBranch(): string {
  return envText("APP_UPDATE_BRANCH") || DEFAULT_BRANCH;
}

export type AppBuildInfo = {
  version: string;
  commit: string;
  shortCommit: string;
};

export type AppLatestCommit = {
  sha: string;
  shortSha: string;
  message: string;
  date: string | null;
  url: string;
};

export type AppUpdateStatus = {
  current: AppBuildInfo;
  latest: AppLatestCommit | null;
  /** True when the running build is behind GitHub. Null when unknown. */
  updateAvailable: boolean | null;
  /** True when the server has a deploy hook to start a new deploy. */
  canTriggerDeploy: boolean;
  /** Deployment start cooldown from the last triggered deploy. */
  deployCooldown: AppUpdateDeployCooldown;
  repo: string;
  branch: string;
};

export type AppUpdateDeployCooldown = {
  active: boolean;
  retryAfterSeconds: number;
  /** ISO time when another deployment can start. Null when ready now. */
  nextAllowedAt: string | null;
};

export type TriggerUpdateResult =
  | { ok: true; triggered: boolean; reason?: "not_configured" }
  | { ok: false; message: string };

export type StartUpdateResult =
  | {
      status: "started";
      triggered: boolean;
      reason?: "not_configured";
      cooldown: AppUpdateDeployCooldown;
    }
  | { status: "cooldown"; cooldown: AppUpdateDeployCooldown }
  | { status: "busy" }
  | { status: "failed"; message: string };

/** Accept only full or short hexadecimal commit SHAs, lowercased. */
export function normalizeCommit(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim().toLowerCase();
  return /^[0-9a-f]{7,40}$/.test(trimmed) ? trimmed : "";
}

/** True when two commit ids point at the same commit, even if one is short. */
export function sameCommit(left: string, right: string): boolean {
  const a = normalizeCommit(left);
  const b = normalizeCommit(right);
  if (!a || !b) return false;
  if (a === b) return true;
  const shorter = a.length <= b.length ? a : b;
  const longer = shorter === a ? b : a;
  return shorter.length >= 7 && longer.startsWith(shorter);
}

/** Build identity for the running server, from host env or the build itself. */
export function currentBuildInfo(
  env: Record<string, string | undefined> = process.env,
): AppBuildInfo {
  const commit =
    normalizeCommit(env.VERCEL_GIT_COMMIT_SHA) ||
    normalizeCommit(env.CF_PAGES_COMMIT_SHA) ||
    normalizeCommit(env.WORKERS_CI_COMMIT_SHA) ||
    BUILT_COMMIT ||
    normalizeCommit(env.GITHUB_SHA);
  const version =
    (env.APP_BUILD_VERSION ?? "").trim() || BUILT_VERSION || "0.1.0";
  return { version, commit, shortCommit: commit.slice(0, 7) };
}

type DeployStoreConfig = { url: string; key: string };

function deployStoreConfig(): DeployStoreConfig | null {
  const rawUrl = envText("SUPABASE_URL");
  const key = envText("SUPABASE_SERVICE_ROLE_KEY");
  if (!rawUrl || !key) return null;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return { url: rawUrl.replace(/\/+$/, ""), key };
}

/** Last deploy start in this server instance. */
let lastDeployStartedAt: number | null = null;
/** Short cache of the shared deploy record so status checks stay cheap. */
let persistedDeployCache: { value: number | null; expiresAt: number } | null =
  null;
let deployStartBusy = false;

function parseDeployedAt(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function readPersistedDeployStart(
  fetchImpl: FetchLike,
): Promise<number | null> {
  const config = deployStoreConfig();
  if (!config) return null;
  try {
    const params = new URLSearchParams({
      select: "deployed_at",
      order: "deployed_at.desc",
      limit: "1",
    });
    const response = await fetchImpl(
      `${config.url}/rest/v1/${DEPLOY_TABLE}?${params.toString()}`,
      {
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${config.key}`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(DEPLOY_STORE_TIMEOUT_MS),
      },
    );
    if (!response.ok) return null;
    const rows: unknown = await response.json().catch(() => null);
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const first = rows[0] as { deployed_at?: unknown } | null;
    return parseDeployedAt(first?.deployed_at);
  } catch {
    return null;
  }
}

async function persistDeployStart(
  startedAt: number,
  fetchImpl: FetchLike,
): Promise<void> {
  const config = deployStoreConfig();
  if (!config) return;
  try {
    await fetchImpl(`${config.url}/rest/v1/${DEPLOY_TABLE}`, {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        Accept: "application/json",
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({ deployed_at: new Date(startedAt).toISOString() }),
      cache: "no-store",
      signal: AbortSignal.timeout(DEPLOY_STORE_TIMEOUT_MS),
    });
  } catch {
    // The in-memory cooldown still applies when storage is unreachable.
  }
}

async function lastDeployStartedAtMs(
  fetchImpl: FetchLike,
): Promise<number | null> {
  const now = Date.now();
  let persisted: number | null;
  if (persistedDeployCache && persistedDeployCache.expiresAt > now) {
    persisted = persistedDeployCache.value;
  } else {
    persisted = await readPersistedDeployStart(fetchImpl);
    persistedDeployCache = {
      value: persisted,
      expiresAt: now + DEPLOY_STATE_CACHE_TTL_MS,
    };
  }
  if (persisted === null) return lastDeployStartedAt;
  if (lastDeployStartedAt === null) return persisted;
  return Math.max(persisted, lastDeployStartedAt);
}

/** Cooldown state for a last deploy start time. */
export function deployCooldownFromLastStart(
  lastStartedAt: number | null,
  now = Date.now(),
): AppUpdateDeployCooldown {
  if (lastStartedAt === null) {
    return { active: false, retryAfterSeconds: 0, nextAllowedAt: null };
  }
  const nextAllowed = lastStartedAt + UPDATE_DEPLOY_COOLDOWN_MS;
  if (now >= nextAllowed) {
    return { active: false, retryAfterSeconds: 0, nextAllowedAt: null };
  }
  return {
    active: true,
    retryAfterSeconds: Math.max(1, Math.ceil((nextAllowed - now) / 1_000)),
    nextAllowedAt: new Date(nextAllowed).toISOString(),
  };
}

/** Current deployment start cooldown, shared through Supabase when set. */
export async function getDeployCooldown(
  options: { fetchImpl?: FetchLike; now?: number } = {},
): Promise<AppUpdateDeployCooldown> {
  const last = await lastDeployStartedAtMs(options.fetchImpl ?? fetch);
  return deployCooldownFromLastStart(last, options.now ?? Date.now());
}

/** Record that a new deployment was started and reset the cache. */
export async function recordDeployStarted(
  now = Date.now(),
  fetchImpl: FetchLike = fetch,
): Promise<void> {
  lastDeployStartedAt = now;
  persistedDeployCache = {
    value: now,
    expiresAt: now + DEPLOY_STATE_CACHE_TTL_MS,
  };
  await persistDeployStart(now, fetchImpl);
}

function deployHookUrl(): URL | null {
  const raw = envText("APP_UPDATE_DEPLOY_HOOK_URL");
  if (!raw) return null;
  const checked = normalizeOutboundUrl(raw, {
    allowLocal: false,
    maxLength: 600,
    allowSearch: true,
  });
  return checked.ok ? checked.url : null;
}

export function isUpdateDeployConfigured(): boolean {
  return deployHookUrl() !== null;
}

function firstLine(value: string, max = 120): string {
  const line = value.split(/\r?\n/)[0]?.trim() ?? "";
  if (line.length <= max) return line;
  return `${line.slice(0, max - 1).trimEnd()}…`;
}

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

const githubCommitSchema = z.object({
  sha: z.string(),
  html_url: z.string().optional(),
  commit: z.object({
    message: z.string(),
    author: z.object({ date: z.string().nullish() }).nullish(),
    committer: z.object({ date: z.string().nullish() }).nullish(),
  }),
});

type FetchLike = typeof fetch;

function commitUrl(repo: string, sha: string, candidate?: string): string {
  const expected = `https://github.com/${repo}/commit/`;
  if (candidate?.startsWith(expected)) return candidate;
  return `${expected}${sha}`;
}

/** Parse the first entry of the GitHub commits Atom feed. */
export function parseAtomCommit(
  xml: string,
  repo: string,
): AppLatestCommit | null {
  const entry = /<entry\b[^>]*>([\s\S]*?)<\/entry>/i.exec(xml)?.[1];
  if (!entry) return null;
  const id = /<id>\s*([^<]+?)\s*<\/id>/i.exec(entry)?.[1] ?? "";
  const sha = normalizeCommit(id.slice(id.lastIndexOf("/") + 1));
  if (!sha) return null;
  const link = /<link\b[^>]*href="([^"]+)"/i.exec(entry)?.[1];
  const updated = /<updated>\s*([^<]+?)\s*<\/updated>/i.exec(entry)?.[1];
  const titleRaw = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(entry)?.[1] ?? "";
  const title = firstLine(decodeXml(titleRaw));
  return {
    sha,
    shortSha: sha.slice(0, 7),
    message: title || "New commit",
    date: updated ? decodeXml(updated) : null,
    url: commitUrl(repo, sha, link ? decodeXml(link) : undefined),
  };
}

async function requestLatestCommit(
  fetchImpl: FetchLike,
  repo: string,
  branch: string,
): Promise<AppLatestCommit | null> {
  const [owner, name] = repo.split("/");
  if (!owner || !name) return null;
  const timeout = () => AbortSignal.timeout(8000);
  const apiHeaders: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "zone2-fyi-update-check",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const token = envText("GITHUB_TOKEN");
  if (token) apiHeaders.Authorization = `Bearer ${token}`;

  try {
    const response = await fetchImpl(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits/${encodeURIComponent(branch)}`,
      { headers: apiHeaders, cache: "no-store", signal: timeout() },
    );
    if (response.ok) {
      const parsed = githubCommitSchema.safeParse(
        await response.json().catch(() => null),
      );
      if (parsed.success) {
        const sha = normalizeCommit(parsed.data.sha);
        if (sha) {
          return {
            sha,
            shortSha: sha.slice(0, 7),
            message: firstLine(parsed.data.commit.message) || "New commit",
            date:
              parsed.data.commit.committer?.date ??
              parsed.data.commit.author?.date ??
              null,
            url: commitUrl(repo, sha, parsed.data.html_url),
          };
        }
      }
    }
  } catch {
    // Fall through to the Atom feed.
  }

  // The Atom feed is public and not subject to the GitHub API rate limit.
  try {
    const response = await fetchImpl(
      `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits/${encodeURIComponent(branch)}.atom`,
      {
        headers: {
          Accept: "application/atom+xml",
          "User-Agent": "zone2-fyi-update-check",
        },
        cache: "no-store",
        signal: timeout(),
      },
    );
    if (!response.ok) return null;
    return parseAtomCommit(await response.text(), repo);
  } catch {
    return null;
  }
}

const latestCommitCache = new TtlCache<AppLatestCommit | null>({
  maxEntries: 8,
});

/** Newest commit on the public repository. Null when GitHub is unreachable. */
export async function fetchLatestCommit(
  options: { bypass?: boolean; fetchImpl?: FetchLike } = {},
): Promise<AppLatestCommit | null> {
  const repo = updateRepo();
  const branch = updateBranch();
  const key = `${repo}@${branch}`;
  if (!options.bypass) {
    const cached = latestCommitCache.get(key);
    if (cached !== undefined) return cached;
  }
  const latest = await requestLatestCommit(
    options.fetchImpl ?? fetch,
    repo,
    branch,
  );
  latestCommitCache.set(
    key,
    latest,
    latest ? LATEST_TTL_MS : LATEST_FAILURE_TTL_MS,
  );
  return latest;
}

/** Compare the running build with the newest commit on GitHub. */
export async function getAppUpdateStatus(
  options: { bypass?: boolean; fetchImpl?: FetchLike } = {},
): Promise<AppUpdateStatus> {
  const current = currentBuildInfo();
  const [latest, deployCooldown] = await Promise.all([
    fetchLatestCommit(options),
    getDeployCooldown({ fetchImpl: options.fetchImpl }),
  ]);
  const updateAvailable =
    current.commit && latest
      ? !sameCommit(current.commit, latest.sha)
      : null;
  return {
    current,
    latest,
    updateAvailable,
    canTriggerDeploy: isUpdateDeployConfigured(),
    deployCooldown,
    repo: updateRepo(),
    branch: updateBranch(),
  };
}

/** Start a new deployment through the host's deploy hook, when configured. */
export async function triggerAppUpdate(
  fetchImpl: FetchLike = fetch,
): Promise<TriggerUpdateResult> {
  const hook = deployHookUrl();
  if (!hook) return { ok: true, triggered: false, reason: "not_configured" };
  try {
    const response = await fetchImpl(hook.toString(), {
      method: "POST",
      headers: { "User-Agent": "zone2-fyi-update-check" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return {
        ok: false,
        message:
          "The host did not accept the update request. Try again, or deploy the newest version from GitHub.",
      };
    }
    return { ok: true, triggered: true };
  } catch {
    return {
      ok: false,
      message: "Could not start the update. Check the connection and try again.",
    };
  }
}

/**
 * Start a new deployment at most once every 5 hours. Only a triggered deploy
 * starts the cooldown; a failed request leaves the button available again.
 */
export async function startAppUpdate(
  fetchImpl: FetchLike = fetch,
): Promise<StartUpdateResult> {
  if (deployStartBusy) return { status: "busy" };
  deployStartBusy = true;
  try {
    const cooldown = await getDeployCooldown({ fetchImpl });
    if (cooldown.active) return { status: "cooldown", cooldown };
    const result = await triggerAppUpdate(fetchImpl);
    if (!result.ok) return { status: "failed", message: result.message };
    if (result.triggered) {
      const startedAt = Date.now();
      await recordDeployStarted(startedAt, fetchImpl);
      return {
        status: "started",
        triggered: true,
        cooldown: deployCooldownFromLastStart(startedAt, startedAt),
      };
    }
    return {
      status: "started",
      triggered: false,
      reason: "not_configured",
      cooldown: deployCooldownFromLastStart(null),
    };
  } finally {
    deployStartBusy = false;
  }
}
