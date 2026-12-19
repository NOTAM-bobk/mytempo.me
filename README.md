# mytempo.me

A mobile-first training dashboard for endurance athletes. mytempo.me reads your training from [intervals.icu](https://intervals.icu) and, when you connect it, Garmin Connect. It gives you one place to see your calendar, activities, fitness, wellness, and training zones, plan workouts, and ask an AI assistant about your training.

There is no mytempo.me database. Your keys stay on the server in an encrypted session cookie, and training data is requested fresh from the providers you connect.

## What works

- **Calendar and activities.** Week, month, and agenda views with planned workouts, completed activities, notes, and races in start order. Weekly totals, planned vs completed progress, sport filtering, search, and drag or menu rescheduling.
- **Activity detail.** Stats, charts, route map, intervals, zones, and splits for each activity. You can upload a FIT, TCX, GPX, or ZIP file or add a manual session; both are saved to intervals.icu.
- **Fitness and wellness.** Fitness, fatigue, and form (PMC), ramp rate, volume, zone distribution, race predictions, wellness trends, and adaptive tips.
- **Unified planning.** Build a structured workout once, then choose where it goes:
  - **intervals.icu calendar** saves a planned workout event on a date you pick.
  - **Garmin Connect** creates the workout through your Garmin MCP server, with a date if you want one.
- **AI v2 assistant.** Ask about your training or ask for a workout. Answers stream live with tool progress and a Stop button. The assistant can read your recent activities, plans, wellness, and Garmin MCP tools. Any action that creates or schedules a workout is held and shown as a card. Nothing is sent to Garmin Connect until you press **Confirm**.
- **Garmin Connect wellness and activity sync** through your Garmin Personal API key, plus **Garmin MCP** for optional AI and workout write access. Strava, COROS, WHOOP, and Apple Health are shown as coming soon.
- **Offline and PWA support.** The app is installable and has a service worker for the offline page and static assets. You can turn on **Offline snapshot** in Settings to save a read-only copy of your latest calendar and fitness summary on your device. It is off by default, is cleared when you turn the setting off or sign out, and is shown only on a failed offline navigation as plain HTML with no scripts.
- **Settings.** Units, theme, accent color, week start, default calendar view, calendar toggles, offline snapshot, intervals.icu, Garmin, Garmin MCP, and your own AI provider key.

## Stack

- Next.js 16 (App Router) and React 19
- TypeScript, Tailwind CSS v4, and a small set of UI primitives
- TanStack Query for client data
- Zod for request and AI argument validation
- Vitest for unit tests
- OpenNext for Cloudflare Workers; `next build` for Vercel

Requires Node.js 22.19 or newer.

## Local development

```bash
cp .env.example .env.local   # optionally set SESSION_SECRET
npm ci
npm run dev
```

Open `http://localhost:3000`.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run typecheck` | TypeScript check with no emit |
| `npm run lint` | ESLint with Next.js and TypeScript rules |
| `npm test` | Run Vitest unit tests |
| `npm run build` | Production Next.js build (Vercel uses this) |
| `npm run build:worker` | Build the Cloudflare Worker output into `.open-next/` |
| `npm run preview:worker` | Build and preview locally in the Workers runtime |
| `npm run deploy:worker` | Build and deploy to Cloudflare (needs Wrangler auth) |

### Environment variables

| Variable | Use |
| --- | --- |
| `SESSION_SECRET` | Encrypts the session cookie. Use 32+ random characters in production. If it is unset, the app falls back to a built-in key so it still starts with no hosting secrets; set your own value for any real deployment. Changing it signs everyone out. |
| `AI_PROVIDER`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | Optional server AI key. When set, every athlete gets the AI assistant by default until they add their own key in Settings. `AI_PROVIDER` can be `openai`, `google`, `groq`, `openrouter`, `xai`, `mistral`, `deepseek`, `together`, `cerebras`, or `custom`. |
| `GEMINI_API_KEY` | Google AI Studio (Gemini) server key. Get it from [Google AI Studio](https://aistudio.google.com/apikey). When it is the only AI key set, the app uses Gemini with the default model `gemini-2.5-flash`. Set `AI_PROVIDER=google` if you also set another provider key. The aliases `GOOGLE_AI_API_KEY` and `GOOGLE_API_KEY` also work. |
| `OPENAI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `XAI_API_KEY`, `MISTRAL_API_KEY`, `DEEPSEEK_API_KEY`, `TOGETHER_API_KEY`, `CEREBRAS_API_KEY` | Provider-specific server keys. If `AI_PROVIDER` is not set, the first provider with a key is used. |
| `INTERVALS_API_BASE_URL` | Local testing only. Points the server at a mock intervals.icu API. Leave unset in production. |
| `GARMIN_MCP_ALLOW_LOCAL`, `AI_ALLOW_LOCAL` | Local testing only. Allow localhost provider or MCP URLs. Leave unset in production. |
| `ALLOWED_DEV_ORIGINS` | Local testing only. Extra comma-separated hostnames accepted by the dev origin check. |

Never put real API keys in a mock server or in `NEXT_PUBLIC_` variables.

## Deploy

### Vercel

1. Import the repository in Vercel.
2. Keep the default Next.js preset. Build command: `npm run build`. Install command: `npm ci`.
3. Add `SESSION_SECRET` in **Project Settings** → **Environment Variables** for Production, Preview, and Development. Add server AI variables if you want a shared AI key, for example `GEMINI_API_KEY` for Google AI Studio.
4. Deploy.

### Cloudflare Workers

The Worker name in `wrangler.jsonc` is `mytempo`.

1. Install dependencies with `npm ci`.
2. Create a KV-free OpenNext Worker in the Cloudflare dashboard, or connect the repository through Workers Builds.
3. If you connect through Workers Builds, use:
   - **Worker name:** `mytempo`
   - **Production branch:** `main`
   - **Build command:** leave empty. On Workers Builds, `bun install` runs `scripts/workers-ci-build.mjs`, which runs `opennextjs-cloudflare build` only when `WORKERS_CI=1`. `npx wrangler deploy` hands off to OpenNext's deploy step, which uploads that build. If you set the Build command to `npx opennextjs-cloudflare build` instead, add the build variable `SKIP_WORKERS_CI_BUILD=1` so it does not build twice.
   - **Deploy command:** `npx wrangler deploy`
4. Add a runtime secret named `SESSION_SECRET` in the Worker under **Settings** → **Variables and Secrets**. Add any server AI variables you want, for example `GEMINI_API_KEY` for Google AI Studio. Redeploy if Cloudflare asks for it.
5. For local Worker testing, copy `.dev.vars.example` to `.dev.vars`.

`SESSION_SECRET` is read at request time, so it does not need to be present in the build step. Add it to preview settings as well.

#### Custom domain

1. Add the domain to Cloudflare and point the registrar at the Cloudflare nameservers.
2. Open the `mytempo` Worker, then **Settings** → **Domains & Routes** → **Add** → **Custom domain**.
3. Set **SSL/TLS** to **Full (strict)** and turn on **Always Use HTTPS**.
4. Keep the DNS record proxied. A DNS-only `CNAME` to `workers.dev` will not get a certificate for a custom hostname.
5. Check that `/manifest.webmanifest`, `/sw.js`, and `/offline.html` return 200, and that the app can be installed.

## Security and privacy

- **Encrypted session cookies only.** Credentials live in an AES-256-GCM token in an httpOnly, SameSite=Lax cookie that is Secure in production and expires after 30 days or on sign out. Cookie names keep their legacy `splitline_session` and `splitline_mcp_oauth` values so existing sessions keep working. The key is derived with HKDF-SHA-256 from `SESSION_SECRET`, or from a built-in fallback when it is unset.
- **Keys never reach the browser.** Browser code calls only mytempo.me's same-origin `/api/...` routes. Keys are never put in URLs, `localStorage`, logs, Cache Storage, or `NEXT_PUBLIC_` variables.
- **Strict proxy allowlist.** Intervals routes allow only fixed read paths and validated date ranges, plus event writes and activity uploads with strict schemas. Write bodies must be JSON, at most 16 KB, and reject unknown fields. Everything else returns 404.
- **Response cleaning.** The server builds fresh allowlisted objects for every intervals response. API keys, email addresses, notes, external IDs, raw workout documents, and unrelated wellness fields are removed before data reaches the browser.
- **Security headers.** Production uses a nonce-based Content Security Policy with `strict-dynamic`, plus HSTS, frame denial, a referrer policy, and a permissions policy. The service worker renders offline snapshots as static HTML with no scripts and a strict CSP.
- **Rate limits.** Auth, AI chat, AI confirmation, Garmin MCP tools, activity upload, and plan writes have server-side rate limits.
- **AI confirmation.** AI write tools never run inside the chat loop. The server returns a pending action, and the client calls `/api/ai/confirm` only after you confirm. The confirmation route re-checks the tool allowlist and session before executing.
- **Offline snapshot is opt-in.** It holds a short read-only summary of calendar and fitness data in a separate Cache Storage bucket (`mytempo-offline-data-v1`) on your device, never API keys or session cookies. Turning the setting off or signing out clears it.
- **No database, no tracking.** No analytics, ads, or third-party scripts.

See `/privacy`, `/cookies`, `/security`, and `/terms` in the app for the user-facing details. OpenStreetMap receives map tile requests with your IP address. AI messages go to the provider you configure. Garmin MCP requests go to the server you add.

## Continuous integration

`.github/workflows/ci.yml` runs on pushes and pull requests using the lockfile:

1. `npm ci`
2. `npm run typecheck`
3. `npm run lint`
4. `npm test`
5. `npm run build`

## Project layout

```text
app/                     Next.js routes and API handlers
  (app)/                 Signed-in pages: calendar, activities, fitness, wellness, zones, planning, ai, settings
  api/                   Same-origin proxies, auth, Garmin, AI chat and confirmation
  privacy, cookies, security, terms
components/              UI by area (calendar, activities, fitness, planning, ai, settings, marketing, legal)
hooks/                   Client data hooks (planning, calendar, fitness, intervals)
lib/                     Pure helpers, validation, session crypto, providers, AI, Garmin MCP, offline snapshot
public/                  Service worker, offline page, icons, manifest assets, map marker
scripts/                 Workers Builds postinstall helper
tests/                   Vitest unit tests
```

## Limits and roadmap

- Garmin Connect automatic sync, Strava, COROS, WHOOP, and Apple Health automation are not connected yet. Garmin Connect wellness and activity data work today through your Garmin Personal API key. Activity upload works today through intervals.icu.
- The offline snapshot is a read-only summary, not a full offline calendar. Cached data can be out of date.
- AI answers can be wrong or incomplete and are not medical or coaching advice.
