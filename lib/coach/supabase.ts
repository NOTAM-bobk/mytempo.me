import {
  normalizePublicId,
  publicDisplayName,
  PUBLIC_ID_PATTERN,
} from "@/lib/account/rules";
import { getEventCoveredDays } from "@/lib/calendar";
import type { CoachActivityShareItem } from "@/lib/coach/rules";
import type {
  AcceptedCoach,
  CoachAthlete,
  CoachAthleteStatus,
  CoachCalendarActivity,
  CoachCalendarEvent,
  CoachPlannedEvent,
  CoachSharedActivityNote,
  IncomingCoachRequest,
} from "@/lib/coach/types";
import type { ActivityCoachNote } from "@/lib/activity-notes";
import { isValidDateKey, type DateKey } from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import { cleanDisplayName, cleanMessageContent } from "@/lib/messages/rules";
import type { ChatMessage, DirectContact } from "@/lib/messages/types";
import { eventWriteSchema, type EventWriteInput } from "@/lib/planning";
import {
  createWorkoutLibraryEntry,
  workoutFormSchema,
  type WorkoutLibraryEntry,
} from "@/lib/workout-library";

/**
 * Server-only storage adapter for coaching.
 *
 * Links, planned activities, coach workouts, and direct messages live in
 * Supabase Postgres tables reached through the REST API. The service role key
 * stays on the server and never reaches the browser. Tables have RLS enabled
 * with no public policies. Internal account IDs never leave this module.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const REQUEST_TIMEOUT_MS = 10_000;

export class CoachStoreError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "CoachStoreError";
  }
}

const NOT_CONFIGURED_MESSAGE =
  "Coaching needs shared storage on this deployment. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then run the coaching database migration.";

const NOT_READY_MESSAGE =
  "Coaching storage is not ready. Run supabase/migrations/20261224000000_zone2_coaching.sql, then try again.";

type StoreConfig = { url: string; key: string };

function storeConfig(): StoreConfig | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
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

export function isCoachStoreConfigured(): boolean {
  return storeConfig() !== null;
}

type RestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  query?: Record<string, string | undefined>;
  body?: unknown;
  prefer?: string;
};

async function rest<T>(path: string, options: RestOptions = {}): Promise<T> {
  const config = storeConfig();
  if (!config) {
    throw new CoachStoreError(503, "coach_not_configured", NOT_CONFIGURED_MESSAGE);
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) params.set(key, value);
  }
  const query = params.toString();
  const url = `${config.url}/rest/v1/${path}${query ? `?${query}` : ""}`;
  const headers: Record<string, string> = {
    apikey: config.key,
    Authorization: `Bearer ${config.key}`,
    Accept: "application/json",
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.prefer) headers.Prefer = options.prefer;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    throw new CoachStoreError(
      502,
      "coach_store_unreachable",
      "Coaching storage could not be reached. Try again.",
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text().catch(() => "");
  if (!response.ok) {
    if (
      response.status === 404 ||
      /PGRST205|42P01|does not exist/i.test(text)
    ) {
      throw new CoachStoreError(503, "coach_not_ready", NOT_READY_MESSAGE);
    }
    if (response.status === 401 || response.status === 403) {
      throw new CoachStoreError(
        503,
        "coach_not_ready",
        "Coaching storage rejected the server key. Check the database settings.",
      );
    }
    if (response.status === 409) {
      throw new CoachStoreError(
        409,
        "conflict",
        "That change conflicted with another update. Try again.",
      );
    }
    throw new CoachStoreError(
      502,
      "coach_store_error",
      "Coaching storage returned an error. Try again.",
    );
  }
  if (!text) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new CoachStoreError(
      502,
      "coach_store_error",
      "Coaching storage returned an unreadable answer. Try again.",
    );
  }
}

function asString(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function asTimestamp(value: unknown): string | null {
  const text = asString(value, 40);
  return text.length > 0 ? text : null;
}

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/* -------------------------------------------------------------------------- */
/* Account references                                                         */
/* -------------------------------------------------------------------------- */

type AccountRefRow = {
  id?: unknown;
  public_id?: unknown;
  display_name?: unknown;
};

type AccountRef = { id: string; publicId: string; name: string };

function toAccountRef(row: AccountRefRow | null | undefined): AccountRef | null {
  if (!row) return null;
  const id = asString(row.id, 40);
  const publicId = asString(row.public_id, 20);
  if (!isUuid(id) || !PUBLIC_ID_PATTERN.test(publicId)) return null;
  return {
    id,
    publicId,
    name: publicDisplayName(asString(row.display_name, 200)),
  };
}

async function findAccountRefByPublicId(
  rawPublicId: string,
): Promise<AccountRef | null> {
  const publicId = normalizePublicId(rawPublicId);
  if (!PUBLIC_ID_PATTERN.test(publicId)) return null;
  const rows = await rest<AccountRefRow[]>("mytempo_accounts", {
    query: {
      select: "id,public_id,display_name",
      public_id: `eq.${publicId}`,
      limit: "1",
    },
  });
  return toAccountRef(Array.isArray(rows) ? rows[0] : null);
}

async function accountRefsByIds(
  ids: readonly string[],
): Promise<Map<string, AccountRef>> {
  const unique = Array.from(new Set(ids.filter(isUuid))).slice(0, 200);
  const refs = new Map<string, AccountRef>();
  if (unique.length === 0) return refs;
  const rows = await rest<AccountRefRow[]>("mytempo_accounts", {
    query: {
      select: "id,public_id,display_name",
      id: `in.(${unique.join(",")})`,
      limit: "200",
    },
  });
  for (const row of Array.isArray(rows) ? rows : []) {
    const ref = toAccountRef(row);
    if (ref) refs.set(ref.id, ref);
  }
  return refs;
}

/* -------------------------------------------------------------------------- */
/* Coach-athlete links                                                        */
/* -------------------------------------------------------------------------- */

type LinkRow = {
  id?: unknown;
  coach_account_id?: unknown;
  athlete_account_id?: unknown;
  status?: unknown;
  created_at?: unknown;
  accepted_at?: unknown;
};

const LINK_COLUMNS =
  "id,coach_account_id,athlete_account_id,status,created_at,accepted_at";

function linkStatus(value: unknown): CoachAthleteStatus {
  return value === "accepted" ? "accepted" : "pending";
}

