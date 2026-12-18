# Splitline — Training Dashboard

A mobile-first training dashboard for [intervals.icu](https://intervals.icu). Splitline reads Garmin data through intervals.icu and gives runners, riders, and other endurance athletes a faster place to see their calendar, activities, fitness, wellness, and training tools.

This repository is at **Milestone 2: Activity detail** (M0 foundation, M1 calendar and activity list, M2 activity detail). It is ready to deploy on both Vercel and Cloudflare Workers.

## What works

**Foundation (M0)**

- A public landing page with a preview training week and a connect form for your intervals.icu API key and athlete ID.
- Credentials are checked against intervals.icu before a session is created. Bad keys, wrong athlete IDs, network errors, rate limits, and setup errors each get a specific message.
- A 30-day encrypted session cookie (AES-256-GCM, `httpOnly`, `Secure` in production, `SameSite=Lax`).
- A signed-in app shell with a bottom tab bar on phones and a side navigation on desktop.
- Working settings: units (metric, imperial, or follow the intervals.icu profile), theme (system, light, dark), first day of week, and default calendar view. Preferences stay in `localStorage`.
- A short privacy page and legal disclaimer.

**Calendar and activity list (M1)**

- **Calendar views:** week (default), month, and agenda, with previous/next navigation, a Today button, a date picker, and swipe left/right to change weeks on touch screens. Adjacent periods are prefetched, and cached data is only shown for days it actually covers.
- **Completed and planned items:** completed activities and read-only planned workouts/notes/races from intervals.icu appear together in local start order. Completed activities are solid chips; planned items are dashed and marked as planned.
- **Weekly summaries:** time, distance, elevation, and training load, plus planned vs completed totals and progress bars when the week has workout targets. Month view adds a weekly totals table that opens a week; agenda adds compact week summaries.
- **Sport filters:** multi-select toggles (run, ride, swim, strength, walk & hike, other) that filter completed activities and typed planned events. Untyped notes stay visible.
- **Day sheet:** tapping a day or item opens a bottom sheet on phones (centered dialog on larger screens) with lazy-loaded wellness values, completed activity cards, planned event details and targets, and quick actions: open intervals.icu or jump to that day in the activity list.
- **Activity list:** search by name or type, multi-select sport filters, date presets (30 days, 3 months by default, 6 months, 1 year, all time, or a custom range), sort by newest, oldest, distance, duration, or load, and client-side paging with a Load more button (25 rows per page). Deep links such as `/activities?from=2026-12-16&to=2026-12-16` open the custom range.
- **Strava-limited activities:** restricted Strava stubs stay visible but never break counts, sorting, summaries, or cards. They show a Limited data badge and hide missing metrics.
- Light and dark themes, phone-first layouts, keyboard-accessible controls, focus handling, and reduced-motion support.

**Activity detail (M2)**

- **Opening an activity:** tap any row in the activity list, or use View details in a day sheet. The page lives at `/activities/[id]`. Prev/next links jump to the activities just before and after it (within 60 days).
- **Header:** sport tile, activity name, sport, local date and time, weather temperature when intervals.icu has it, a Share link button (copies the page URL), and an Open in intervals.icu link.
- **Stat grid:** grouped cards for overview (distance, time, pace/speed, elevation, altitude, calories), heart rate, power, cadence and running dynamics, environment (temperature, wind, cloud cover), and load. Stats with no value are hidden, and empty groups are left out.
- **Synced stream charts (uPlot):** power, heart rate, pace (runs, walks, swims) or speed (rides), cadence, elevation, and temperature. Charts share one crosshair, tooltip, zoom and time/distance axis toggle. Drag across a chart to zoom, use pinch or Ctrl/⌘ + scroll, and double-click or press Reset to return. Streams are downsampled to about 1,500 points on the server.
- **Route map (Leaflet + OpenStreetMap):** route polyline with start and finish markers. The crosshair moves a marker along the route as you hover a chart, and selecting an interval highlights that part of the route. Map tiles are loaded from OpenStreetMap with attribution; no other third-party requests are made.
- **Intervals and laps table:** time, distance, pace or power, and heart rate per interval. Selecting a row highlights the interval on every chart and on the map; select it again or press Clear selection to remove the highlight.
- **Zone distribution bars:** power, heart rate, and pace zones with time and percent of recorded zone time, plus zone range labels from the intervals.icu thresholds.
- **Splits:** per kilometre or mile (follows the unit setting) computed from the full-resolution streams, with pace, average heart rate, elevation change, and the fastest full split highlighted. A partial last split is marked.
- **Missing data:** an activity without streams, intervals, zones, or GPS shows only the sections it has. A Strava-limited stub shows a short notice with an Open in intervals.icu button instead of empty charts.

Later milestones add fitness and wellness charts, planning, tools, and PWA support. See [`docs/PRD-training-dashboard.pdf`](docs/PRD-training-dashboard.pdf).

## Stack

- Next.js 16 (App Router) with React 19 and TypeScript 5.9
- Tailwind CSS v4
- TanStack Query
- uPlot (stream charts) and Leaflet (route map with OpenStreetMap tiles)
- zod, date-fns, lucide-react
- Vitest
- OpenNext Cloudflare adapter + Wrangler for Cloudflare Workers

No database. No analytics or third-party trackers.

## Deploy from the dashboard (no CLI needed)

You need one secret in both hosts:

- `SESSION_SECRET`: a random value of at least 32 characters. Create one in a password manager and keep it private.

### Vercel

1. Open [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
2. Find the `training-dashboard` repository and select **Import**. If it is missing, grant Vercel access to the repository in GitHub.
3. Keep the detected settings: Framework Preset **Next.js**, Root Directory `./`, Build Command `npm run build`, Install Command `npm install`.
4. Open **Environment Variables** and add `SESSION_SECRET` with your secret value for **Production**, **Preview**, and **Development**.
5. Select **Deploy**. Every later push to `main` deploys automatically.

No `vercel.json` is needed. Leave optional environment variables unset in production.

### Cloudflare Workers

The app deploys to Cloudflare Workers through the OpenNext adapter. The Worker name in `wrangler.jsonc` is `splitline`; the Worker in the Cloudflare dashboard must use the same name.

1. Open [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) in the Cloudflare dashboard.
2. Select **Create application** and choose the Git import option. Authorize the **Cloudflare Workers & Pages** GitHub app for the `training-dashboard` repository, then select the repository.
3. Set these build settings:
   - **Worker name:** `splitline` (if you must use another name, change `"name"` in `wrangler.jsonc` to match first).
   - **Production branch:** `main`
   - **Root directory:** leave empty or `/`
   - **Build command:** `npx @opennextjs/cloudflare build`
   - **Deploy command:** `npx @opennextjs/cloudflare deploy`
   - **Preview command:** leave the default, or use `npx @opennextjs/cloudflare preview`.
4. Save and deploy.
5. Add the runtime secret: open the `splitline` Worker, then **Settings** → **Variables and Secrets** → **Add**. Choose **Secret**, set the name to `SESSION_SECRET`, paste your value, and save. Redeploy if Cloudflare asks you to so the running Worker gets the new secret.

Notes:

- `SESSION_SECRET` is read at request time. You do not need it in the build step for this app.
- For preview deployments, add `SESSION_SECRET` in the Worker's **Preview settings** as well.
- Custom domain: **Settings** → **Domains & Routes** → **Add** → **Custom domain**. Use SSL/TLS mode **Full (strict)**. DNS-only is fine until you need Cloudflare's proxy features.
- Cloudflare's current docs recommend `vinext` for new Cloudflare-only Next.js apps. This project uses OpenNext so one standard Next.js build can deploy to both Vercel and Cloudflare without changing the app.

### Optional local check of the Cloudflare build

For local Worker-runtime testing only:

```bash
cp .dev.vars.example .dev.vars
cp .env.example .env.local   # fill in SESSION_SECRET
npm run preview:worker
```

`.dev.vars` tells the local Worker preview to load `.env.local`. Both files are ignored by Git.

## Local development

Requires Node.js 22.19 or newer.

```bash
npm install
cp .env.example .env.local   # set SESSION_SECRET (32+ random characters)
npm run dev                  # http://localhost:3000
```

Other commands:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run typecheck` | TypeScript check with no emit |
| `npm run lint` | ESLint with Next.js core web vitals and TypeScript rules |
| `npm test` | Run Vitest unit tests |
| `npm run build` | Production Next.js build (Vercel uses this) |
| `npm run build:worker` | Build the Cloudflare Worker output into `.open-next/` |
| `npm run preview:worker` | Build and preview locally in the Workers runtime |
| `npm run deploy:worker` | Build and deploy to Cloudflare (needs Wrangler auth) |

### Local mock API (optional)

The server-only variable `INTERVALS_API_BASE_URL` can point to a local mock of the intervals.icu API for tests. Leave it unset in production; the app then always calls `https://intervals.icu/api/v1`. Never send a real API key to a mock server.

`ALLOWED_DEV_ORIGINS` is a comma-separated list of extra hostnames that Next.js and the development-only same-origin check accept. Set it only when a local preview proxy rewrites the `Host` header. Leave it unset in production.

## How Splitline handles security

- **Encrypted cookie only.** The API key and athlete ID live inside an AES-256-GCM token. The key is derived from `SESSION_SECRET` with HKDF-SHA-256. A fresh 12-byte IV is used for every token.
- **No credentials in the browser bundle.** The browser only calls Splitline's own `/api/...` routes. The key is never put in a URL, `localStorage`, logs, or a `NEXT_PUBLIC_` variable.
- **Strict proxy allowlist.** Only these read-only calls are proxied, always for the athlete inside the encrypted session cookie:
  - `GET /api/intervals/athlete/0` with no query string — athlete profile.
  - `GET /api/intervals/athlete/0/activities?oldest=YYYY-MM-DD&newest=YYYY-MM-DD` and `GET /api/intervals/athlete/0/events?oldest=YYYY-MM-DD&newest=YYYY-MM-DD` — exactly those two query parameters, valid dates from `2000-01-01` to `2100-12-31`, `oldest <= newest`, and a range of at most 14,640 days (366 × 40).
  - `GET /api/intervals/athlete/0/wellness/YYYY-MM-DD` with no query string — one day of wellness.
  - `GET /api/intervals/activity/{id}` and `GET /api/intervals/activity/{id}/intervals` with no query string — one activity detail and its intervals. IDs are 1–80 letters, digits, underscores, or hyphens.
  - `GET /api/intervals/activity/{id}/streams?types=a,b` — exactly one `types` parameter with up to 10 unique names from this list: `time`, `distance`, `latlng`, `altitude`, `velocity_smooth`, `watts`, `heartrate`, `cadence`, `temp`, `grade_smooth`.
  - Every other path, method, segment, and query parameter returns 404.
- **Response cleaning.** `lib/intervals/sanitize.ts` builds fresh objects from allowlists for the athlete, activities, activity detail, intervals, streams, events, and wellness. Upstream fields such as `icu_api_key`, email addresses, `_note`, device names, external IDs, hidden events, raw workout documents, and unrelated wellness fields never reach the browser. Strava stubs are normalized to a safe limited activity. Activity streams are capped at 200,000 source samples, cut to about 1,500 shared points for charts, and splits are computed on the server from the full-resolution streams. The browser only ever requests the ten allowlisted stream types.
- **No redirects with credentials.** Upstream requests use `redirect: "manual"` and treat any redirect as an error.
- **Same-origin checks.** Every state-changing route checks `Origin` against the request host (or `Sec-Fetch-Site: same-origin` when `Origin` is absent). In development only, origins listed in `ALLOWED_DEV_ORIGINS` are also accepted so local preview proxies that rewrite `Host` still work. Production ignores that list.
- **Rate limits.** Connection attempts are limited per IP (using Cloudflare or Vercel client-IP headers first, so spoofed `X-Forwarded-For` values do not reset the quota), and proxied requests are limited per session. These limits are in memory per server instance, so they are a quota guard rather than a global guarantee. Profile loads retry HTTP 429 responses with capped exponential backoff that honors `Retry-After`.
- **Headers and CSP.** Pages get a per-request nonce-based Content Security Policy from `proxy.ts`. Responses also carry `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and HSTS in production.
- **No logs of credentials or health data.**

## API notes from the official intervals.icu docs

Checked against the official OpenAPI document at `https://intervals.icu/api/v1/docs` (OpenAPI 3.0.1):

- Authentication is HTTP Basic with username `API_KEY` and the API key as password. OAuth uses a Bearer token.
- `GET /athlete/{id}` returns the athlete with `sportSettings`. Athlete ID `0` can stand in for the key owner.
- **Security finding:** the athlete schema has an `icu_api_key` field. The proxy removes it and other private fields before returning data.
- `GET /athlete/{id}/activities?oldest=&newest=` lists activities for a date range in descending date order. Splitline requests the visible window (plus a one-week buffer for the calendar) and does search, sport filtering, sorting, and paging in the browser so totals stay accurate across the loaded range.
- **Planned events** come from `GET /athlete/{id}/events` with `oldest` and `newest`. The OpenAPI document names the path `/athlete/{id}/events{format}` (for example `.csv`); M1 calls the plain `/events` path and only reads events. Entries flagged `hide_from_athlete` are dropped. Creating, editing, deleting, and drag-rescheduling events belong to M4.
- **Wellness path difference from the PRD:** the PRD expected `GET /athlete/{id}/wellness?oldest=&newest=`. The official OpenAPI document instead exposes a single-day record at `GET /athlete/{id}/wellness/{date}` and a range list at `GET /athlete/{id}/wellness{ext}`. M1 uses the single-day path and fetches it lazily when a day sheet opens. A missing record (404) is treated as an empty wellness day.
- Strava-sourced activities come back as stub objects instead of errors, for example `{ id, icu_athlete_id, start_date_local, source: "STRAVA", _note: "STRAVA activities are not available via the API" }`. Splitline detects these, outputs a limited entry named "Limited activity" with null metrics, and never forwards `_note` or `icu_athlete_id`.
- **Activity detail and streams (M2):** `GET /activity/{id}` returns one activity; hidden Strava entries come back as `{ id, icu_athlete_id, start_date_local, source, _note }` stubs and stay limited. `GET /activity/{id}/intervals` returns `icu_intervals`. Streams use the extension path `GET /activity/{id}/streams.json?types=...` and return an array of `{ type, data, data2 }`. `latlng` is accepted as `[lat, lng]` pairs in `data` or as latitudes in `data` plus longitudes in `data2`. Zone times arrive as `icu_hr_zone_times` (seconds per zone), `icu_zone_times` (`{ id, secs }`), and `pace_zone_times` (seconds per zone); thresholds come from `icu_hr_zones` (bpm), `icu_power_zones` (percent of FTP, ascending, 999 open top), `pace_zones` (percent of threshold speed, ascending, 999 open top), and `threshold_pace` (m/s). Splits are not on the detail schema, so Splitline computes them from the full-resolution streams.
- OAuth endpoints are not in the OpenAPI document. OAuth comes before any public launch, per the PRD.

## Project structure

```text
app/
  (app)/                 Signed-in shell and pages
    calendar/            Month, week, and agenda calendar with day sheet
    activities/          Searchable, filterable, sortable activity list
    activities/[id]/     Activity detail page
    fitness/             Staged page
    wellness/            Staged page
    tools/               Staged page
    settings/            Account, preferences, unit preview, sign out
  api/
    auth/connect/        Validate credentials and set encrypted cookie
    auth/disconnect/     Clear the session cookie
    intervals/[...path]/ Allowlisted proxy to intervals.icu
  privacy/               Short privacy note
  layout.tsx             Fonts, metadata, theme script, providers
  globals.css            Design tokens, light/dark theme, motion
components/
  activities/            Activity list view and rows
  activity/              Activity detail view, stat grid, charts, map, intervals, zones, splits
  app/                   Shell, page heading, data error, sign-out
  calendar/              Calendar view, week/month/agenda views, day sheet, summaries
  connect/               Connect form with validation and errors
  marketing/             Landing page and example week board
  providers/             TanStack Query and preferences providers
  settings/              Settings panel
  ui/                    Brand, button, segmented control, sport filter, tiles, skeleton
hooks/                   Athlete, calendar, wellness, activities, activity detail, today key, units
lib/
  activities.ts          Date presets, filtering, sorting, secondary metrics
  activity-analysis.ts   Activity stat groups, zone distributions, wind and compass labels
  calendar.ts            View windows, grouping, sport filtering, week summaries
  calendar-format.ts     Local date and time labels for calendar UI
  date-keys.ts           Pure YYYY-MM-DD date arithmetic
  sports.ts              Sport grouping and labels
  query-retry.ts         Shared query retry rules
  intervals/             Types, server client, sanitizers, splits, error mapping, proxy policy
  security/              CSP, same-origin check, rate limiter
  session.ts             AES-GCM cookie encryption and validation
  units.ts               UI-layer metric/imperial formatting
  prefs.ts               Preferences schema, defaults, theme script
  validation.ts          Shared connect form schemas
tests/                   Unit tests for calendar, activities, sanitizers, security, units, session, API logic
proxy.ts                 Per-request CSP nonce
next.config.ts           Security headers
open-next.config.ts      Cloudflare OpenNext config
wrangler.jsonc           Cloudflare Worker config (name: splitline)
docs/                    Product requirements PDF
```

## Design

Splitline's look comes from track timings and race lanes: deep petrol and chalk surfaces, papaya for action, aqua for data, and citron for highlights. Anybody (display) and Onest (body) are bundled through Fontsource, so no external font requests are made. Glass surfaces are limited to navigation; charts and data sit on solid surfaces. Motion respects `prefers-reduced-motion`. Charts use dedicated light/dark series tokens so lines stay readable on both themes. The only third-party request in the app is the OpenStreetMap tile request on the activity map, allowed by the CSP `img-src` rule.

## Legal

Splitline is an independent app. It is not affiliated with or endorsed by intervals.icu or Garmin. Garmin data is read only through intervals.icu after you link Garmin Connect there.

## Next milestone

**M3 — Fitness and wellness charts:** the next milestone in the PRD after activity detail. Live Vercel and Cloudflare deployments need to be run from the dashboard steps above with your own `SESSION_SECRET`.
