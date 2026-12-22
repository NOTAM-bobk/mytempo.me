/* zone2.fyi service worker: caches the offline page and static assets only. */
const CACHE_NAME = "zone2-shell-v1";
const DATA_CACHE = "zone2-offline-data-v1";
const SNAPSHOT_KEY = "/__zone2/offline-snapshot.json";
const OFFLINE_CSP =
  "default-src 'none'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const SHELL_URLS = [
  "/offline.html",
  "/offline.css",
  "/manifest.webmanifest",
  "/icon.png",
  "/icons/brand-mark.png",
  "/icons/favicon-32.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          SHELL_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                (key.startsWith("mytempo-") ||
                  key.startsWith("splitline-") ||
                  key.startsWith("zone2-")) &&
                key !== CACHE_NAME &&
                key !== DATA_CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/icon.png" ||
    pathname === "/offline.html" ||
    pathname === "/offline.css" ||
    pathname === "/manifest.webmanifest"
  );
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    if (character === "&") return "&amp;";
    if (character === "<") return "&lt;";
    if (character === ">") return "&gt;";
    if (character === '"') return "&quot;";
    return "&#39;";
  });
}

function text(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function formatSavedAt(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function renderRows(rows, emptyText) {
  const items = Array.isArray(rows)
    ? rows.filter((row) => row && typeof row === "object")
    : [];
  if (items.length === 0) {
    return `<p class="empty">${escapeHtml(emptyText)}</p>`;
  }
  const html = items
    .map((row) => {
      const meta = text(row.meta);
      return (
        `<li class="row">` +
        `<span class="row-date">${escapeHtml(text(row.date))}</span>` +
        `<span class="row-main">` +
        `<span class="row-title">${escapeHtml(text(row.title))}</span>` +
        (meta ? `<span class="row-meta">${escapeHtml(meta)}</span>` : "") +
        `</span>` +
        `</li>`
      );
    })
    .join("");
  return `<ul class="list">${html}</ul>`;
}

function renderStats(fitness) {
  const stats = [
    ["Fitness", text(fitness.fitness, "—")],
    ["Fatigue", text(fitness.fatigue, "—")],
    ["Form", text(fitness.form, "—")],
    ["Ramp rate", text(fitness.rampRate, "—")],
  ];
  return stats
    .map(
      ([label, value]) =>
        `<div class="stat">` +
        `<span class="stat-label">${escapeHtml(label)}</span>` +
        `<span class="stat-value">${escapeHtml(value)}</span>` +
        `</div>`,
    )
    .join("");
}

function renderSnapshotHtml(snapshot) {
  const sections = [];
  const calendar = snapshot.calendar;
  if (calendar && typeof calendar === "object") {
    sections.push(
      `<section class="section"><h2>Upcoming</h2>${renderRows(
        calendar.upcoming,
        "No upcoming events in the last saved view.",
      )}</section>`,
    );
    sections.push(
      `<section class="section"><h2>Recent activities</h2>${renderRows(
        calendar.recent,
        "No recent activities in the last saved view.",
      )}</section>`,
    );
  }
  const fitness = snapshot.fitness;
  if (fitness && typeof fitness === "object") {
    const date = text(fitness.date);
    sections.push(
      `<section class="section"><h2>Fitness${
        date ? ` · ${escapeHtml(date)}` : ""
      }</h2><div class="stats">${renderStats(fitness)}</div></section>`,
    );
  }

  const saved = formatSavedAt(text(snapshot.savedAt));
  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8" />` +
    `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />` +
    `<meta name="theme-color" content="#0d1e23" />` +
    `<title>Saved snapshot · zone2.fyi</title>` +
    `<link rel="stylesheet" href="/offline.css" /></head><body>` +
    `<main class="shell shell-wide">` +
    `<img class="mark" src="/icons/icon-192.png" width="72" height="72" alt="" />` +
    `<p class="eyebrow">zone2.fyi</p>` +
    `<h1>Saved snapshot</h1>` +
    `<p class="body">You are offline. This read-only copy was saved on this device${
      saved ? ` on ${escapeHtml(saved)}` : ""
    }.</p>` +
    sections.join("") +
    `<a class="button" href="/calendar">Try again</a>` +
    `<p class="note">Saved data may be out of date. Turn off Offline snapshot in Settings to remove it.</p>` +
    `</main></body></html>`
  );
}

async function offlineNavigationFallback() {
  const cache = await caches.open(CACHE_NAME);
  const offline = await cache.match("/offline.html");
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": OFFLINE_CSP,
  });

  try {
    const dataCache = await caches.open(DATA_CACHE);
    const stored = await dataCache.match(SNAPSHOT_KEY);
    if (stored) {
      const snapshot = await stored.json();
      if (
        snapshot &&
        snapshot.version === 1 &&
        typeof snapshot.savedAt === "string"
      ) {
        return new Response(renderSnapshotHtml(snapshot), {
          status: 200,
          headers,
        });
      }
    }
  } catch {
    // Fall back to the plain offline page if the snapshot cannot be read.
  }

  if (offline) {
    return new Response(offline.body, {
      status: offline.status,
      statusText: offline.statusText,
      headers,
    });
  }
  return new Response("You are offline.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Private training data and API responses are always online-only.
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => offlineNavigationFallback()));
    return;
  }

  if (!isStaticAsset(url.pathname)) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") {
          cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const fallback = await cache.match(request, { ignoreSearch: true });
        if (fallback) return fallback;
        throw error;
      }
    }),
  );
});