/** Every athlete linked to the coach, pending and accepted alike. */
export async function listCoachAthletes(
  coachAccountId: string,
): Promise<CoachAthlete[]> {
  const rows = await rest<LinkRow[]>("mytempo_coach_athletes", {
    query: {
      select: LINK_COLUMNS,
      coach_account_id: `eq.${coachAccountId}`,
      order: "created_at.desc",
      limit: "500",
    },
  });
  const links = (Array.isArray(rows) ? rows : []).filter((row) => {
    const id = asString(row.id, 40);
    const athleteId = asString(row.athlete_account_id, 40);
    return isUuid(id) && isUuid(athleteId);
  });
  const refs = await accountRefsByIds(
    links.map((row) => asString(row.athlete_account_id, 40)),
  );
  const athletes: CoachAthlete[] = [];
  for (const row of links) {
    const id = asString(row.id, 40);
    const ref = refs.get(asString(row.athlete_account_id, 40));
    if (!ref) continue;
    athletes.push({
      id,
      publicId: ref.publicId,
      name: ref.name,
      status: linkStatus(row.status),
      createdAt: asTimestamp(row.created_at) ?? "",
      acceptedAt: asTimestamp(row.accepted_at),
    });
  }
  return athletes;
}

/** Pending coach requests waiting for this athlete to accept or decline. */
export async function listIncomingCoachRequests(
  athleteAccountId: string,
): Promise<IncomingCoachRequest[]> {
  const rows = await rest<LinkRow[]>("mytempo_coach_athletes", {
    query: {
      select: LINK_COLUMNS,
      athlete_account_id: `eq.${athleteAccountId}`,
      status: "eq.pending",
      order: "created_at.desc",
      limit: "100",
    },
  });
  const links = (Array.isArray(rows) ? rows : []).filter((row) => {
    const id = asString(row.id, 40);
    const coachId = asString(row.coach_account_id, 40);
    return isUuid(id) && isUuid(coachId);
  });
  const refs = await accountRefsByIds(
    links.map((row) => asString(row.coach_account_id, 40)),
  );
  const requests: IncomingCoachRequest[] = [];
  for (const row of links) {
    const id = asString(row.id, 40);
    const ref = refs.get(asString(row.coach_account_id, 40));
    if (!ref) continue;
    requests.push({
      id,
      coachPublicId: ref.publicId,
      coachName: ref.name,
      createdAt: asTimestamp(row.created_at) ?? "",
    });
  }
  return requests;
}

/** Coaches this athlete has accepted. */
export async function listAcceptedCoaches(
  athleteAccountId: string,
): Promise<AcceptedCoach[]> {
  const rows = await rest<LinkRow[]>("mytempo_coach_athletes", {
    query: {
      select: LINK_COLUMNS,
      athlete_account_id: `eq.${athleteAccountId}`,
      status: "eq.accepted",
      order: "accepted_at.desc",
      limit: "100",
    },
  });
  const links = (Array.isArray(rows) ? rows : []).filter((row) => {
    const id = asString(row.id, 40);
    const coachId = asString(row.coach_account_id, 40);
    return isUuid(id) && isUuid(coachId);
  });
  const refs = await accountRefsByIds(
    links.map((row) => asString(row.coach_account_id, 40)),
  );
  const coaches: AcceptedCoach[] = [];
  for (const row of links) {
    const id = asString(row.id, 40);
    const ref = refs.get(asString(row.coach_account_id, 40));
    if (!ref) continue;
    coaches.push({
      id,
      coachPublicId: ref.publicId,
      coachName: ref.name,
      acceptedAt: asTimestamp(row.accepted_at),
    });
  }
  return coaches;
}

/**
 * Send a coach request to an athlete. Repeating the request is safe: an
 * existing link keeps its status and reports `created: false`.
 */
export async function requestCoachAthlete(input: {
  coachAccountId: string;
  athletePublicId: string;
}): Promise<{ status: CoachAthleteStatus; created: boolean }> {
  const athlete = await findAccountRefByPublicId(input.athletePublicId);
  if (!athlete) {
    throw new CoachStoreError(
      404,
      "not_found",
      "No Zone2 account matches that public ID.",
      "athlete",
    );
  }
  if (athlete.id === input.coachAccountId) {
    throw new CoachStoreError(
      400,
      "validation_error",
      "You cannot add your own account as an athlete.",
      "athlete",
    );
  }
  const inserted = await rest<LinkRow[]>("mytempo_coach_athletes", {
    method: "POST",
    query: {
      on_conflict: "coach_account_id,athlete_account_id",
      select: "id,status",
    },
    prefer: "resolution=ignore-duplicates,return=representation",
    body: {
      coach_account_id: input.coachAccountId,
      athlete_account_id: athlete.id,
      status: "pending",
    },
  });
  const created = Array.isArray(inserted) ? inserted[0] : null;
  if (created && typeof created.id === "string") {
    return { status: linkStatus(created.status), created: true };
  }
  const existing = await rest<LinkRow[]>("mytempo_coach_athletes", {
    query: {
      select: "id,status",
      coach_account_id: `eq.${input.coachAccountId}`,
      athlete_account_id: `eq.${athlete.id}`,
      limit: "1",
    },
  });
  const row = Array.isArray(existing) ? existing[0] : null;
  if (!row) {
    throw new CoachStoreError(
      502,
      "coach_store_error",
      "Coaching storage did not save the request. Try again.",
    );
  }
  return { status: linkStatus(row.status), created: false };
}

