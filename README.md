# Splitline — Training Dashboard

A mobile-first training dashboard for [intervals.icu](https://intervals.icu). Splitline reads Garmin data through intervals.icu and gives runners, riders, and other endurance athletes a faster place to see their calendar, activities, fitness, wellness, and training tools.

This repository is at **Milestone 5: Tools and polish** (M0 foundation, M1 calendar and activity list, M2 activity detail, M3 fitness and wellness, M4 planning, and M5 tools, PWA, accessibility, and performance). It is ready to deploy on both Vercel and Cloudflare Workers.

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
- **Completed and planned items:** completed activities and planned workouts, notes, and races from intervals.icu appear together in local start order. Completed activities are solid chips; planned items are dashed and show a compliance badge (Done, Partial, Missed, or Planned).
- **Weekly summaries:** time, distance, elevation, and training load, plus planned vs completed totals and progress bars when the week has workout targets. Month view adds a weekly totals table that opens a week; agenda adds compact week summaries.
- **Sport filters:** multi-select toggles (run, ride, swim, strength, walk & hike, other) that filter completed activities and typed planned events. Untyped notes stay visible.
- **Day sheet:** tapping a day or item opens a bottom sheet on phones (centered dialog on larger screens) with lazy-loaded wellness values, completed activity cards, planned event details, compliance details, and quick actions: edit an event, add an event, open intervals.icu, or jump to that day in the activity list.
- **Activity list:** search by name or type, multi-select sport filters, date presets (30 days, 3 months by default, 6 months, 1 year, all time, or a custom range), sort by newest, oldest, distance, duration, or load, and client-side paging with a Load more button (25 rows per page). Deep links such as `/activities?from=2026-12-16&to=2026-12-16` open the custom range.
- **Strava-limited activities:** restricted Strava stubs stay visible but never break counts, sorting, summaries, or cards. They show a Limited data badge and hide missing metrics.
- Light and dark themes, phone-first layouts, keyboard-accessible controls, focus handling, and reduced-motion support.

**Activity detail (M2)**

- **Header and stat grid:** activity name, sport, badges, local date and time, device, and description. The grouped stat grid shows overview, heart rate, power, cadence/form, environment, and load/effect values, and hides any stat that is missing instead of showing blank cards.
- **Synced charts:** stacked uPlot panels for every recorded metric: power, heart rate, pace (runs, walks, swims) or speed (rides), cadence, elevation, and temperature. Hovering, tapping, or using the arrow keys moves one shared cursor across all panels and the map, with a shared value readout. Wheel, drag-select, and two-finger pinch zoom stay in sync across every panel; the Time/Distance toggle switches the x axis, and Reset zoom restores the full range.
- **Route map:** Leaflet map with OpenStreetMap tiles and attribution, start and finish markers, the route polyline, and a cursor dot that follows the charts. Selecting an interval highlights that segment and fits the map to it.
- **Intervals table:** lap/interval rows with number, name and type, duration, distance, and average pace or power and heart rate. Selecting a row highlights the range on the charts and map; selecting it again or using Clear highlight removes it.
- **Time in zones:** heart rate, power, and pace zone bars with time and percentage per zone, using the activity's own zone settings; a missing or mismatched zone set is hidden.
- **Splits:** per-kilometre or per-mile splits calculated from the distance stream with pace, average heart rate, and elevation change. The fastest split is marked (complete splits first), and a trailing partial split is labelled as partial.
- **Navigation and sharing:** previous/next activity links, a copy-link button, an Open in intervals.icu link, and clean empty states for activities without streams and limited Strava entries.

**Fitness and wellness (M3)**

- **Fitness dashboard:** a performance management chart with fitness (CTL), fatigue (ATL), and form (TSB = CTL − ATL) over 6 weeks, 3 months, 6 months, 1 year, or all time, with a today marker. Form is drawn as bars around zero and switches to a line for very long ranges.
- **Form cards:** current fitness, fatigue, form, and ramp rate, each with a plain-language explanation and a short state label such as Fresh, Neutral, Working, Overloaded, Building, Steady, or Easing. Missing values show a dash instead of a blank card.
- **Training volume:** weekly or monthly bars for time, distance, or load, stacked by sport group with a legend, total, and hover tooltip. Very long weekly ranges switch to monthly totals automatically.
- **Time in zones:** heart rate, power, and pace zone time and percentage for the selected range, summed across activities by zone number. Range labels come from the most recent activity with bounds for that zone; a range with no zone data shows a clear empty state.
- **Wellness trends:** read-only daily values and 7-day rolling averages for HRV, resting heart rate, sleep, weight, and readiness when present. Cards show the latest reading and 7-day average; metrics without data are hidden. Weight follows the selected unit system.
- **States and access:** independent loading, error, retry, and empty states for each section, accessible chart summaries, keyboard-accessible charts, and light and dark themes.

**Planning (M4)**

- **Create, edit, and delete events:** add a workout, race (A, B, or C), or note from the Calendar page or from any day sheet. The event editor validates each field in the browser and again on the server. Workouts and races support a sport, optional duration, distance, load, and description; notes support dates and text. Multi-day races and notes use an inclusive end date in the form and send the exclusive upstream end date.
- **Drag-to-reschedule:** drag a planned event onto another day in week and wide month view, or onto another listed day in agenda view. Touch screens use press-and-hold then drag. Only the start and end dates are sent, so the event time and all other fields stay unchanged. The move appears immediately and rolls back with an error notice if the save fails. Keyboard and touch users can also reschedule by editing the date field, which also reaches empty days in agenda view.
- **Compliance states:** planned workouts, races, and TARGET events show Done (80% or more), Partial (50% to 79%), Missed (under 50% or no matching activity after the day ends), or Planned (not yet due). Weekly planned totals include every week a multi-day event covers. Splitline uses intervals.icu's paired activity compliance first, then falls back to matching same-day, same-sport activities against planned load, time, or distance. Each unpaired activity counts for at most one event; activities paired to another event are never reused. Day sheets show the percentage and basis.
- **Locked and read-only items:** events with `athlete_cannot_edit` from intervals.icu open in the day sheet without edit or drag controls. Unsupported event categories (such as `GOAL` and `TARGET`) stay visible but read-only.
- **Safe writes:** all edits go through Splitline's same-origin proxy with an encrypted session, rate limits, strict schemas, and a 16 KB body limit. Responses are sanitized with the same allowlist as reads.

**Tools and polish (M5)**

- **Zones viewer:** read-only training zones from your intervals.icu sport settings, grouped by sport. Each card shows FTP, LTHR, max heart rate, and threshold pace when present, then heart-rate, power, and pace zone rows with bpm, watts, or pace ranges. Power zones use FTP percentages; pace zones use threshold speed and show swim zones per 100 m or 100 yd. Open-ended top zones and missing thresholds are handled cleanly.
- **Curve explorer:** power curves from rides and pace curves from runs for 42 days, 90 days, 6 months, 1 year, or all time. Turn on **Compare previous period** to overlay the equal-length period directly before the selected range (not available for all time). Power curves use a log time axis; pace curves use distance with a reversed pace axis so faster efforts sit higher. A key-efforts table shows standard durations or distances with the change versus the comparison period.
- **Race predictor:** Riegel race-time estimates for 5K, 10K, half marathon, and marathon from a recent best effort in your pace curve (42 days, 90 days, 6 months, or 1 year). Pick any standard-distance base effort (1 km, 1 mile, 5K, 10K, 15 km, 10 mile, or half marathon); the default prefers 5K, then 10K, then half marathon. The target that matches the base effort is marked **Recent best** instead of predicted.
- **Installable PWA:** a web app manifest, 192 px and 512 px icons, a maskable icon, and an Apple touch icon. In production only, a service worker caches the offline page, icons, manifest, and `/_next/static/` assets. Navigations are network-first and fall back to a branded offline page; API responses, HTML, and RSC payloads are never cached. The app stays online-first and does not store workouts on the device, so an offline launch shows the offline page rather than cached training data.
- **Accessibility and performance:** a missing faint-text color token was added and contrast-checked for both themes; charts include screen-reader summaries and keyboard-accessible controls; chart animations are off; the service worker and offline page use no inline scripts or styles so the nonce-based CSP stays strict. M5 adds no runtime dependencies, and the tools views load through the existing route-split page.

**M5 notes and limits**

- The PWA is intentionally online-first. It caches the offline page and static assets only; it does not cache the app shell, HTML, RSC payloads, or API responses. An offline launch shows the offline page.
- Curve comparison uses the equal-length period directly before the selected preset (42 days, 90 days, 6 months, or 1 year). Custom two-date-period selection is not part of M5.
- A live mobile Lighthouse run and live Cloudflare DNS/proxy/SSL verification still need to be done against the deployed production URL, as listed in the deployment steps below.

Projected fitness from planned workouts (P1) is not built yet. See [`docs/PRD-training-dashboard.pdf`](docs/PRD-training-dashboard.pdf). M5 scope is complete; M6 has not been started.

## Stack

- Next.js 16 (App Router) with React 19 and TypeScript 5.9
- Tailwind CSS v4
- TanStack Query
- dnd-kit core 6.3 for calendar drag-to-reschedule
- uPlot 1.6 and Leaflet 1.9 with OpenStreetMap tiles for activity charts and maps
- Recharts 3.11 for fitness, volume, and wellness summary charts
- zod, date-fns, lucide-react
- Vitest
- OpenNext Cloudflare adapter + Wrangler for Cloudflare Workers

No database. No analytics or third-party trackers. When an activity route map is shown, the browser loads map tile images directly from `tile.openstreetmap.org`.

## Deploy from the dashboard (no CLI needed)

You can set one optional secret in both hosts:

- `SESSION_SECRET`: a random value of at least 32 characters. Create one in a password manager and keep it private. If it is unset, the app uses a built-in key so it still runs with no hosting secrets.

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
   - **Build command:** leave empty. On Workers Builds, `bun install` runs `scripts/workers-ci-build.mjs`, which runs `opennextjs-cloudflare build` (only when `WORKERS_CI=1`). `npx wrangler deploy` hands off to `opennextjs-cloudflare deploy`, which only uploads that build. If you set the Build command to `npx opennextjs-cloudflare build` instead, add the build variable `SKIP_WORKERS_CI_BUILD=1` so it does not build twice.
   - **Deploy command:** `npx wrangler deploy`
   - **Preview command:** leave the default, or use `npx opennextjs-cloudflare preview`.
4. Save and deploy.
5. Add the runtime secret: open the `splitline` Worker, then **Settings** → **Variables and Secrets** → **Add**. Choose **Secret**, set the name to `SESSION_SECRET`, paste your value, and save. Redeploy if Cloudflare asks you to so the running Worker gets the new secret.

Notes:

- `SESSION_SECRET` is read at request time. You do not need it in the build step for this app.
- For preview deployments, add `SESSION_SECRET` in the Worker's **Preview settings** as well.
- Cloudflare's current docs recommend `vinext` for new Cloudflare-only Next.js apps. This project uses OpenNext so one standard Next.js build can deploy to both Vercel and Cloudflare without changing the app.

#### Custom domain, DNS, and proxy

1. Add your domain to Cloudflare and point your registrar at the Cloudflare nameservers. Wait until the zone is **Active**.
2. Open the `splitline` Worker, then **Settings** → **Domains & Routes** → **Add** → **Custom domain**. Enter a hostname such as `splitline.example.com`. Cloudflare creates the proxied DNS record and the edge certificate for you.
3. In **SSL/TLS** → **Overview**, set the encryption mode to **Full (strict)**. Turn on **Always Use HTTPS** and **Automatic HTTPS Rewrites** under **SSL/TLS** → **Edge Certificates**.
4. Keep the DNS record **Proxied** (orange cloud) so Cloudflare serves the certificate and proxy features. Custom domains require the hostname's zone to be active on Cloudflare. If your DNS is managed outside Cloudflare, move the zone to Cloudflare or use the Worker's `https://splitline.<your-subdomain>.workers.dev` URL directly; a DNS-only `CNAME` to `workers.dev` for a custom hostname will not get a valid certificate for that hostname.
5. Optional: add a redirect rule from `www` to the apex or custom hostname, and keep `workers.dev` disabled under **Settings** → **Domains & Routes** if you want the custom domain to be the only entry point.
6. Verification checklist: confirm the custom domain is **Active** with a valid edge certificate; **SSL/TLS** is **Full (strict)**; `https://<your-domain>/manifest.webmanifest`, `/sw.js`, and `/offline.html` return 200; the app installs from the browser menu; and going offline shows the branded offline page.

For Vercel, add the same hostname under **Project** → **Settings** → **Domains** and follow the DNS record Vercel shows.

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
cp .env.example .env.local   # optionally set SESSION_SECRET (32+ random characters)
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

- **Encrypted cookie only.** The API key and athlete ID live inside an AES-256-GCM token. The key is derived from `SESSION_SECRET` when set (or a built-in fallback key when unset) with HKDF-SHA-256. A fresh 12-byte IV is used for every token.
- **No credentials in the browser bundle.** The browser only calls Splitline's own `/api/...` routes. The key is never put in a URL, `localStorage`, logs, or a `NEXT_PUBLIC_` variable.
- **Strict proxy allowlist.** Only these calls are proxied, always for the athlete inside the encrypted session cookie:
  - `GET /api/intervals/athlete/0` with no query string — athlete profile.
  - `GET /api/intervals/athlete/0/activities?oldest=YYYY-MM-DD&newest=YYYY-MM-DD` and `GET /api/intervals/athlete/0/events?oldest=YYYY-MM-DD&newest=YYYY-MM-DD` — exactly those two query parameters, valid dates from `2000-01-01` to `2100-12-31`, `oldest <= newest`, and a range of at most 14,640 days (366 × 40).
  - `GET /api/intervals/athlete/0/wellness/YYYY-MM-DD` with no query string — one day of wellness.
  - `GET /api/intervals/athlete/0/wellness?oldest=YYYY-MM-DD&newest=YYYY-MM-DD` — wellness records for a validated date range, with the same date rules as activities and events. The upstream `fields` list is fixed server-side so comments, menstrual phase, blood glucose, and other unrelated sensitive fields are never requested.
  - `GET /api/intervals/athlete/0/activity-zones?oldest=YYYY-MM-DD&newest=YYYY-MM-DD` — per-activity zone summaries for the fitness zone distribution. The upstream `fields` list is fixed server-side; clients cannot ask for other fields.
  - `GET /api/intervals/athlete/0/sport-settings` with no query string — sport settings and training zones for the zones viewer.
  - `GET /api/intervals/athlete/0/curves/power?curves=...` and `GET /api/intervals/athlete/0/curves/pace?curves=...` — one or two curve specs, each `all` or `r.YYYY-MM-DD.YYYY-MM-DD` with valid dates from `2000-01-01` to `2100-12-31`, `oldest <= newest`, and at most 14,640 days. Specs must be unique and no other query parameters are allowed. The upstream `type` is fixed to `Ride` for power and `Run` for pace.
  - `GET /api/intervals/athlete/0/activities-around/{id}` with no query string — neighbouring activities for previous/next links. The upstream `activity_id` and `limit=30` are fixed server-side.
  - `GET /api/intervals/activity/{id}`, `GET /api/intervals/activity/{id}/intervals`, and `GET /api/intervals/activity/{id}/streams` with no query string. The activity id must match `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`. Streams always request one fixed server-side type list (`time, watts, heartrate, velocity_smooth, cadence, distance, altitude, fixed_altitude, temp, latlng`); clients cannot ask for other streams or widen the request.
  - `POST /api/intervals/athlete/0/events` with no query string and a JSON body — create an event. The upstream `upsertOnUid=false` flag is fixed server-side so a client cannot upsert by uid.
  - `PUT /api/intervals/athlete/0/events/{id}` with no query string and a JSON body — update an event (full edit) or move it (date-only reschedule). The event id must be a positive safe integer; the upstream path uses the session athlete and that numeric id.
  - `DELETE /api/intervals/athlete/0/events/{id}` with no query string — delete one event.
  - Every other path, segment, and query parameter returns 404. Read routes only accept GET; event write routes only accept POST (collection), PUT (one event), or DELETE (one event). Write bodies must be `application/json`, at most 16 KB, and match a strict schema; unknown fields are rejected.
- **Response cleaning.** `lib/intervals/sanitize.ts` builds fresh objects from allowlists for the athlete, activities, events, wellness, wellness ranges, activity detail, intervals, streams, activity zone summaries, sport settings, and athlete curves. Activity detail fields are allowlisted; `icu_api_key`, email addresses, `_note`, external IDs, source IDs, hidden events, raw workout documents, raw weather objects, and unrelated wellness fields never reach the browser. Activity summaries include only `pairedEventId` and `compliance` from intervals.icu pairing data. Event summaries include a boolean `canEdit` derived from `athlete_cannot_edit`. Create and update responses pass through the same event allowlist. The device name is included only in a non-limited activity detail header. Strava stubs are normalized to a safe limited activity, and detail endpoints for a limited entry are not called. Wellness ranges are sorted by date, duplicate days keep the last record, and empty records are dropped. Zone summaries contain only id, date, type, and allowlisted zone sets; entries without zone data are dropped. Sport settings contain only sport types, thresholds, and zone bounds/names; groups without zones are dropped and raw extras such as athlete ids, custom fields, and API keys are removed. Curves contain only the curve id, window metadata, and aligned points with an optional activity id; the upstream activities map, filters, models, ranks, and extras are dropped, non-positive points are removed, points are sorted, and each curve is capped at 1,000 points and 12 curves.
- **Stream cleaning.** Streams are aligned on a monotonic time axis, leading or non-monotonic samples are dropped, heart-rate dropout zeros become gaps, `fixed_altitude` is preferred when present, and the series are evenly downsampled to at most 1,500 points for charting. Only allowlisted stream types leave the server.
- **No redirects with credentials.** Upstream requests use `redirect: "manual"` and treat any redirect as an error.
- **Same-origin checks.** Every state-changing route checks `Origin` against the request host (or `Sec-Fetch-Site: same-origin` when `Origin` is absent). In development only, origins listed in `ALLOWED_DEV_ORIGINS` are also accepted so local preview proxies that rewrite `Host` still work. Production ignores that list.
- **Rate limits.** Connection attempts are limited per IP (using Cloudflare or Vercel client-IP headers first, so spoofed `X-Forwarded-For` values do not reset the quota), proxied requests are limited to 120 per session per minute, and event writes are limited to 30 per session per minute. These limits are in memory per server instance, so they are a quota guard rather than a global guarantee. Profile loads retry HTTP 429 responses with capped exponential backoff that honors `Retry-After`.
- **Headers and CSP.** Pages get a per-request nonce-based Content Security Policy from `proxy.ts`. `img-src` allows OpenStreetMap tile images from `https://tile.openstreetmap.org`; scripts and styles remain nonce-based. Responses also carry `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and HSTS in production.
- **Service worker and offline page.** The service worker is registered only in production. It precaches the offline page, offline stylesheet, manifest, and icons, and caches only `/_next/static/`, icons, manifest, and offline assets at runtime. Navigations are network-first with an offline fallback; `/api/` requests, HTML, and RSC payloads are never cached. `/sw.js` is served with `Cache-Control: no-cache, no-store, must-revalidate` and `Service-Worker-Allowed: /`. The offline page uses an external stylesheet and no inline script or style, so the nonce-based CSP stays strict.
- **No logs of credentials or health data.**

## API notes from the official intervals.icu docs

Checked against the official OpenAPI document at `https://intervals.icu/api/v1/docs` (OpenAPI 3.0.1):

- Authentication is HTTP Basic with username `API_KEY` and the API key as password. OAuth uses a Bearer token.
- `GET /athlete/{id}` returns the athlete with `sportSettings`. Athlete ID `0` can stand in for the key owner.
- **Security finding:** the athlete schema has an `icu_api_key` field. The proxy removes it and other private fields before returning data.
- `GET /athlete/{id}/activities?oldest=&newest=` lists activities for a date range in descending date order. Splitline requests the visible window (plus a one-week buffer for the calendar) and does search, sport filtering, sorting, and paging in the browser so totals stay accurate across the loaded range.
- **Planned events** come from `GET /athlete/{id}/events` with `oldest` and `newest`. The OpenAPI document names the path `/athlete/{id}/events{format}` (for example `.csv`); Splitline calls the plain `/events` path. Entries flagged `hide_from_athlete` are dropped. M4 adds `POST /athlete/{id}/events` (the OpenAPI document marks `upsertOnUid` as required, so Splitline always sends `upsertOnUid=false`), `PUT /athlete/{id}/events/{eventId}` for partial or full updates, and `DELETE /athlete/{id}/events/{eventId}`. Event ids are numeric in intervals.icu and are validated as positive integers before use. Create payloads write workout fields `moving_time`, `distance`, and `icu_training_load`, and omit empty optional fields. Full update payloads always send every editable field: cleared text uses an empty string, cleared targets use 0, and the TARGET fields `time_target`, `distance_target`, and `load_target` are mirrored so old target values cannot linger. Reads accept either set with workout fields first and treat 0 as no target. The official schema has `RACE_A`, `RACE_B`, `RACE_C`, `TARGET`, `NOTE`, and other categories, with no `GOAL` category; Splitline keeps unknown categories such as `GOAL` readable but read-only.
- **Event end dates are exclusive:** intervals.icu `end_date_local` is not part of the covered days. A single-day event ends at 00:00 the next day, and a race from December 18 through 20 has `end_date_local` of December 21 at 00:00. Splitline subtracts one day for display and grouping, adds one day when saving an inclusive end date, and shifts the exclusive end date when an event moves.
- **Compliance:** activities expose `paired_event_id` and `compliance`. A paired activity's non-negative `compliance` value is used directly (rounded); a negative value means the athlete chose to ignore compliance, so the event is treated as done with no percentage. Otherwise Splitline matches unpaired same-day, same-sport activities (each used once) and compares planned load, then time, then distance. Done is 80% or more, partial is 50% to under 80%, missed is under 50% or no match after the event's last day; future events with no match are planned. These thresholds follow common intervals.icu color bands (80% and 50%) and are implemented in `lib/planning.ts`.
- **Wellness path difference from the PRD:** the PRD expected `GET /athlete/{id}/wellness?oldest=&newest=`. The official OpenAPI document exposes a single-day record at `GET /athlete/{id}/wellness/{date}` and a range list at `GET /athlete/{id}/wellness{ext}`. M1 uses the single-day path and fetches it lazily when a day sheet opens; a missing record (404) is treated as an empty wellness day. M3 uses the plain `/wellness` path with `oldest` and `newest` for the range list, and treats a 404 as an empty range.
- **Fitness and wellness values:** fitness (CTL), fatigue (ATL), and ramp rate come from wellness records. Form (TSB) is calculated as CTL − ATL because intervals.icu does not return it directly. If `rampRate` is missing, the app falls back to the change in CTL over the last week. Wellness trends use daily values and a 7-day rolling average; the range request includes six extra days before the selected start so the first rolling average is complete.
- **Zone distribution:** the `activity-zones` proxy calls `GET /athlete/{id}/activities` with a fixed `fields` list (zone bounds, zone times, FTP, threshold pace, and gap settings). The browser sums zone time by zone number across the selected range; range labels come from the most recent activity with bounds for that zone. Swim pace zones stay in their own group and are shown per 100 m or 100 yd; other pace zones use per km or per mile. Strava stubs and activities without zone data are skipped.
- **Activity detail and streams:** `GET /activity/{id}` supplies the header, summary stats, weather, and zone arrays. The streams endpoint is exposed as `GET /activity/{id}/streams{ext}`; M2 requests `streams.json` with the fixed `types` list above. Intervals come from `GET /activity/{id}/intervals`.
- **Activities around:** the OpenAPI document exposes `GET /athlete/{id}/activities-around` with `activity_id` and `limit` query parameters. M2 calls that route and fixes both parameters on the server.
- **Sport settings and zones viewer:** `GET /athlete/{id}/sport-settings` returns an array of sport settings. `hr_zones` are bpm upper bounds and are inclusive, so Splitline derives each lower bound as the previous upper bound plus one. `power_zones` are percentages of FTP and `pace_zones` are percentages of threshold speed; `999` marks the open top zone. `threshold_pace` is in m/s; the zones viewer formats pace with the athlete's app unit preference. Groups without any zones are dropped.
- **Curves:** `GET /athlete/{id}/power-curves.json?type=Ride&curves=...` and `GET /athlete/{id}/pace-curves.json?type=Run&curves=...` return `{ list, activities }`. Each list entry has `id`, `label`, dates, `days`, `moving_time`, `training_load`, and aligned arrays: `secs` and `values` (watts) for power, or `distance` (metres) and `values` (seconds) for pace. A period with no activities is absent from `list`. Curve specs are `all` or `r.YYYY-MM-DD.YYYY-MM-DD`; Splitline expands each preset to an explicit range and requests the equal-length previous period as a second spec for comparison. Pace curves use elapsed time and are not grade-adjusted.
- **Race predictor:** estimates use the Riegel formula `T2 = T1 × (D2 / D1)^1.06`. Standard-distance anchors (1 km, 1 mile, 5K, 10K, 15 km, 10 mile, half marathon) use the nearest pace-curve grid point within 1.5% of the target distance, and the actual distance is kept in the calculation. Targets are 5K, 10K, half marathon, and marathon; the target that matches the anchor distance is labelled Recent best.
- **Zones:** heart-rate zones come from `icu_hr_zones` and `icu_hr_zone_times`. Power zones use `icu_zone_times` (`Z1` onward; `SS` is ignored) and `icu_power_zones` percentages applied to `icu_ftp`. Pace zones use `pace_zones` percentages applied to `threshold_pace`, with `pace_zone_times`, preferring `gap_zone_times` when `use_gap_zone_times` is true. A zone set whose bounds and times do not line up is dropped instead of padded. Splits are calculated in the browser from the distance, time, heart-rate, and altitude streams.
- Strava-sourced activities come back as stub objects instead of errors, for example `{ id, icu_athlete_id, start_date_local, source: "STRAVA", _note: "STRAVA activities are not available via the API" }`. Splitline detects these, outputs a limited entry named "Limited activity" with null metrics, and never forwards `_note` or `icu_athlete_id`. Limited entries open to a private-activity panel on the detail page and skip stream, interval, and zone requests.
- OAuth endpoints are not in the OpenAPI document. OAuth comes before any public launch, per the PRD.

## Project structure

```text
app/
  (app)/                 Signed-in shell and pages
    calendar/            Month, week, and agenda calendar with day sheet
    activities/          Searchable, filterable, sortable activity list
    activities/[id]/     Activity detail: stats, charts, map, intervals, zones, splits
    fitness/             Fitness dashboard: form cards, performance management, volume, zones
    wellness/            Wellness trends: daily values and 7-day rolling averages
    tools/               Zones viewer, curve explorer, and race predictor
    settings/            Account, preferences, unit preview, sign out
  api/
    auth/connect/        Validate credentials and set encrypted cookie
    auth/disconnect/     Clear the session cookie
    intervals/[...path]/ Allowlisted proxy to intervals.icu
  privacy/               Short privacy note
  layout.tsx             Fonts, metadata, icons, theme script, providers
  manifest.ts            Web app manifest for installable PWA
  globals.css            Design tokens, light/dark theme, motion
components/
  activities/            Activity list, rows, detail view, charts, map, intervals, zones, splits
  fitness/               Fitness and wellness views, summary charts, tooltips, empty states
  tools/                 Tools switcher, zones viewer, curve explorer, curve chart, race predictor
  app/                   Shell, page heading, data error, sign-out, service worker registration
  calendar/              Calendar views, day sheet, event editor, compliance badge, drag helpers
  connect/               Connect form with validation and errors
  marketing/             Landing page and example week board
  providers/             TanStack Query and preferences providers
  settings/              Settings panel
  ui/                    Brand, button, segmented control, sport filter, tiles, skeleton
hooks/                   Athlete, calendar, planning mutations, wellness, activities, fitness data, tools data, today key, units
lib/
  activities.ts          Date presets, filtering, sorting, secondary metrics
  activity-analysis.ts   Stream helpers, distance axis, interval mapping, splits, route points
  activity-detail.ts     Detail stats, interval names, zone labels, adjacent activities
  activity-id.ts         Activity id validation
  calendar.ts            View windows, event day coverage, grouping, filtering, summaries
  calendar-format.ts     Local date and time labels for calendar and chart UI
  planning.ts            Event schemas and payloads, form mapping, reschedule, compliance
  fitness.ts             Fitness ranges, PMC series, form labels, volume buckets, zone aggregation
  wellness.ts            Wellness metrics, 7-day rolling trends, unit conversion
  tools.ts               Curve periods, chart data, benchmarks, zone rows, Riegel race predictor
  date-keys.ts           Pure YYYY-MM-DD date arithmetic
  sports.ts              Sport grouping and labels
  query-retry.ts         Shared query retry rules
  intervals/             Types, server client, sanitizers, error mapping, proxy policy
  security/              CSP, same-origin check, rate limiter
  session.ts             AES-GCM cookie encryption and validation
  units.ts               UI-layer metric/imperial formatting
  prefs.ts               Preferences schema, defaults, theme script
  validation.ts          Shared connect form schemas
tests/                   Unit tests for calendar, activities, fitness, wellness, sanitizers, security, units, session, API logic
public/
  sw.js                  Production service worker (offline page and static asset cache)
  offline.html           Offline fallback page
  offline.css            Offline page styles (external for strict CSP)
  icons/                 PWA and Apple touch icons
proxy.ts                 Per-request CSP nonce
next.config.ts           Security headers and service worker cache headers
open-next.config.ts      Cloudflare OpenNext config
wrangler.jsonc           Cloudflare Worker config (name: splitline)
docs/                    Product requirements PDF
```

## Design

Splitline's look comes from track timings and race lanes: deep petrol and chalk surfaces, papaya for action, aqua for data, and citron for highlights. Anybody (display) and Onest (body) are bundled through Fontsource, so no external font requests are made. Glass surfaces are limited to navigation; charts and data sit on solid surfaces. Motion respects `prefers-reduced-motion`. Activity charts use uPlot; fitness, volume, wellness, and curve charts use Recharts. Both use dedicated light/dark series tokens so lines and bars stay readable on both themes. The only third-party request in the app is the OpenStreetMap tile request on the activity map, allowed by the CSP `img-src` rule.

## Legal

Splitline is an independent app. It is not affiliated with or endorsed by intervals.icu or Garmin. Garmin data is read only through intervals.icu after you link Garmin Connect there.

## Next milestone

**M5 — Tools and polish:** scope complete. M6 has not been started. Live Vercel and Cloudflare deployments of M5 still need to be run from the dashboard steps above, including the Cloudflare custom domain, DNS, SSL/proxy, and PWA checks; set `SESSION_SECRET` if you want your own cookie key. A live mobile Lighthouse run against the deployed production URL is also still needed.
