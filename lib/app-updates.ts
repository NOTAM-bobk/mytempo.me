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
  repo: string;
  branch: string;
};

export type TriggerUpdateResult =
  | { ok: true; triggered: boolean; reason?: "not_configured" }
  | { ok: false; message: string };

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
  const latest = await fetchLatestCommit(options);
  const updateAvailable =
    current.commit && latest
      ? !sameCommit(current.commit, latest.sha)
      : null;
  return {
    current,
    latest,
    updateAvailable,
    canTriggerDeploy: isUpdateDeployConfigured(),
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