/** Accept or decline a pending coach request on the athlete's side. */
export async function respondCoachRequest(input: {
  athleteAccountId: string;
  requestId: string;
  action: "accept" | "decline";
}): Promise<{ status: "accepted" | "declined" }> {
  if (!isUuid(input.requestId)) {
    throw new CoachStoreError(404, "not_found", "That coach request was not found.");
  }
  const rows = await rest<LinkRow[]>("mytempo_coach_athletes", {
    query: {
      select: "id,status",
      id: `eq.${input.requestId}`,
      athlete_account_id: `eq.${input.athleteAccountId}`,
      limit: "1",
    },
  });
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) {
    throw new CoachStoreError(404, "not_found", "That coach request was not found.");
  }
  if (linkStatus(row.status) !== "pending") {
    if (input.action === "accept") return { status: "accepted" };
    throw new CoachStoreError(
      409,
      "conflict",
      "This coach request was already answered.",
    );
  }
  if (input.action === "accept") {
    const updated = await rest<LinkRow[]>("mytempo_coach_athletes", {
      method: "PATCH",
      query: {
        id: `eq.${input.requestId}`,
        athlete_account_id: `eq.${input.athleteAccountId}`,
        status: "eq.pending",
        select: "id,status",
      },
      prefer: "return=representation",
      body: { status: "accepted", accepted_at: new Date().toISOString() },
    });
    const saved = Array.isArray(updated) ? updated[0] : null;
    if (!saved) {
      throw new CoachStoreError(
        409,
        "conflict",
        "This coach request was already answered.",
      );
    }
    return { status: "accepted" };
  }
  await rest<null>("mytempo_coach_athletes", {
    method: "DELETE",
    query: {
      id: `eq.${input.requestId}`,
      athlete_account_id: `eq.${input.athleteAccountId}`,
      status: "eq.pending",
    },
    prefer: "return=minimal",
  });
  return { status: "declined" };
}

/**
 * Remove an athlete (or cancel a pending request). Planned activities this
 * coach added for that athlete are removed too, so they leave the calendar.
 */
export async function removeCoachAthlete(input: {
  coachAccountId: string;
  linkId: string;
}): Promise<void> {
  if (!isUuid(input.linkId)) {
    throw new CoachStoreError(404, "not_found", "That athlete was not found.");
  }
  const rows = await rest<LinkRow[]>("mytempo_coach_athletes", {
    query: {
      select: "id,athlete_account_id",
      id: `eq.${input.linkId}`,
      coach_account_id: `eq.${input.coachAccountId}`,
      limit: "1",
    },
  });
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) {
    throw new CoachStoreError(404, "not_found", "That athlete was not found.");
  }
  const athleteId = asString(row.athlete_account_id, 40);
  if (isUuid(athleteId)) {
    await rest<null>("mytempo_coach_events", {
      method: "DELETE",
      query: {
        coach_account_id: `eq.${input.coachAccountId}`,
        athlete_account_id: `eq.${athleteId}`,
      },
      prefer: "return=minimal",
    });
  }
  await rest<null>("mytempo_coach_athletes", {
    method: "DELETE",
    query: {
      id: `eq.${input.linkId}`,
      coach_account_id: `eq.${input.coachAccountId}`,
    },
    prefer: "return=minimal",
  });
}

/**
 * Remove a coach as the athlete. Planned activities that coach added for this
 * athlete are removed with the link, so they leave the athlete's calendar.
 */
export async function removeCoachFromAthlete(input: {
  athleteAccountId: string;
  linkId: string;
}): Promise<void> {
  if (!isUuid(input.linkId)) {
    throw new CoachStoreError(404, "not_found", "That coach was not found.");
  }
  const rows = await rest<LinkRow[]>("mytempo_coach_athletes", {
    query: {
      select: "id,coach_account_id",
      id: `eq.${input.linkId}`,
      athlete_account_id: `eq.${input.athleteAccountId}`,
      limit: "1",
    },
  });
  const row = Array.isArray(rows) ? rows[0] : null;
  const coachId = asString(row?.coach_account_id, 40);
  if (!row || !isUuid(coachId)) {
    throw new CoachStoreError(404, "not_found", "That coach was not found.");
  }
  await rest<null>("mytempo_coach_events", {
    method: "DELETE",
    query: {
      coach_account_id: `eq.${coachId}`,
      athlete_account_id: `eq.${input.athleteAccountId}`,
    },
    prefer: "return=minimal",
  });
  await rest<null>("mytempo_coach_athletes", {
    method: "DELETE",
    query: {
      id: `eq.${input.linkId}`,
      athlete_account_id: `eq.${input.athleteAccountId}`,
    },
    prefer: "return=minimal",
  });
}

