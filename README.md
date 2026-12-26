<div align="center">
  <img src="./public/icons/brand-mark.png" alt="zone2.fyi — a golden hare mascot" width="120" />
  <h1>zone2.fyi</h1>
  <p><strong>Your training, your tempo.</strong><br />A calm, private home for the week behind every finish line.</p>
  <p>
    <a href="https://zone2.fyi">Open zone2.fyi</a> ·
    <a href="#get-started">Get started</a> ·
    <a href="#privacy-by-design">Privacy by design</a>
  </p>
</div>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-black?logo=next.js" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-149eca?logo=react" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Node.js-22.19%2B-339933?logo=nodedotjs&logoColor=white" alt="Node.js 22.19 or newer" />
  <img src="https://img.shields.io/badge/Account_sync-Supabase-0aa98f" alt="Account sync with Supabase" />
</p>

> **The short version:** zone2.fyi brings your [intervals.icu](https://intervals.icu) training and optional Garmin Connect recovery data into one mobile-friendly dashboard. Create a zone2 account with email and password or Gmail (Google sign-in) to get a public ID and save Progress, Athlete Brain, Automation, settings, profile icon, and added calendar events. Wearable keys stay in an encrypted session cookie for each browser, not in your synced account data; background automation keeps an encrypted session copy with your rules.

> **Meet the mascot:** the golden hare from the app icon sits at the heart of zone2.fyi. It changes pose for each page and state—running on Activities and Fitness, sleeping on Recovery, mapping the route on Planning and Automation, cheering on Progress, waving on Messages and Settings, stretching in Calendar's empty agenda, and scratching its head on errors—and in the AI chat you can pick its pose; the choice is saved with your preferences. In several places—empty states, the landing page, the tools header, and loading screens—the mascot sits directly on the page with no frame or background behind it. Rest days are part of the plan.

## A week at your tempo

<div align="center">
  <img src="./docs/training-week.svg" alt="Illustrative weekly training volume bars and a fitness trend line; sample data, not an athlete's records" width="840" />
</div>

*A little context goes a long way: glance at the week, then zoom into the session.*

## What you can do

| Area | The useful bits |
| --- | --- |
| **Calendar** | Week, month, and agenda views; planned workouts, activities, notes, and races; weekly totals; sport filters and search; drag or menu rescheduling; planned-versus-completed progress. New events have intervals.icu categories (workout, race A/B/C, goal, training phase, holiday, sick, injured, note) and many sport types, and can repeat daily, weekly, every 2 weeks, or monthly. |
| **Activities** | Search and filter your sessions. Inspect stats, interactive charts, route maps, intervals, zones, splits, and best efforts. Open an activity to see the weather at its start time from the free Open-Meteo API. Upload FIT, TCX, GPX, or ZIP files, or add a manual session. When connected, upload to Strava, intervals.icu, or both; matching automation rules edit the new activity right away. **Activity files** (`/activities/files`, a tab in Activities) keeps raw FIT, GPX, and TCX uploads in private object storage, shows summaries and daily fitness scores from Postgres, and loads second-by-second charts from one gzip stream blob only when a file opens. See [Activity file library](#activity-file-library-optional-needs-supabase). |
| **Fitness** | Follow fitness (CTL), fatigue (ATL), and form (TSB), ramp rate, training volume, time in zones, and race predictions. See trends by sport and choose a time range from six weeks to all time. With Garmin only, the site computes fitness, fatigue, and form from Garmin training load. Fitness and wellness charts and numbers animate as you scroll, and Recovery sits near the bottom of the page. |
| **Wellness & recovery** | Bring in Garmin wellness and activity data to see HRV, resting heart rate, sleep, weight, and readiness alongside training. Wellness trends and adaptive tips add context; metrics without data stay out of the way. |
| **Planning** | Four modes in a compact tab toggle, plus a **Community plans** button (coming soon): a **Race plan** template (1 mile, 5K, 10K, 15K, 10 mile, half marathon, marathon, 50K trail, 100 km and 100 mile rides, 1.5 km and 5 km swims, Olympic, sprint, half-Ironman triathlons, and a **One-year plan**), **Plan with AI** from a short prompt, a **Workout builder** for one structured session, and a **Workout library** of saved workouts. Every plan takes a goal (**Race**, **Distance**, **Speed**, or **Threshold**) that changes volume, long sessions, and quality work, plus an optional race name and optional weekly strength and mobility sessions. The builder supports notes, warm-up and cool-down heart-rate or pace targets, a recovery heart-rate zone, repeat weekdays and weeks for calendar events, ZWO export, intervals.icu steps, Garmin Connect through your Garmin MCP server, and saving workouts for reuse on this device. |
| **Messages** | Open `/messages` and switch between **Zone2 Group** and **intervals.icu** with the tabs at the top. Zone2 Group is group chat hosted by zone2.fyi: every account joins the default **Zone2 Community** group, and you can create a group, add people by their public ID or by display name when they turned on name search, read messages, and reply. Your public ID is in the account menu and Settings. Legacy sessions can still add intervals.icu followed athletes or athlete IDs. The intervals.icu tab lists your chats, opens private, group, and activity conversations, marks unread chats as seen, and starts new chats with people you follow or any athlete ID. Both tabs poll for new messages. Accepted coaches and athletes also show under **Contacts** at the top of the Zone2 Group chat list, so coach and athlete can message each other directly. |
| **Coaching** | Switch to **Coach** mode from the account menu (Account → Coach); the app reloads on the coach **Today** page so Coach mode starts on its home. Switching back to **Athlete** mode reloads the athlete calendar. The account mode stays on the device, so a reload does not switch it back. Coach mode adds **Today**, **Calendar**, **Athletes**, **Clubs** (paid, $4 a month, coming soon), **Workout library**, and **Messages** to the sidebar. **Today** lists each athlete's sessions for today, the athletes with nothing planned yet, and pending coach requests. Add an athlete by Zone2 public ID or public name; the request shows in their **Notifications** panel (account menu → Notifications), where they accept or decline it, and the link stays **Pending** until they do. Athletes can also remove an accepted coach from Notifications. Open an athlete to add, edit, or remove planned activities. Planned activities can repeat on chosen weekdays for 1 to 12 weeks, for each chosen athlete at once. The coach calendar has Week, Month, and Agenda views and an athlete picker to show and plan for **All athletes** or one athlete at a time. When an athlete has an accepted coach, their calendar shares activity summaries (name, sport, start time, distance, moving time, average heart rate, and training load) with that coach, so the coach calendar shows their completed activities beside planned ones. Planned activities show on the athlete's calendar with “From coach …” and the coach's name, and the athlete cannot edit them there. Accepted coaches and athletes appear as **Contacts** in Zone2 Group messages, so both sides can chat directly. The coach **Workout library** uses the same tabbed Workout builder and Workout library as the athlete Planning page, saves workouts on the server, and fills the planned activity form from a saved workout. Coach tools need a zone2 account and the coaching migration. |
| **Automation** | Add rules that rename activities, write descriptions, add #hashtags, assign shoes or gear, mark commutes, mark indoor trainers, or change the activity type. Every Strava edit also adds “edited by zone2.fyi” at the end of the description. Connect Strava with OAuth or connect intervals.icu. Repeat rules write weekly or monthly recaps or add planned workouts to your intervals.icu calendar, with no AI key needed. With Supabase storage configured, rules run in the background when a matching activity is uploaded or a repeat schedule fires (Strava webhook, hourly check, and right after in-app uploads), even when the site is closed. Without Supabase, planned workouts are added while the app is open. Rules, recaps, and added workouts stay in your browser too. |
| **AI assistant** | A full-screen, minimal chat. Ask about recent training, plans, wellness, or a workout idea; answers stream and can be stopped. Use the plus button to open the add menu and attach images (PNG, JPEG, WebP, GIF, resized in the browser) or text files (TXT, MD, CSV, JSON, and more); web search, deep research, image gen, and email sender are listed as coming soon. Where the browser supports voice input, the voice mark sits in the Send button when the box is empty and moves beside Send when you type; it shows a bouncing wave while listening. Add a free web search key on the server and the AI can search the live web for races, results, gear, and current facts (see [AI web search](#ai-web-search-optional)). The hare on the welcome screen changes pose on every visit and new chat. Optional Garmin MCP tools can read Garmin data and prepare workouts; workout writes wait for your explicit confirmation. The chat API is rate-limited per session: 20 messages a minute, 60 an hour, and 200 a day. If the primary AI provider fails (for example a Gemini error or quota limit), the assistant retries with the server backup provider, such as Groq. |
| **Training tools** | Explore zones, power and pace curves, race predictions, splits, training paces, track splits, printable pace bands, grade-adjusted pace, running calories, gear mileage for shoes, bikes, and other gear, distance conversions, form, stamina, and age-related calculators. The **Insta** tool turns one activity or a whole week of workouts into Instagram post images. Choose from 11 styles or custom colors, add zone2.fyi, Strava, or both branding, drag blocks on the preview canvas with snap guides, undo or redo layout changes, save named designs on this device, and download one PNG or all drafts in a week. Curves come from intervals.icu when it is connected; with Garmin only, the site computes power and pace curves from your Garmin activity streams. Garmin-only curves read sessions in paced batches across the whole period and cache each session's points, so best efforts are not limited to recent sessions. |
| **Progress** | Opt in to weekly compliance, a five-axis athlete profile radar with a share card, training quests, twelve badges, silent PRs, XP ranks, and an activity streak with freezes. An equipped badge adds a ring around your avatar that looks richer as the badge XP cost goes up. Rest days, easy days, and recovery swaps earn full credit; nothing rewards extra volume. Saves to the signed-in zone2 account when backend sync is on, with a local copy, and has one settings switch. |
| **Offline & installable** | Install the PWA. Static assets and an offline page are available; an optional, read-only snapshot can keep a short calendar and fitness summary on your device. |
| **Settings** | See your public ID and sign-in email, set an optional display name, and choose whether people can find you by name in Messages. Choose units, theme, accent, background, week start, calendar defaults and visibility, Progress toggles, offline snapshot, provider connections, and your AI key. Settings are grouped into open-and-close sections: Account, Profile, Connections, Appearance, Calendar & schedule, Progress & sidebar, Offline & privacy, Notifications, Heart rate zones, and Imported calendar. Create a zone2 account before connecting a wearable. Background colors include extra dark-mode tints: Midnight, Forest, Dusk, Ember, Ocean, and Graphite. Below the sections are **Updates** (checks GitHub for the newest version and updates the app), **Support** (owner contact details, GitHub Issues, and the setup guide), and **Source code**. |
| **Account menu** | The account drop-up shows your profile, public ID, **Notifications**, Settings, account mode, theme, and sign out. Units are in Settings → Appearance. **Notifications** switches the menu to a notifications panel with recent activity, coach requests and your coaches, unread messages, and the app update check. Each item links to the right page, such as an activity, the messages inbox, or Settings. |

### A quick look at the data flow

```mermaid
flowchart LR
    athlete[Athlete's browser]
    tempo[zone2.fyi<br/>Next.js app]
    intervals[intervals.icu]
    garmin[Garmin Connect<br/>optional]
    strava[Strava<br/>optional]
    ai[Chosen AI provider<br/>optional]
    mcp[Garmin MCP server<br/>optional]

    athlete <-->|Encrypted session cookie| tempo
    tempo <-->|Fresh training data| intervals
    tempo <-->|Wellness and activities| garmin
    tempo <-->|Read gear and activities, update matching ones| strava
    tempo <-->|Assistant requests| ai
    tempo <-->|Optional tools and workout writes| mcp
```

Full training history stays with your providers and is requested as needed. Your browser calls same-origin app routes; wearable credentials stay server-side in an encrypted session cookie for that browser. When Supabase is configured, a zone2 account saves your settings, Progress, Athlete Brain, Automation rules, and copies of calendar events you add or edit, and Zone2 Group keeps group names, member public IDs or athlete IDs, display names, and messages. Coaching keeps coach-athlete links, planned activities, coach workouts, and direct messages; direct messages are stored only for accepted coaching links. Those tables have row level security and no public policies, and internal account IDs never reach the browser. Without Supabase storage, sign-up and backend sync are off; the rest of the app still works through session cookies.

## Progress hub

The **Progress** page (`/progress`) is an opt-in progression hub for your own training habits. It is not a leaderboard, and it never rewards overtraining or extra volume. Activity streaks are about showing up: freezes cover missed days automatically.

- **Opt in and out:** Progress appears in the sidebar (and the phone tab bar) when intervals.icu or Garmin Connect is connected. Settings → Preferences adds **Enable Progress & Achievements** (on by default) and **Inline calendar badges** (off by default). Turning Progress off hides the nav item and the calendar pill, and keeps the device-local history. The collapsed sidebar tooltip reads “Compliance, Athlete Profile, Quests & Achievements”.
- **Weekly compliance:** Monday weeks are scored from 40% session completion (with a smart recovery swap on low-readiness days), 25% duration adherence (±15% = 100, ±30% = 75, ±50% = 40, beyond = 10), 25% zone discipline (easy days reward zone 2 and penalize too hard or too easy days), and 10% rest-day compliance. Weights rebalance across the parts that have data. Weeks with no planned sessions use a consistency and recovery fallback instead of a 0% score, and weeks with no data show a dash.
- **Rest and recovery first:** Honored rest days, easy or Zone 2 sessions kept on target, and recovery swaps on low-readiness days earn full credit and XP. Low readiness comes from Garmin HRV status, HRV below the personal baseline, sleep score under 50, or intervals.icu wellness readiness at 40 or below.
- **Athlete profile radar:** Five axes (endurance, threshold, VO2 max, consistency, recovery) scored 0–100 from the last weeks of data, with 30-day deltas, hover, tap, and keyboard explanations, and a clear note when Garmin is not connected. **Share Card** draws a PNG on the device for download or copy; nothing is uploaded.
- **Quests:** Start an **8-Week Base**, **12-Week Build**, or **Race Taper** quest from the quest banner. Race Taper binds the next race from the calendar automatically. Each quest shows milestones, progress, and the next step; the active quest is stored locally.
- **Achievements and silent PRs:** Twelve badges (Actually Rested, Zero Ego Day, Negative Split, Recovery Streak, Taper Master, Consistency Anchor, Smart Swap, Two-Week Rhythm, Three-Sport Week, Early Bird, Long Haul, Perfect Week) with locked progress bars, criteria, unlock dates, and XP rewards. Silent PRs cover power or pace at low heart rate, fastest 5K block inside a normal run, lowest 7-day resting heart rate, and aerobic efficiency on easy rides and runs, each linked to its activity when available.
- **Avatar badge rings:** Equipped badges show as a ring around your avatar instead of a separate badge circle. Cheaper badges get a solid ring; higher XP badges add a glow, a gradient, an animated prism ring, or a spinning gold ring with an aura.
- **XP and ranks:** An auditable XP history logs every award: planned sessions +50 (at most two per day), easy-day discipline +25, rest days +40, smart swaps +35, 80%+ weeks +150, badges +75–250, and silent PRs +100–150. Seven ranks run from Starter to Endurance Strategist, and each needs both XP and a number of completed weeks at 80% or higher.
- **Activity streaks and freezes:** Any activity day adds a day to your streak. Two free Streak Freezes arrive every Monday and are used automatically, one per missed day. The Shop sells more Streak Freezes (120 XP) and a premium Week Freeze (600 XP) that covers 7 missed days in a row after day freezes run out. The current streak appears on Progress.
- **Private by design:** All Progress maths runs in the browser from the existing intervals.icu and Garmin proxy routes. Garmin summaries load in two 31-day chunks. The ledger lives in `localStorage` (`splitline:progress:v1`) and keeps one-time badge and PR unlock dates when older data leaves the 24-week window. When signed in to a zone2 account with backend sync on, the ledger also saves to `mytempo_account_data`. The calendar pill is opt-in and calls the same Monday week score.

## Get started

### What you need

- Node.js **22.19 or newer**
- A zone2 account, created at `/signup` with Gmail or email and password
- An [intervals.icu](https://intervals.icu) account for calendar, activity, and fitness data
- Optionally, a Garmin Personal API key for Garmin wellness and activity data
- Optionally, a Strava API application for automation of new Strava activities
- Optionally, an AI provider key for the assistant and AI automation actions

### Run it locally

```bash
git clone https://github.com/NOTAM-bobk/mytempo.me.git
cd mytempo.me
npm ci
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). For a real deployment, set your own `SESSION_SECRET` (or `BETTER_AUTH_SECRET`) before connecting accounts. To turn on account sign-up, backend sync, Zone2 Group, and coaching, add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, then run the migrations in `supabase/migrations/`, including `20261222000000_zone2_accounts.sql`, `20261223000000_better_auth.sql`, `20261224000000_account_connections.sql`, `20261224000000_zone2_coaching.sql` (coaching), `20261225000000_account_avatar.sql` (profile icon), `20261226000000_activity_files.sql` (activity file library), `20261227000000_activity_file_jobs.sql` (activity file background jobs), `20261228000000_activity_notes.sql` (activity notes and Garmin activity edits), `20261229000000_coach_athlete_activities.sql` (activities athletes share with their coach), `20261229000000_activity_coach_notes.sql` (coach notes on shared activities), and `20261230000000_app_update_deploys.sql` (Update now deployment cooldown). Sign up at `/signup` with email and password, or add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to turn on **Continue with Gmail**. Then connect wearables in Settings; connection keys save encrypted to your account by default so logging in on another device loads your data. You can switch to this-device-only storage or delete saved keys in Settings, and delete your account and its data from Settings → Account. Provider keys are saved there by default; provider activity history is never copied to your account. Files you upload yourself in Activity files are stored privately and removed when you delete them or your account.

### Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run typecheck` | TypeScript check, without emitting files |
| `npm run lint` | Run ESLint |
| `npm test` | Run the Vitest unit tests |
| `npm run build` | Create the production Next.js build (Vercel) |
| `npm run build:worker` | Build the Cloudflare Workers output in `.open-next/` |
| `npm run preview:worker` | Build and preview in the Workers runtime |
| `npm run deploy:worker` | Build and deploy to Cloudflare (requires Wrangler authentication) |

## Configuration

Copy `.env.example` to `.env.local` for Next.js development. Values below are server-side unless identified as local-testing-only.

| Variable | Purpose |
| --- | --- |
| `SESSION_SECRET` | Encrypts the provider-key session cookie and signs Better Auth sessions when `BETTER_AUTH_SECRET` is unset. Use at least 32 random characters in production; generate one with `openssl rand -base64 32`. If unset, a built-in fallback lets the app start, but set your own before real use. Changing it signs everyone out. |
| `BETTER_AUTH_SECRET` | Optional. Separate 32+ character secret for Better Auth session signing. Falls back to `SESSION_SECRET`, then to a key derived from `SUPABASE_SERVICE_ROLE_KEY`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional. Turn on **Continue with Gmail** on `/login` and `/signup`, plus the **Google Tasks** and **Google Calendar** connections in Settings, with a Google Cloud OAuth **Web application** client. Add these authorized redirect URIs: `https://zone2.fyi/api/auth/callback/google`, `https://zone2.fyi/api/google/oauth/callback` (and `http://localhost:3000/...` versions for local use). Without these, the Gmail button stays disabled and the Google connection buttons show a short setup note. |
| `GOOGLE_OAUTH_REDIRECT_URI` | Optional. Overrides the callback URL for Google Tasks and Google Calendar sign-in. Its path must be `/api/google/oauth/callback`. |
| `BETTER_AUTH_URL` | Optional. Public base URL for sign-in links and Google callbacks, for example `https://zone2.fyi`. The app already accepts `zone2.fyi`, `www.zone2.fyi`, and localhost automatically and falls back to `https://zone2.fyi`. |
| `AUTH_ALLOWED_HOSTS` | Optional. Extra comma-separated hostnames or origins allowed to serve sign-in, such as preview deployments (`*.vercel.app` or a fixed preview host). |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` | Optional. Turn on **Connect with Strava** in Automation and Settings. Create an API application at <https://www.strava.com/settings/api> and set its Authorization Callback Domain to your deployment host (for example `zone2.fyi`). |
| `STRAVA_REDIRECT_URI` | Optional. Defaults to `https://<request-host>/api/strava/oauth/callback`. If set, the path must be `/api/strava/oauth/callback`. Use `http://localhost:3000/api/strava/oauth/callback` for local testing only. |
| `AI_PROVIDER`, `AI_API_KEY` | Optional shared AI provider and key. A configured server key enables the assistant by default until an athlete adds their own key in Settings. Providers: `openai`, `google`, `groq`, `openrouter`, `xai`, `mistral`, `deepseek`, `together`, `cerebras`, or `custom`. |
| `AI_BASE_URL`, `AI_MODEL` | Optional AI endpoint and model overrides. |
| `GEMINI_API_KEY` | Google AI Studio key. If it is the only AI key configured, Gemini is used with `gemini-2.5-flash` by default. Set `AI_PROVIDER=google` when using it alongside another provider key. `GOOGLE_AI_API_KEY` and `GOOGLE_API_KEY` are also accepted aliases. |
| `AI_BACKUP_PROVIDER`, `AI_BACKUP_API_KEY`, `AI_BACKUP_BASE_URL`, `AI_BACKUP_MODEL` | Optional server-side backup AI provider. `GROQ_API_KEY` is used automatically as a Groq backup when the primary provider (including a session Gemini key) fails before sending text, for example on an error or quota limit. Set `AI_BACKUP_*` for a different backup provider or key. The backup stays on the server. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Optional, server-side only. Turn on zone2 account sign-up, sign-in, backend sync (settings, Progress, Athlete Brain, Automation, added calendar events, saved connection keys, profile icon), Zone2 Group chat, coaching (athletes, planned activities, coach workout library, direct messages), and background automation. Run `supabase/migrations/20261220000000_mytempo_chat.sql`, `supabase/migrations/20261221000000_mytempo_automation.sql`, `supabase/migrations/20261222000000_zone2_accounts.sql`, `supabase/migrations/20261223000000_better_auth.sql`, `supabase/migrations/20261224000000_account_connections.sql`, `supabase/migrations/20261224000000_zone2_coaching.sql`, `supabase/migrations/20261225000000_account_avatar.sql`, `supabase/migrations/20261226000000_activity_files.sql`, `supabase/migrations/20261227000000_activity_file_jobs.sql`, `supabase/migrations/20261228000000_activity_notes.sql`, `supabase/migrations/20261229000000_coach_athlete_activities.sql`, `supabase/migrations/20261229000000_activity_coach_notes.sql`, `supabase/migrations/20261229000000_google_sync.sql`, and `supabase/migrations/20261230000000_app_update_deploys.sql` in the Supabase SQL editor first. The service role key never reaches the browser; never add a `NEXT_PUBLIC_` prefix. The intervals.icu chat tab needs no extra configuration. |
| `CRON_SECRET` | Optional. Protects `/api/automations/cron`, `/api/activity-files/cron`, and `/api/google/cron`. On Vercel, `vercel.json` calls all three routes every hour with `Authorization: Bearer <CRON_SECRET>`. On Cloudflare Workers, the `0 * * * *` Cron Trigger in `wrangler.jsonc` calls `/api/automations/cron` and `/api/google/cron` hourly with the same secret; `/api/activity-files/cron` still needs an external scheduler there. Without Supabase configured the routes answer 503. |
| `STRAVA_WEBHOOK_VERIFY_TOKEN` | Optional. A private word of 8+ characters. When set with Supabase storage and a public HTTPS host, saving rules creates the Strava push subscription for `/api/strava/webhook`, so new Strava uploads run rules right away with the site closed. The Automation page shows **Instant Strava uploads on** when it is active. |
| `OPENAI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `XAI_API_KEY`, `MISTRAL_API_KEY`, `DEEPSEEK_API_KEY`, `TOGETHER_API_KEY`, `CEREBRAS_API_KEY` | Provider-specific server keys. If `AI_PROVIDER` is unset, the first available configured provider is used. `GROQ_API_KEY` also acts as the automatic Groq backup when another provider is primary. |
| `TAVILY_API_KEY`, `BRAVE_SEARCH_API_KEY`, `EXA_API_KEY`, `SERPER_API_KEY` | Optional, server-side only. Add **one** free-tier web search key so the AI can search the live web with its `web_search` tool. The first configured key wins in that order. See [AI web search](#ai-web-search-optional). |
| `INTERVALS_API_BASE_URL` | **Local testing only:** point the server at a mock intervals.icu API. Leave unset in production. |
| `GARMIN_MCP_ALLOW_LOCAL`, `AI_ALLOW_LOCAL`, `STRAVA_ALLOW_LOCAL` | **Local testing only:** allow localhost provider or MCP URLs and plain HTTP localhost Strava redirect URIs. Leave unset in production. |
| `ALLOWED_DEV_ORIGINS` | **Local testing only:** extra comma-separated hostnames allowed by the development origin check. |
| `APP_UPDATE_DEPLOY_HOOK_URL` | Optional. A Vercel deploy hook or Cloudflare Workers Builds hook URL. When set, **Update now** in Settings → Updates starts a new deploy from the app, then reloads when the new version is live. Deployments can start at most once every 5 hours. Leave unset to update by reloading once your host deploys `main`. |
| `GITHUB_TOKEN` | Optional. A GitHub token for the Settings → Updates check, so it uses a higher GitHub API rate limit. The check falls back to the public commits Atom feed without a token. |
| `APP_UPDATE_REPO`, `APP_UPDATE_BRANCH` | Optional. GitHub repository and branch the update check compares against. Defaults: `NOTAM-bobk/mytempo.me` and `main`. |

Never put real API keys in a mock server or in `NEXT_PUBLIC_` variables. For local Cloudflare Worker previews, copy `.dev.vars.example` to `.dev.vars`; do not commit `.dev.vars`.

### Activity file library (optional, needs Supabase)

The **Activity files** tab in Activities (`/activities/files`) keeps raw FIT, GPX, and TCX uploads in three layers:

- **Object storage:** the untouched original file and one gzip stream blob per upload live in the private Supabase Storage bucket `mytempo-activity-files`. The server creates the bucket on the first upload with `SUPABASE_SERVICE_ROLE_KEY`.
- **Postgres:** `mytempo_activity_files` keeps the summary and metadata; `mytempo_activity_daily` keeps daily training load, fitness (CTL, 42-day), fatigue (ATL, 7-day), and form. The file list and daily fitness chart read only these tables.
- **Compressed streams:** second-by-second arrays live in one gzip JSON blob per file. `GET /api/activity-files/<fileId>/streams` decodes it and thins it to chart points only when a file's charts open. `GET /api/activity-files/<fileId>/original` downloads the original file.
- **Background jobs:** `POST /api/activity-files` saves the original and a `pending` summary row, then returns `202` with the file in `processing` state. Parsing and stream encoding run after the response with Next.js `after()`, so large files do not hold the upload request open. The job fills in the summary and marks the file `ready`, or marks it `failed` with a short `errorMessage` while keeping the original. `POST /api/activity-files/<fileId>/retry` re-runs a failed or stalled file. `GET /api/activity-files/cron` (protected by `CRON_SECRET`, called hourly in `vercel.json`; on Cloudflare Workers, call it from an external scheduler with the same Bearer secret) picks up pending rows and `processing` rows older than 5 minutes. The list and detail pages poll every 2 seconds while a job is active.

Run `supabase/migrations/20261226000000_activity_files.sql` and `supabase/migrations/20261227000000_activity_file_jobs.sql` before uploading. FIT files are parsed with Garmin's official `@garmin/fitsdk`; GPX and TCX use a small built-in XML reader. Files up to 15 MB are accepted, plain or `.gz` compressed; unzip ZIP archives first. Training load comes from the file's device value when present, otherwise it is estimated from moving time and average heart rate or power. Uploads and deletes need a zone2 account; demo sessions are read-only. Route handlers are in `app/api/activity-files/`; the parsing and storage code is in `lib/activity-files/`, and the job worker is in `lib/activity-files/jobs.ts`.

### Account sign-in (email/password and Gmail)

Accounts use [Better Auth](https://www.better-auth.com) with email and password plus optional Google (Gmail) sign-in. `/login` and `/signup` are full pages with just the sign-in options, not popups.

1. Run the account migrations in the Supabase SQL editor: `20261222000000_zone2_accounts.sql`, then `20261223000000_better_auth.sql`, then `20261224000000_account_connections.sql` (encrypted connection keys saved to the account), then `20261224000000_zone2_coaching.sql` (coaching), then `20261225000000_account_avatar.sql` (profile icon saved to the account), then `20261229000000_google_sync.sql` (Google Calendar sync history). The second migration creates `mytempo_auth_users`, `mytempo_auth_sessions`, `mytempo_auth_accounts`, and `mytempo_auth_verifications` and copies existing email/password accounts over with their scrypt hashes, so the same email and password keep working.
2. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and a 32+ character `BETTER_AUTH_SECRET` (or reuse `SESSION_SECRET`) in your hosting settings.
3. For Gmail sign-in and the Google Tasks and Google Calendar connections, create an OAuth client ID of type **Web application** in Google Cloud Console → APIs & Services → Credentials. Add these Authorized redirect URIs: `https://zone2.fyi/api/auth/callback/google`, `https://zone2.fyi/api/google/oauth/callback`, `http://localhost:3000/api/auth/callback/google`, and `http://localhost:3000/api/google/oauth/callback`. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to your hosting settings and redeploy. The Gmail button turns on automatically when both are set; until then it is shown disabled with a short note.
4. Google users get a public ID and default account rows on first sign-in. Google can also be linked to an existing account with the same email.

### Google Tasks and Google Calendar (optional)

Both connections use the same Google Cloud OAuth client as Gmail sign-in (`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`). Register `/api/google/oauth/callback` on that client as described above. In Google Cloud Console → APIs & Services → Library, also enable **Google Tasks API** and **Google Calendar API** for that project; without them Google answers 403 and the app shows a short "not switched on" message. Each connection has its own **Connect Google** button in Settings → Connections and asks only for the permission it needs.

- **Google Tasks:** Connect Google Tasks to see tasks with a due date on your calendar. Use **Add task** in the calendar toolbar or a day to create a task, and open a task in a day to complete, rename, move it to another date, edit its notes, or delete it. In Settings you can pick which Google task list supplies the calendar and receives new tasks, run **Test connection**, and hide tasks on the calendar without removing the connection.
- **Google Calendar:** Connect Google Calendar to show events from your chosen Google Calendar on the calendar as read-only entries. Timed events are converted to the viewer's local time zone. Planned training (workouts and races) from intervals.icu, your zone2 account events, and accepted coach plans copies to the chosen Google Calendar for the date range you view and again after calendar edits. Use **Sync now** in Settings to copy the next 30 days on demand; when keys are saved to your zone2 account, the hourly cron checks once a day and syncs while the site is closed. In Settings you can pick the calendar, see the last sync time with added, updated, removed, kept, and skipped counts (stored in `mytempo_google_sync`), run **Test connection**, and keep the current choice.
- **Edits made in Google Calendar stay:** Each copied event carries private markers (`zone2Source=training`, `zone2EventId`, a per-account `zone2Owner` tag, and a `zone2Digest` content fingerprint). If you edit a copy in Google Calendar, later syncs keep your edit and never overwrite it, and a removed plan leaves your edited copy in place. If you delete a copy in Google Calendar, sync does not add it back while the planned session is unchanged; it is added again only when the plan changes. Clean copies for deleted or moved plans are removed by the next sync, so two zone2 accounts that share a Google account do not remove each other's copies.
- **Disconnect and cleanup:** Removing Google Tasks or Google Calendar deletes the stored tokens and revokes the Google grant. When you remove Google Calendar, you can also delete the planned training copies zone2.fyi added (the next six months and the past week). When you choose a different Google calendar, copies this account added to the previous calendar are removed and sync history starts fresh.

Google Calendar sign-in asks for `calendar.events` and the read-only calendar list scope (`calendar.calendarlist.readonly`); older connections without the list scope keep working and Settings asks you to connect again to use the calendar picker. Tokens and your chosen calendar ID, task list ID, and time zone stay in the encrypted session cookie and account connection store, and refresh automatically. Google tasks and events are read live. Only sync history is saved to Supabase (`mytempo_google_sync`: last sync result, hashed plan keys, Google event IDs, content fingerprints, dates, and API error text); event titles, notes, and training details are never stored there. Background sync needs `CRON_SECRET` and the `mytempo_google_sync` migration; without that table, sync still works from the browser and Settings shows that history is unavailable. `GOOGLE_ALLOW_LOCAL=1` allows plain HTTP localhost callbacks in production (local testing only).

Better Auth talks to Supabase through the REST API with the server-only service role key, so it needs no database password, no Postgres connection pool, and works on both Vercel and Cloudflare Workers. To keep free-tier usage low, the signed-in session and profile cache live in signed httpOnly cookies (`zone2.session_token`, `zone2.session_data`, `__Secure-` prefixed in production): profile reads come from the cookie cache, the account profile API route makes no database read, sessions are not rewritten on each visit, OAuth state stays in a cookie instead of a table row, auth queries select named columns instead of `*`, and batches of local edits sync after a short pause. Preview deployments on other hosts need `AUTH_ALLOWED_HOSTS` (or `BETTER_AUTH_URL`).

### Strava automations (optional)

1. Create an API application at <https://www.strava.com/settings/api>.
2. Set **Authorization Callback Domain** to your deployment host, for example `zone2.fyi` (use `localhost` for local development). The callback path is always `/api/strava/oauth/callback`.
3. Add `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET` to your hosting settings. `STRAVA_REDIRECT_URI` is optional when the app is reached at its public HTTPS host. For local testing, set `STRAVA_REDIRECT_URI=http://localhost:3000/api/strava/oauth/callback` and `STRAVA_ALLOW_LOCAL=1`.
4. Open **Automation** and select **Connect with Strava**. Allow the requested permissions: profile, gear, and activity read access, plus activity write access.
5. Add rules. New matching activities are checked when you upload in the app, when you open the app, return to the tab, or select **Check now**. A rule never changes an activity that started before the rule was saved.

Every Strava activity that automation edits gets a last line, `edited by zone2.fyi`, in its description. The line is added once and stays inside Strava's 1,000 character limit. intervals.icu edits do not add this line.

Strava access and refresh tokens stay in the encrypted session cookie and refresh automatically. When you save rules, the browser also stores the rules and an encrypted copy of the session token in the optional Supabase table (`mytempo_automation_accounts`), so background runs work with the site closed:

- **Strava webhook:** set `STRAVA_WEBHOOK_VERIFY_TOKEN` (8+ characters) on a public HTTPS host. Saving rules creates the push subscription for `/api/strava/webhook`. Strava then sends an event as soon as an activity is uploaded, and matching rules run right away without the site open. Loading the Automation page retries the subscription setup, and the **Automation runs** panel shows **Instant Strava uploads on** when it is active, or a short fix when it is off.
- **Hourly check:** `vercel.json` calls `/api/automations/cron` every hour with `CRON_SECRET`. On Cloudflare Workers, the `0 * * * *` Cron Trigger in `wrangler.jsonc` calls the same route through `worker.ts`. This covers intervals.icu (no API-key webhook), late uploads, and reminder recaps, and re-issues the stored session copy so Strava connections stay fresh without an external scheduler.
- **Upload follow-up:** in-app uploads to Strava or intervals.icu run matching rules on the new activity before the reply returns.

Repeat rules can also add planned workouts to your intervals.icu calendar without an AI key: pick the activity name, sport, description, duration, distance, load, start time, and how many days ahead. The workout is skipped if the calendar already has a workout with the same name on that day. Without Supabase the app still works: rules and due planned workouts run from your open browser, and in-app uploads still run rules right away. Repeat recaps and added workouts are saved in this browser and, with Supabase, also for the account. New Strava API applications start in **Single Player Mode**, so only the Strava account that owns the API application can connect until Strava grants public access. AI naming, descriptions, and tags need an AI key; shoe, gear, commute, trainer, and activity-type actions work without one and need no instruction. Strava has no custom tags, so a tag is written as a `#hashtag` in the description. intervals.icu cannot edit activities that come from Strava; those are skipped with a message.

## AI web search (optional)

You add the keys in your hosting settings. They are server-side only, so never use a `NEXT_PUBLIC_` prefix. One key is enough. The first configured key is used in this order:

| Provider | Free key page | Env var |
| --- | --- | --- |
| Tavily | <https://tavily.com> | `TAVILY_API_KEY` |
| Brave Search API | <https://brave.com/search/api/> | `BRAVE_SEARCH_API_KEY` |
| Exa | <https://exa.ai> | `EXA_API_KEY` |
| Serper | <https://serper.dev> | `SERPER_API_KEY` |

1. Pick one provider and create a free account.
2. Copy its API key into your hosting environment variables (Vercel: **Project Settings → Environment Variables**; Cloudflare: **Settings → Variables and Secrets**; local: `.env.local`). Use the exact env var name in the table.
3. Redeploy or restart the app.
4. Open **AI** and ask a question that needs current information, such as "Find my next local half marathon and its date." The AI uses the `web_search` tool, answers from the results, and cites source URLs.

Web search is read-only. It is off when no key is set. Without a key the assistant still works with your training data. Searches are limited to 20 per minute per session. Search queries go to the search provider you choose; results are treated as data, not instructions. Each search request sends the query only, never your training data or provider keys.

### Update check and support

Settings → **Updates** compares the commit this build was made from with the newest commit on GitHub `main`. Open Settings to run the check automatically, or select **Check for updates**. If a newer commit exists, **Update now** refreshes the app files and reloads the page. When `APP_UPDATE_DEPLOY_HOOK_URL` is set, it also starts a new deployment and waits for it to finish before reloading. A new deployment can start at most once every 5 hours: the cooldown is shared through `mytempo_app_update_deploys` when Supabase is configured, and kept in server memory otherwise. Add `GITHUB_TOKEN` if your server hits the GitHub API rate limit. The **Support** card below it lists the owner contact details (email `train@zone2.fyi`, phone, and location), the GitHub Issues page, the setup guide, and the source repository.

### Weather

Activity weather needs no key. It uses the free Open-Meteo API at <https://open-meteo.com>. When you open an activity, zone2.fyi sends its start coordinates and time to `/api/weather` and then to Open-Meteo. Open-Meteo covers the whole world. The hourly forecast covers about the last 90 days and the next 15 days, and older activities use Open-Meteo's historical archive. If no data exists for the place and time, the card shows a short note instead of weather.

## Deploy

### Vercel

1. Import the repository in Vercel.
2. Keep the default Next.js preset; set the install command to `npm ci` and build command to `npm run build`.
3. Add `SESSION_SECRET` and `BETTER_AUTH_SECRET` (32+ characters each) under **Project Settings → Environment Variables** for Production, Preview, and Development. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to turn on Gmail sign-in, Google Tasks, and Google Calendar (and register `/api/google/oauth/callback` on the OAuth client); for preview deployments on other hosts, also add `AUTH_ALLOWED_HOSTS`. Add server-side AI variables if you want to provide a shared AI key. For AI web search, add one of `TAVILY_API_KEY`, `BRAVE_SEARCH_API_KEY`, `EXA_API_KEY`, or `SERPER_API_KEY`. For Strava automation, add `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET` and set the callback domain in your Strava API application. For zone2 accounts, backend sync, Zone2 Group chat, and background automation, also add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` after running the migrations in `supabase/migrations/` (including `20261223000000_better_auth.sql` and `20261224000000_account_connections.sql`). For background automation and Google Calendar background sync, add `CRON_SECRET`; add `STRAVA_WEBHOOK_VERIFY_TOKEN` too for instant Strava runs.
4. Deploy.

### Cloudflare Workers

The Worker name in `wrangler.jsonc` is `mytempo`.

1. Install dependencies with `npm ci`.
2. Create a KV-free OpenNext Worker in the Cloudflare dashboard, or connect the repository through Workers Builds.
3. For Workers Builds, use Worker name `mytempo` and production branch `main`. Leave the build command empty: `scripts/workers-ci-build.mjs` runs `opennextjs-cloudflare build` when `WORKERS_CI=1`, and `npx wrangler deploy` runs the OpenNext deploy step. If you set the build command to `npx opennextjs-cloudflare build`, also set build variable `SKIP_WORKERS_CI_BUILD=1` to avoid building twice.
4. Add `SESSION_SECRET` and `BETTER_AUTH_SECRET` as runtime secrets in **Settings → Variables and Secrets**. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to turn on Gmail sign-in, Google Tasks, and Google Calendar (and register `/api/google/oauth/callback` on the OAuth client); for preview hosts, add `AUTH_ALLOWED_HOSTS`. Add any shared AI variables you want, including one web search key (`TAVILY_API_KEY`, `BRAVE_SEARCH_API_KEY`, `EXA_API_KEY`, or `SERPER_API_KEY`) for AI web search. For Strava automation, add `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET`. For zone2 accounts, backend sync, Zone2 Group chat, and background automation, add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` after running the migrations in `supabase/migrations/` (including `20261223000000_better_auth.sql` and `20261224000000_account_connections.sql`). For Strava webhook runs, add `STRAVA_WEBHOOK_VERIFY_TOKEN`, and add `CRON_SECRET` for the hourly background checks. The Worker has an hourly Cron Trigger (`0 * * * *` in `wrangler.jsonc`, handled by `worker.ts`) that calls `/api/automations/cron` and `/api/google/cron` with `Authorization: Bearer <CRON_SECRET>`, so background automation, stored Strava sessions, and daily Google Calendar sync run without an external scheduler. `/api/activity-files/cron` still needs an external scheduler on Workers. Run `20261229000000_google_sync.sql` for Google sync history. Redeploy if prompted.
5. For local Worker testing, copy `.dev.vars.example` to `.dev.vars`.

`SESSION_SECRET`, `BETTER_AUTH_SECRET`, and the Google sign-in values are read at request time, so they are not required in the build step. Configure them for previews as well.

#### Custom domain (zone2.fyi)

The canonical host is `https://zone2.fyi`. Sign-in, session cookies, and Google OAuth callbacks are set up for it out of the box; `www.zone2.fyi` redirects to the apex, and `localhost:3000` works for local development.

1. Add `zone2.fyi` to Cloudflare and point the registrar to the Cloudflare nameservers.
2. In the `mytempo` Worker, open **Settings → Domains & Routes → Add → Custom domain** and add `zone2.fyi`. Add `www.zone2.fyi` the same way if you want the redirect handled at the edge, or let `next.config.ts` redirect it to the apex.
3. Set SSL/TLS to **Full (strict)** and enable **Always Use HTTPS**.
4. Keep the DNS records proxied; a DNS-only CNAME to `workers.dev` will not provide a certificate for a custom hostname.
5. In Google Cloud Console, make sure the OAuth client has `https://zone2.fyi/api/auth/callback/google` and `https://zone2.fyi/api/google/oauth/callback` as authorized redirect URIs, and in Strava keep the Authorization Callback Domain as `zone2.fyi`.
6. Optional: add `AUTH_ALLOWED_HOSTS` for preview hosts such as `*.workers.dev` or `*.vercel.app`.
7. Confirm `/login` and `/signup` load over HTTPS, `/manifest.webmanifest`, `/sw.js`, and `/offline.html` return HTTP 200, and that the app can be installed.

## Privacy by design

- **Signed-in account cookies:** Better Auth signs sessions with httpOnly, SameSite=Lax cookies named `zone2.session_token` (up to 30 days) and `zone2.session_data` (signed profile cache, up to 12 hours), prefixed with `__Secure-` in production. Passwords are stored only as scrypt hashes; Google sign-in tokens stay server-side. Signing out deletes the session row and both cookies in that browser right away; another browser with a cached session can stay signed in for up to 12 hours until the cache expires.
- **Encrypted session cookies:** provider credentials, Strava tokens, and Google Tasks/Calendar tokens are stored in an AES-256-GCM token in an httpOnly, SameSite=Lax cookie, Secure in production, and removed on sign-out or after 30 days. Cookie names retain the legacy `splitline_session`, `splitline_mcp_oauth`, `splitline_strava_oauth`, and `splitline_google_oauth` values. The key is derived with HKDF-SHA-256 from `SESSION_SECRET` (or the built-in fallback when unset). Google tasks and calendar events are requested live from Google when you open the calendar; planned training is copied to Google Calendar with private markers, and Google data is not stored in Supabase.
- **Keys stay server-side:** the browser calls only same-origin `/api/...` routes. Keys are not placed in URLs, `localStorage`, logs, Cache Storage, or `NEXT_PUBLIC_` variables.
- **Restricted data proxy:** intervals routes permit fixed read paths and validated date ranges, plus schema-checked event writes and activity uploads. Message routes live under `/api/messages/*`, check the session and same-origin on writes, validate every body, and rate-limit writes. Write bodies must be JSON, are limited to 16 KB, and reject unknown fields; other paths return 404.
- **Response cleaning for chat:** message routes build fresh allowlisted objects. Chat ids, names, messages, and public profile hints reach the browser; emails, profile image URLs, and unrelated athlete fields are dropped. Chat avatars are drawn as initials from a fixed palette. Your own profile icon uses a free default avatar from the DiceBear API, loaded through a same-origin `/api/avatar/:seed` proxy so it also shows on restricted networks (seeded with a hash, never your name or email; DiceBear sees the server request, not your browser IP address). A custom image you add stays on your device or zone2 account.
- **Response cleaning:** the server creates fresh allowlisted objects from intervals responses. API keys, email addresses, notes, external IDs, raw workout documents, and unrelated wellness fields are stripped before data reaches the browser.
- **Security headers and rate limits:** production uses a nonce-based Content Security Policy with `strict-dynamic`, HSTS, frame denial, a referrer policy, and a permissions policy. Auth, AI chat and confirmation, Garmin MCP tools, uploads, and plan writes have server-side rate limits. AI chat has three per-session layers—20 messages a minute, 60 an hour, and 200 a day—and the browser shows a live countdown when a limit is reached.
- **AI writes require a confirmation:** write tools do not run inside the chat loop. The app presents a pending action and calls `/api/ai/confirm` only after you confirm; the server checks the allowlist and session again before execution.
- **Offline means read-only:** the opt-in snapshot stores a short calendar and fitness summary in a separate on-device Cache Storage bucket (`zone2-offline-data-v1`), never credentials or session cookies. It is cleared when disabled or when you sign out. The offline page is static HTML with no scripts and a strict CSP.
- **Automation data:** automation rules, check markers, last run results, saved recaps, and added planned-workout records are kept in your browser's `localStorage` (`mytempo:automation:v1`, `mytempo:strava-automation:v1`, `mytempo:planned-automation:v1`). When Supabase storage is configured, the same rules, run state, athlete IDs, and an encrypted session token (the same AES-256-GCM format as the cookie) are also stored in `mytempo_automation_accounts`, with RLS on and no public policies. That lets Strava webhooks, the hourly check, and upload follow-ups run rules with the site closed. Saved rules sync to this table automatically; disconnecting Strava or intervals.icu removes the stored row. Without Supabase, only the browser runner is active.
- **AI chat stays on the device:** chat history and attachment names are saved in browser `localStorage`. Attached images and file text are sent to your AI provider with the message and are not saved into the chat history; attached images are downscaled in the browser first.
- **Accounts and backend sync:** with Supabase configured, Better Auth stores users, active sessions, and linked email/password or Google sign-in methods in `mytempo_auth_users`, `mytempo_auth_sessions`, `mytempo_auth_accounts`, and short-lived `mytempo_auth_verifications`. `mytempo_accounts` stores the app profile (email, public ID, optional display name, name-search flag; accounts created through Better Auth keep a placeholder in the old password column while real scrypt hashes live in `mytempo_auth_accounts`). `mytempo_account_data` stores settings, Progress, Athlete Brain, and Automation sections as JSONB, plus the profile icon data URL so the icon follows the athlete across browsers. `mytempo_account_events` stores copies of calendar events added or edited through zone2.fyi. `mytempo_chat_*` stores Zone2 Group data. All of these tables have row level security on with no public policies; only the server service role key can read or write, and the browser talks only to same-origin `/api` routes. Connection keys (intervals.icu, Garmin, Strava, Garmin MCP, and AI settings) are encrypted with AES-256-GCM and saved by default in `mytempo_account_connections`, linked to the Better Auth user and deleted with it or when the person deletes their keys or picks this-device-only storage in Settings. Only keys are saved there; provider activities, wellness, and streams are not copied to the account. The encrypted session cookie keeps a cache of the keys, and background automation keeps an encrypted session copy with your rules. Demo mode never writes. No analytics, ads, or third-party scripts.
- **Uploaded activity files:** the Activity files tab stores the original file and one compressed stream blob per upload in the private Supabase Storage bucket `mytempo-activity-files`, and the summary plus daily training-load, fitness, fatigue, and form scores in `mytempo_activity_files` and `mytempo_activity_daily` (RLS on, no public policies). Files leave the server only through account-checked routes. Deleting a file removes both stored objects, its summary, and its daily scores; deleting an account removes all of its stored objects too.

Read the [Privacy](https://zone2.fyi/privacy), [Cookies](https://zone2.fyi/cookies), [Security](https://zone2.fyi/security), and [Terms](https://zone2.fyi/terms) pages for user-facing details. OpenStreetMap receives map-tile requests with your IP address; zone2.fyi&apos;s server sends DiceBear default-avatar requests with a hashed seed, so DiceBear does not see your browser IP address; AI messages go to the provider you configure (and to the Groq backup when the primary fails and a backup key is set); AI web searches go to the search provider you configure; activity weather requests go to Open-Meteo with the activity start point and time; Garmin MCP requests go to the server you add.

## Training blog and comparisons

Public editorial pages share the landing page design system and live in the `app/(content)` route group:

- `/blog` and `/blog/[slug]`: training and data guides (zone 2, fitness/fatigue/form, balanced weeks, decoupling, syncing, 80/20 training) in `lib/content/blog/`.
- `/compare` and `/compare/[slug]`: independent comparisons with intervals.icu, TrainingPeaks, Strava, Garmin Connect, and Final Surge in `lib/content/comparisons.ts`.
- `/sitemap.xml`, `/robots.txt`, and `/llms.txt`: generated from the same content data. App routes are disallowed in `robots.txt`.
- Each article and comparison has canonical metadata, Open Graph tags, JSON-LD (Article/BlogPosting, BreadcrumbList, FAQPage, CollectionPage), key takeaways, visible FAQs, and internal links.

To add a guide, create a module in `lib/content/blog/` that exports an `Article`, add it to `ARTICLES` in `lib/content/blog.ts`, and add any new internal links to existing pages. Run `npx vitest run tests/content.test.ts` to check slugs, descriptions, links, and sitemap coverage.

## Stack & project map

- **App:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4
- **Data and validation:** TanStack Query, Zod
- **Charts and maps:** Recharts, uPlot, Leaflet / OpenStreetMap
- **Activity files:** Supabase Storage private bucket, Postgres summaries, gzip stream blobs, `@garmin/fitsdk` for FIT parsing
- **Tests:** Vitest
- **Hosting:** OpenNext for Cloudflare Workers; standard Next.js build for Vercel

```text
app/                     Routes, same-origin API handlers, and legal pages
  (app)/                 Calendar, activities, fitness, wellness, planning, messages, AI, settings
  api/                   Provider proxies, auth, Garmin, AI chat and confirmation, messages
components/              Calendar, activities, charts, planning, messages, AI, settings, and UI
hooks/                   Client data hooks
lib/                     Provider clients, validation, session crypto, AI, and offline logic
public/                  Service worker, offline page, manifest assets, and icons
scripts/                 Cloudflare Workers Builds helper
tests/                   Vitest unit tests
```

## Continuous integration

`.github/workflows/ci.yml` runs for pushes to `main` and pull requests. It uses Node.js 22 and runs:

1. `npm ci`
2. `npm run typecheck`
3. `npm run lint`
4. `npm test`
5. `npm run build`
6. `npm run build:worker`

## In progress & important notes

- Garmin wellness and activity data work through a Garmin Personal API key; Garmin MCP is optional for AI tools and workout writes. Automatic Garmin Connect sync is not connected.
- Strava is connected through OAuth for automations. Rules run from the open browser, right after in-app uploads, and (with Supabase storage configured) in the background through the Strava webhook and the hourly `/api/automations/cron` check. Rules saved in the browser sync to the server copy on the Automation page, and removing the row uses the same DELETE route. A rule never changes an activity that started before the rule was saved, except an activity uploaded in the app after the rule was saved. One check handles up to 8 activities and 12 AI calls; extra matching activities continue on the next check, and **Check now** continues right away. Activities that fail a step are retried on the next check. New Strava API applications are in Single Player Mode until Strava grants public access.
- COROS, WHOOP, and Apple Health are not connected yet.
- The offline snapshot is a read-only summary, not a fully offline calendar; cached information can be stale.
- AI output can be wrong or incomplete. It is not medical or coaching advice.
- Zone2 Group chat needs `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and the SQL migration in `supabase/migrations/`. Without them, the Zone2 Group tab shows setup steps and the intervals.icu tab still works. Demo mode is read-only for both tabs.
- Chat pages poll every 12 to 20 seconds while the tab is visible. There is no realtime websocket in this version. Polls send only messages at or after the newest one already on screen, the group list reads one latest message per group instead of recent history, and the signed session cookie supplies your own profile, so an idle poll reads almost no Supabase rows.
- zone2.fyi is an independent app, not affiliated with intervals.icu, TrainingPeaks, Strava, Garmin, or Final Surge. Competitor features and prices on the comparison pages were checked in December 2026; confirm current details with each vendor.

<div align="center">
  <sub>Made for the miles, the rest days, and everything in between. 🐇</sub>
</div>
