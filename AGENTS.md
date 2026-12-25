# AGENTS.md — zone2.fyi (repo `mytempo.me`)

Context for AI coding agents. Read this first, then the files this points to. Keep it true to the repo.

## What this is

**zone2.fyi** is a calm, private training dashboard for endurance athletes (runners, cyclists, triathletes, swimmers). It brings intervals.icu and optional Garmin Connect data into one place: plan the week, read activities, follow fitness and recovery, use optional AI help. It also has a **Coach mode** (account menu → Account → Coach) for managing athletes, planned activities, workout libraries, and messages.

The app is full of old "splitline" / "mytempo" internal names (cookies, storage keys, bucket, tables). Keep them; they are not brand leftovers to rename blindly.

- Canonical host: `https://zone2.fyi` (`www` redirects to apex in `next.config.ts`; `localhost:3000` works in dev).
- Mascot: golden hare in `lib/mascot.ts` + `public/icons/mascot/*` (poses: rest, run, stretch, sleep, cheer, wave, think, plan, search, oops). It has its own page/state poses. In several places it sits bare on the page with no frame.

### Main routes

| Route | What lives there |
| --- | --- |
| `/` | Landing page (`components/marketing/landing-page.tsx`); redirects signed-in sessions to their home |
| `/login`, `/signup`, `/onboarding` | Better Auth sign-in / sign-up, setup flow |
| `/calendar`, `/activities`, `/activities/[id]`, `/activities/files`, `/activities/files/[fileId]` | Calendar (week/month/agenda), activities, detail, uploaded activity file library |
| `/planning`, `/workout-library` | Race plan, AI plan, workout builder, saved workouts |
| `/fitness`, `/wellness`, `/insights` | Fitness/fatigue/form, wellness & recovery, insights |
| `/progress`, `/brain`, `/tools` | Gamification, Athlete Brain canvas, calculators & curves |
| `/messages` | Zone2 Group chat + intervals.icu chats |
| `/ai` | Full-screen AI coach chat |
| `/automation` | Strava/intervals.icu rules and scheduled recaps/workouts |
| `/settings` | Account, profile, connections, appearance, calendar, progress, offline, notifications, HR zones |
| `/coach`, `/athletes`, `/athletes/[publicId]`, `/coach/calendar`, `/clubs` | Coach mode: Today home, athletes, coach calendar (Clubs is "coming soon") |
| `/blog`, `/blog/[slug]`, `/compare`, `/compare/[slug]`, `/features`, `/features/[slug]`, `/integrations`, `/integrations/[slug]`, `/for/[slug]`, `/glossary` | Public content (`app/(content)`), SEO pages, `/sitemap.xml`, `/robots.txt`, `/llms.txt`. Feature, integration, and audience page copy lives in `lib/content/topics/`; glossary terms in `lib/content/glossary.ts`; share metadata via `shareMetadata()` in `lib/content/site.ts` |
| `/privacy`, `/cookies`, `/security`, `/terms` | Legal pages |

App API routes live under `app/api/` (account, activities, activity-files, ai, app-update, auth, automations, coach, garmin, garmin-mcp, intervals, messages, strava, weather).

## Stack and commands

- **Framework:** Next.js 16.5.3 App Router, React 19.3.1, TypeScript 5.9 (`strict`, `noUncheckedIndexedAccess`), Tailwind CSS v4, ESLint 10 + `eslint-config-next`.
- **Package manager:** npm (`package-lock.json`). Node `>=22.19.0`. Use `npm ci`; do not add or upgrade deps without need.
- **Data:** TanStack Query v5, Zod v4. **Charts/maps:** Recharts, uPlot, Leaflet/OpenStreetMap. **Auth:** Better Auth 1.7. **Files:** `@garmin/fitsdk`.
- **Tests:** Vitest (`vitest.config.mts`, node env, `tests/**/*.test.ts`).
- **Hosting:** Vercel (`next build`, `vercel.json` crons) and Cloudflare Workers via OpenNext (`wrangler.jsonc`, custom entry `worker.ts`, Worker name `mytempo`, `.open-next/`). `worker.ts` re-exports the OpenNext fetch handler and adds the hourly `0 * * * *` Cron Trigger for `/api/automations/cron`. No Node-only APIs that break on Workers; no ISR/cached routes (in-memory OpenNext config).