async function requireAcceptedLink(
  coachAccountId: string,
  athleteAccountId: string,
): Promise<void> {
  const rows = await rest<{ id?: unknown }[]>("mytempo_coach_athletes", {
    query: {
      select: "id",
      coach_account_id: `eq.${coachAccountId}`,
      athlete_account_id: `eq.${athleteAccountId}`,
      status: "eq.accepted",
      limit: "1",
    },
  });
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new CoachStoreError(
      403,
      "forbidden",
      "This athlete has not accepted your coach request yet.",
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Planned activities                                                         */
/* -------------------------------------------------------------------------- */

type CoachEventRow = {
  id?: unknown;
  coach_account_id?: unknown;
  athlete_account_id?: unknown;
  payload?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
};

const EVENT_COLUMNS =
  "id,coach_account_id,athlete_account_id,payload,created_at,updated_at";

function toCoachEvent(row: CoachEventRow | null | undefined): CoachPlannedEvent | null {
  if (!row) return null;
  const id = asString(row.id, 40);
  if (!isUuid(id)) return null;
  const parsed = eventWriteSchema.safeParse(row.payload);
  if (!parsed.success) return null;
  return {
    id,
    event: parsed.data,
    createdAt: asTimestamp(row.created_at) ?? "",
    updatedAt: asTimestamp(row.updated_at) ?? "",
  };
}

async function resolveAcceptedAthlete(input: {
  coachAccountId: string;
  athletePublicId: string;
}): Promise<AccountRef> {
  const athlete = await findAccountRefByPublicId(input.athletePublicId);
  if (!athlete) {
    throw new CoachStoreError(404, "not_found", "That athlete was not found.");
  }
  await requireAcceptedLink(input.coachAccountId, athlete.id);
  return athlete;
}

/** Planned activities this coach added for one accepted athlete. */
export async function listCoachEventsForAthlete(input: {
  coachAccountId: string;
  athletePublicId: string;
}): Promise<CoachPlannedEvent[]> {
  const athlete = await resolveAcceptedAthlete(input);
  const rows = await rest<CoachEventRow[]>("mytempo_coach_events", {
    query: {
      select: EVENT_COLUMNS,
      coach_account_id: `eq.${input.coachAccountId}`,
      athlete_account_id: `eq.${athlete.id}`,
      order: "created_at.desc",
      limit: "500",
    },
  });
  return (Array.isArray(rows) ? rows : [])
    .map(toCoachEvent)
    .filter((event): event is CoachPlannedEvent => event !== null)
    .sort(
      (a, b) =>
        a.event.startDateLocal.localeCompare(b.event.startDateLocal) ||
        a.createdAt.localeCompare(b.createdAt),
    );
}

type CoachNoteRow = {
  athlete_account_id?: unknown;
  activity_id?: unknown;
  coach_account_id?: unknown;
  note?: unknown;
  activity_name?: unknown;
  activity_date?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  read_at?: unknown;
};

const COACH_NOTE_COLUMNS =
  "athlete_account_id,activity_id,coach_account_id,note,activity_name,activity_date,created_at,updated_at,read_at";

/** Activity notes an accepted athlete marked as visible to their coach. */
export async function listCoachSharedActivityNotes(input: {
  coachAccountId: string;
  athletePublicId: string;
}): Promise<CoachSharedActivityNote[]> {
  const athlete = await resolveAcceptedAthlete(input);
  const rows = await rest<
    {
      activity_id?: unknown;
      activity_name?: unknown;
      activity_date?: unknown;
      note?: unknown;
      updated_at?: unknown;
    }[]
  >("mytempo_activity_notes", {
    query: {
      select: "activity_id,activity_name,activity_date,note,updated_at",
      account_id: `eq.${athlete.id}`,
      visibility: "eq.coach",
      order: "updated_at.desc",
      limit: "100",
    },
  });

  // Coach notes are optional: a missing coach-note table leaves shared notes
  // working without them.
  const coachNotesByActivity = new Map<string, { note: string; updatedAt: string }>();
  try {
    const coachNoteRows = await rest<CoachNoteRow[]>(
      "mytempo_activity_coach_notes",
      {
        query: {
          select: "activity_id,note,updated_at",
          athlete_account_id: `eq.${athlete.id}`,
          coach_account_id: `eq.${input.coachAccountId}`,
          limit: "200",
        },
      },
    );
    for (const row of Array.isArray(coachNoteRows) ? coachNoteRows : []) {
      const coachNote = asString(row.note, 4_000);
      const activityId = asString(row.activity_id, 80);
      if (!coachNote || !activityId) continue;
      coachNotesByActivity.set(activityId, {
        note: coachNote,
        updatedAt: asTimestamp(row.updated_at) ?? "",
      });
    }
  } catch {
    coachNotesByActivity.clear();
  }

  const notes: CoachSharedActivityNote[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const note = asString(row.note, 4_000);
    const activityId = asString(row.activity_id, 80);
    if (!note || !activityId) continue;
    const coachNote = coachNotesByActivity.get(activityId);
    notes.push({
      activityId,
      activityName: asString(row.activity_name, 160),
      activityDate: asString(row.activity_date, 40),
      note,
      updatedAt: asTimestamp(row.updated_at) ?? "",
      coachNote: coachNote?.note ?? null,
      coachNoteUpdatedAt: coachNote?.updatedAt ?? null,
    });
  }
  return notes;
}

/** Save or update this coach's note on one athlete activity. */
export async function saveCoachActivityNote(input: {
  coachAccountId: string;
  athletePublicId: string;
  activityId: string;
  note: string;
  activityName: string;
  activityDate: string;
}): Promise<{ activityId: string; note: string; updatedAt: string }> {
  const athlete = await resolveAcceptedAthlete({
    coachAccountId: input.coachAccountId,
    athletePublicId: input.athletePublicId,
  });
  const note = input.note.trim().slice(0, 4_000);
  if (!note) {
    throw new CoachStoreError(400, "validation_error", "Write a note first.", "note");
  }
  const now = new Date().toISOString();
  const rows = await rest<CoachNoteRow[]>("mytempo_activity_coach_notes", {
    method: "POST",
    query: {
      on_conflict: "athlete_account_id,activity_id,coach_account_id",
      select: COACH_NOTE_COLUMNS,
    },
    prefer: "resolution=merge-duplicates,return=representation",
    body: {
      athlete_account_id: athlete.id,
      activity_id: input.activityId,
      coach_account_id: input.coachAccountId,
      note,
      activity_name: input.activityName.trim().slice(0, 160),
      activity_date: input.activityDate.trim().slice(0, 40),
      updated_at: now,
      read_at: null,
    },
  });
  const row = Array.isArray(rows) ? rows[0] : null;
  return {
    activityId: input.activityId,
    note,
    updatedAt: asTimestamp(row?.updated_at) ?? now,
  };
}

/** Coach notes on one activity for the athlete, newest first. */
export async function listCoachNotesForAthlete(input: {
  athleteAccountId: string;
  activityId: string;
}): Promise<ActivityCoachNote[]> {
  const rows = await rest<CoachNoteRow[]>("mytempo_activity_coach_notes", {
    query: {
      select: COACH_NOTE_COLUMNS,
      athlete_account_id: `eq.${input.athleteAccountId}`,
      activity_id: `eq.${input.activityId}`,
      order: "updated_at.desc",
      limit: "20",
    },
  });
  const list = Array.isArray(rows) ? rows : [];
  const coachIds = list
    .map((row) => asString(row.coach_account_id, 40))
    .filter(isUuid);
  const refs = await accountRefsByIds(coachIds);
  const notes: ActivityCoachNote[] = [];
  for (const row of list) {
    const note = asString(row.note, 4_000);
    if (!note) continue;
    const coach = refs.get(asString(row.coach_account_id, 40));
    notes.push({
      activityId: asString(row.activity_id, 80) || input.activityId,
      note,
      coachName: coach?.name ?? "Your coach",
      createdAt: asTimestamp(row.created_at) ?? "",
      updatedAt: asTimestamp(row.updated_at) ?? "",
      readAt: asTimestamp(row.read_at),
    });
  }
  return notes;
}

/** Activity IDs with at least one unread coach note for the athlete. */
export async function listUnreadCoachNoteActivityIds(
  athleteAccountId: string,
): Promise<string[]> {
  const rows = await rest<CoachNoteRow[]>("mytempo_activity_coach_notes", {
    query: {
      select: "activity_id",
      athlete_account_id: `eq.${athleteAccountId}`,
      read_at: "is.null",
      limit: "500",
    },
  });
  const active = new Set<string>();
  for (const row of Array.isArray(rows) ? rows : []) {
    const activityId = asString(row.activity_id, 80);
    if (activityId) active.add(activityId);
  }
  return Array.from(active);
}

/** Mark every coach note on one activity as read for the athlete. */
export async function markCoachActivityNotesRead(input: {
  athleteAccountId: string;
  activityId: string;
}): Promise<void> {
  await rest<null>("mytempo_activity_coach_notes", {
    method: "PATCH",
    query: {
      athlete_account_id: `eq.${input.athleteAccountId}`,
      activity_id: `eq.${input.activityId}`,
      read_at: "is.null",
    },
    prefer: "return=minimal",
    body: { read_at: new Date().toISOString() },
  });
}

/**
 * Planned activities this coach added for any accepted athlete in a date
 * range. Each item carries the athlete's public ID and name for the coach
 * calendar.
 */
export async function listCoachCalendarPlan(input: {
  coachAccountId: string;
  from: DateKey;
  to: DateKey;
}): Promise<CoachCalendarEvent[]> {
  const links = await rest<LinkRow[]>("mytempo_coach_athletes", {
    query: {
      select: "athlete_account_id",
      coach_account_id: `eq.${input.coachAccountId}`,
      status: "eq.accepted",
      limit: "200",
    },
  });
  const athleteIds = Array.from(
    new Set(
      (Array.isArray(links) ? links : [])
        .map((row) => asString(row.athlete_account_id, 40))
        .filter(isUuid),
    ),
  );
  if (athleteIds.length === 0) return [];

  const [rows, refs] = await Promise.all([
    rest<CoachEventRow[]>("mytempo_coach_events", {
      query: {
        select: EVENT_COLUMNS,
        coach_account_id: `eq.${input.coachAccountId}`,
        athlete_account_id: `in.(${athleteIds.join(",")})`,
        order: "created_at.desc",
        limit: "500",
      },
    }),
    accountRefsByIds(athleteIds),
  ]);
  const events: CoachCalendarEvent[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const planned = toCoachEvent(row);
    if (!planned) continue;
    const athlete = refs.get(asString(row.athlete_account_id, 40));
    if (!athlete) continue;
    const touchesRange = getEventCoveredDays(planned.event).some(
      (day) => day >= input.from && day <= input.to,
    );
    if (!touchesRange) continue;
    events.push({
      ...planned,
      athlete: { publicId: athlete.publicId, name: athlete.name },
    });
  }
  return events.sort(
    (a, b) =>
      a.event.startDateLocal.localeCompare(b.event.startDateLocal) ||
      a.athlete.name.localeCompare(b.athlete.name) ||
      a.id.localeCompare(b.id),
  );
}

/* -------------------------------------------------------------------------- */
/* Athlete activities shared with a coach                                     */
/* -------------------------------------------------------------------------- */

type CoachActivityRow = {
  account_id?: unknown;
  activity_id?: unknown;
  activity_name?: unknown;
  activity_type?: unknown;
  start_date_local?: unknown;
  day?: unknown;
  distance_meters?: unknown;
  moving_time_seconds?: unknown;
  average_heart_rate?: unknown;
  training_load?: unknown;
};

const ACTIVITY_COLUMNS =
  "account_id,activity_id,activity_name,activity_type,start_date_local,day,distance_meters,moving_time_seconds,average_heart_rate,training_load";

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** True when at least one athlete accepted this account as their coach. */
export async function hasAcceptedCoach(
  athleteAccountId: string,
): Promise<boolean> {
  const rows = await rest<{ id?: unknown }[]>("mytempo_coach_athletes", {
    query: {
      select: "id",
      athlete_account_id: `eq.${athleteAccountId}`,
      status: "eq.accepted",
      limit: "1",
    },
  });
  return Array.isArray(rows) && rows.length > 0;
}

/**
 * Upsert activity summaries the signed-in athlete shares with their accepted
 * coaches. Only activity IDs the athlete sends are written; older rows stay
 * so a coach can still see past weeks in the calendar.
 */
export async function saveCoachAthleteActivities(input: {
  athleteAccountId: string;
  activities: readonly CoachActivityShareItem[];
}): Promise<number> {
  if (input.activities.length === 0) return 0;
  const now = new Date().toISOString();
  const rows = input.activities.map((activity) => ({
    account_id: input.athleteAccountId,
    activity_id: activity.activityId,
    activity_name: activity.name,
    activity_type: activity.type ?? "",
    start_date_local: activity.startDateLocal,
    day: activity.startDateLocal.slice(0, 10),
    distance_meters: activity.distanceMeters ?? null,
    moving_time_seconds: activity.movingTimeSeconds ?? null,
    average_heart_rate: activity.averageHeartRate ?? null,
    training_load: activity.trainingLoad ?? null,
    updated_at: now,
  }));
  await rest<null>("mytempo_coach_athlete_activities", {
    method: "POST",
    query: { on_conflict: "account_id,activity_id" },
    body: rows,
    prefer: "resolution=merge-duplicates,return=minimal",
  });
  return rows.length;
}

/**
 * Completed activities that accepted athletes shared with this coach, in a
 * date range. Each item carries the athlete's public ID and name for the
 * coach calendar.
 */
export async function listCoachCalendarActivities(input: {
  coachAccountId: string;
  from: DateKey;
  to: DateKey;
}): Promise<CoachCalendarActivity[]> {
  const links = await rest<LinkRow[]>("mytempo_coach_athletes", {
    query: {
      select: "athlete_account_id",
      coach_account_id: `eq.${input.coachAccountId}`,
      status: "eq.accepted",
      limit: "200",
    },
  });
  const athleteIds = Array.from(
    new Set(
      (Array.isArray(links) ? links : [])
        .map((row) => asString(row.athlete_account_id, 40))
        .filter(isUuid),
    ),
  );
  if (athleteIds.length === 0) return [];

  const [rows, refs] = await Promise.all([
    rest<CoachActivityRow[]>("mytempo_coach_athlete_activities", {
      query: {
        select: ACTIVITY_COLUMNS,
        account_id: `in.(${athleteIds.join(",")})`,
        day: `gte.${input.from}`,
        order: "day.asc,start_date_local.asc",
        limit: "2000",
      },
    }),
    accountRefsByIds(athleteIds),
  ]);
  const activities: CoachCalendarActivity[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const day = asString(row.day, 10);
    const activityId = asString(row.activity_id, 120);
    if (!isValidDateKey(day) || day > input.to || !activityId) continue;
    const athlete = refs.get(asString(row.account_id, 40));
    if (!athlete) continue;
    const startDateLocal =
      asString(row.start_date_local, 40) || `${day}T00:00:00`;
    activities.push({
      id: `${athlete.publicId}:${activityId}`,
      activityId,
      name: asString(row.activity_name, 200) || "Activity",
      type: asString(row.activity_type, 80) || null,
      startDateLocal,
      day,
      distanceMeters: asFiniteNumber(row.distance_meters),
      movingTimeSeconds: asFiniteNumber(row.moving_time_seconds),
      averageHeartRate: asFiniteNumber(row.average_heart_rate),
      trainingLoad: asFiniteNumber(row.training_load),
      athlete: { publicId: athlete.publicId, name: athlete.name },
    });
  }
  return activities.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      a.startDateLocal.localeCompare(b.startDateLocal) ||
      a.athlete.name.localeCompare(b.athlete.name) ||
      a.activityId.localeCompare(b.activityId),
  );
}

/** Add one planned activity for several accepted athletes in one write. */
export async function createCoachEvents(input: {
  coachAccountId: string;
  athletePublicIds: readonly string[];
  event: EventWriteInput;
}): Promise<CoachPlannedEvent[]> {
  const publicIds = Array.from(new Set(input.athletePublicIds));
  const athletes = await Promise.all(
    publicIds.map((athletePublicId) =>
      resolveAcceptedAthlete({
        coachAccountId: input.coachAccountId,
        athletePublicId,
      }),
    ),
  );
  const inserted = await rest<CoachEventRow[]>("mytempo_coach_events", {
    method: "POST",
    prefer: "return=representation",
    body: athletes.map((athlete) => ({
      coach_account_id: input.coachAccountId,
      athlete_account_id: athlete.id,
      payload: input.event,
    })),
  });
  const saved = (Array.isArray(inserted) ? inserted : [])
    .map(toCoachEvent)
    .filter((event): event is CoachPlannedEvent => event !== null);
  if (saved.length !== athletes.length) {
    throw new CoachStoreError(
      502,
      "coach_store_error",
      "Coaching storage did not save the planned activity. Try again.",
    );
  }
  return saved;
}

export async function createCoachEvent(input: {
  coachAccountId: string;
  athletePublicId: string;
  event: EventWriteInput;
}): Promise<CoachPlannedEvent> {
  const [saved] = await createCoachEvents({
    coachAccountId: input.coachAccountId,
    athletePublicIds: [input.athletePublicId],
    event: input.event,
  });
  if (!saved) {
    throw new CoachStoreError(
      502,
      "coach_store_error",
      "Coaching storage did not save the planned activity. Try again.",
    );
  }
  return saved;
}

export async function updateCoachEvent(input: {
  coachAccountId: string;
  eventId: string;
  event: EventWriteInput;
}): Promise<CoachPlannedEvent> {
  if (!isUuid(input.eventId)) {
    throw new CoachStoreError(
      404,
      "not_found",
      "That planned activity was not found.",
    );
  }
  const updated = await rest<CoachEventRow[]>("mytempo_coach_events", {
    method: "PATCH",
    query: {
      id: `eq.${input.eventId}`,
      coach_account_id: `eq.${input.coachAccountId}`,
      select: EVENT_COLUMNS,
    },
    prefer: "return=representation",
    body: { payload: input.event, updated_at: new Date().toISOString() },
  });
  const saved = toCoachEvent(Array.isArray(updated) ? updated[0] : null);
  if (!saved) {
    throw new CoachStoreError(
      404,
      "not_found",
      "That planned activity was not found.",
    );
  }
  return saved;
}

export async function deleteCoachEvent(input: {
  coachAccountId: string;
  eventId: string;
}): Promise<void> {
  if (!isUuid(input.eventId)) {
    throw new CoachStoreError(
      404,
      "not_found",
      "That planned activity was not found.",
    );
  }
  await rest<null>("mytempo_coach_events", {
    method: "DELETE",
    query: {
      id: `eq.${input.eventId}`,
      coach_account_id: `eq.${input.coachAccountId}`,
    },
    prefer: "return=minimal",
  });
}

/**
 * Planned activities from accepted coaches, shaped as read-only calendar
 * events for the athlete's calendar. Each event carries the coach name.
 */
export async function listCoachCalendarEvents(input: {
  athleteAccountId: string;
  from: DateKey;
  to: DateKey;
}): Promise<CalendarEventSummary[]> {
  const links = await rest<LinkRow[]>("mytempo_coach_athletes", {
    query: {
      select: "coach_account_id,athlete_account_id",
      athlete_account_id: `eq.${input.athleteAccountId}`,
      status: "eq.accepted",
      limit: "100",
    },
  });
  const coachIds = Array.from(
    new Set(
      (Array.isArray(links) ? links : [])
        .map((row) => asString(row.coach_account_id, 40))
        .filter(isUuid),
    ),
  );
  if (coachIds.length === 0) return [];

  const rows = await rest<CoachEventRow[]>("mytempo_coach_events", {
    query: {
      select: EVENT_COLUMNS,
      athlete_account_id: `eq.${input.athleteAccountId}`,
      coach_account_id: `in.(${coachIds.join(",")})`,
      order: "created_at.desc",
      limit: "500",
    },
  });
  const refs = await accountRefsByIds(coachIds);
  const events: CalendarEventSummary[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const planned = toCoachEvent(row);
    if (!planned) continue;
    const coach = refs.get(asString(row.coach_account_id, 40));
    if (!coach) continue;
    const event: CalendarEventSummary = {
      id: `coach:${planned.id}`,
      startDateLocal: planned.event.startDateLocal,
      endDateLocal: planned.event.endDateLocal,
      category: planned.event.category,
      type: planned.event.type,
      name: planned.event.name,
      description: planned.event.description,
      plannedTimeSeconds: planned.event.plannedTimeSeconds,
      plannedDistanceMeters: planned.event.plannedDistanceMeters,
      plannedLoad: planned.event.plannedLoad,
      canEdit: false,
      fromCoach: { name: coach.name, publicId: coach.publicId },
    };
    const touchesRange = getEventCoveredDays(event).some(
      (day) => day >= input.from && day <= input.to,
    );
    if (touchesRange) events.push(event);
  }
  return events.sort(
    (a, b) =>
      (a.startDateLocal ?? "").localeCompare(b.startDateLocal ?? "") ||
      a.id.localeCompare(b.id),
  );
}

/* -------------------------------------------------------------------------- */
/* Coach workout library                                                      */
/* -------------------------------------------------------------------------- */

type CoachWorkoutRow = {
  id?: unknown;
  name?: unknown;
  form?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
};

const WORKOUT_COLUMNS = "id,name,form,created_at,updated_at";

function toCoachWorkout(
  row: CoachWorkoutRow | null | undefined,
): WorkoutLibraryEntry | null {
  if (!row) return null;
  const id = asString(row.id, 40);
  if (!isUuid(id)) return null;
  const parsed = workoutFormSchema.safeParse(row.form);
  if (!parsed.success) return null;
  const name = asString(row.name, 120) || parsed.data.name.trim() || "Untitled workout";
  return {
    id,
    name,
    savedAt: asTimestamp(row.updated_at) ?? asTimestamp(row.created_at) ?? "",
    form: { ...parsed.data, name },
  };
}

export async function listCoachWorkouts(
  coachAccountId: string,
): Promise<WorkoutLibraryEntry[]> {
  const rows = await rest<CoachWorkoutRow[]>("mytempo_coach_workouts", {
    query: {
      select: WORKOUT_COLUMNS,
      coach_account_id: `eq.${coachAccountId}`,
      order: "updated_at.desc",
      limit: "200",
    },
  });
  return (Array.isArray(rows) ? rows : [])
    .map(toCoachWorkout)
    .filter((entry): entry is WorkoutLibraryEntry => entry !== null);
}

export async function saveCoachWorkout(input: {
  coachAccountId: string;
  form: unknown;
  id?: string;
}): Promise<WorkoutLibraryEntry> {
  const now = new Date().toISOString();
  if (input.id !== undefined && !isUuid(input.id)) {
    throw new CoachStoreError(
      400,
      "validation_error",
      "Choose a saved workout to update.",
      "id",
    );
  }
  const entry = createWorkoutLibraryEntry(input.form as never, {
    id: input.id ?? "new",
    now,
  });
  if (input.id) {
    const updated = await rest<CoachWorkoutRow[]>("mytempo_coach_workouts", {
      method: "PATCH",
      query: {
        id: `eq.${input.id}`,
        coach_account_id: `eq.${input.coachAccountId}`,
        select: WORKOUT_COLUMNS,
      },
      prefer: "return=representation",
      body: { name: entry.name, form: entry.form, updated_at: now },
    });
    const saved = toCoachWorkout(Array.isArray(updated) ? updated[0] : null);
    if (!saved) {
      throw new CoachStoreError(404, "not_found", "That saved workout was not found.");
    }
    return saved;
  }
  const inserted = await rest<CoachWorkoutRow[]>("mytempo_coach_workouts", {
    method: "POST",
    prefer: "return=representation",
    body: {
      coach_account_id: input.coachAccountId,
      name: entry.name,
      form: entry.form,
    },
  });
  const saved = toCoachWorkout(Array.isArray(inserted) ? inserted[0] : null);
  if (!saved) {
    throw new CoachStoreError(
      502,
      "coach_store_error",
      "Coaching storage did not save the workout. Try again.",
    );
  }
  return saved;
}

export async function deleteCoachWorkout(input: {
  coachAccountId: string;
  workoutId: string;
}): Promise<void> {
  if (!isUuid(input.workoutId)) {
    throw new CoachStoreError(404, "not_found", "That saved workout was not found.");
  }
  await rest<null>("mytempo_coach_workouts", {
    method: "DELETE",
    query: {
      id: `eq.${input.workoutId}`,
      coach_account_id: `eq.${input.coachAccountId}`,
    },
    prefer: "return=minimal",
  });
}

/* -------------------------------------------------------------------------- */
/* Direct messages between a coach and an athlete                             */
/* -------------------------------------------------------------------------- */

type DirectMessageRow = {
  id?: unknown;
  coach_account_id?: unknown;
  athlete_account_id?: unknown;
  sender_account_id?: unknown;
  sender_public_id?: unknown;
  sender_name?: unknown;
  body?: unknown;
  created_at?: unknown;
};

const DIRECT_MESSAGE_COLUMNS =
  "id,coach_account_id,athlete_account_id,sender_account_id,sender_public_id,sender_name,body,created_at";

function toDirectMessage(
  row: DirectMessageRow | null | undefined,
  viewerAccountId: string,
): ChatMessage | null {
  if (!row) return null;
  const id = asString(row.id, 40);
  const content = cleanMessageContent(row.body);
  if (!isUuid(id) || !content) return null;
  return {
    id,
    senderId: asString(row.sender_public_id, 20),
    senderName: cleanDisplayName(row.sender_name, "Member"),
    content,
    createdAt: asTimestamp(row.created_at) ?? "",
    mine: asString(row.sender_account_id, 40) === viewerAccountId,
    type: "TEXT",
  };
}

/**
 * Accepted coaching contacts for one account. A coach sees each accepted
 * athlete, and an athlete sees each accepted coach, with the latest message
 * as a preview.
 */
export async function listDirectContacts(
  accountId: string,
): Promise<DirectContact[]> {
  const [asCoach, asAthlete, messages] = await Promise.all([
    rest<LinkRow[]>("mytempo_coach_athletes", {
      query: {
        select: "coach_account_id,athlete_account_id,accepted_at,created_at",
        coach_account_id: `eq.${accountId}`,
        status: "eq.accepted",
        limit: "200",
      },
    }),
    rest<LinkRow[]>("mytempo_coach_athletes", {
      query: {
        select: "coach_account_id,athlete_account_id,accepted_at,created_at",
        athlete_account_id: `eq.${accountId}`,
        status: "eq.accepted",
        limit: "200",
      },
    }),
    rest<DirectMessageRow[]>("mytempo_direct_messages", {
      query: {
        select: DIRECT_MESSAGE_COLUMNS,
        or: `(coach_account_id.eq.${accountId},athlete_account_id.eq.${accountId})`,
        order: "created_at.desc",
        limit: "400",
      },
    }),
  ]);

  type ContactSeed = {
    coachAccountId: string;
    athleteAccountId: string;
    peerAccountId: string;
    role: "coach" | "athlete";
    since: string | null;
  };
  const seeds = new Map<string, ContactSeed>();
  for (const row of Array.isArray(asCoach) ? asCoach : []) {
    const athleteId = asString(row.athlete_account_id, 40);
    if (!isUuid(athleteId) || athleteId === accountId) continue;
    seeds.set(`${accountId}:${athleteId}`, {
      coachAccountId: accountId,
      athleteAccountId: athleteId,
      peerAccountId: athleteId,
      role: "athlete",
      since: asTimestamp(row.accepted_at) ?? asTimestamp(row.created_at),
    });
  }
  for (const row of Array.isArray(asAthlete) ? asAthlete : []) {
    const coachId = asString(row.coach_account_id, 40);
    if (!isUuid(coachId) || coachId === accountId) continue;
    const key = `${coachId}:${accountId}`;
    if (seeds.has(key)) continue;
    seeds.set(key, {
      coachAccountId: coachId,
      athleteAccountId: accountId,
      peerAccountId: coachId,
      role: "coach",
      since: asTimestamp(row.accepted_at) ?? asTimestamp(row.created_at),
    });
  }
  if (seeds.size === 0) return [];

  const latestByPair = new Map<string, DirectMessageRow>();
  for (const row of Array.isArray(messages) ? messages : []) {
    const pairKey = `${asString(row.coach_account_id, 40)}:${asString(row.athlete_account_id, 40)}`;
    if (!latestByPair.has(pairKey)) latestByPair.set(pairKey, row);
  }

  const refs = await accountRefsByIds(
    Array.from(seeds.values()).map((seed) => seed.peerAccountId),
  );
  const contacts: DirectContact[] = [];
  for (const seed of seeds.values()) {
    const ref = refs.get(seed.peerAccountId);
    if (!ref) continue;
    const latest = latestByPair.get(
      `${seed.coachAccountId}:${seed.athleteAccountId}`,
    );
    const lastBody = latest ? cleanMessageContent(latest.body) : "";
    contacts.push({
      id: ref.publicId,
      name: ref.name,
      role: seed.role,
      preview: lastBody
        ? lastBody.replace(/\s+/g, " ").slice(0, 160)
        : null,
      lastSenderName: latest
        ? cleanDisplayName(latest.sender_name, "Member")
        : null,
      updatedAt: asTimestamp(latest?.created_at) ?? seed.since,
    });
  }
  return contacts.sort(
    (a, b) =>
      (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") ||
      a.name.localeCompare(b.name),
  );
}

async function resolveDirectPair(input: {
  accountId: string;
  contactPublicId: string;
}): Promise<{
  contact: AccountRef;
  coachAccountId: string;
  athleteAccountId: string;
}> {
  const contact = await findAccountRefByPublicId(input.contactPublicId);
  if (!contact) {
    throw new CoachStoreError(404, "not_found", "That contact was not found.");
  }
  if (contact.id === input.accountId) {
    throw new CoachStoreError(
      400,
      "validation_error",
      "Choose a coach or athlete to message.",
    );
  }
  const [asCoach, asAthlete] = await Promise.all([
    rest<LinkRow[]>("mytempo_coach_athletes", {
      query: {
        select: "id",
        coach_account_id: `eq.${input.accountId}`,
        athlete_account_id: `eq.${contact.id}`,
        status: "eq.accepted",
        limit: "1",
      },
    }),
    rest<LinkRow[]>("mytempo_coach_athletes", {
      query: {
        select: "id",
        coach_account_id: `eq.${contact.id}`,
        athlete_account_id: `eq.${input.accountId}`,
        status: "eq.accepted",
        limit: "1",
      },
    }),
  ]);
  if (Array.isArray(asCoach) && asCoach.length > 0) {
    return {
      contact,
      coachAccountId: input.accountId,
      athleteAccountId: contact.id,
    };
  }
  if (Array.isArray(asAthlete) && asAthlete.length > 0) {
    return {
      contact,
      coachAccountId: contact.id,
      athleteAccountId: input.accountId,
    };
  }
  throw new CoachStoreError(
    403,
    "forbidden",
    "You can message a coach or athlete after they accept the coaching link.",
  );
}

/** Latest 100 direct messages between two linked accounts, oldest first. */
export async function listDirectMessages(input: {
  accountId: string;
  contactPublicId: string;
}): Promise<ChatMessage[]> {
  const pair = await resolveDirectPair(input);
  const rows = await rest<DirectMessageRow[]>("mytempo_direct_messages", {
    query: {
      select: DIRECT_MESSAGE_COLUMNS,
      coach_account_id: `eq.${pair.coachAccountId}`,
      athlete_account_id: `eq.${pair.athleteAccountId}`,
      order: "created_at.desc",
      limit: "100",
    },
  });
  return (Array.isArray(rows) ? rows : [])
    .map((row) => toDirectMessage(row, input.accountId))
    .filter((message): message is ChatMessage => message !== null)
    .reverse();
}

export async function sendDirectMessage(input: {
  sender: { accountId: string; publicId: string; name: string };
  toPublicId: string;
  content: string;
}): Promise<ChatMessage> {
  const pair = await resolveDirectPair({
    accountId: input.sender.accountId,
    contactPublicId: input.toPublicId,
  });
  const body = cleanMessageContent(input.content);
  const inserted = await rest<DirectMessageRow[]>("mytempo_direct_messages", {
    method: "POST",
    prefer: "return=representation",
    body: {
      coach_account_id: pair.coachAccountId,
      athlete_account_id: pair.athleteAccountId,
      sender_account_id: input.sender.accountId,
      sender_public_id: input.sender.publicId,
      sender_name: cleanDisplayName(input.sender.name, "Member"),
      body,
    },
  });
  const message = toDirectMessage(
    Array.isArray(inserted) ? inserted[0] : null,
    input.sender.accountId,
  );
  if (!message) {
    throw new CoachStoreError(
      502,
      "coach_store_error",
      "Coaching storage did not save the message. Try again.",
    );
  }
  return message;
}
