# PRD: Coach-added calendar activities

Status: Draft for review
Date: 2026-12-20
Owner: NOTAM-bobk

## 1. Summary

A coach with a zone2.fyi account can ask to join an athlete's training. After the athlete approves, the coach can add planned workouts, notes, and races to the athlete's zone2.fyi calendar. These items are stored in Supabase and show in the zone2.fyi calendar only. They are not sent to intervals.icu or Garmin Connect.

The athlete stays in control. The athlete can delete any coach item and can remove the coach at any time. Removing the coach also removes that coach's items.

This is the second server-side store in zone2.fyi. The first is Zone2 Group chat, which uses Supabase with the service role key on the server only. This feature uses the same pattern.

## 2. Goals

- A coach can describe a week of training for an athlete without touching the athlete's intervals.icu account.
- The athlete sees coach items in the calendar next to their own planned events and activities.
- The athlete can always see who added an item and can remove it or remove the coach.
- No new paid service. It runs on the existing free Supabase project and the existing Next.js routes on Vercel or Cloudflare Workers.
- Coach items count toward the week's planned totals in the calendar.

## 3. Non-goals (v1)

- No write to intervals.icu, Garmin Connect, or Strava. Coach items stay in zone2.fyi.
- No editing of coach items by the athlete. The athlete can delete only.
- No per-item approval. Approval is per coach link only.
- No coach access to activities, wellness, fitness, or AI data. Coaches see only the calendar items they added and the athlete's display name.
- No email or push notification. Requests and new items show inside the app.
- No group coaching, teams, or clubs. Multiple coaches are allowed, but each link is one coach and one athlete.
- No athlete-to-athlete calendar sharing.
- No multi-day coach items. Each item covers one local date.

## 4. Users and terms

| Term | Meaning |
| --- | --- |
| Athlete | A zone2.fyi user with an intervals.icu connection. Identified by their intervals.icu athlete ID, the same ID used by Zone2 Group chat. |
| Coach | A zone2.fyi user who is approved on a link for an athlete. Any user can be a coach; there is no separate account type. |
| Link | A connection between one coach and one athlete. Status is pending, approved, or declined. |
| Coach item | A planned workout, note, or race added by a coach through an approved link. |

An athlete can have more than one approved coach. A coach can have many approved athletes. Coaches cannot see each other's items or links.

## 5. User stories

1. As a coach, I enter an athlete's ID and send a coaching request.
2. As an athlete, I see pending requests, with the coach's name, and I approve or decline.
3. As an approved coach, I pick an athlete and add a planned workout, note, or race to a date.
4. As an athlete, I see coach items on my calendar, marked with the coach's name.
5. As a coach, I edit or delete items I added.
6. As an athlete, I delete a coach item I do not want.
7. As an athlete, I remove a coach. Their items leave my calendar.
8. As a coach or athlete, I leave a link at any time.

## 6. Functional requirements

### 6.1 Links and approval (P0)

- FR-1: A signed-in user can send a coaching request. Input: athlete ID (1-40 chars). The requester becomes the coach on the link.
- FR-2: The system rejects a request to your own athlete ID, an unknown ID, or an ID outside intervals.icu format rules used by the app.
- FR-3: One link per coach and athlete pair. A duplicate pending or approved link returns a clear message, not an error page.
- FR-4: The athlete sees pending requests and can approve or decline each one. Only the athlete can respond.
- FR-5: On approval, the coach can add items. On decline, the coach cannot send another request to that athlete for 7 days. The athlete can still send a request to that coach.
- FR-6: The athlete can remove an approved coach. The coach can leave an approved athlete. Both actions delete the link and all items on it (cascade).
- FR-7: Display names are stored on the link at request and approval time so each side sees a readable name without reading the other user's session.

### 6.2 Coach items (P0)

- FR-8: An approved coach can create an item for the linked athlete with these fields:

| Field | Rule |
| --- | --- |
| kind | `workout`, `note`, or `race` (required) |
| date | `YYYY-MM-DD` local date, required, between 2020-01-01 and 3 years from today |
| sport | Required for workout and race. Optional for note. Must be a sport known to `lib/sports.ts`. |
| title | 2-80 characters, required |
| description | 0-2000 characters, optional |
| durationMinutes | 1-1440, optional. Workouts only. |
| distanceKm | 0.1-1000 with one decimal, optional. Workouts and races only. |
| intensity | `easy`, `moderate`, `hard`, `max`, optional. Workouts only. |

