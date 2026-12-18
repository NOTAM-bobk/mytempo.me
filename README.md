# Splitline — Training Dashboard

A mobile-first training dashboard for [intervals.icu](https://intervals.icu). Splitline reads Garmin data through intervals.icu and gives runners, riders, and other endurance athletes a faster place to see their calendar, activities, fitness, wellness, and training tools.

This repository is at **Milestone 0: Foundation**. It is ready to deploy on both Vercel and Cloudflare Workers.

## What works in M0

- A public landing page with a preview training week and a connect form for your intervals.icu API key and athlete ID.
- Credentials are checked against intervals.icu before a session is created. Bad keys, wrong athlete IDs, network errors, rate limits, and setup errors each get a specific message.
- A 30-day encrypted session cookie (AES-256-GCM, `httpOnly`, `Secure` in production, `SameSite=Lax`).
- A signed-in app shell with a bottom tab bar on phones and a side navigation on desktop.
- A calendar landing screen with a loading skeleton, your athlete name, error/retry handling, and sign out.
- Working settings: units (metric, imperial, or follow the intervals.icu profile), theme (system, light, dark), first day of week, and default calendar view. Preferences stay in `localStorage`.
- A short privacy page and legal disclaimer.

Later milestones add the calendar, activity history and analysis, fitness and wellness charts, planning, tools, and PWA support. See [`docs/PRD-training-dashboard.pdf`](docs/PRD-training-dashboard.pdf).

## Stack

- Next.js 16 (App Router) with React 19 and TypeScript 5.9
- Tailwind CSS v4
- TanStack Query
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

## How M0 handles security

- **Encrypted cookie only.** The API key and athlete ID live inside an AES-256-GCM token. The key is derived from `SESSION_SECRET` with HKDF-SHA-256. A fresh 12-byte IV is used for every token.
- **No credentials in the browser bundle.** The browser only calls Splitline's own `/api/...` routes. The key is never put in a URL, `localStorage`, logs, or a `NEXT_PUBLIC_` variable.
- **Strict proxy allowlist.** In M0 the only proxied call is `GET /api/intervals/athlete/0`, which maps to the connected athlete's profile. Other paths, methods, and extra segments return 404.
- **Response cleaning.** The official intervals.icu athlete schema includes `icu_api_key` and email. `lib/intervals/sanitize.ts` builds a fresh object from an allowlist, so those fields never reach the browser.
- **No redirects with credentials.** Upstream requests use `redirect: "manual"` and treat any redirect as an error.
- **Same-origin checks.** Every state-changing route checks `Origin` against the request host (or `Sec-Fetch-Site: same-origin` when `Origin` is absent).
- **Rate limits.** Connection attempts are limited per IP (using Cloudflare or Vercel client-IP headers first, so spoofed `X-Forwarded-For` values do not reset the quota), and proxied requests are limited per session. These limits are in memory per server instance, so they are a quota guard rather than a global guarantee. Profile loads retry HTTP 429 responses with capped exponential backoff that honors `Retry-After`.
- **Headers and CSP.** Pages get a per-request nonce-based Content Security Policy from `proxy.ts`. Responses also carry `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and HSTS in production.
- **No logs of credentials or health data.**

## API notes from the official intervals.icu docs

Checked against the official OpenAPI document at `https://intervals.icu/api/v1/docs` (OpenAPI 3.0.1):

- Authentication is HTTP Basic with username `API_KEY` and the API key as password. OAuth uses a Bearer token.
- `GET /athlete/{id}` returns the athlete with `sportSettings`. Athlete ID `0` can stand in for the key owner.
- **Security finding:** the athlete schema has an `icu_api_key` field. The proxy removes it and other private fields before returning data.
- Strava-sourced activities come back as empty stub objects instead of errors. Later calendar and activity screens will mark these as "Limited data".
- OAuth endpoints are not in the OpenAPI document. OAuth comes before any public launch, per the PRD.

## Project structure

```text
app/
  (app)/                 Signed-in shell and pages
    calendar/            Profile banner, loading skeleton, error states
    activities/          Staged page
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
  app/                   Shell, calendar overview, empty states, sign-out
  connect/               Connect form with validation and errors
  marketing/             Landing page and example week board
  providers/             TanStack Query and preferences providers
  settings/              Settings panel
  ui/                    Brand, button, segmented control, skeleton, alert
hooks/                   Athlete query and effective unit system
lib/
  intervals/             Types, server client, sanitizer, error mapping, proxy policy
  security/              CSP, same-origin check, rate limiter
  session.ts             AES-GCM cookie encryption and validation
  units.ts               UI-layer metric/imperial formatting
  prefs.ts               Preferences schema, defaults, theme script
  validation.ts          Shared connect form schemas
tests/                   Unit tests for security, units, session, and API logic
proxy.ts                 Per-request CSP nonce
next.config.ts           Security headers
open-next.config.ts      Cloudflare OpenNext config
wrangler.jsonc           Cloudflare Worker config (name: splitline)
docs/                    Product requirements PDF
```

## Design

Splitline's look comes from track timings and race lanes: deep petrol and chalk surfaces, papaya for action, aqua for data, and citron for highlights. Anybody (display) and Onest (body) are bundled through Fontsource, so no external font requests are made. Glass surfaces are limited to navigation; charts and data sit on solid surfaces. Motion respects `prefers-reduced-motion`.

## Legal

Splitline is an independent app. It is not affiliated with or endorsed by intervals.icu or Garmin. Garmin data is read only through intervals.icu after you link Garmin Connect there.

## Next milestone

**M1 — Calendar and activity list:** month, week, and agenda calendar with completed activities, weekly summaries, sport filters, day sheet, and a searchable activity list. Deployment is paused after M0 until the M0 deploy is confirmed, per the PRD.