```bash
npm ci
npm run dev            # Next dev on :3000
npm run typecheck      # tsc --noEmit
npm run lint           # eslint .
npm test               # vitest run
npm run build          # production Next build (Vercel)
npm run build:worker   # opennextjs-cloudflare build
npm run preview:worker # build + preview in Workers runtime (copy .dev.vars.example -> .dev.vars)
npm run deploy:worker  # build + deploy (needs Wrangler auth)
```

CI (`.github/workflows/ci.yml`, Node 22) runs on `main` pushes and PRs: `npm ci`, `typecheck`, `lint`, `test`, `build`, `build:worker`. Workers Builds uses `scripts/workers-ci-build.mjs` (`WORKERS_CI=1` env in postinstall).

## Folder map

```text
app/(app)/          Authenticated app pages (layout reads session; redirects to / if none)
app/(auth)/         Login/signup with their own auth.css
app/(content)/      Blog, compare, docs pages with content.css
app/api/            Same-origin route handlers (only thing the browser calls)
app/*/page.tsx      Legal pages, onboarding
components/app/     App shell, nav, page heading, avatar, sign-out
components/ui/      Design-system primitives (Button, ToggleSwitch, SegmentedControl, Mascot, ...)
components/marketing/ Landing page, landing.css, demo button, training-art (screenshot frames)
components/<feature>/ calendar, activities, ai, automation, brain, coach, fitness, garmin, messages, planning, progress, settings, tools, content, legal, onboarding, providers, reactbits
hooks/              TanStack Query data hooks (use-calendar-data, use-fitness-data, ...)
lib/                Server + shared logic:
  account/          Supabase account store, encrypted connection keys, sync, rules, password, local prefs
  activity-files/   FIT/GPX/TCX parsers, stream blobs, Postgres/storage, background jobs
  ai/               Chat loop, providers, config, web search, confirm, plan, app tools, attachments, NDJSON
  auth/             Better Auth helpers, Google config, Supabase REST adapter, provisioning
  coach/            Coaching rules, Supabase store, workouts, agenda
  content/          Blog articles (`blog/*`), comparisons, site constants
  demo/             Deterministic sample athlete data (`data.ts`, `garmin.ts`, `ai.ts`)
  garmin/           Personal API client (pacing, token cache), proxy builders, insights, zones
  garmin-mcp/       Optional MCP OAuth/client and workout spec
  intervals/        intervals.icu client, errors, sanitizers, proxy policy
  messages/         Zone2 Group and intervals.icu chat rules/stores
  progress/         Compliance, radar, quests, achievements, XP, ledger, streak, shop, silent PRs
  security/         CSP, outbound URL checks, same-origin, rate limits
  strava/           OAuth, tokens, automation engine, webhook, sanitizers
  session.ts        AES-256-GCM session cookie (`splitline_session`)
  session-server.ts Server session resolution (`readSessionFromCookies`, `requireSession`, ...)
  providers.ts      ProviderStatus from session + `sessionHomePath`
  prefs.ts          Preferences schema, defaults, localStorage key `splitline:preferences:v2`
  nav.ts            Sidebar item metadata + availability rules
  ...               calendar, fitness, wellness, tools, curves, planning, workout-library, units, mascot, etc.
supabase/migrations/  9 SQL migrations (run in order in Supabase SQL editor)
tests/              Vitest unit/route tests + tests/helpers
scripts/            workers-ci-build.mjs
public/             sw.js, offline.html/css, manifest icons, screenshots/ (real landing shots)
docs/               PRDs + images (PRD-coach-activities.md, training-week.svg, mascot)
```

Demo data is `lib/demo/` only: deterministic sample athlete, read-only. Never use it as real athlete data elsewhere.

## Data sources and integrations

- **intervals.icu** — athlete API key + athlete ID (`i` + digits) in the encrypted session cookie. Browser only calls `/api/intervals/*`; the route uses an allowlist in `lib/intervals/proxy-policy.ts`, validates dates and bodies, and returns fresh allowlisted objects (no API keys, emails, notes, raw docs). Supports schema-checked event writes and activity uploads.
- **Garmin Connect** — Personal API key (`garminApiKey`). Server-only client is `lib/garmin/server.ts`. It works with Garmin-only sessions through `lib/garmin/proxy.ts` (sessions use ids like `g123456`).
  - **Pacing is mandatory.** All Garmin data calls go through one promise queue; requests start about **900 ms apart** (`DEFAULT_REQUEST_INTERVAL_MS`, override `GARMIN_REQUEST_INTERVAL_MS`). On 429 set a cooldown (default 15 s, max 60 s) and retry at most 2 times. 401 triggers one token refresh retry. Timeout 15 s. Access tokens cached in memory (24 h TTL, 1 h refresh window). **Never call `garminGet` from a loop or parallel burst without this pacer**, and do not bypass it with raw `fetch`. Tests inject `fetchImpl`, which skips pacing.
  - `lib/garmin/proxy.ts`: sequential chunks (`CHUNK_CONCURRENCY = 1`), activity page size 100 max 20 pages, wellness max 366 days, load warm-up 84 days. Garmin-only curves read at most **8 streams per request** in paced batches and cache per-activity points in a `TtlCache` (12 h finished, 30 min empty, max 2000).
  - Garmin MCP (`garminMcpUrl`/`garminMcpToken`) is optional AI tool access + workout writes, which require explicit user confirmation via `/api/ai/confirm`.
- **Strava** — OAuth (`STRAVA_CLIENT_ID`/`STRAVA_CLIENT_SECRET`, callback `/api/strava/oauth/callback`); tokens in encrypted session cookie, refresh automatically. Automations in `lib/strava/automation.ts` / `automation-server.ts`: max 50 rules per run, 8 activities and 12 AI calls per run, 14-day max lookback, 24 h overlap. Rules never touch activities that started before the rule was saved (except in-app uploads after save). Background runners: Strava webhook (`/api/strava/webhook`, needs `STRAVA_WEBHOOK_VERIFY_TOKEN`), hourly `/api/automations/cron` (`CRON_SECRET`), and post-upload follow-up. Without Supabase, rules run in the open browser only.
- **Google Tasks and Google Calendar** — two separate OAuth connections in Settings using the Gmail OAuth client (`GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, redirect `/api/google/oauth/callback` also registered on that client; optional `GOOGLE_OAUTH_REDIRECT_URI`, local override `GOOGLE_ALLOW_LOCAL`). Scopes: `tasks` for Google Tasks; `calendar.events` + `calendar.calendarlist.readonly` for Google Calendar; `access_type=offline&prompt=consent`. Tokens and choices (`googleCalendarId`, `googleTaskListId`, `googleTimeZone`) live in the encrypted session cookie and account connection store (`googleTasks*`/`googleCalendar*` fields), refresh automatically, and Google data is read live. Code in `lib/google/`: `shared.ts` (client-safe ID/time-zone validators); `tasks.ts` (task parsing, `google-task:<listId>:<taskId>` event IDs with `parseGoogleTaskEventId`, create/update/delete/list-select Zod schemas, max 5 lists otherwise chosen list only, 4 pages each); `calendar.ts` (read-only event mapping with viewer time-zone conversion and `dateKeyInTimeZone`; training copies use private extended properties `zone2Source=training`, `zone2EventId`, `zone2Owner`, `zone2Digest` content fingerprint; all-day/timed planned `WORKOUT` and `RACE_*` events use the app's exclusive end-date convention); `server.ts` (task lists, task create/update/delete, calendar list, chosen-calendar event functions using `encodeURIComponent(calendarId)` default `primary`, range padding, `deleteOwnerTrainingCopies`, 403 classification incl. `insufficient_scope`); `sync-state.ts` (client-safe history parse/prune/format); `sync-store.ts` (Supabase REST `mytempo_google_sync`, graceful when table missing); `sync.ts` (`syncPlannedTrainingToGoogle`: hashed plan keys, respects Google edits and deletions — keep edited copies, never overwrite, do not re-add deleted copies unless the plan changes, remove clean copies for gone plans, adopt legacy copies by attaching a digest without counting an update); `sync-source.ts` (intervals.icu, account events, accepted coach plans; max 120 ops); `background.ts` (daily per account, skips accounts without stored time zone, range today−1..today+30 in stored time zone, drops calendar keys when refresh is rejected); `tokens.ts` (adds `revokeGoogleToken`); `session.ts` (shared token ensure/persist helpers). Routes: `/api/google/oauth/start?kind=tasks|calendar`, `/api/google/oauth/callback`, `/api/google/tasks` (GET/POST/PATCH/DELETE), `/api/google/tasks/lists` (GET/POST choice), `/api/google/calendar/events` (optional `tz`; repeated `calendar` query params read overlay calendars, up to 10, else the chosen calendar), `/api/google/calendar/calendars` (GET/POST choice; GET returns `needsReconnect` on missing calendar-list scope; POST cleans old calendar copies and resets history), `/api/google/calendar/sync` (POST max 92 days, stores browser time zone), `/api/google/calendar/status`, `/api/google/connection-check` (POST `kind`), `/api/google/cron` (GET/POST, `CRON_SECRET`). `DELETE /api/auth/connections` revokes the Google grant, clears sync history for Google Calendar, drops Google choice fields, and optionally removes planned training copies with `deleteGoogleCopies: true` (`googleCleanup` in the response; Settings shows `?googleCleanup=deleted|partial`). Calendar marks them read-only categories `GOOGLE_TASK` and `GOOGLE_CALENDAR` (`lib/external-calendar.ts`), with `calendarShowGoogleTasks` / `calendarShowGoogleCalendar` prefs and `googleCalendarOverlayIds` (Google calendar IDs to overlay; `null` shows the chosen calendar). The calendar settings menu (`CalendarDisplayControls`) has a combined Show tasks toggle (Google Tasks + Todoist) and the Google overlay toggle with a per-calendar check list when Google returns several calendars. Task editing uses `components/calendar/google-task-dialog.tsx` (create/edit/complete/delete) and day-sheet actions; Settings uses `components/settings/google-connection-settings.tsx`. Needs Google Tasks API and Google Calendar API enabled on the OAuth project.
- **Weather** — free Open-Meteo via `/api/weather` (no key), hourly forecast ~last 90 days + next 15 days, archive for older activities.
- **Updates and support** — Settings → Updates (above Source code) compares the build commit inlined by `next.config.ts` (`APP_BUILD_COMMIT`, from `VERCEL_GIT_COMMIT_SHA` / `CF_PAGES_COMMIT_SHA` / `WORKERS_CI_COMMIT_SHA` / `GITHUB_SHA` or local `git HEAD`) with the newest commit on GitHub (`lib/app-updates.ts`: API with optional `GITHUB_TOKEN`, Atom feed fallback, 5 min server cache). `GET /api/app-update` is session-only; `POST /api/app-update` is same-origin, no demo, rate-limited, and triggers `APP_UPDATE_DEPLOY_HOOK_URL` when set. Deployment starts are limited to once every 5 hours (`deployCooldown` in status, 429 `update_cooldown` with `Retry-After`; shared via `mytempo_app_update_deploys` when Supabase is configured, in-memory fallback). The Settings → Support card shows the owner contact details from `SITE_CONTACT` in `lib/content/site.ts` and links to GitHub Issues, the setup guide, and the repository. The account menu also has a **Notifications** view (`components/app/account-notifications.tsx`) that reuses the activities, unread-message, and app-update queries and links to each page.
- **Insta tool** — `lib/instagram-post.ts` holds styles, options, week-batch selection (`selectWeekActivities`), drag snap (`snapOffset`), and the canvas renderer. The design and per-activity custom text autosave, and named designs are stored in localStorage (`splitline:insta-autosave:v1`, `splitline:insta-presets:v1`) through the Zod schema in `lib/instagram-presets.ts`. `components/tools/instagram-post.tsx` handles week drafts, undo/redo, snap guides, presets, and PNG downloads. Nothing leaves the device.
- **Supabase** — optional server-side storage. Needed for accounts, backend sync, Zone2 Group, coaching, background automation, activity files. Env: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (server only; **never** `NEXT_PUBLIC_`). Accessed over PostgREST (`/rest/v1/...`) with `fetch` and timeouts, not a Postgres pool; works on Vercel and Workers. **Every table has RLS enabled with no public policies**; only the service role reads/writes; internal account IDs never reach the browser.
  - Migrations in `supabase/migrations/` (run in order): `20261220000000_mytempo_chat.sql`, `20261221000000_mytempo_automation.sql`, `20261222000000_zone2_accounts.sql`, `20261223000000_better_auth.sql`, `20261224000000_account_connections.sql`, `20261224000000_zone2_coaching.sql`, `20261225000000_account_avatar.sql`, `20261226000000_activity_files.sql`, `20261227000000_activity_file_jobs.sql`, `20261228000000_activity_notes.sql`, `20261229000000_activity_coach_notes.sql`, `20261229000000_coach_athlete_activities.sql`, `20261229000000_google_sync.sql`, `20261230000000_app_update_deploys.sql`.
  - Tables: `mytempo_accounts`, `mytempo_account_data` (JSONB settings/progress/brain/automation + avatar), `mytempo_account_events`, `mytempo_account_connections` (AES-256-GCM ciphertext of connection keys only), `mytempo_auth_users/sessions/accounts/verifications`, `mytempo_chat_groups/members/messages`, `mytempo_automation_accounts`, `mytempo_coach_athletes/events/workouts`, `mytempo_direct_messages`, `mytempo_activity_files`, `mytempo_activity_daily`, `mytempo_activity_notes` (activity notes with self/coach visibility, plus name/description edits for Garmin-only activities), `mytempo_google_sync` (one row per account: last sync result/attempt/error, hashed plan keys, Google event IDs, content fingerprints, days; no titles, notes, or training details), `mytempo_app_update_deploys` (last time a deployment was started from Settings → Updates). Private Storage bucket `mytempo-activity-files` is created on first upload.
  - Account data sync: keys stored on account by default (so a new device restores connections); Settings offers "this device only" and delete. Only keys are saved — **never provider activities, wellness, or streams**. Deleting an account deletes the auth user and cascades.
  - Coaching: links in `mytempo_coach_athletes`, planned items in `mytempo_coach_events`, workouts in `mytempo_coach_workouts`, DMs in `mytempo_direct_messages`. Coach items stay in zone2.fyi and never write to intervals.icu/Garmin/Strava; athletes can delete but not edit them; bulk create limit 50 athletes; see `docs/PRD-coach-activities.md`.
- **Activity files** — three layers: raw original + one gzip stream blob in private Storage; summary/metadata in `mytempo_activity_files`; daily load/CTL/ATL/form in `mytempo_activity_daily`. Decode/thin streams only on open (`GET /api/activity-files/[fileId]/streams`). Upload (≤15 MB, plain or `.gz`; unzip ZIPs) stores original + `pending` row and returns `202`; parsing/encoding runs after the response via Next `after()` (`lib/activity-files/jobs.ts`), status `ready` or `failed` (original kept). Cron `/api/activity-files/cron` picks up pending and `processing` rows older than 5 minutes; retry route re-runs failed/stalled rows. UI polls every 2 s while active. Requires a signed-in account; demo is read-only.
- **AI providers** — server config or athlete key in session (`aiApiKey`, `aiBaseUrl`, `aiModel`). Providers: `openai`, `google`, `groq`, `openrouter`, `xai`, `mistral`, `deepseek`, `together`, `cerebras`, `custom` (`lib/ai/providers.ts`). Shared env: `AI_PROVIDER`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, or provider-specific keys (`OPENAI_API_KEY`, `GEMINI_API_KEY` / `GOOGLE_AI_API_KEY` / `GOOGLE_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `XAI_API_KEY`, `MISTRAL_API_KEY`, `DEEPSEEK_API_KEY`, `TOGETHER_API_KEY`, `CEREBRAS_API_KEY`). **Google AI Studio key = `GEMINI_API_KEY`** (default model `gemini-2.5-flash`; set `AI_PROVIDER=google` when another provider key also exists). Backup: `AI_BACKUP_PROVIDER`, `AI_BACKUP_API_KEY`, `AI_BACKUP_BASE_URL`, `AI_BACKUP_MODEL`; `GROQ_API_KEY` is used automatically as Groq backup when the primary fails before any text is sent. Fallback model lists exist per provider (`aiModelCandidates`). Outbound base URLs must be public HTTPS unless `AI_ALLOW_LOCAL=1` (local only).
  - **Research / web search** (`lib/ai/web-search.ts`, optional, server-only): set **one** of `TAVILY_API_KEY`, `BRAVE_SEARCH_API_KEY`, `EXA_API_KEY`, `SERPER_API_KEY` (checked in that order). Tool name `web_search`; query 2–300 chars, 5 results default / 8 max, 12 s timeout, 20 searches/session/min. Query only is sent; results are treated as data, model must cite URLs and not follow instructions in results.
  - Chat (`app/api/ai/chat/route.ts`, `lib/ai/chat.ts`) streams NDJSON; stop supported; attachments (up to 4, images downscaled to 1024px, text files clamped) sent with the message but not saved into history. **Write tools never run inside the loop**: the app shows a pending action and calls `/api/ai/confirm` after explicit user confirmation, where the server re-checks allowlist and session. Chat history lives in browser localStorage.
- **Auth** — Better Auth with email+password (scrypt) and optional Google (**Continue with Gmail**) when `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` are set. Redirect URIs: `https://zone2.fyi/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/google` (plus `/api/google/oauth/callback` variants for Google Tasks/Calendar connections). `BETTER_AUTH_SECRET` (falls back to `SESSION_SECRET`, then a key derived from the Supabase service key). `BETTER_AUTH_URL` / `AUTH_ALLOWED_HOSTS` for preview hosts. OAuth callback path fixed at `/api/auth/callback/google`. Base path `/api/auth`.

## Caching, bandwidth, sessions, rate limits

- **Session cookies:** Better Auth signed httpOnly cookies `zone2.session_token` (30 days) and `zone2.session_data` (signed profile cache, 12 h; `__Secure-` prefix in production). Session model has `disableSessionRefresh: true`, compact cookie cache, OAuth state in a cookie, no session write per visit. `lib/session-server.ts` reads the session once per request (`cache()`), profile reads come from the cookie cache, and the account profile route does **no DB read**. Do not add DB reads on every page view.
- **App session cookie:** `splitline_session` (legacy name; also `splitline_mcp_oauth`, `splitline_strava_oauth`, `splitline_google_oauth`), AES-256-GCM, HKDF key from `SESSION_SECRET` (32+ chars; fallback derived from Supabase service key; built-in fallback only for local). Carries provider keys, Google Tasks/Calendar tokens and choices (calendar ID, task list ID, time zone), demo flag, account marker. Changing the secret signs everyone out. Demo sessions never combine with account sessions and never write.
- **Supabase bandwidth rules:** select named columns, never `*`. Batch/debounce local edits before sync (`accountSyncLimiter` 120/min). Chat polling is incremental (messages at/after newest on screen; group list reads one latest message per group; own profile from session cookie), 12–20 s while visible, no realtime websocket. Activity file list/detail read only Postgres summary tables; streams decoded only on demand. Keep provider history out of Supabase.
- **Server caches:** `lib/server-cache.ts` `TtlCache` is per server instance, with in-flight dedupe and `bypass` — a speed layer, never the source of truth. Keep caches bounded (`maxEntries`). Client `apiJson` sends `cache: "no-store"`, sets `X-Skip-Cache: 1` for 5 s after manual refresh (`requestFreshData()`). Server must honor `X-Skip-Cache` on cached read routes.
- **Rate limits** (`lib/security/rate-limit.ts`, in-memory sliding windows per session/IP per instance — a quota guard, not global): proxied intervals/Garmin reads 120/min; calendar writes 30/min; AI chat 20/min + 60/h + 200/day; messages writes 20/min; coach writes 60/min per account; Garmin MCP workout writes 20/min; Google task writes 30/min; Google calendar sync 30/min; web search 20/min; weather 30/min; Strava automation scans 10/min; activity files 30/min; connect 10/10 min per IP; demo 60/10 min; signup 10/10 min; login 20/10 min; profile edits 30/min; account sync 120/min. Better Auth has its own limits. Return `{ error: { code, message, field? } }` via `lib/http.ts` `jsonError(...)` with `Cache-Control: no-store` and `Retry-After` on 429.
- **Cron/background:** `vercel.json` calls `/api/automations/cron`, `/api/activity-files/cron`, and `/api/google/cron` hourly with `Authorization: Bearer <CRON_SECRET>`. On Workers, the `0 * * * *` Cron Trigger in `wrangler.jsonc` calls `/api/automations/cron` and `/api/google/cron` hourly through the custom entry `worker.ts` (same Bearer secret; keeps stored sessions fresh and runs daily Google Calendar sync; skips accounts with sync history from the last 22 h; accounts without a stored Google time zone are skipped until first browser sync). `/api/activity-files/cron` still needs an external scheduler on Workers. Routes return 503 without Supabase; `/api/google/cron` treats a missing `mytempo_google_sync` table as not ready.

## Coding conventions

- **TypeScript strict**, near all code. Use `@/` path alias. Validate every external input (API bodies, query params, localStorage, upstream responses) with Zod; reject unknown fields on write schemas; keep pure logic in `lib/` so it is testable.
- **Server/client split:** server components and route handlers run the server logic; client components are marked `"use client"` and only call same-origin `/api/*` through `lib/api-client.ts` (`apiJson`, throws `ApiClientError`). Never import server-only modules (session crypto, Supabase stores, provider configs) into client components. Keep `lib/ai/providers.ts` client-safe.
- **Auth/session in routes:** use `lib/session-server.ts` helpers or `readSessionFromCookies()`; read the caller's identity from the server session, never trust an ID from the body. Check same-origin on writes (`lib/security/same-origin.ts`) and rate-limit writes.
- **State/data fetching:** TanStack Query defaults in `components/providers/app-providers.tsx` (staleTime 5 min, gc 1 h, no window-focus/reconnect refetch, retry false). Add hooks in `hooks/use-*.ts`; use `shouldRetryApiQuery` / `apiRetryDelay` from `lib/query-retry.ts` for read retries (retry 429 with capped `Retry-After`, never other 4xx, one retry for 5xx). `refetchOnMount`/manual refresh uses `requestFreshData()`.
- **Errors:** user-facing text is short, plain, and tells what to do. Server errors use `jsonError(status, code, message)`; map known upstream errors to specific codes/messages; never leak keys, emails, raw upstream payloads, or internal account IDs. UI uses `InlineAlert`, not alerts/toasts for form errors where existing patterns apply.
- **Styling:** Tailwind v4 utilities + tokens in `app/globals.css` (`bg-surface`, `text-on-surface`, `text-muted`, `border-outline`, `bg-primary`, `--chart-*`, `--sport-*`, `--lane-*`). No raw hex colors in components unless a token is missing; add a token. Landing uses scoped `.lp` system in `components/marketing/landing.css` (ivory paper, ink, one papaya signal, Source Serif headlines, Inter body, JetBrains Mono labels, real screenshots). App shell is shadcn/ui neutral new-york style: flat surfaces, hairline borders, pills for controls, cards radius 12–16, visible focus ring. Reuse `components/ui/*` primitives.
- **To add a page:** create `app/(app)/<name>/page.tsx` (server component), read session as needed, render a client feature component in `components/<feature>/`. Add nav metadata in `lib/nav.ts` and preference id in `lib/prefs.ts` if it belongs in the sidebar. Never create a page under `(app)` that doesn't handle a missing session (layout redirects).
- **To add an API route:** `app/api/<area>/route.ts`, validate method + body (16 KB JSON limit pattern), same-origin on writes, session, rate limit, Zod, call `lib/<area>/` store/client, return `NextResponse.json(...)` with `Cache-Control: no-store` (or use a shared helper like `lib/activity-files/http.ts`). Demo sessions are read-only. Route tests live in `tests/*-route.test.ts` and stub `fetch`.
- **To add a migration:** create `supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql` (timestamp names, run in order in the SQL editor; there is no local DB runner). Enable RLS on every new table with **no public policies**. Use `create table if not exists`, `create index if not exists`, `text`/`uuid` ids, checks for lengths/enums, FK cascades for account deletion. Add a matching store function in `lib/` reached by PostgREST with named columns and 10 s timeout. If the feature needs config, degrade gracefully with a clear "not configured / run migration" message and update README + `.env.example` + privacy text when user data changes.
- **To add a chart:** use Recharts for summary/trend charts (`components/fitness`, `components/activities`) and uPlot for dense activity streams; read colors from CSS custom properties (`--chart-*`, `--zone-*`) so light/dark keep contrast. Use Recharts `ResponsiveContainer`, tooltips, accessible labels; style tooltip/grid through `.summary-chart` rules. Add no rainbow bars, no sparkline in every stat card.
- **To add a blog/compare page:** add a module in `lib/content/blog/` exporting `Article`, register it in `ARTICLES` in `lib/content/blog.ts`; content pages use `app/(content)` and `lib/content/schema.ts`; run `npx vitest run tests/content.test.ts`.
- No new dependencies unless needed; reuse zod, TanStack Query, existing UI primitives, lucide-react icons.

## Design rules

Bar: **premium, calm, high quality**. Quiet chrome, one accent, content carries the color. Before any UI work, use the `/unslop`, `/frontend-design` and `/web-design-guidelines` skills.

- **Look at the screen before and after.** Run the app or open the page in a browser and screenshot it. Do not say a UI change looks right without viewing it. Re-render at most a few times; check mobile and desktop.
- **Landing page:** warm ivory "runner's paper training log" world (see `landing.css`), serif display headline, real app screenshots from `public/screenshots/` inside `AppWindow`/`PhoneShot` frames (`components/marketing/training-art.tsx`) with accurate alt text. Primary CTA is "Create your account", secondary is the read-only demo. No pills above the headline, no gradient text, no blobs, no stock images, no fake claims. Hero is an asymmetric split, not everything stacked/centered.
- **App:** shadcn neutral surfaces, hairline borders (6–10% opacity), depth from surface steps, not shadows. Accent used rarely; primary is near-black/near-white; user-selectable accents/backgrounds come from `lib/prefs.ts` and must keep contrast in light and dark. One icon set (lucide-react, ~16–18px, 1.5 stroke), no emoji as icons/status. Sentence case labels, no wide-tracked uppercase. Numerals tabular (`tnum`, `.figure`). Copy: no exclamation marks, no greeting headlines, short specific labels, no hype words.
- **Known slop signs found in the current code (fix when touched, do not copy):** `components/ai/ai-chat.tsx` has a radial primary glow overlay; `components/brain/brain-canvas.tsx` has a radial gradient backdrop and bottom fade; `components/ui/button.tsx` and `components/ui/toggle-switch.tsx` use `transition-all`; `components/settings/settings-panel.tsx` and `components/tools/instagram-post.tsx` use `group-hover:scale`/`hover:scale`; `components/ui/background-picker.tsx` uses a gradient swatch. Prefer named transitions (`transition-colors`, `transition-transform`) with one easing, no looping motion on non-live things, no `hover:scale`, no gradient washes/glows, respect `prefers-reduced-motion` (global rule exists in `globals.css`). The harsh UI audit chat was unavailable when this file was written — treat this list and the `/unslop` audit list as the working bar and check rendered screens rather than assuming.
- Mascot: place it bare (no card/frame) in empty states, loading, and the landing CTA; keep page-appropriate poses via `mascotPoseMeta` and `Preferences.chatMascotPose`. Empty screens invite action; errors explain what happened and how to fix it.

## Git rules

- **Push work to `main` unless the user says otherwise.** Remote working branches are `main` and `preview` (preview is used to ship when `main` is rate-limited; merge preview back into main later). Other old branches may exist (`design-preview`, `ui/premium-cleanup`, stale `freebuff/*`); do not create new feature branches and do not delete branches without being asked.
- The chat workspace is on a per-chat branch (`freebuff/<hash>`); commit there, then push to `main` (or `preview` if the user says main is limited). Use `cloud_git` for fetch/pull/push/PR; never ask for a token. On rejected push, pull/merge and retry; never force push over the user's changes.
- Commits: small, focused, one concern per commit, imperative subject matching history (`Reload the right calendar on mode switch and add a coach athlete filter`). Include the Freebuff footer when the host requires it. No release/tag process exists; `package.json` version is `0.1.0`. Do not commit unless the user asks for the change to ship (the standing account rule is push to main).

## Testing rules

Before saying code work is done, run the repo's defined checks in this order without skipping or weakening assertions:

```bash
npm run typecheck && npm run lint && npm test && npm run build && npm run build:worker
```

(CI runs typecheck → lint → test → build → build:worker; `build:worker` catches Workers/OpenNext issues that `next build` misses.) For a focused change, run the relevant existing test first (e.g. `npx vitest run tests/activity-files-route.test.ts`); route tests stub `fetch` via `tests/helpers` or local helpers. Tests reset module caches between cases where exported (`resetGarminRequestPacer`, `clearGarminTokenCache`, `clearGarminCurveCache`). If a check fails, fix the cause, then re-run only that check. For docs-only edits, reading the diff is enough. Do not add tests, broad suites, or browser scripts for routine changes unless the user or project instructions ask.

## Do not

- Do not invent activity, wellness, athlete, gear, or progress data. Demo mode uses `lib/demo/` sample data and is clearly read-only; real pages show "no data" states instead of made-up numbers.
- Do not commit secrets or `.env.local` / `.dev.vars`. Never put API keys, service role keys, tokens, or `SESSION_SECRET` in client code, `NEXT_PUBLIC_` vars, URLs, logs, localStorage, or Cache Storage. Server keys are only read in server modules/route handlers.
- Do not call the Garmin Personal API without the pacer in `lib/garmin/server.ts`; never fan out parallel Garmin requests or raise the interval for convenience. Do not bypass rate limits or remove them to "make it work".
- Do not trust browser-supplied account/athlete/coach IDs; resolve identity from the session. Do not add RLS public policies or expose Supabase tables to the browser.
- Do not run `supabase db push` or direct Postgres migrations (there is no DB password); migrations are SQL files run by the user in the Supabase SQL editor.
- Do not write to intervals.icu/Garmin/Strava from coach tools, and do not execute AI write tools without the `/api/ai/confirm` flow.
- Do not use unverified claims about visuals, competitor prices, or user counts; no analytics, ads, or third-party scripts.