- FR-9: The coach can edit and delete items they added while the link is approved.
- FR-10: The athlete can delete any item on their calendar. The athlete cannot edit coach items.
- FR-11: A delete removes the item for both sides. The UI asks for confirmation before delete.
- FR-12: The coach cannot add, edit, or delete items for an athlete without an approved link. Every route checks the link on the server.
- FR-13: A coach can add up to 20 items per athlete per day and 60 writes per hour. Over the limit returns 429.

### 6.3 Calendar display (P0)

- FR-14: Coach items load for the visible calendar window with a one-week buffer, like intervals.icu events, through one range request per calendar window.
- FR-15: Coach items show in week, month, and agenda views with the app's existing item styling plus a Coach badge that shows the coach's name.
- FR-16: Coach workouts count in `plannedCount`, `plannedTimeSeconds`, and `plannedDistanceMeters` in `lib/calendar.ts` summaries. Notes count in planned count only if the existing note rules do; races follow existing race styling.
- FR-17: Sport filters apply to coach items the same way they apply to intervals.icu events: notes always show, workouts and races follow the sport group.
- FR-18: Tapping a coach item opens a detail sheet: kind, sport, date, title, description, duration, distance, intensity, coach name, and a Delete button.
- FR-19: If the Supabase variables are not set, the calendar works as today and the Coach pages show a short "Coach tools are off" note. No errors.

### 6.4 Coach page (P0)

- New route `/coach` in the app group. Nav entry shows when the user has at least one link in any status.
- Section 1: Pending requests. As athlete: approve or decline. As coach: sent request with status and a Cancel action.
- Section 2: My coaches (athletes only). List of approved coaches with a Remove action.
- Section 3: My athletes (coaches only). List of approved athletes with an Add item action.
- Section 4: Add a coach. Enter an athlete ID and send a request.
- Empty states use the hare mascot, like other pages.

## 7. Data model

New migration: `supabase/migrations/20261221000000_coach_calendar.sql`. Run it in the Supabase SQL editor, like the chat migration. The same Supabase project is reused.

RLS is enabled on both tables with no public policies. Only the server's service role key reads or writes.

```sql
create table if not exists public.coach_links (
  id uuid primary key default gen_random_uuid(),
  coach_id text not null check (char_length(coach_id) between 1 and 40),
  coach_name text not null check (char_length(coach_name) between 1 and 80),
  athlete_id text not null check (char_length(athlete_id) between 1 and 40),
  athlete_name text not null check (char_length(athlete_name) between 1 and 80),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (coach_id, athlete_id)
);

create table if not exists public.coach_calendar_items (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.coach_links(id) on delete cascade,
  coach_id text not null,
  athlete_id text not null,
  kind text not null check (kind in ('workout', 'note', 'race')),
  sport text,
  date date not null,
  title text not null check (char_length(title) between 2 and 80),
  description text not null default '' check (char_length(description) <= 2000),
  duration_minutes integer check (duration_minutes between 1 and 1440),
  distance_km numeric(6,1) check (distance_km between 0.1 and 1000),
  intensity text check (intensity in ('easy', 'moderate', 'hard', 'max')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists coach_links_athlete_idx on public.coach_links (athlete_id);
create index if not exists coach_links_coach_idx on public.coach_links (coach_id);
create index if not exists coach_items_athlete_date_idx on public.coach_calendar_items (athlete_id, date);

alter table public.coach_links enable row level security;
alter table public.coach_calendar_items enable row level security;
```

## 8. Server and API

New server store in `lib/coach-store.ts` (Supabase via `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, server only). Validation with zod, like existing APIs. Routes live under `app/api/coach/` and use the session helpers in `lib/session-server.ts` for the caller's athlete ID.

| Route | Who | Action |
| --- | --- | --- |
| `GET /api/coach/links` | Signed in | My links as coach and as athlete |
| `POST /api/coach/links` | Signed in | Send a request to an athlete ID |
| `POST /api/coach/links/[id]/respond` | Athlete | `{ accept: true \| false }` |
| `DELETE /api/coach/links/[id]` | Athlete or coach on the link | Remove coach or leave |
| `GET /api/coach/athletes/[athleteId]/items?from=&to=` | Approved coach | Items in a date range, max 120 days |
| `POST /api/coach/athletes/[athleteId]/items` | Approved coach | Create an item |
| `PATCH /api/coach/items/[id]` | Item's coach | Update an item |
| `DELETE /api/coach/items/[id]` | Item's coach or the athlete | Delete an item |
| `GET /api/coach/calendar?from=&to=` | Signed in | Coach items on my own calendar |

Rules:

- Read the caller's athlete ID from the server session. Never trust an athlete ID or coach ID sent by the browser.
- Return 401 when signed out, 403 when the link is missing or not approved, 404 when the item does not exist, 429 when rate limited.
- Keep the service role key on the server. Never add a `NEXT_PUBLIC_` prefix.
- Use `AbortSignal` or the app's HTTP helper for timeouts, like other routes.

## 9. Frontend

- `components/coach/coach-page.tsx`: links, requests, athlete list, add-item sheet.
- `components/coach/coach-item-form.tsx`: shared form with zod checks that mirror the server.
- `components/calendar/calendar-view.tsx`: merge coach items into the day buckets from `lib/calendar.ts`, pass them to week, month, and agenda views, and add the Coach badge and detail sheet.
- `lib/coach.ts`: shared types, mappers, and pure helpers (validation, day grouping, planned totals) so they can be unit tested.
- `lib/coach-client.ts`: fetch helpers with TanStack Query keys and cache invalidation after add, edit, and delete.
- Copy on the athlete side says clearly: "Added by coach NAME". Delete confirmation: "Remove this item from your calendar? This also removes it for NAME."

## 10. Security and privacy

- All coach data is training data. Update the "no training database" claim in `README.md`, `app/privacy/page.tsx`, and `app/security/page.tsx` to list coach items as the second optional server store, next to Zone2 Group chat.
- Document the new migration and the existing Supabase variables in `.env.example` and the README configuration table.
- Athletes see only links and items where they are the athlete. Coaches see only links where they are the coach, plus their own items. Queries always filter by the session athlete ID.
- No coach reads the athlete's activities, wellness, provider keys, AI chats, or other coaches' items.
- Free-tier note: Supabase free projects pause after about a week with no activity. This is acceptable for launch; say so in the README.

## 11. Non-functional

- Works on Vercel and Cloudflare Workers (Next.js server routes only, no Node-only APIs that break on Workers).
- Mobile first: the add-item form and detail sheet fit a phone screen and meet 44px touch targets.
- Keyboard and screen-reader labels on the form, badges, and delete buttons.
- No new dependencies unless needed; reuse zod, TanStack Query, and existing UI components.

## 12. Rollout

1. Run the migration in the Supabase SQL editor and confirm `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set in hosting settings.
2. Ship links and approval first (behind the existing Coach page).
3. Ship item CRUD and calendar display next.
4. Update README, privacy, and security text in the same release as item display.

## 13. Test plan

- Unit tests in Vitest for `lib/coach.ts`: field rules, date range guard, permission matrix, day grouping, and planned totals merging with intervals.icu events.
- Route tests for 401, 403 (no link, pending link, declined link, wrong athlete), 404, and 429 on the limits in FR-13.
- Manual check with a real Supabase project: request, approve, add one of each kind, see it in week, month, and agenda views, delete as athlete, remove coach.
- `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build:worker` pass.

## 14. Open questions

1. Should the Coach page be a sidebar item for everyone, or only appear after the first link exists? (Draft: only after the first link.)
2. Should the athlete be able to turn off coach additions for a linked coach without removing the link? (Draft: no, remove the coach instead.)
3. Should intensity use fixed labels (Easy, Moderate, Hard, Max) or free text for zones? (Draft: fixed labels; zones go in the description.)
4. Should a coach see a read-only copy of their item after the athlete deletes it? (Draft: no, it is removed for both.)
