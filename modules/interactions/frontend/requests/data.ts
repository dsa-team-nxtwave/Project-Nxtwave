/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

import "server-only";
import type { Pool } from "pg";
import { authMode } from "@/common/auth/config";
import type { Db } from "@/common/auth/core/db";
import { platformRole } from "@/common/auth/core/sessions";
import { isAdminRole, type SessionUser } from "@/common/auth/roles";
import type { StudentUser } from "@/common/auth/student/session";
import { getDb } from "@/common/db/pool";
import { can, COOLDOWN_DAYS, MAX_POSTPONE_DAYS } from "./lib/lifecycle";
import {
  MAX_TOPICS,
  MIN_REASON,
  OPEN_STATUSES,
  REQUEST_STATUSES,
  type Allowed,
  type AssignmentRecord,
  type RefusalRecord,
  type StatusChange,
  type StudentRating,
  type Done,
  type ErrorCode,
  type Fail,
  type Feedback,
  type NotTakenKind,
  type PerformanceTag,
  type QueueItem,
  type TeamRow,
  type CooldownRow,
  type Performance,
  type PerfRow,
  type ExceptionRow,
  type RequestDetail,
  type RequestEvent,
  type RequestStatus,
  type RaiseStudent,
  type Slot,
  type StaffRaiseOptions,
  type StudentRequest,
  type StudentView,
  type TopicChoice,
} from "./lib/types";

/*
 * Interaction requests: every query and rule (platform/db/core/migrations/20261130000001).
 *
 * Who sees a request (scopeSql, used by every read and write):
 *   - the student who raised it (student functions, keyed by their own session, never by an id they send)
 *   - its POC (sdi_id), and the Senior SDI copied onto it (senior_id)
 *   - a success coach, for the students they coach (read-only)
 *   - admins and super admins: everything
 * A request outside your scope is "not found", so nothing about it leaks.
 *
 * Every change runs in one transaction that says who is acting (app.* settings), so the triggers write
 * core.change_log; each request also gets an entry in core.interaction_request_events. Rows that can be
 * raced (a slot's seats, a request's state) are locked with SELECT … FOR UPDATE first.
 */

const IST_NOW = "(now() AT TIME ZONE 'Asia/Kolkata')";

class RequestError extends Error {
  constructor(public readonly fail: Fail) {
    super(fail.error);
  }
}
const fail = (code: ErrorCode, error: string): Fail => ({ ok: false, code, error });
const stop = (code: ErrorCode, error: string): never => {
  throw new RequestError(fail(code, error));
};
const noDb = () => fail("NO_DATABASE", "Interaction requests need the database.");
export const requestsAvailable = () => authMode() === "database";

/** The tables the feature needs; histories are read-only for the app (the database writes them). */
export const REQUEST_TABLES: { name: string; write: boolean }[] = [
  { name: "student_clearance", write: true },
  { name: "interaction_slots", write: true },
  { name: "interaction_requests", write: true },
  { name: "interaction_request_topics", write: true },
  { name: "interaction_request_events", write: true },
  { name: "interaction_feedback", write: true },
  { name: "interaction_request_status_history", write: false },
  { name: "interaction_request_assignments", write: false },
  { name: "interaction_refusal_approvals", write: false },
  { name: "interaction_cooldown_exceptions", write: true },
  { name: "interaction_student_ratings", write: true },
  { name: "interaction_request_escalations", write: false },
];
/** Run in this order on a database that has neither. */
export const REQUESTS_MIGRATIONS = [
  "platform/db/core/migrations/20261130000001_interaction_requests.sql",
  "platform/db/core/migrations/20261201000001_interaction_request_lifecycle.sql",
  "platform/db/core/migrations/20261202000001_interaction_request_escalations.sql",
];

/**
 * Whether this database is ready for interaction requests: the migration's tables exist, and the
 * role the app connects as may read and write them. The pages show what is missing instead of failing.
 */
export type RequestsSetup = { ready: true } | { ready: false; role: string; missingTables: string[]; noAccess: string[] };

export async function requestsSetup(): Promise<RequestsSetup> {
  const { rows } = await getDb().query<{ name: string; present: boolean; usable: boolean | null; role: string }>(
    `SELECT t.name, to_regclass('core.' || t.name) IS NOT NULL AS present,
            CASE WHEN to_regclass('core.' || t.name) IS NULL THEN NULL
                 -- each one separately: with a list, has_table_privilege is true when ANY of them is held
                 ELSE has_table_privilege(current_user, 'core.' || t.name, 'SELECT')
                      AND (NOT t.write OR (has_table_privilege(current_user, 'core.' || t.name, 'INSERT')
                                           AND has_table_privilege(current_user, 'core.' || t.name, 'UPDATE'))) END AS usable,
            current_user AS role
     FROM unnest($1::text[], $2::boolean[]) AS t(name, write)`,
    [REQUEST_TABLES.map((t) => t.name), REQUEST_TABLES.map((t) => t.write)],
  );
  const missingTables = rows.filter((r) => !r.present).map((r) => r.name);
  const noAccess = rows.filter((r) => r.present && !r.usable).map((r) => r.name);
  return missingTables.length || noAccess.length ? { ready: false, role: rows[0]?.role ?? "", missingTables, noAccess } : { ready: true };
}

type Person = { kind: "staff"; user: SessionUser } | { kind: "student"; student: StudentUser };
/** "system": changes nobody made by hand (a postponed time coming round). */
type Actor = Person | { kind: "system" };

/** One transaction that tells the change log who is acting. Errors thrown as RequestError come back as a Fail. */
async function tx<T>(actor: Actor, work: (db: Db) => Promise<T>): Promise<T | Fail> {
  const client = await (getDb() as unknown as Pool).connect();
  try {
    await client.query("BEGIN");
    const who =
      actor.kind === "staff"
        ? { id: /^\d+$/.test(actor.user.id) ? actor.user.id : "", niat: "", name: actor.user.name, email: actor.user.email, role: actor.user.role, detail: "interaction requests" }
        : actor.kind === "student"
          ? { id: "", niat: actor.student.niatId, name: actor.student.name, email: "", role: "student", detail: `student portal · ${actor.student.niatId}` }
          : { id: "", niat: "", name: "System", email: "", role: "system", detail: "interaction requests (automatic)" };
    await client.query(
      `SELECT set_config('app.source', 'ui', true), set_config('app.source_detail', $1, true), set_config('app.actor_staff_id', $2, true),
              set_config('app.actor_name', $3, true), set_config('app.actor_email', $4, true), set_config('app.actor_role', $5, true),
              set_config('app.actor_niat_id', $6, true), set_config('app.request_reason', '', true)`,
      [who.detail, who.id, who.name, who.email, who.role, who.niat],
    );
    const result = await work(client as unknown as Db);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    if (err instanceof RequestError) return err.fail;
    const pg = err as { code?: string; constraint?: string };
    if (pg.code === "23505" && pg.constraint === "interaction_requests_one_open") return fail("ALREADY_OPEN", "You already have an open request. Cancel it or wait until it's done.");
    if (pg.code === "23P01") return fail("INVALID", "That time overlaps another slot of the same person.");
    // The database's lifecycle check (core.check_interaction_transition): someone else moved it first.
    if (pg.code === "23514" && /is not allowed/.test(String((err as Error).message))) return fail("BAD_STATE", "This request has moved on. Refresh and try again.");
    throw err;
  } finally {
    client.release();
  }
}

const staffId = (user: SessionUser) => (/^\d+$/.test(user.id) ? user.id : null);

/** Why the next status change or handover happens (kept in the status / assignment history). */
async function because(db: Db, reason: string) {
  await db.query("SELECT set_config('app.request_reason', $1, true)", [reason.slice(0, 1000)]);
}

/**
 * Postponed requests whose time has come go back to RAISED. There is no background job: this runs
 * before the queues and the student's page are read (a cheap check first, a write only when needed).
 */
async function resumeDue() {
  const { rows } = await getDb().query<{ due: boolean }>(
    "SELECT EXISTS (SELECT 1 FROM core.interaction_requests WHERE status = 'postponed' AND postponed_until <= now()) AS due",
  );
  if (!rows[0]?.due) return;
  await tx({ kind: "system" }, async (db) => {
    await because(db, "The postponed time was reached");
    await db.query("UPDATE core.interaction_requests SET status = 'requested' WHERE status = 'postponed' AND postponed_until <= now()");
  });
}

/**
 * An admin who manages Senior SDIs (core.staff.manager_id, migration 20261203000001) can look at just
 * their teams ("My Senior SDIs"): the page passes the user with managerOf set. Lists, counts, slots,
 * cooldowns and performance then cover those teams; opening or acting on any request stays as before.
 */
export type Viewer = SessionUser & { managerOf?: string[] };
const managed = (user: SessionUser): string[] | null => {
  const m = (user as Viewer).managerOf;
  return isAdminRole(user.role) && m && m.length ? m : null;
};

/** The active Senior SDIs this admin manages (none before the migration, or for anyone else). */
export async function managedSeniors(user: SessionUser): Promise<{ id: string; name: string }[]> {
  if (!requestsAvailable() || !isAdminRole(user.role) || !staffId(user)) return [];
  // to_jsonb: keeps working (as "manages nobody") before the manager_id column exists
  const { rows } = await getDb().query<{ id: string; name: string }>(
    `SELECT s.id::text, s.name FROM core.staff s
     WHERE to_jsonb(s)->>'manager_id' = $1 AND s.active AND s.left_on IS NULL AND s.deleted_at IS NULL ORDER BY s.name`,
    [staffId(user)],
  );
  return rows;
}

/** The WHERE condition limiting requests (alias) to the ones this staff member may see. */
function scopeSql(user: SessionUser, alias: string, params: unknown[]): string {
  if (isAdminRole(user.role)) {
    const m = managed(user);
    if (!m) return "TRUE";
    params.push(m);
    return `(${alias}.senior_id = ANY($${params.length}::bigint[]) OR ${alias}.sdi_id = ANY($${params.length}::bigint[]))`;
  }
  const id = staffId(user);
  if (!id) return "FALSE";
  params.push(id);
  const p = `$${params.length}::bigint`;
  if (user.role === "senior_instructor") return `(${alias}.senior_id = ${p} OR ${alias}.sdi_id = ${p})`;
  if (user.role === "instructor") return `${alias}.sdi_id = ${p}`;
  if (user.role === "success_coach")
    return `${alias}.niat_id IN (SELECT a.niat_id FROM core.student_assignments a WHERE a.kind = 'coach' AND a.to_date IS NULL AND a.staff_id = ${p})`;
  return "FALSE";
}

// ---------------------------------------------------------------- reading requests

/**
 * Still waiting (nobody pressed Start) although its booked slot has ended (IST). Nothing closes it
 * automatically: staff see it flagged, the student is told, and the POC records the outcome as usual.
 */
const SLOT_PASSED_SQL = `(q.status IN ('requested', 'ready') AND q.slot_id IS NOT NULL AND EXISTS (
  SELECT 1 FROM core.interaction_slots ps WHERE ps.id = q.slot_id AND (ps.slot_date + ps.end_time) < ${IST_NOW}))`;

/** One row per request with everything a queue card needs (the queue position is among the POC's waiting requests). */
const ITEM_SQL = `
SELECT q.id::text, q.niat_id, s.full_name AS student_name, q.level, q.sdi_id::text, sdi.name AS sdi_name, q.senior_id::text, sen.name AS senior_name,
       q.slot_id::text, sl.slot_date::text AS slot_date, to_char(sl.start_time, 'HH24:MI') AS slot_start, to_char(sl.end_time, 'HH24:MI') AS slot_end,
       q.status, q.sdi_outcome, q.not_taken_kind, q.sdi_reason, q.interaction_id, q.approval_status, q.approval_reason, q.student_note,
       q.requested_at, q.ready_at, q.started_at, q.outcome_at, q.closed_at, q.postponed_until, q.postpone_reason,
       rb.name AS raised_by,
       COALESCE((SELECT json_agg(json_build_object('subtopicId', t.subtopic_id, 'level', t.level, 'topic', t.topic, 'subtopic', t.subtopic) ORDER BY t.position)
                 FROM core.interaction_request_topics t WHERE t.request_id = q.id), '[]') AS topics,
       EXISTS (SELECT 1 FROM core.interaction_feedback f WHERE f.request_id = q.id) AS has_feedback,
       (SELECT count(*)::int FROM core.interaction_request_events e WHERE e.request_id = q.id) AS events,
       ${SLOT_PASSED_SQL} AS slot_passed,
       CASE WHEN q.status IN ('requested', 'ready') THEN (
         SELECT count(*)::int + 1 FROM core.interaction_requests o LEFT JOIN core.interaction_slots os ON os.id = o.slot_id
         WHERE o.sdi_id = q.sdi_id AND o.status IN ('requested', 'ready') AND o.id <> q.id
           AND (CASE WHEN o.status = 'ready' THEN 0 ELSE 1 END, COALESCE(os.slot_date + os.start_time, o.requested_at AT TIME ZONE 'Asia/Kolkata'), o.id)
             < (CASE WHEN q.status = 'ready' THEN 0 ELSE 1 END, COALESCE(sl.slot_date + sl.start_time, q.requested_at AT TIME ZONE 'Asia/Kolkata'), q.id)
       ) END AS position
FROM core.interaction_requests q
JOIN core.students s ON s.niat_id = q.niat_id
JOIN core.staff sdi ON sdi.id = q.sdi_id
LEFT JOIN core.staff sen ON sen.id = q.senior_id
-- Who raised it for the student (core.interaction_requests.raised_by_staff_id, 20261213000001); read through
-- to_jsonb so lists still load on a database without that column yet.
LEFT JOIN core.staff rb ON rb.id = (to_jsonb(q) ->> 'raised_by_staff_id')::bigint
LEFT JOIN core.interaction_slots sl ON sl.id = q.slot_id`;

type ItemRow = {
  id: string;
  niat_id: string;
  student_name: string;
  level: number | null;
  sdi_id: string;
  sdi_name: string;
  senior_id: string | null;
  senior_name: string | null;
  slot_id: string | null;
  slot_date: string | null;
  slot_start: string | null;
  slot_end: string | null;
  status: RequestStatus;
  sdi_outcome: QueueItem["outcome"];
  not_taken_kind: NotTakenKind | null;
  sdi_reason: string | null;
  interaction_id: string | null;
  approval_status: QueueItem["approval"];
  approval_reason: string | null;
  student_note: string;
  requested_at: Date;
  ready_at: Date | null;
  started_at: Date | null;
  outcome_at: Date | null;
  closed_at: Date | null;
  postponed_until: Date | null;
  postpone_reason: string | null;
  raised_by: string | null;
  topics: QueueItem["topics"];
  has_feedback: boolean;
  events: number;
  slot_passed: boolean;
  position: number | null;
};

const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);

function toItem(r: ItemRow): QueueItem {
  return {
    id: r.id,
    niatId: r.niat_id,
    studentName: r.student_name,
    level: r.level,
    topics: r.topics,
    sdiId: r.sdi_id,
    sdiName: r.sdi_name,
    seniorId: r.senior_id,
    seniorName: r.senior_name,
    slot: r.slot_id && r.slot_date ? { id: r.slot_id, date: r.slot_date, start: r.slot_start ?? "", end: r.slot_end ?? "" } : null,
    status: r.status,
    outcome: r.sdi_outcome,
    notTakenKind: r.not_taken_kind,
    reason: r.sdi_reason,
    interactionId: r.interaction_id,
    approval: r.approval_status,
    approvalReason: r.approval_reason,
    note: r.student_note,
    requestedAt: iso(r.requested_at)!,
    readyAt: iso(r.ready_at),
    startedAt: iso(r.started_at),
    outcomeAt: iso(r.outcome_at),
    closedAt: iso(r.closed_at),
    position: r.position,
    hasFeedback: r.has_feedback,
    events: r.events,
    slotPassed: r.slot_passed,
    postponedUntil: iso(r.postponed_until),
    postponeReason: r.postpone_reason,
    raisedBy: r.raised_by,
    inactiveSince: null,
  };
}

/** Staff queues. Each tab is a fixed set of states; scope always applies. */
export type QueueQuery = {
  tab: "upcoming" | "ongoing" | "fulfilled" | "approvals" | "team" | "closed" | "inprogress" | "nottaken" | "history" | "inactive";
  /** Fulfilled tab: also approved Not taken / No-show (and cancelled). */
  allClosed?: boolean;
};

const TAB_STATUSES: Record<QueueQuery["tab"], RequestStatus[]> = {
  upcoming: ["requested", "ready", "postponed"],
  ongoing: ["in_progress", "pending_approval"],
  fulfilled: ["completed"],
  approvals: ["pending_approval"],
  team: ["requested", "ready", "in_progress", "pending_approval", "postponed"],
  closed: ["completed", "not_taken", "no_show", "cancelled"],
  /** SDI sections: being taken now; refusals (waiting for approval, or approved); everything. */
  inprogress: ["in_progress"],
  nottaken: ["pending_approval", "not_taken", "no_show"],
  history: ["requested", "ready", "in_progress", "pending_approval", "completed", "not_taken", "no_show", "postponed", "cancelled"],
  /** Open requests with no action for INACTIVE_HOURS (see core.interaction_inactive_requests). */
  inactive: ["requested", "ready", "in_progress", "pending_approval", "postponed"],
};

/** No action on an open request for this long: the Senior SDI is told (core.escalate_inactive_interaction_requests, run by pg_cron). */
export const INACTIVE_HOURS = 48;

/** Inactive requests (all of them; callers apply scope): id → since when. */
async function inactiveSince(db: Db): Promise<Map<string, string>> {
  const { rows } = await db.query<{ request_id: string; anchor_at: Date }>("SELECT request_id::text, anchor_at FROM core.interaction_inactive_requests($1)", [INACTIVE_HOURS]);
  return new Map(rows.map((r) => [r.request_id, iso(r.anchor_at)!]));
}

export async function listQueue(user: SessionUser, query: QueueQuery): Promise<QueueItem[]> {
  if (!requestsAvailable()) return [];
  await resumeDue();
  const params: unknown[] = [];
  const where = [scopeSql(user, "q", params)];
  const inactive = query.tab === "inactive" ? await inactiveSince(getDb()) : null;
  if (inactive) {
    params.push([...inactive.keys()]);
    where.push(`q.id = ANY($${params.length}::bigint[])`);
  }
  const statuses = query.tab === "fulfilled" && query.allClosed ? TAB_STATUSES.closed : TAB_STATUSES[query.tab];
  params.push(statuses);
  where.push(`q.status = ANY($${params.length}::text[])`);
  // Pending approvals: the ones this person approves (their team's, or for admins every one).
  if (query.tab === "approvals" && !isAdminRole(user.role)) {
    params.push(staffId(user));
    where.push(`q.senior_id = $${params.length}::bigint`);
  }
  const order =
    query.tab === "upcoming" || query.tab === "team"
      ? "ORDER BY slot_passed DESC, q.sdi_id, position NULLS LAST, q.requested_at"
      : query.tab === "fulfilled" || query.tab === "closed" || query.tab === "nottaken" || query.tab === "history"
        ? "ORDER BY COALESCE(q.closed_at, q.updated_at) DESC LIMIT 200"
        : "ORDER BY COALESCE(q.outcome_at, q.started_at, q.requested_at)";
  const { rows } = await getDb().query<ItemRow>(`${ITEM_SQL} WHERE ${where.join(" AND ")} ${order}`, params);
  const items = rows.map(toItem);
  if (!inactive) return items;
  // Longest without action first.
  return items.map((i) => ({ ...i, inactiveSince: inactive.get(i.id) ?? null })).sort((a, b) => (a.inactiveSince ?? "").localeCompare(b.inactiveSince ?? ""));
}

/** Inactive requests in this person's scope (Senior SDIs and admins). */
export async function inactiveCount(user: SessionUser): Promise<number> {
  if (!requestsAvailable() || !(isAdminRole(user.role) || user.role === "senior_instructor")) return 0;
  const params: unknown[] = [INACTIVE_HOURS];
  const { rows } = await getDb().query<{ n: number }>(
    `SELECT count(*)::int AS n FROM core.interaction_requests q JOIN core.interaction_inactive_requests($1) ia ON ia.request_id = q.id WHERE ${scopeSql(user, "q", params)}`,
    params,
  );
  return rows[0]?.n ?? 0;
}

/**
 * A Senior SDI's team at a glance: one row per SDI who reports to them (and themselves), with their
 * open work, inactive requests and the last 7 days' outcomes. Admins see every POC.
 */
export async function teamOverview(user: SessionUser): Promise<TeamRow[]> {
  if (!requestsAvailable() || !(isAdminRole(user.role) || user.role === "senior_instructor")) return [];
  const admin = isAdminRole(user.role);
  const { rows } = await getDb().query<{
    id: string;
    name: string;
    waiting: number;
    in_progress: number;
    pending: number;
    inactive: number;
    completed: number;
    not_taken: number;
  }>(
    `WITH team AS (
       SELECT s.id, s.name FROM core.staff s
       WHERE s.active AND s.left_on IS NULL AND s.deleted_at IS NULL
         AND (${admin ? "EXISTS (SELECT 1 FROM core.staff_roles r WHERE r.staff_id = s.id AND r.module = 'platform' AND r.role IN ('instructor', 'senior_instructor'))" : "s.senior_id = $1::bigint OR s.id = $1::bigint"})
     ), ia AS (SELECT request_id FROM core.interaction_inactive_requests($2))
     SELECT t.id::text, t.name,
            count(*) FILTER (WHERE q.status IN ('requested', 'ready', 'postponed'))::int AS waiting,
            count(*) FILTER (WHERE q.status = 'in_progress')::int AS in_progress,
            count(*) FILTER (WHERE q.status = 'pending_approval')::int AS pending,
            count(*) FILTER (WHERE q.id IN (SELECT request_id FROM ia))::int AS inactive,
            count(*) FILTER (WHERE q.status = 'completed' AND q.closed_at > now() - interval '7 days')::int AS completed,
            count(*) FILTER (WHERE q.status IN ('not_taken', 'no_show') AND q.closed_at > now() - interval '7 days')::int AS not_taken
     FROM team t LEFT JOIN core.interaction_requests q ON q.sdi_id = t.id
     GROUP BY t.id, t.name ORDER BY t.name`,
    admin ? [null, INACTIVE_HOURS] : [staffId(user), INACTIVE_HOURS],
  );
  return rows.map((r) => ({
    sdiId: r.id,
    sdiName: r.name,
    self: r.id === user.id,
    waiting: r.waiting,
    inProgress: r.in_progress,
    pendingApproval: r.pending,
    inactive: r.inactive,
    completed7d: r.completed,
    notTaken7d: r.not_taken,
  }));
}

/** How many requests wait for this person's approval (the tab badge). */
export async function pendingApprovalCount(user: SessionUser): Promise<number> {
  if (!requestsAvailable() || !(isAdminRole(user.role) || user.role === "senior_instructor")) return 0;
  const params: unknown[] = [];
  const mine = isAdminRole(user.role) ? scopeSql(user, "interaction_requests", params) : (params.push(staffId(user)), `senior_id = $1::bigint`);
  const { rows } = await getDb().query<{ n: number }>(`SELECT count(*)::int AS n FROM core.interaction_requests WHERE status = 'pending_approval' AND ${mine}`, params);
  return rows[0]?.n ?? 0;
}

/** Waiting requests in this person's scope whose slot ended without being started (Senior SDIs and admins). */
export async function slotPassedCount(user: SessionUser): Promise<number> {
  if (!requestsAvailable() || !(isAdminRole(user.role) || user.role === "senior_instructor")) return 0;
  const params: unknown[] = [];
  const { rows } = await getDb().query<{ n: number }>(
    `SELECT count(*)::int AS n FROM core.interaction_requests q WHERE ${scopeSql(user, "q", params)} AND ${SLOT_PASSED_SQL}`,
    params,
  );
  return rows[0]?.n ?? 0;
}

/**
 * Raised for the student by a staff member ("Request a student"), not by the student. Read through to_jsonb so it
 * also works on a database without raised_by_staff_id yet (migration 20261213000001): there nothing matches.
 */
const RAISED_BY_STAFF_SQL = "(to_jsonb(q) ->> 'raised_by_staff_id') IS NOT NULL";

/** Admins: requests SDIs raised for their students (in the admin's scope): how many in all, and how many still open. */
export async function staffRaisedCount(user: SessionUser): Promise<{ total: number; open: number }> {
  if (!requestsAvailable() || !isAdminRole(user.role)) return { total: 0, open: 0 };
  const params: unknown[] = [];
  const scope = scopeSql(user, "q", params);
  params.push([...OPEN_STATUSES]);
  const { rows } = await getDb().query<{ total: number; open: number }>(
    `SELECT count(*)::int AS total, count(*) FILTER (WHERE q.status::text = ANY($${params.length}::text[]))::int AS open
     FROM core.interaction_requests q WHERE ${scope} AND ${RAISED_BY_STAFF_SQL}`,
    params,
  );
  return { total: rows[0]?.total ?? 0, open: rows[0]?.open ?? 0 };
}

/**
 * Admin / super admin table: server-side filters and paging. POC, Senior SDI, status, outcome,
 * approval and level each take one value or several, comma-separated ("requested,postponed"): any of
 * them matches. Different filters narrow each other.
 */
export type AdminFilter = {
  sdi?: string;
  senior?: string;
  from?: string; // datetime-local, IST
  to?: string;
  status?: string;
  outcome?: string;
  approval?: string;
  hasResponse?: "yes" | "no";
  hasFeedback?: "yes" | "no";
  level?: string;
  topic?: string;
  /** "staff": an SDI raised it for the student; "student": the student raised it. */
  raised?: string;
  q?: string;
  page?: number;
};
export const ADMIN_PAGE = 25;

export async function adminList(user: SessionUser, f: AdminFilter): Promise<{ rows: QueueItem[]; total: number; page: number; pageCount: number }> {
  if (!requestsAvailable() || !isAdminRole(user.role)) return { rows: [], total: 0, page: 1, pageCount: 1 };
  await resumeDue();
  const params: unknown[] = [];
  const where: string[] = [scopeSql(user, "q", params)];
  const add = (sql: (p: string) => string, value: unknown) => {
    params.push(value);
    where.push(sql(`$${params.length}`));
  };
  // One filter with several values: any of them. `special` values (e.g. "none") bring their own condition.
  const anyOf = (value: string | undefined, ok: (v: string) => boolean, list: (p: string) => string, special: Record<string, string> = {}) => {
    const picked = [...new Set((value ?? "").split(",").map((v) => v.trim()))];
    const plain = picked.filter((v) => !(v in special) && ok(v));
    const parts = picked.filter((v) => v in special).map((v) => special[v]);
    if (plain.length) {
      params.push(plain);
      parts.push(list(`$${params.length}`));
    }
    if (parts.length) where.push(parts.length === 1 ? parts[0] : `(${parts.join(" OR ")})`);
  };
  const id = (v: string) => /^\d+$/.test(v);
  anyOf(f.sdi, id, (p) => `q.sdi_id = ANY(${p}::bigint[])`);
  anyOf(f.senior, id, (p) => `q.senior_id = ANY(${p}::bigint[])`, { none: "q.senior_id IS NULL" });
  if (f.from && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(f.from)) add((p) => `q.requested_at >= (${p}::timestamp AT TIME ZONE 'Asia/Kolkata')`, f.from);
  if (f.to && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(f.to))
    add((p) => (f.to!.includes("T") ? `q.requested_at <= (${p}::timestamp AT TIME ZONE 'Asia/Kolkata')` : `q.requested_at < ((${p}::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')`), f.to);
  anyOf(f.status, (v) => (REQUEST_STATUSES as readonly string[]).includes(v), (p) => `q.status::text = ANY(${p}::text[])`, { slot_passed: SLOT_PASSED_SQL });
  anyOf(f.outcome, (v) => v === "taken" || v === "not_taken", (p) => `q.sdi_outcome::text = ANY(${p}::text[])`, { none: "q.sdi_outcome IS NULL" });
  anyOf(f.approval, (v) => v === "pending" || v === "approved" || v === "rejected", (p) => `q.approval_status::text = ANY(${p}::text[])`);
  if (f.hasResponse) {
    where.push(
      `${f.hasResponse === "yes" ? "" : "NOT "}EXISTS (SELECT 1 FROM core.interaction_request_events e WHERE e.request_id = q.id AND e.author_staff_id IS NOT NULL AND e.kind <> 'status')`,
    );
  }
  if (f.hasFeedback) where.push(`${f.hasFeedback === "yes" ? "" : "NOT "}EXISTS (SELECT 1 FROM core.interaction_feedback fb WHERE fb.request_id = q.id)`);
  anyOf(f.level, (v) => /^\d{1,2}$/.test(v), (p) => `q.level = ANY(${p}::smallint[])`);
  if (f.topic?.trim())
    add((p) => `EXISTS (SELECT 1 FROM core.interaction_request_topics t WHERE t.request_id = q.id AND (t.topic ILIKE ${p} OR t.subtopic ILIKE ${p}))`, `%${f.topic.trim()}%`);
  if (f.raised === "staff") where.push(RAISED_BY_STAFF_SQL);
  else if (f.raised === "student") where.push(`NOT ${RAISED_BY_STAFF_SQL}`);
  if (f.q?.trim()) add((p) => `(q.niat_id ILIKE ${p} OR s.full_name ILIKE ${p})`, `%${f.q.trim()}%`);

  const base = `FROM core.interaction_requests q JOIN core.students s ON s.niat_id = q.niat_id WHERE ${where.join(" AND ")}`;
  const { rows: count } = await getDb().query<{ n: number }>(`SELECT count(*)::int AS n ${base}`, params);
  const total = count[0]?.n ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / ADMIN_PAGE));
  const page = Math.min(Math.max(1, f.page ?? 1), pageCount);
  const { rows } = await getDb().query<ItemRow>(
    `${ITEM_SQL} WHERE q.id IN (SELECT q.id ${base} ORDER BY q.requested_at DESC, q.id DESC LIMIT ${ADMIN_PAGE} OFFSET ${(page - 1) * ADMIN_PAGE})
     ORDER BY q.requested_at DESC, q.id DESC`,
    params,
  );
  return { rows: rows.map(toItem), total, page, pageCount };
}

/** People for the admin filters and slot forms: POCs (instructors and senior instructors) and Senior SDIs. */
export async function staffChoices(): Promise<{ pocs: { id: string; name: string }[]; seniors: { id: string; name: string }[] }> {
  if (!requestsAvailable()) return { pocs: [], seniors: [] };
  const rows = await activeStaff(getDb());
  return {
    pocs: rows.filter((r) => r.role === "instructor" || r.role === "senior_instructor").map(({ id, name }) => ({ id, name })),
    seniors: rows.filter((r) => r.role === "senior_instructor").map(({ id, name }) => ({ id, name })),
  };
}

async function activeStaff(db: Db) {
  const { rows } = await db.query<{ id: string; name: string; senior_id: string | null; roles: { module: string; role: string }[] }>(
    `SELECT s.id::text, s.name, s.senior_id::text,
            COALESCE((SELECT json_agg(json_build_object('module', r.module, 'role', r.role)) FROM core.staff_roles r WHERE r.staff_id = s.id), '[]') AS roles
     FROM core.staff s WHERE s.active AND s.left_on IS NULL ORDER BY s.name`,
  );
  return rows.map((r) => ({ id: r.id, name: r.name, seniorId: r.senior_id, role: platformRole(r.roles) }));
}

/** The approver of a request: its Senior SDI, or (with none, or anyway) an admin. */
const isApprover = (user: SessionUser, r: { senior_id: string | null }) => isAdminRole(user.role) || (user.role === "senior_instructor" && !!r.senior_id && r.senior_id === user.id);
/** Who works a request: its POC, or its approver. Coaches only read. */
const canWork = (user: SessionUser, r: { sdi_id: string; senior_id: string | null }) =>
  user.role !== "success_coach" && (r.sdi_id === user.id || isApprover(user, r));

/**
 * People a request can be handed to: any active POC (SDI or Senior SDI), also outside the team. For a
 * Senior SDI their own team (and themselves) comes first; others are marked "other team".
 */
async function reassignTargets(db: Db, user: SessionUser, r: { sdi_id: string }): Promise<{ id: string; name: string }[]> {
  const staff = (await activeStaff(db)).filter((s) => (s.role === "instructor" || s.role === "senior_instructor") && s.id !== r.sdi_id);
  if (isAdminRole(user.role)) return staff.map(({ id, name }) => ({ id, name }));
  const mine = (s: { id: string; seniorId: string | null }) => s.id === user.id || s.seniorId === user.id;
  return [
    ...staff.filter(mine).map(({ id, name }) => ({ id, name })),
    ...staff.filter((s) => !mine(s)).map(({ id, name }) => ({ id, name: `${name} (other team)` })),
  ];
}

/**
 * Who the request's own SDI can hand it to: the support instructors of the student's hall right now
 * (core.hall_staff, kind "support", matched on the student's college and hall: the Support POCs Instructor
 * Status shows, active and not deleted, and not left), not the SDI themselves.
 */
async function hallSupportTargets(db: Db, r: { niat_id: string; sdi_id: string }): Promise<{ id: string; name: string }[]> {
  const { rows: ready } = await db.query<{ ok: boolean }>("SELECT to_regclass('core.hall_staff') IS NOT NULL AS ok");
  if (!ready[0]?.ok) return [];
  const { rows } = await db.query<{ id: string; name: string; hall: string }>(
    `SELECT st.id::text, st.name, s.hall
     FROM core.students s
     JOIN core.hall_staff h ON h.college = s.college AND h.hall = s.hall AND h.kind = 'support'
     JOIN core.staff st ON st.id = h.staff_id AND st.active AND st.left_on IS NULL AND st.deleted_at IS NULL
     WHERE upper(s.niat_id) = upper($1) AND st.id <> $2::bigint
     ORDER BY st.name`,
    [r.niat_id, r.sdi_id],
  );
  return rows.map(({ id, name, hall }) => ({ id, name: `${name} (support, ${hall})` }));
}

/** The student's college and hall ("BITS · Hall 2"), to say which hall has no Support POC. */
async function studentHall(db: Db, niatId: string): Promise<string> {
  const { rows } = await db.query<{ college: string | null; hall: string | null }>("SELECT college, hall FROM core.students WHERE upper(niat_id) = upper($1)", [niatId]);
  const r = rows[0];
  return r?.hall?.trim() ? `${r.college ?? ""} · ${r.hall}`.replace(/^ · /, "") : "";
}

/** The request's own SDI (not as its approver), who may hand it to their hall's support instructor with a reason. */
const ownSdi = (user: SessionUser, r: { sdi_id: string; senior_id: string | null }) =>
  user.role === "instructor" && r.sdi_id === user.id && !isApprover(user, r);

/** One request with its history and feedback (staff only; internal entries included). */
export async function getRequest(user: SessionUser, id: string): Promise<RequestDetail | null> {
  if (!requestsAvailable() || !/^\d+$/.test(id)) return null;
  await resumeDue();
  const params: unknown[] = [id];
  const { rows } = await getDb().query<ItemRow>(`${ITEM_SQL} WHERE q.id = $1::bigint AND ${scopeSql(user, "q", params)}`, params);
  if (!rows[0]) return null;
  const db = getDb();
  const { rows: idle } = await db.query<{ anchor_at: Date }>("SELECT anchor_at FROM core.interaction_inactive_requests($1) WHERE request_id = $2::bigint", [INACTIVE_HOURS, id]);
  const item = { ...toItem(rows[0]), inactiveSince: iso(idle[0]?.anchor_at ?? null) };
  const [{ rows: ev }, { rows: fb }, { rows: asg }, { rows: hist }, { rows: ref }, { rows: rating }] = await Promise.all([
    db.query<{ id: string; created_at: Date; author_name: string; author_role: string; kind: RequestEvent["kind"]; message: string; internal: boolean }>(
      "SELECT id::text, created_at, author_name, author_role, kind, message, internal FROM core.interaction_request_events WHERE request_id = $1::bigint ORDER BY created_at, id",
      [id],
    ),
    db.query<{ id: string; created_at: Date; author: string; tag: PerformanceTag; student_message: string; internal_note: string }>(
      `SELECT f.id::text, f.created_at, st.name AS author, f.tag, f.student_message, f.internal_note
       FROM core.interaction_feedback f JOIN core.staff st ON st.id = f.author_staff_id WHERE f.request_id = $1::bigint ORDER BY f.created_at`,
      [id],
    ),
    db.query<{ sdi_id: string; sdi_name: string; senior_name: string | null; assigned_at: Date; ended_at: Date | null; by: string | null; reason: string }>(
      `SELECT a.sdi_id::text, sdi.name AS sdi_name, sen.name AS senior_name, a.assigned_at, a.ended_at, a.assigned_by_name AS by, a.reason
       FROM core.interaction_request_assignments a JOIN core.staff sdi ON sdi.id = a.sdi_id LEFT JOIN core.staff sen ON sen.id = a.senior_id
       WHERE a.request_id = $1::bigint ORDER BY a.assigned_at, a.id`,
      [id],
    ),
    db.query<{ from_status: RequestStatus | null; to_status: RequestStatus; changed_at: Date; by: string | null; reason: string }>(
      `SELECT from_status, to_status, changed_at, actor_name AS by, reason FROM core.interaction_request_status_history
       WHERE request_id = $1::bigint ORDER BY changed_at, id`,
      [id],
    ),
    db.query<{ not_taken_kind: NotTakenKind; reason: string; requested_at: Date; decision: RefusalRecord["decision"]; decided_by: string | null; decided_at: Date | null; remark: string | null; handed_to: string | null }>(
      `SELECT r.not_taken_kind, r.reason, r.requested_at, r.decision, d.name AS decided_by, r.decided_at, r.remark, h.name AS handed_to
       FROM core.interaction_refusal_approvals r LEFT JOIN core.staff d ON d.id = r.decided_by LEFT JOIN core.staff h ON h.id = r.handed_to
       WHERE r.request_id = $1::bigint ORDER BY r.requested_at, r.id`,
      [id],
    ),
    db.query<{ rating: number; comment: string; created_at: Date }>("SELECT rating, comment, created_at FROM core.interaction_student_ratings WHERE request_id = $1::bigint", [id]),
  ]);
  const r = { sdi_id: item.sdiId, senior_id: item.seniorId };
  const work = canWork(user, r) && !user.viewedBy;
  const approver = isApprover(user, r) && !user.viewedBy;
  const allowed: Allowed = {
    start: work && can("start", item.status),
    markTaken: work && can("taken", item.status),
    markNotTaken: work && can("refuse", item.status),
    decide: approver && item.status === "pending_approval",
    feedback: approver && (item.status === "completed" || (item.status === "pending_approval" && item.outcome === "taken")),
    note: user.role !== "success_coach" && !user.viewedBy,
    postpone: work && can("postpone", item.status),
    remind: approver && (OPEN_STATUSES as RequestStatus[]).includes(item.status) && item.sdiId !== user.id,
    delete: isAdminRole(user.role) && !user.viewedBy,
    reassignTo:
      approver && (item.status === "pending_approval" || can("reassign", item.status))
        ? await reassignTargets(db, user, r)
        : !user.viewedBy && ownSdi(user, r) && can("reassign", item.status)
          ? await hallSupportTargets(db, { niat_id: item.niatId, sdi_id: item.sdiId })
          : [],
    reassignReason: !approver && ownSdi(user, r),
    reassignHint: null,
  };
  // The SDI's own waiting request with nobody to hand it to: say why, instead of hiding the button.
  if (allowed.reassignReason && !user.viewedBy && can("reassign", item.status) && !allowed.reassignTo.length) {
    const hall = await studentHall(db, item.niatId);
    allowed.reassignHint = hall
      ? `No Support POC is listed for ${hall} (see Instructor Availability Status). An admin adds one in Staff; until then, ask your Senior SDI to hand it over.`
      : "This student has no hall on record, so there is no Support POC to hand it to. Ask your Senior SDI to hand it over.";
  }
  return {
    item,
    events: ev.map((e) => ({ id: e.id, at: iso(e.created_at)!, author: e.author_name, role: e.author_role, kind: e.kind, message: e.message, internal: e.internal })),
    feedback: fb.map((f): Feedback => ({ id: f.id, at: iso(f.created_at)!, author: f.author, tag: f.tag, studentMessage: f.student_message, internalNote: f.internal_note })),
    allowed,
    assignments: asg.map((a): AssignmentRecord => ({ sdiId: a.sdi_id, sdiName: a.sdi_name, seniorName: a.senior_name, assignedAt: iso(a.assigned_at)!, endedAt: iso(a.ended_at), by: a.by, reason: a.reason })),
    statusHistory: hist.map((h): StatusChange => ({ from: h.from_status, to: h.to_status, at: iso(h.changed_at)!, by: h.by, reason: h.reason })),
    refusals: ref.map((x): RefusalRecord => ({
      kind: x.not_taken_kind,
      reason: x.reason,
      requestedAt: iso(x.requested_at)!,
      decision: x.decision,
      decidedBy: x.decided_by,
      decidedAt: iso(x.decided_at),
      remark: x.remark,
      handedTo: x.handed_to,
    })),
    studentRating: rating[0] ? { rating: rating[0].rating, comment: rating[0].comment, at: iso(rating[0].created_at)! } : null,
  };
}

// ---------------------------------------------------------------- staff changes

type Locked = { id: string; niat_id: string; status: RequestStatus; sdi_id: string; senior_id: string | null; slot_id: string | null; sdi_outcome: string | null; not_taken_kind: NotTakenKind | null };

/** The request, locked for this transaction, if this person may see it. */
async function lock(db: Db, user: SessionUser, id: string): Promise<Locked> {
  if (!/^\d+$/.test(id)) stop("NOT_FOUND", "That request doesn't exist (or isn't yours to see).");
  const params: unknown[] = [id];
  const { rows } = await db.query<Locked>(
    `SELECT q.id::text, q.niat_id, q.status, q.sdi_id::text, q.senior_id::text, q.slot_id::text, q.sdi_outcome, q.not_taken_kind
     FROM core.interaction_requests q WHERE q.id = $1::bigint AND ${scopeSql(user, "q", params)} FOR UPDATE OF q`,
    params,
  );
  return rows[0] ?? stop("NOT_FOUND", "That request doesn't exist (or isn't yours to see).");
}

async function event(db: Db, requestId: string, who: Person, kind: RequestEvent["kind"], message: string, internal: boolean) {
  const staff = who.kind === "staff";
  await db.query(
    `INSERT INTO core.interaction_request_events (request_id, author_staff_id, author_niat_id, author_name, author_role, kind, message, internal)
     VALUES ($1::bigint, $2::bigint, $3, $4, $5, $6, $7, $8)`,
    [
      requestId,
      staff ? staffId(who.user) : null,
      staff ? null : who.student.niatId,
      staff ? who.user.name : who.student.name,
      staff ? who.user.role : "student",
      kind,
      message.slice(0, 2000),
      internal,
    ],
  );
}

/**
 * An in-app message (the existing Messages inbox and bell) from "Interaction requests" to staff. Never to
 * the person acting, never to anyone inactive. It sits in a savepoint: if it fails, the action itself
 * still goes through and the error is only logged.
 */
/** Where a notification opens: the request itself on Interaction requests. */
const requestLink = (id: string) => `/interaction-requests?request=${id}`;

async function notify(db: Db, to: (string | null)[], actor: Actor, subject: string, body: string, link?: string) {
  const self = actor.kind === "staff" ? staffId(actor.user) : null;
  const ids = [...new Set(to.filter((id): id is string => !!id && /^\d+$/.test(id) && id !== self))];
  if (!ids.length) return;
  await db.query("SAVEPOINT notify");
  try {
    await db.query(
      `WITH r AS (
         SELECT s.id FROM core.staff s WHERE s.id = ANY($1::bigint[]) AND s.active AND s.left_on IS NULL AND s.deleted_at IS NULL
       ), m AS (
         INSERT INTO core.messages (sender_staff_id, sender_name, subject, body, priority, require_ack, also_email, audience, audience_label)
         SELECT NULL, 'Interaction requests', $2, $3, 'normal', false, false, $4::jsonb, 'Interaction requests (automatic)'
         WHERE EXISTS (SELECT 1 FROM r) RETURNING id
       )
       INSERT INTO core.message_recipients (message_id, staff_id) SELECT m.id, r.id FROM m CROSS JOIN r`,
      [ids, subject.slice(0, 200), body.slice(0, 4000), JSON.stringify({ mode: "people", ids, source: "interaction_requests", ...(link ? { link } : {}) })],
    );
    await db.query("RELEASE SAVEPOINT notify");
  } catch (err) {
    await db.query("ROLLBACK TO SAVEPOINT notify");
    console.error("interaction requests: notification not sent", err);
  }
}

async function studentLabel(db: Db, niatId: string) {
  const { rows } = await db.query<{ full_name: string }>("SELECT full_name FROM core.students WHERE niat_id = $1", [niatId]);
  return `${rows[0]?.full_name ?? "A student"} (${niatId})`;
}

const OPEN_PAGE = "Open Interaction requests in NxtOne";

/** Gives a slot's seat back (a full slot opens again). */
async function releaseSeat(db: Db, slotId: string | null) {
  if (!slotId) return;
  await db.query(
    `UPDATE core.interaction_slots SET booked_count = booked_count - 1, status = CASE WHEN status = 'full' THEN 'open' ELSE status END
     WHERE id = $1::bigint AND booked_count > 0`,
    [slotId],
  );
}

function staffGuard(user: SessionUser): Fail | null {
  if (!requestsAvailable()) return noDb();
  if (user.viewedBy) return fail("FORBIDDEN", "Read-only while viewing as someone.");
  if (!staffId(user)) return fail("FORBIDDEN", "Sign in again.");
  return null;
}

/** Start: the POC (or their Senior SDI / an admin) picks the request up. Only one person wins a race. */
export async function startRequest(user: SessionUser, id: string): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  return tx({ kind: "staff", user }, async (db) => {
    const r = await lock(db, user, id);
    if (!canWork(user, r)) stop("FORBIDDEN", "Only the student's POC or their Senior SDI can start this.");
    if (!can("start", r.status)) stop("BAD_STATE", r.status === "in_progress" ? "Someone already started this request." : "This request can't be started any more.");
    await db.query(
      "UPDATE core.interaction_requests SET status = 'in_progress', started_by = $2::bigint, started_at = now(), approval_status = NULL, approval_reason = NULL WHERE id = $1::bigint",
      [id, user.id],
    );
    await event(db, id, { kind: "staff", user }, "status", "Started the interaction", false);
    return { ok: true as const, message: "Started. Log the interaction when it's done, or mark it not taken." };
  });
}

/**
 * Records the outcome. Taken (the interaction log is saved) completes the request at once. A refusal
 * (Not taken) from the POC waits for the Senior SDI; from the approver (Senior SDI or an admin) it is
 * approved at once, since nobody approves their own work.
 */
async function recordOutcome(
  db: Db,
  user: SessionUser,
  r: Locked,
  outcome: { kind: "taken"; interactionId: string } | { kind: "not_taken"; reason: string; notTaken: NotTakenKind },
): Promise<string> {
  const taken = outcome.kind === "taken";
  const direct = taken || isApprover(user, r);
  const finalStatus: RequestStatus = taken ? "completed" : outcome.notTaken === "no_show" ? "no_show" : "not_taken";
  await because(db, taken ? "Interaction logged" : outcome.reason);
  await db.query(
    `UPDATE core.interaction_requests
     SET sdi_outcome = $2, interaction_id = COALESCE($3, interaction_id), sdi_reason = $4, not_taken_kind = $5,
         outcome_by = $6::bigint, outcome_at = now(), started_by = COALESCE(started_by, $6::bigint), started_at = COALESCE(started_at, now()),
         status = $7, approval_status = $8, approval_reason = $9, approved_by = $10::bigint, approved_at = $11::timestamptz,
         closed_at = CASE WHEN $7 IN ('completed', 'not_taken', 'no_show') THEN now() ELSE NULL END
     WHERE id = $1::bigint`,
    [
      r.id,
      outcome.kind,
      outcome.kind === "taken" ? outcome.interactionId : null,
      outcome.kind === "not_taken" ? outcome.reason : null,
      outcome.kind === "not_taken" ? outcome.notTaken : null,
      user.id,
      direct ? finalStatus : "pending_approval",
      taken ? null : direct ? "approved" : "pending",
      taken || !direct ? null : `Recorded by ${user.name}`,
      taken || !direct ? null : user.id,
      taken || !direct ? null : new Date().toISOString(),
    ],
  );
  const what = outcome.kind === "taken" ? "Taken (interaction logged)" : `Not taken: ${outcome.reason}`;
  await event(db, r.id, { kind: "staff", user }, "sdi_outcome", what, true);
  // Only a refusal waits for approval now (Taken completes at once).
  if (!direct && outcome.kind === "not_taken" && r.senior_id) {
    const who = await studentLabel(db, r.niat_id);
    await notify(
      db,
      [r.senior_id],
      { kind: "staff", user },
      `Waiting for your approval: ${who}`,
      `${user.name} marked the interaction request of ${who} as Not taken.\nReason: ${outcome.reason}\n\n${OPEN_PAGE} → Pending approvals to approve or reject it.`,
      requestLink(r.id),
    );
  }
  if (direct) await event(db, r.id, { kind: "staff", user }, "status", outcome.kind === "taken" ? "Completed" : finalStatus === "no_show" ? "Missed (no-show)" : "Not taken", false);
  return taken ? "Recorded. The request is completed." : direct ? "Recorded and approved." : "Recorded. It now waits for the Senior SDI's approval.";
}

export async function markNotTaken(user: SessionUser, id: string, notTaken: NotTakenKind, reason: string): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  const text = reason.trim();
  if (text.length < MIN_REASON) return fail("INVALID", `Give a reason of at least ${MIN_REASON} characters.`);
  if (!["no_show", "unable", "other"].includes(notTaken)) return fail("INVALID", "Pick why it wasn't taken.");
  return tx({ kind: "staff", user }, async (db) => {
    const r = await lock(db, user, id);
    if (!canWork(user, r)) stop("FORBIDDEN", "Only the student's POC or their Senior SDI can record this.");
    if (!can("refuse", r.status)) stop("BAD_STATE", "This request already has an outcome.");
    return { ok: true as const, message: await recordOutcome(db, user, r, { kind: "not_taken", reason: text.slice(0, 1000), notTaken }) };
  });
}

/** Called right after the interaction log is saved from a request (Log interaction ?request=…). */
export async function markTaken(user: SessionUser, id: string, interactionId: string, niatId: string): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  if (!interactionId) return fail("INVALID", "Log the interaction first.");
  return tx({ kind: "staff", user }, async (db) => {
    const r = await lock(db, user, id);
    if (r.niat_id !== niatId.toUpperCase()) stop("INVALID", "That interaction is for a different student.");
    if (!canWork(user, r)) stop("FORBIDDEN", "Only the student's POC or their Senior SDI can record this.");
    if (!can("taken", r.status)) stop("BAD_STATE", "This request already has an outcome.");
    return { ok: true as const, message: await recordOutcome(db, user, r, { kind: "taken", interactionId }) };
  });
}

/** For the Log interaction page: the request being logged, if this person may mark it taken. */
export async function requestForLogging(user: SessionUser, id: string): Promise<QueueItem | null> {
  const detail = await getRequest(user, id);
  return detail?.allowed.markTaken ? detail.item : null;
}

/**
 * The Senior SDI's (or an admin's) decision on a pending outcome.
 * - approve Taken → Completed; approve Not taken (remark required) → Not taken / No-show, or with
 *   reassignTo → back to Ready under that person (open queue)
 * - reject (reason required) → Taken goes back to In progress, Not taken back to Ready
 */
export async function decide(user: SessionUser, id: string, decision: "approve" | "reject", reason: string, reassignTo: string | null = null): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  const text = reason.trim().slice(0, 1000);
  return tx({ kind: "staff", user }, async (db) => {
    const r = await lock(db, user, id);
    if (!isApprover(user, r)) stop("FORBIDDEN", r.senior_id ? "Only this POC's Senior SDI (or an admin) can approve." : "This POC has no Senior SDI, so an admin approves.");
    if (r.status !== "pending_approval") stop("BAD_STATE", "This request isn't waiting for approval.");
    const actor: Person = { kind: "staff", user };
    await because(db, text);
    if (decision === "reject" && reassignTo) {
      if (text.length < 3) stop("INVALID", "Say why you're rejecting it.");
      if (r.sdi_outcome !== "not_taken") stop("INVALID", "Only a refusal can be handed to someone else.");
      const target = (await reassignTargets(db, user, r)).find((t) => t.id === reassignTo) ?? stop("INVALID", "Pick an active SDI.");
      const t = (await activeStaff(db)).find((s) => s.id === target.id)!;
      const senior = t.role === "senior_instructor" ? t.id : (t.seniorId ?? null);
      await db.query(
        `UPDATE core.interaction_requests
         SET sdi_id = $2::bigint, senior_id = $3::bigint, status = 'ready', ready_at = now(), slot_id = NULL,
             approval_status = 'rejected', approval_reason = $4, approved_by = $5::bigint, approved_at = now(),
             sdi_outcome = NULL, sdi_reason = NULL, not_taken_kind = NULL, started_by = NULL, started_at = NULL, outcome_by = NULL, outcome_at = NULL
         WHERE id = $1::bigint`,
        [id, t.id, senior, text, user.id],
      );
      await releaseSeat(db, r.slot_id);
      await event(db, id, actor, "approval", `Rejected Not taken: ${text}`, true);
      await event(db, id, actor, "reassignment", `Handed to ${t.name}`, false);
      await notifyHandover(db, t.id, actor, r.niat_id, id);
      return { ok: true as const, message: `Rejected and handed to ${t.name}. It's in their queue as Ready.` };
    }
    if (decision === "reject") {
      if (text.length < 3) stop("INVALID", "Say why you're rejecting it.");
      const back = r.sdi_outcome === "taken" ? "in_progress" : "ready";
      await db.query(
        `UPDATE core.interaction_requests SET status = $2, approval_status = 'rejected', approval_reason = $3, approved_by = $4::bigint, approved_at = now(),
                sdi_outcome = NULL, sdi_reason = NULL, not_taken_kind = NULL, ready_at = CASE WHEN $2 = 'ready' THEN now() ELSE ready_at END
         WHERE id = $1::bigint`,
        [id, back, text, user.id],
      );
      await event(db, id, actor, "approval", `Rejected ${r.sdi_outcome === "taken" ? "Taken" : "Not taken"}: ${text}`, true);
      const who = await studentLabel(db, r.niat_id);
      await notify(
        db,
        [r.sdi_id],
        actor,
        `Outcome rejected: ${who}`,
        `${user.name} rejected your ${r.sdi_outcome === "taken" ? "Taken" : "Not taken"} outcome for ${who}.\nReason: ${text}\n\n${back === "ready" ? "It's back in your queue as Ready." : "It's back with you as In progress."} ${OPEN_PAGE} to resolve it.`,
        requestLink(id),
      );
      return { ok: true as const, message: back === "ready" ? "Rejected. It's back in the POC's queue." : "Rejected. It's back with the POC to resolve." };
    }
    if (r.sdi_outcome === "taken") {
      await db.query(
        "UPDATE core.interaction_requests SET status = 'completed', approval_status = 'approved', approval_reason = NULLIF($2, ''), approved_by = $3::bigint, approved_at = now(), closed_at = now() WHERE id = $1::bigint",
        [id, text, user.id],
      );
      await event(db, id, actor, "approval", `Approved Taken${text ? `: ${text}` : ""}`, true);
      await event(db, id, actor, "status", "Completed", false);
      return { ok: true as const, message: "Approved. The request is completed." };
    }
    if (text.length < 3) stop("INVALID", "Add a remark when approving a Not taken.");
    if (reassignTo) {
      const targets = await reassignTargets(db, user, r);
      const target = targets.find((t) => t.id === reassignTo) ?? stop("INVALID", "Pick someone from your team.");
      const staff = await activeStaff(db);
      const t = staff.find((s) => s.id === target.id)!;
      // The approver stays the target's Senior SDI (a Senior SDI taking it themselves approves their own outcome).
      const senior = t.role === "senior_instructor" ? t.id : (t.seniorId ?? null);
      await db.query(
        `UPDATE core.interaction_requests
         SET sdi_id = $2::bigint, senior_id = $3::bigint, status = 'ready', ready_at = now(), slot_id = NULL,
             sdi_outcome = NULL, sdi_reason = NULL, not_taken_kind = NULL, started_by = NULL, started_at = NULL, outcome_by = NULL, outcome_at = NULL,
             approval_status = NULL, approval_reason = NULL, approved_by = NULL, approved_at = NULL
         WHERE id = $1::bigint`,
        [id, t.id, senior],
      );
      await releaseSeat(db, r.slot_id);
      await event(db, id, actor, "approval", `Approved Not taken: ${text}`, true);
      await event(db, id, actor, "reassignment", `Handed to ${t.name}`, false);
      await notifyHandover(db, t.id, actor, r.niat_id, id);
      return { ok: true as const, message: `Approved and handed to ${t.name}. It's in their queue as Ready.` };
    }
    const final: RequestStatus = r.not_taken_kind === "no_show" ? "no_show" : "not_taken";
    await db.query(
      "UPDATE core.interaction_requests SET status = $2, approval_status = 'approved', approval_reason = $3, approved_by = $4::bigint, approved_at = now(), closed_at = now() WHERE id = $1::bigint",
      [id, final, text, user.id],
    );
    await event(db, id, actor, "approval", `Approved Not taken: ${text}`, true);
    await event(db, id, actor, "status", final === "no_show" ? "Missed (no-show)" : "Not taken", false);
    return { ok: true as const, message: "Approved. The request is closed as not taken." };
  });
}

async function notifyHandover(db: Db, to: string, actor: Person, niatId: string, requestId: string, reason = "") {
  if (actor.kind !== "staff") return;
  const who = await studentLabel(db, niatId);
  const why = reason.trim() ? `\n\nReason: ${reason.trim()}` : "";
  await notify(db, [to], actor, `Request handed to you: ${who}`, `${actor.user.name} handed the interaction request of ${who} to you. It's in your queue as Ready.${why}\n\n${OPEN_PAGE} → Upcoming to pick it up.`, requestLink(requestId));
}

/**
 * Admins and super admins delete a request: it and everything kept with it (topics, history, feedback,
 * the student's rating) go; a booked slot gets its seat back. The interaction log, if one was saved,
 * stays. The database records the deletion in the change log (migration 20261206000001).
 */
export async function deleteRequest(user: SessionUser, id: string): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  if (!isAdminRole(user.role)) return fail("FORBIDDEN", "Only admins can delete an interaction request.");
  return tx({ kind: "staff", user }, async (db) => {
    const r = await lock(db, user, id);
    if ((OPEN_STATUSES as RequestStatus[]).includes(r.status)) await releaseSeat(db, r.slot_id);
    await db.query("DELETE FROM core.interaction_requests WHERE id = $1::bigint", [id]);
    return { ok: true as const, message: "Request deleted." };
  });
}

/** A Senior SDI (or an admin) nudges the responsible SDI: an in-app message, and a line in the request's history. */
export async function remindSdi(user: SessionUser, id: string): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  return tx({ kind: "staff", user }, async (db) => {
    const r = await lock(db, user, id);
    if (!isApprover(user, r)) stop("FORBIDDEN", "Only the Senior SDI or an admin can send a reminder.");
    if (!(OPEN_STATUSES as RequestStatus[]).includes(r.status)) stop("BAD_STATE", "This request is already closed.");
    if (r.sdi_id === user.id) stop("INVALID", "This request is yours.");
    const { rows } = await db.query<{ name: string }>("SELECT name FROM core.staff WHERE id = $1::bigint", [r.sdi_id]);
    const who = await studentLabel(db, r.niat_id);
    await notify(
      db,
      [r.sdi_id],
      { kind: "staff", user },
      `Reminder: ${who} is waiting`,
      `${user.name} is reminding you about the interaction request of ${who}. Please pick it up, or record why it can't be taken.\n\n${OPEN_PAGE} to act on it.`,
      requestLink(id),
    );
    await event(db, id, { kind: "staff", user }, "note", `Reminder sent to ${rows[0]?.name ?? "the SDI"}`, true);
    return { ok: true as const, message: `Reminder sent to ${rows[0]?.name ?? "the SDI"}.` };
  });
}

/**
 * Hands a waiting request to someone else, before anyone starts it:
 *   * the Senior SDI or an admin: to any active POC (a reason is optional);
 *   * the request's own SDI: to a support instructor of the student's hall, with a reason (5+ characters).
 *     Their Senior SDI gets a message saying who, to whom and why.
 * The reason is kept in the request's assignment history and its timeline, and sent to the new SDI.
 */
export async function reassign(user: SessionUser, id: string, to: string, reason = ""): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  return tx({ kind: "staff", user }, async (db) => {
    const r = await lock(db, user, id);
    const approver = isApprover(user, r);
    const sdi = !approver && ownSdi(user, r);
    if (!approver && !sdi) stop("FORBIDDEN", "Only the request's SDI (to their hall's support instructor), the Senior SDI or an admin can hand a request over.");
    if (!can("reassign", r.status)) stop("BAD_STATE", "Only waiting requests can be handed over.");
    const why = reason.trim();
    if (why.length > 500) stop("INVALID", "The reason is too long (max 500 characters).");
    if (sdi && why.length < 5) stop("INVALID", "Give a reason for handing this request over (at least 5 characters).");
    await because(db, why ? `Handed over by ${user.name}: ${why}` : `Handed over by ${user.name}`);
    const targets = sdi ? await hallSupportTargets(db, r) : await reassignTargets(db, user, r);
    const target = targets.find((t) => t.id === to) ?? stop("INVALID", sdi ? "Pick a support instructor of the student's hall." : "Pick someone from your team.");
    const t = (await activeStaff(db)).find((s) => s.id === target.id)!;
    const senior = t.role === "senior_instructor" ? t.id : (t.seniorId ?? null);
    await db.query("UPDATE core.interaction_requests SET sdi_id = $2::bigint, senior_id = $3::bigint, slot_id = NULL WHERE id = $1::bigint", [id, t.id, senior]);
    await releaseSeat(db, r.slot_id);
    await event(db, id, { kind: "staff", user }, "reassignment", `Handed to ${t.name}${why ? ` · Reason: ${why}` : ""}`, false);
    await notifyHandover(db, t.id, { kind: "staff", user }, r.niat_id, id, why);
    // The SDI handed it over themselves: their Senior SDI hears about it (no approval needed).
    if (sdi && r.senior_id && r.senior_id !== t.id) {
      const who = await studentLabel(db, r.niat_id);
      await notify(
        db,
        [r.senior_id],
        { kind: "staff", user },
        `Request handed over: ${who}`,
        `${user.name} handed the interaction request of ${who} to ${t.name} (support instructor of the student's hall).\n\nReason: ${why}`,
        requestLink(id),
      );
    }
    return { ok: true as const, message: `Handed to ${t.name}.` };
  });
}

/** Checks a postponed time: in the future, at most MAX_POSTPONE_DAYS ahead. */
function postponeTime(untilIso: string, reason: string): { until: Date; reason: string } {
  const until = new Date(untilIso);
  const text = reason.trim();
  if (Number.isNaN(until.getTime())) stop("INVALID", "Pick the new date and time.");
  if (until.getTime() <= Date.now()) stop("INVALID", "Pick a time in the future.");
  if (until.getTime() > Date.now() + MAX_POSTPONE_DAYS * 86400_000) stop("INVALID", `Postpone by at most ${MAX_POSTPONE_DAYS} days.`);
  if (text.length < 3) stop("INVALID", "Say why it's being postponed.");
  if (text.length > 500) stop("INVALID", "Keep the reason under 500 characters.");
  return { until, reason: text };
}

/** Writes POSTPONED: the new time and reason; a booked slot's seat is given back (the time has changed). */
async function writePostpone(db: Db, r: { id: string; slot_id: string | null }, until: Date, reason: string) {
  await because(db, reason);
  await db.query(
    "UPDATE core.interaction_requests SET status = 'postponed', postponed_until = $2::timestamptz, postpone_reason = $3, slot_id = NULL, ready_at = NULL WHERE id = $1::bigint",
    [r.id, until.toISOString(), reason],
  );
  if (r.slot_id) {
    await db.query("SELECT 1 FROM core.interaction_slots WHERE id = $1::bigint FOR UPDATE", [r.slot_id]);
    await releaseSeat(db, r.slot_id);
  }
}

/** The POC (or their Senior SDI / an admin) moves a request to a later time. No approval. */
export async function postponeRequest(user: SessionUser, id: string, untilIso: string, reason: string): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  return tx({ kind: "staff", user }, async (db) => {
    const when = postponeTime(untilIso, reason);
    const r = await lock(db, user, id);
    if (!canWork(user, r)) stop("FORBIDDEN", "Only the student's POC or their Senior SDI can postpone this.");
    if (!can("postpone", r.status)) stop("BAD_STATE", "This request can't be postponed now.");
    await writePostpone(db, r, when.until, when.reason);
    await event(db, id, { kind: "staff", user }, "status", `Postponed: ${when.reason}`, false);
    return { ok: true as const, message: "Postponed. It comes back to the queue at the new time." };
  });
}

export const PERFORMANCE_PERIODS = [7, 30, 90] as const;

/**
 * The team's results over a period of whole IST days, both ends included (Senior SDI: their team and
 * themselves; admins: every POC), computed from the requests and their histories when the page loads.
 * Each closed request counts for the SDI who had it when it closed; refusals and escalations for the SDI
 * who had it at the time.
 */
export async function performance(user: SessionUser, range: { from: string; to: string; days: number }): Promise<Performance | null> {
  if (!requestsAvailable() || !(isAdminRole(user.role) || user.role === "senior_instructor")) return null;
  const admin = isAdminRole(user.role);
  const params: unknown[] = [range.from, admin ? null : staffId(user)];
  const mine = managed(user);
  if (mine) params.push(mine);
  // The period's last day, as the last parameter ($1 is its first day).
  params.push(range.to);
  const TO = `$${params.length}`;
  const START = `($1::date::timestamp AT TIME ZONE 'Asia/Kolkata')`;
  const STOP = `((${TO}::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')`;
  const team = `team AS (
    SELECT s.id, s.name FROM core.staff s
    WHERE s.active AND s.left_on IS NULL AND s.deleted_at IS NULL
      AND (${
        // admins: every POC ($2 is null; it is still referenced so every query here takes the same two parameters)
        admin
          ? `$2::bigint IS NULL AND EXISTS (SELECT 1 FROM core.staff_roles r WHERE r.staff_id = s.id AND r.module = 'platform' AND r.role IN ('instructor', 'senior_instructor'))${
              mine ? " AND (s.id = ANY($3::bigint[]) OR s.senior_id = ANY($3::bigint[]))" : ""
            }`
          : "s.senior_id = $2::bigint OR s.id = $2::bigint"
      })
  )`;
  const db = getDb();
  type Raw = {
    sdi_id: string | null;
    name: string | null;
    completed: number;
    not_taken: number;
    missed: number;
    wait_min: number | null;
    take_min: number | null;
    refusals: number;
    approved: number;
    rejected: number;
    escalations: number;
    rating_avg: number | null;
    ratings: number;
  };
  // One row per SDI plus the team total (GROUPING SETS), so medians are true team medians.
  const { rows } = await db.query<Raw>(
    `WITH ${team},
     since AS (SELECT ${START} AS t, ${STOP} AS u),
     closed AS (
       SELECT q.sdi_id, q.status, q.started_at, q.closed_at,
              GREATEST(q.requested_at, (sl.slot_date + sl.start_time) AT TIME ZONE 'Asia/Kolkata') AS due_at
       FROM core.interaction_requests q LEFT JOIN core.interaction_slots sl ON sl.id = q.slot_id
       WHERE q.sdi_id IN (SELECT id FROM team) AND q.closed_at >= (SELECT t FROM since) AND q.closed_at < (SELECT u FROM since) AND q.status IN ('completed', 'not_taken', 'no_show')
     ),
     started AS (
       SELECT q.sdi_id, EXTRACT(EPOCH FROM q.started_at - GREATEST(q.requested_at, (sl.slot_date + sl.start_time) AT TIME ZONE 'Asia/Kolkata')) / 60 AS wait_min
       FROM core.interaction_requests q LEFT JOIN core.interaction_slots sl ON sl.id = q.slot_id
       WHERE q.sdi_id IN (SELECT id FROM team) AND q.started_at >= (SELECT t FROM since) AND q.started_at < (SELECT u FROM since)
         -- really picked up: started (In progress) or taken; a refusal without Start only gets a start time on paper
         AND (q.status = 'completed' OR EXISTS (SELECT 1 FROM core.interaction_request_status_history h WHERE h.request_id = q.id AND h.to_status = 'in_progress'))
     ),
     refusals AS (
       SELECT r.sdi_id, r.decision FROM core.interaction_refusal_approvals r
       WHERE r.sdi_id IN (SELECT id FROM team) AND r.requested_at >= (SELECT t FROM since) AND r.requested_at < (SELECT u FROM since)
     ),
     escalations AS (
       SELECT a.sdi_id FROM core.interaction_request_escalations x
       JOIN core.interaction_request_assignments a ON a.request_id = x.request_id AND a.assigned_at <= x.escalated_at AND (a.ended_at IS NULL OR a.ended_at > x.escalated_at)
       WHERE a.sdi_id IN (SELECT id FROM team) AND x.escalated_at >= (SELECT t FROM since) AND x.escalated_at < (SELECT u FROM since)
     ),
     ratings AS (
       SELECT q.sdi_id, r.rating FROM core.interaction_student_ratings r JOIN core.interaction_requests q ON q.id = r.request_id
       WHERE q.sdi_id IN (SELECT id FROM team) AND r.created_at >= (SELECT t FROM since) AND r.created_at < (SELECT u FROM since)
     ),
     facts AS (
       SELECT sdi_id, status, CASE WHEN status = 'completed' THEN EXTRACT(EPOCH FROM closed_at - started_at) / 60 END AS take_min,
              NULL::numeric AS wait_min, NULL::text AS decision, false AS escalated, NULL::int AS rating FROM closed
       UNION ALL SELECT sdi_id, NULL, NULL, wait_min, NULL, false, NULL FROM started
       UNION ALL SELECT sdi_id, NULL, NULL, NULL, COALESCE(decision, 'pending'), false, NULL FROM refusals
       UNION ALL SELECT sdi_id, NULL, NULL, NULL, NULL, true, NULL FROM escalations
       UNION ALL SELECT sdi_id, NULL, NULL, NULL, NULL, false, rating FROM ratings
     )
     SELECT t.id::text AS sdi_id, t.name,
            count(*) FILTER (WHERE f.status = 'completed')::int AS completed,
            count(*) FILTER (WHERE f.status = 'not_taken')::int AS not_taken,
            count(*) FILTER (WHERE f.status = 'no_show')::int AS missed,
            round(percentile_cont(0.5) WITHIN GROUP (ORDER BY GREATEST(f.wait_min, 0)) FILTER (WHERE f.wait_min IS NOT NULL))::int AS wait_min,
            round(percentile_cont(0.5) WITHIN GROUP (ORDER BY GREATEST(f.take_min, 0)) FILTER (WHERE f.take_min IS NOT NULL))::int AS take_min,
            count(*) FILTER (WHERE f.decision IS NOT NULL)::int AS refusals,
            count(*) FILTER (WHERE f.decision = 'approved')::int AS approved,
            count(*) FILTER (WHERE f.decision = 'rejected')::int AS rejected,
            count(*) FILTER (WHERE f.escalated)::int AS escalations,
            round(avg(f.rating)::numeric, 1)::float AS rating_avg,
            count(f.rating)::int AS ratings
     FROM team t LEFT JOIN facts f ON f.sdi_id = t.id
     GROUP BY GROUPING SETS ((t.id, t.name), ())
     ORDER BY t.name NULLS LAST`,
    params,
  );
  const toRow = (r: Raw): PerfRow => {
    const closed = r.completed + r.not_taken + r.missed;
    return {
      sdiId: r.sdi_id,
      sdiName: r.name ?? "Team",
      self: r.sdi_id === user.id,
      completed: r.completed,
      notTaken: r.not_taken,
      missed: r.missed,
      completionRate: closed ? r.completed / closed : null,
      medianWaitMin: r.wait_min,
      medianTakeMin: r.take_min,
      refusals: r.refusals,
      refusalsApproved: r.approved,
      refusalsRejected: r.rejected,
      escalations: r.escalations,
      ratingAvg: r.rating_avg,
      ratings: r.ratings,
    };
  };
  const { rows: decision } = await db.query<{ min: number | null }>(
    `WITH ${team}
     SELECT round(percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM r.decided_at - r.requested_at) / 60))::int AS min
     FROM core.interaction_refusal_approvals r
     WHERE r.sdi_id IN (SELECT id FROM team) AND r.decided_at >= ${START} AND r.decided_at < ${STOP} AND r.decided_by IS DISTINCT FROM r.requested_by`,
    params,
  );
  const { rows: daily } = await db.query<{ day: string; value: number }>(
    `WITH ${team}
     SELECT d::date::text AS day, count(q.id)::int AS value
     FROM generate_series($1::date, ${TO}::date, interval '1 day') d
     LEFT JOIN core.interaction_requests q ON q.status = 'completed' AND q.sdi_id IN (SELECT id FROM team)
       AND (q.closed_at AT TIME ZONE 'Asia/Kolkata')::date = d::date
     GROUP BY d ORDER BY d`,
    params,
  );
  const all = rows.map(toRow);
  return {
    days: range.days,
    rows: all.filter((r) => r.sdiId !== null),
    team: all.find((r) => r.sdiId === null) ?? toRow({ sdi_id: null, name: "Team", completed: 0, not_taken: 0, missed: 0, wait_min: null, take_min: null, refusals: 0, approved: 0, rejected: 0, escalations: 0, rating_avg: null, ratings: 0 }),
    medianDecisionMin: decision[0]?.min ?? null,
    daily,
  };
}

/**
 * Students a cooldown exception is for: a Senior SDI's team's students (their current POC reports to
 * them, or is them); admins every student. Same rule as grantCooldownException.
 */
function teamStudentsSql(user: SessionUser, alias: string, params: unknown[]): string {
  if (isAdminRole(user.role)) {
    const m = managed(user);
    if (!m) return "TRUE";
    params.push(m);
    const ids = `$${params.length}::bigint[]`;
    return `EXISTS (SELECT 1 FROM core.student_assignments a JOIN core.staff p ON p.id = a.staff_id
                    WHERE a.niat_id = ${alias}.niat_id AND a.kind = 'instructor' AND a.to_date IS NULL AND (p.id = ANY(${ids}) OR p.senior_id = ANY(${ids})))`;
  }
  params.push(staffId(user));
  const me = `$${params.length}::bigint`;
  return `EXISTS (SELECT 1 FROM core.student_assignments a JOIN core.staff p ON p.id = a.staff_id
                  WHERE a.niat_id = ${alias}.niat_id AND a.kind = 'instructor' AND a.to_date IS NULL AND (p.id = ${me} OR p.senior_id = ${me}))`;
}

/** Students in their cooldown right now (soonest free last), with any unused exception already granted. */
export async function cooldownList(user: SessionUser): Promise<CooldownRow[]> {
  if (!requestsAvailable() || !(isAdminRole(user.role) || user.role === "senior_instructor")) return [];
  const params: unknown[] = [COOLDOWN_DAYS];
  const scope = teamStudentsSql(user, "s", params);
  const { rows } = await getDb().query<{
    niat_id: string;
    name: string;
    poc: string | null;
    completed_at: Date;
    until: Date;
    granted_by: string | null;
    valid_until: Date | null;
  }>(
    `WITH last AS (
       SELECT niat_id, max(closed_at) AS completed_at FROM core.interaction_requests WHERE status = 'completed' GROUP BY niat_id
     )
     SELECT s.niat_id, s.full_name AS name, p.name AS poc, l.completed_at, l.completed_at + make_interval(days => $1) AS until,
            ex.granted_by, ex.valid_until
     FROM last l JOIN core.students s ON s.niat_id = l.niat_id
     LEFT JOIN core.student_assignments a ON a.niat_id = s.niat_id AND a.kind = 'instructor' AND a.to_date IS NULL
     LEFT JOIN core.staff p ON p.id = a.staff_id
     LEFT JOIN LATERAL (
       SELECT g.name AS granted_by, e.valid_until FROM core.interaction_cooldown_exceptions e JOIN core.staff g ON g.id = e.granted_by
       WHERE e.niat_id = s.niat_id AND e.used_at IS NULL AND e.valid_until > now() ORDER BY e.granted_at LIMIT 1
     ) ex ON TRUE
     WHERE l.completed_at + make_interval(days => $1) > now()
       AND NOT EXISTS (SELECT 1 FROM core.interaction_requests o WHERE o.niat_id = s.niat_id AND o.status IN ('requested', 'ready', 'in_progress', 'pending_approval', 'postponed'))
       AND ${scope}
     ORDER BY until DESC, s.full_name`,
    params,
  );
  return rows.map((r) => ({
    niatId: r.niat_id,
    name: r.name,
    pocName: r.poc,
    completedAt: iso(r.completed_at)!,
    until: iso(r.until)!,
    exception: r.granted_by && r.valid_until ? { grantedBy: r.granted_by, validUntil: iso(r.valid_until)! } : null,
  }));
}

/** Exceptions granted in the last 30 days for students in scope, newest first. */
export async function exceptionList(user: SessionUser): Promise<ExceptionRow[]> {
  if (!requestsAvailable() || !(isAdminRole(user.role) || user.role === "senior_instructor")) return [];
  const params: unknown[] = [];
  const scope = teamStudentsSql(user, "e", params);
  const { rows } = await getDb().query<{
    id: string;
    niat_id: string;
    name: string;
    granted_by: string;
    reason: string;
    granted_at: Date;
    valid_until: Date;
    used_at: Date | null;
  }>(
    `SELECT e.id::text, e.niat_id, s.full_name AS name, g.name AS granted_by, e.reason, e.granted_at, e.valid_until, e.used_at
     FROM core.interaction_cooldown_exceptions e JOIN core.students s ON s.niat_id = e.niat_id JOIN core.staff g ON g.id = e.granted_by
     WHERE e.granted_at > now() - interval '30 days' AND ${scope}
     ORDER BY e.granted_at DESC LIMIT 100`,
    params,
  );
  const now = Date.now();
  return rows.map((r) => ({
    id: r.id,
    niatId: r.niat_id,
    name: r.name,
    grantedBy: r.granted_by,
    reason: r.reason,
    grantedAt: iso(r.granted_at)!,
    validUntil: iso(r.valid_until)!,
    usedAt: iso(r.used_at),
    state: r.used_at ? "used" : new Date(r.valid_until).getTime() <= now ? "expired" : "unused",
  }));
}

/** A Senior SDI (for their team's students) or an admin lets a student raise a request inside the cooldown, once. */
export async function grantCooldownException(user: SessionUser, niatId: string, reason: string, validDays = COOLDOWN_DAYS): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  const text = reason.trim();
  if (text.length < 3 || text.length > 1000) return fail("INVALID", "Say why (3 to 1,000 characters).");
  if (!Number.isInteger(validDays) || validDays < 1 || validDays > 30) return fail("INVALID", "An exception lasts 1 to 30 days.");
  if (!isAdminRole(user.role) && user.role !== "senior_instructor") return fail("FORBIDDEN", "Only a Senior SDI or an admin can grant an exception.");
  const niat = niatId.trim().toUpperCase();
  return tx({ kind: "staff", user }, async (db) => {
    const basics = await studentBasics(db, niat);
    const { rows: exists } = await db.query("SELECT 1 FROM core.students WHERE niat_id = $1", [niat]);
    if (!exists.length) stop("NOT_FOUND", "No student with that NIAT ID.");
    // A Senior SDI only for their own team's students (or their own).
    if (!isAdminRole(user.role) && !(basics.poc && (basics.poc.id === user.id || basics.poc.senior_id === user.id)))
      stop("NOT_FOUND", "No student with that NIAT ID in your team.");
    await db.query(
      "INSERT INTO core.interaction_cooldown_exceptions (niat_id, granted_by, reason, valid_until) VALUES ($1, $2::bigint, $3, now() + make_interval(days => $4))",
      [niat, user.id, text, validDays],
    );
    return { ok: true as const, message: `Exception granted for ${validDays} day${validDays === 1 ? "" : "s"}. The student can raise one request now.` };
  });
}

/** A note on the request's history. Staff notes are internal unless marked for the student. */
export async function addNote(user: SessionUser, id: string, message: string): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  if (user.role === "success_coach") return fail("FORBIDDEN", "Success coaches read requests only.");
  const text = message.trim();
  if (!text) return fail("INVALID", "Write the note first.");
  return tx({ kind: "staff", user }, async (db) => {
    await lock(db, user, id);
    await event(db, id, { kind: "staff", user }, "note", text, true);
    return { ok: true as const, message: "Note added (staff only)." };
  });
}

/** Performance feedback: the message goes to the student; the internal note never does. */
export async function sendFeedback(user: SessionUser, id: string, tag: PerformanceTag, studentMessage: string, internalNote: string): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  if (!["needs_support", "on_track", "strong"].includes(tag)) return fail("INVALID", "Pick how the student is doing.");
  const message = studentMessage.trim();
  if (!message) return fail("INVALID", "Write the message for the student.");
  if (message.length > 2000 || internalNote.length > 2000) return fail("INVALID", "Keep each box under 2,000 characters.");
  return tx({ kind: "staff", user }, async (db) => {
    const r = await lock(db, user, id);
    if (!isApprover(user, r)) stop("FORBIDDEN", "Only the Senior SDI or an admin sends feedback.");
    if (!(r.status === "completed" || (r.status === "pending_approval" && r.sdi_outcome === "taken"))) stop("BAD_STATE", "Feedback is for interactions that were taken.");
    await db.query(
      "INSERT INTO core.interaction_feedback (request_id, niat_id, author_staff_id, tag, student_message, internal_note) VALUES ($1::bigint, $2, $3::bigint, $4, $5, $6)",
      [id, r.niat_id, user.id, tag, message, internalNote.trim()],
    );
    await event(db, id, { kind: "staff", user }, "feedback", `Feedback sent to the student`, false);
    return { ok: true as const, message: "Feedback sent. The student sees the message and the tag." };
  });
}

// ---------------------------------------------------------------- slots

type SlotRow = { id: string; host_id: string; host_name: string; slot_date: string; start: string; end: string; capacity: number; booked_count: number; status: Slot["status"]; past: boolean };
const SLOT_SQL = `
SELECT sl.id::text, sl.host_staff_id::text AS host_id, h.name AS host_name, sl.slot_date::text, to_char(sl.start_time, 'HH24:MI') AS start, to_char(sl.end_time, 'HH24:MI') AS "end",
       sl.capacity, sl.booked_count, sl.status, (sl.slot_date + sl.start_time) <= ${IST_NOW} AS past
FROM core.interaction_slots sl JOIN core.staff h ON h.id = sl.host_staff_id`;
const toSlot = (r: SlotRow): Slot => ({
  id: r.id,
  hostId: r.host_id,
  hostName: r.host_name,
  date: r.slot_date,
  start: r.start,
  end: r.end,
  capacity: r.capacity,
  booked: r.booked_count,
  status: r.status,
  past: r.past,
});

/** Slots this person manages: their own; a Senior SDI's team's too; admins everyone's. From today on (and the last week). */
function slotScope(user: SessionUser, params: unknown[]): string {
  if (isAdminRole(user.role)) {
    const m = managed(user);
    if (!m) return "TRUE";
    params.push(m);
    return `(sl.host_staff_id = ANY($${params.length}::bigint[]) OR h.senior_id = ANY($${params.length}::bigint[]))`;
  }
  const id = staffId(user);
  if (!id || (user.role !== "instructor" && user.role !== "senior_instructor")) return "FALSE";
  params.push(id);
  return user.role === "senior_instructor" ? `(sl.host_staff_id = $${params.length}::bigint OR h.senior_id = $${params.length}::bigint)` : `sl.host_staff_id = $${params.length}::bigint`;
}

export async function listSlots(user: SessionUser): Promise<Slot[]> {
  if (!requestsAvailable()) return [];
  const params: unknown[] = [];
  const { rows } = await getDb().query<SlotRow>(
    `${SLOT_SQL} WHERE ${slotScope(user, params)} AND sl.slot_date >= ${IST_NOW}::date - 7 ORDER BY sl.slot_date, sl.start_time, h.name`,
    params,
  );
  return rows.map(toSlot);
}

/** Hosts this person may open slots for. */
export async function slotHosts(user: SessionUser): Promise<{ id: string; name: string }[]> {
  if (!requestsAvailable()) return [];
  const staff = await activeStaff(getDb());
  if (isAdminRole(user.role)) return staff.filter((s) => s.role === "instructor" || s.role === "senior_instructor").map(({ id, name }) => ({ id, name }));
  if (user.role === "senior_instructor") return staff.filter((s) => s.id === user.id || (s.role === "instructor" && s.seniorId === user.id)).map(({ id, name }) => ({ id, name }));
  if (user.role === "instructor") return staff.filter((s) => s.id === user.id).map(({ id, name }) => ({ id, name }));
  return [];
}

/** Every new slot lasts one hour. */
export const SLOT_MINUTES = 60;

export async function createSlot(user: SessionUser, input: { hostId: string; date: string; start: string; end: string; capacity: number }): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^\d{2}:\d{2}$/.test(input.start) || !/^\d{2}:\d{2}$/.test(input.end)) return fail("INVALID", "Pick a date, a start and an end time.");
  if (input.end <= input.start) return fail("INVALID", "The end time must be after the start.");
  // Slots are one hour (SLOT_MINUTES); existing slots of other lengths are left as they are.
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  if (minutes(input.end) - minutes(input.start) !== SLOT_MINUTES) return fail("INVALID", "A slot is one hour: pick a start time before 23:00.");
  if (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 50) return fail("INVALID", "Seats must be between 1 and 50.");
  const hosts = await slotHosts(user);
  if (!hosts.some((h) => h.id === input.hostId)) return fail("FORBIDDEN", "You can open slots for yourself (Senior SDIs: also their team).");
  return tx({ kind: "staff", user }, async (db) => {
    const { rows } = await db.query<{ future: boolean }>(`SELECT ($1::date + $2::time) > ${IST_NOW} AS future`, [input.date, input.start]);
    if (!rows[0]?.future) stop("INVALID", "Pick a time in the future.");
    await db.query(
      "INSERT INTO core.interaction_slots (host_staff_id, slot_date, start_time, end_time, capacity, created_by) VALUES ($1::bigint, $2::date, $3::time, $4::time, $5, $6::bigint)",
      [input.hostId, input.date, input.start, input.end, input.capacity, user.id],
    );
    return { ok: true as const, message: "Slot added. Students can book it now." };
  });
}

/** Cancel (its waiting requests move to the open queue) or close (no new bookings). */
export async function endSlot(user: SessionUser, id: string, how: "cancel" | "close"): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  if (!/^\d+$/.test(id)) return fail("NOT_FOUND", "That slot doesn't exist.");
  return tx({ kind: "staff", user }, async (db) => {
    const params: unknown[] = [id];
    const { rows } = await db.query<{ status: string }>(
      `SELECT sl.status FROM core.interaction_slots sl JOIN core.staff h ON h.id = sl.host_staff_id WHERE sl.id = $1::bigint AND ${slotScope(user, params)} FOR UPDATE OF sl`,
      params,
    );
    const slot = rows[0] ?? stop("NOT_FOUND", "That slot doesn't exist (or isn't yours).");
    if (slot.status === "cancelled") stop("BAD_STATE", "This slot is already cancelled.");
    if (how === "close") {
      await db.query("UPDATE core.interaction_slots SET status = 'closed' WHERE id = $1::bigint", [id]);
      return { ok: true as const, message: "Slot closed to new bookings." };
    }
    const { rows: moved } = await db.query<{ id: string }>(
      "UPDATE core.interaction_requests SET slot_id = NULL WHERE slot_id = $1::bigint AND status IN ('requested', 'ready') RETURNING id::text",
      [id],
    );
    for (const m of moved) await event(db, m.id, { kind: "staff", user }, "status", "The slot was cancelled; the request moved to the open queue", false);
    await db.query("UPDATE core.interaction_slots SET status = 'cancelled', booked_count = 0 WHERE id = $1::bigint", [id]);
    return { ok: true as const, message: moved.length ? `Slot cancelled. ${moved.length} request${moved.length === 1 ? "" : "s"} moved to the open queue.` : "Slot cancelled." };
  });
}

// ---------------------------------------------------------------- the student's side

/** One after another: inside a transaction they share one connection, which takes one query at a time. */
async function studentBasics(db: Db, niatId: string) {
  const { rows: c } = await db.query<{ fee_paid: boolean; approved: boolean }>("SELECT fee_paid, approved FROM core.student_clearance WHERE niat_id = $1", [niatId]);
  const { rows: poc } = await db.query<{ id: string; name: string; senior_id: string | null }>(
    `SELECT st.id::text, st.name, st.senior_id::text FROM core.student_assignments a JOIN core.staff st ON st.id = a.staff_id
     WHERE a.niat_id = $1 AND a.kind = 'instructor' AND a.to_date IS NULL AND st.active AND st.left_on IS NULL LIMIT 1`,
    [niatId],
  );
  const { rows: lv } = await db.query<{ level: number }>("SELECT level FROM logs.students WHERE upper(id) = $1 LIMIT 1", [niatId]);
  return {
    cleared: { feePaid: c[0]?.fee_paid ?? false, approved: c[0]?.approved ?? false },
    poc: poc[0] ?? null,
    level: lv[0]?.level ?? 0,
  };
}

function toStudentRequest(r: ItemRow, feedback: Map<string, StudentRequest["feedback"]>, ratings: Map<string, StudentRating>): StudentRequest {
  // Only what the student may see: never reasons, approval remarks or internal notes.
  return {
    id: r.id,
    status: r.status,
    topics: r.topics,
    pocName: r.sdi_name,
    slot: r.slot_date ? { date: r.slot_date, start: r.slot_start ?? "", end: r.slot_end ?? "" } : null,
    note: r.student_note,
    requestedAt: iso(r.requested_at)!,
    readyAt: iso(r.ready_at),
    closedAt: iso(r.closed_at),
    position: r.position,
    slotPassed: r.slot_passed,
    postponedUntil: iso(r.postponed_until),
    raisedBy: r.raised_by,
    myRating: ratings.get(r.id) ?? null,
    feedback: feedback.get(r.id) ?? [],
  };
}

/**
 * What a student can pick in a request: every live subtopic, plus every live topic that has no live
 * subtopics (Level 0's topics, String, Sorting, Graphs …) as a whole topic with subtopic "". Topic ids
 * ("t-…") and subtopic ids ("s-…") never clash. Filter on c.id / c.level; order by c.level, c.tpos, c.spos.
 */
const CHOICES_SQL = `SELECT c.id, c.level, c.topic, c.subtopic FROM (
    SELECT su.id, t.level, t.name AS topic, su.name AS subtopic, t.position AS tpos, su.position AS spos
    FROM core.curriculum_subtopics su JOIN core.curriculum_topics t ON t.id = su.topic_id
    WHERE NOT su.archived AND NOT t.archived
    UNION ALL
    SELECT t.id, t.level, t.name, '', t.position, 0
    FROM core.curriculum_topics t
    WHERE NOT t.archived AND NOT EXISTS (SELECT 1 FROM core.curriculum_subtopics su WHERE su.topic_id = t.id AND NOT su.archived)
  ) c`;

/**
 * COOLDOWN_DAYS after the last completed interaction: the time the next request may be raised, or null
 * when it may be raised now (no recent completion, or an unused exception). With lockException, the
 * exception that lets it through is locked and returned so the caller can use it up.
 */
async function cooldown(db: Db, niatId: string, lockException = false): Promise<{ until: Date | null; exceptionId: string | null }> {
  const { rows } = await db.query<{ until: Date | null }>(
    `SELECT max(closed_at) + make_interval(days => $2) AS until FROM core.interaction_requests WHERE niat_id = $1 AND status = 'completed'`,
    [niatId, COOLDOWN_DAYS],
  );
  const until = rows[0]?.until ? new Date(rows[0].until) : null;
  if (!until || until.getTime() <= Date.now()) return { until: null, exceptionId: null };
  const { rows: ex } = await db.query<{ id: string }>(
    `SELECT id::text FROM core.interaction_cooldown_exceptions WHERE niat_id = $1 AND used_at IS NULL AND valid_until > now()
     ORDER BY granted_at LIMIT 1${lockException ? " FOR UPDATE" : ""}`,
    [niatId],
  );
  return ex[0] ? { until: null, exceptionId: ex[0].id } : { until, exceptionId: null };
}

/** Everything the student's page shows, from their own session only. */
export async function studentView(student: StudentUser): Promise<StudentView | null> {
  if (!requestsAvailable()) return null;
  await resumeDue();
  const db = getDb();
  const basics = await studentBasics(db, student.niatId);
  const wait = await cooldown(db, student.niatId);
  const { rows: rated } = await db.query<{ request_id: string; rating: number; comment: string; created_at: Date }>(
    "SELECT request_id::text, rating, comment, created_at FROM core.interaction_student_ratings WHERE niat_id = $1",
    [student.niatId],
  );
  const ratings = new Map(rated.map((x) => [x.request_id, { rating: x.rating, comment: x.comment, at: iso(x.created_at)! }]));
  const [{ rows }, { rows: fb }, { rows: topics }, slots] = await Promise.all([
    db.query<ItemRow>(`${ITEM_SQL} WHERE q.niat_id = $1 ORDER BY q.requested_at DESC LIMIT 50`, [student.niatId]),
    db.query<{ request_id: string; created_at: Date; author: string; tag: PerformanceTag; student_message: string }>(
      `SELECT f.request_id::text, f.created_at, st.name AS author, f.tag, f.student_message
       FROM core.interaction_feedback f JOIN core.staff st ON st.id = f.author_staff_id WHERE f.niat_id = $1 ORDER BY f.created_at DESC`,
      [student.niatId],
    ),
    // Topics of the student's level and every level below it: a request may be for any of them.
    db.query<{ id: string; level: number; topic: string; subtopic: string }>(`${CHOICES_SQL} WHERE c.level <= $1 ORDER BY c.level, c.tpos, c.spos`, [basics.level]),
    basics.poc
      ? db
          .query<SlotRow>(
            `${SLOT_SQL} WHERE sl.host_staff_id = $1::bigint AND sl.status IN ('open', 'full') AND (sl.slot_date + sl.start_time) > ${IST_NOW}
             ORDER BY sl.slot_date, sl.start_time LIMIT 30`,
            [basics.poc.id],
          )
          .then((r) => r.rows.map(toSlot))
      : Promise.resolve([] as Slot[]),
  ]);
  const feedback = new Map<string, StudentRequest["feedback"]>();
  for (const f of fb) feedback.set(f.request_id, [...(feedback.get(f.request_id) ?? []), { at: iso(f.created_at)!, author: f.author, tag: f.tag, message: f.student_message }]);
  const all = rows.map((r) => toStudentRequest(r, feedback, ratings));
  return {
    name: student.name,
    cleared: basics.cleared,
    poc: basics.poc ? { id: basics.poc.id, name: basics.poc.name } : null,
    level: basics.level,
    open: all.find((r) => OPEN_STATUSES.includes(r.status)) ?? null,
    history: all,
    topics: topics.map((t): TopicChoice => ({ id: t.id, level: t.level, topic: t.topic, subtopic: t.subtopic })),
    slots,
    readOnly: !!student.viewedBy,
    cooldownUntil: iso(wait.until),
  };
}

function studentGuard(student: StudentUser): Fail | null {
  if (!requestsAvailable()) return noDb();
  if (student.viewedBy) return fail("FORBIDDEN", "Read-only while an admin views this portal.");
  return null;
}

/**
 * Raise a request: a POC, no other open request, the cooldown, one topic (1–5 of its subtopics, or the whole topic when it has none) of one level (the student's
 * own or any below it, e.g. a Level 3 student may ask about Level 0, 1, 2 or 3), and a free seat in one
 * of their POC's slots (or the open queue). Without `level`, the level of the picked topics.
 */
export async function raiseRequest(student: StudentUser, input: { subtopicIds: string[]; slotId: string | null; note: string; level?: number }): Promise<Done<{ id?: string }>> {
  const blocked = studentGuard(student);
  if (blocked) return blocked;
  const ids = [...new Set(input.subtopicIds.map(String))];
  if (ids.length < 1 || ids.length > MAX_TOPICS) return fail("BAD_TOPICS", `Pick 1 to ${MAX_TOPICS} topics.`);
  const note = input.note.trim();
  if (note.length > 1000) return fail("INVALID", "Keep the note under 1,000 characters.");
  return tx({ kind: "student", student }, async (db) => {
    // Any student can raise a request (Fee paid / Approved on Student access no longer gate it, since 1 Dec 2026).
    const basics = await studentBasics(db, student.niatId);
    const poc = basics.poc ?? stop("NO_POC", "You don't have a POC yet, so there's no one to send a request to. Ask your admin.");
    const wait = await cooldown(db, student.niatId, true);
    if (wait.until)
      stop(
        "COOLDOWN",
        `You had an interaction recently. You can raise the next request from ${wait.until.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.`,
      );
    if (input.level !== undefined && (!Number.isInteger(input.level) || input.level < 0 || input.level > basics.level))
      stop("BAD_TOPICS", `Pick a level from 0 to ${basics.level}.`);
    const { rows: picked } = await db.query<{ id: string; level: number; topic: string; subtopic: string }>(
      `${CHOICES_SQL} WHERE c.id = ANY($1::text[]) AND c.level <= $2`,
      [ids, basics.level],
    );
    if (picked.length !== ids.length) stop("BAD_TOPICS", "Some topics aren't available for your level any more. Pick again.");
    // One request, one level: the topics all come from the level picked.
    const level = input.level ?? picked[0].level;
    if (picked.some((p) => p.level !== level)) stop("BAD_TOPICS", "Pick topics from one level only.");
    // One request, one topic: 1 or more of its subtopics, or the whole topic when it has none.
    if (picked.some((p) => p.topic !== picked[0].topic)) stop("BAD_TOPICS", "Pick one topic, then its subtopics.");
    if (picked.length > 1 && picked.some((p) => !p.subtopic)) stop("BAD_TOPICS", "Pick one topic, then its subtopics.");
    let slotId: string | null = null;
    let slotLabel = "";
    if (input.slotId) {
      const { rows } = await db.query<{ id: string; host: string; status: string; capacity: number; booked_count: number; future: boolean; label: string }>(
        `SELECT id::text, host_staff_id::text AS host, status, capacity, booked_count, (slot_date + start_time) > ${IST_NOW} AS future,
                to_char(slot_date, 'Dy DD Mon') || ', ' || to_char(start_time, 'HH24:MI') || '–' || to_char(end_time, 'HH24:MI') AS label
         FROM core.interaction_slots WHERE id = $1::bigint FOR UPDATE`,
        [input.slotId],
      );
      const slot = rows[0];
      if (!slot || slot.host !== poc.id || slot.status === "cancelled" || slot.status === "closed" || !slot.future) stop("BAD_SLOT", "That slot isn't available. Pick another or join the open queue.");
      if (slot!.status === "full" || slot!.booked_count >= slot!.capacity) stop("SLOT_FULL", "That slot just filled up. Pick another or join the open queue.");
      slotId = slot!.id;
      slotLabel = slot!.label;
    }
    await because(db, wait.exceptionId ? "Raised by the student (cooldown exception)" : "Raised by the student");
    const { rows: made } = await db.query<{ id: string }>(
      `INSERT INTO core.interaction_requests (niat_id, slot_id, sdi_id, senior_id, level, student_note)
       VALUES ($1, $2::bigint, $3::bigint, $4::bigint, $5, $6) RETURNING id::text`,
      [student.niatId, slotId, poc.id, poc.senior_id, level, note],
    );
    const id = made[0].id;
    if (wait.exceptionId) {
      await db.query("UPDATE core.interaction_cooldown_exceptions SET used_by_request_id = $2::bigint, used_at = now() WHERE id = $1::bigint", [wait.exceptionId, id]);
    }
    // Topics in the order the student picked them.
    const ordered = ids.map((sid) => picked.find((p) => p.id === sid)!);
    await db.query(
      `INSERT INTO core.interaction_request_topics (request_id, position, subtopic_id, level, topic, subtopic)
       SELECT $1::bigint, x.pos, x.sid, x.level, x.topic, x.subtopic FROM jsonb_to_recordset($2::jsonb) AS x(pos int, sid text, level int, topic text, subtopic text)`,
      // A whole topic (no subtopics) has no subtopic_id and an empty subtopic.
      [id, JSON.stringify(ordered.map((p, i) => ({ pos: i + 1, sid: p.subtopic ? p.id : null, level: p.level, topic: p.topic, subtopic: p.subtopic })))],
    );
    if (slotId) {
      await db.query(
        `UPDATE core.interaction_slots SET booked_count = booked_count + 1, status = CASE WHEN booked_count + 1 >= capacity THEN 'full' ELSE status END WHERE id = $1::bigint`,
        [slotId],
      );
    }
    await event(db, id, { kind: "student", student }, "status", "Raised the request", false);
    const who = await studentLabel(db, student.niatId);
    await notify(
      db,
      [poc.id],
      { kind: "student", student },
      `New interaction request: ${who}`,
      `${who} raised an interaction request ${slotId ? `for your slot on ${slotLabel} (IST)` : "in your open queue"}.\nTopics: ${ordered.map((t) => t.subtopic).join(", ")}${note ? `\nNote: ${note}` : ""}\n\n${OPEN_PAGE} → Upcoming to pick it up.`,
      requestLink(id),
    );
    return { ok: true as const, message: `Request raised. ${poc.name} will pick it up${slotId ? " in your slot" : " from the open queue"}.`, id };
  });
}

async function lockOwn(db: Db, student: StudentUser, id: string) {
  if (!/^\d+$/.test(id)) stop("NOT_FOUND", "That request doesn't exist.");
  const { rows } = await db.query<{ id: string; status: RequestStatus; slot_id: string | null }>(
    "SELECT id::text, status, slot_id::text FROM core.interaction_requests WHERE id = $1::bigint AND niat_id = $2 FOR UPDATE",
    [id, student.niatId],
  );
  return rows[0] ?? stop("NOT_FOUND", "That request doesn't exist.");
}

export async function markReady(student: StudentUser, id: string): Promise<Done> {
  const blocked = studentGuard(student);
  if (blocked) return blocked;
  return tx({ kind: "student", student }, async (db) => {
    const r = await lockOwn(db, student, id);
    if (!can("ready", r.status)) stop("BAD_STATE", r.status === "ready" ? "You're already marked ready." : "This request has moved on.");
    await because(db, "The student checked in");
    await db.query("UPDATE core.interaction_requests SET status = 'ready', ready_at = now() WHERE id = $1::bigint", [id]);
    await event(db, id, { kind: "student", student }, "status", "Marked ready", false);
    return { ok: true as const, message: "You're marked ready. Your POC sees you in their queue." };
  });
}

export async function cancelRequest(student: StudentUser, id: string): Promise<Done> {
  const blocked = studentGuard(student);
  if (blocked) return blocked;
  return tx({ kind: "student", student }, async (db) => {
    const r = await lockOwn(db, student, id);
    if (!can("cancel", r.status)) stop("BAD_STATE", "Your POC has already started this request, so it can't be cancelled.");
    await because(db, "Cancelled by the student");
    await db.query("UPDATE core.interaction_requests SET status = 'cancelled', closed_at = now() WHERE id = $1::bigint", [id]);
    if (r.slot_id) {
      await db.query("SELECT 1 FROM core.interaction_slots WHERE id = $1::bigint FOR UPDATE", [r.slot_id]);
      await releaseSeat(db, r.slot_id);
    }
    await event(db, id, { kind: "student", student }, "status", "Cancelled the request", false);
    return { ok: true as const, message: "Request cancelled." };
  });
}

/** The student moves their request to a later time, before their POC starts it. */
export async function postponeOwnRequest(student: StudentUser, id: string, untilIso: string, reason: string): Promise<Done> {
  const blocked = studentGuard(student);
  if (blocked) return blocked;
  return tx({ kind: "student", student }, async (db) => {
    const when = postponeTime(untilIso, reason);
    const r = await lockOwn(db, student, id);
    if (!can("postponeByStudent", r.status)) stop("BAD_STATE", "Your POC has already started this request, so it can't be postponed.");
    await writePostpone(db, r, when.until, when.reason);
    await event(db, id, { kind: "student", student }, "status", `Postponed: ${when.reason}`, false);
    return { ok: true as const, message: "Postponed. Your request comes back to your POC's queue at the new time." };
  });
}

/** The student rates a completed interaction once: 1 to 5, with an optional comment. */
export async function rateInteraction(student: StudentUser, id: string, rating: number, comment: string): Promise<Done> {
  const blocked = studentGuard(student);
  if (blocked) return blocked;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("INVALID", "Pick 1 to 5 stars.");
  const text = comment.trim();
  if (text.length > 1000) return fail("INVALID", "Keep the comment under 1,000 characters.");
  return tx({ kind: "student", student }, async (db) => {
    const r = await lockOwn(db, student, id);
    if (r.status !== "completed") stop("BAD_STATE", "You can rate an interaction once it's completed.");
    const { rows } = await db.query(
      "INSERT INTO core.interaction_student_ratings (request_id, niat_id, rating, comment) VALUES ($1::bigint, $2, $3, $4) ON CONFLICT (request_id) DO NOTHING RETURNING request_id",
      [id, student.niatId, rating, text],
    );
    if (!rows.length) stop("BAD_STATE", "You've already rated this interaction.");
    return { ok: true as const, message: "Thanks for rating your interaction." };
  });
}

// ---------------------------------------------------------------- raised by an instructor

/**
 * An instructor (or Senior SDI) can raise a request for a student, the other way round from the student
 * raising it: an ordinary request (same queue, lifecycle, slots and student page), with raised_by_staff_id
 * set and the raiser as the one who takes it. Instructors: the students they are POC of. Senior SDIs: theirs
 * and their team's. No 5-day cooldown (that limits students, not staff); still one open request per student.
 */
const canRaiseFor = (user: SessionUser) => (user.role === "instructor" || user.role === "senior_instructor") && !!staffId(user) && !user.viewedBy;

function raisableSql(user: SessionUser, alias: string, params: unknown[]): string {
  params.push(staffId(user));
  const me = `$${params.length}::bigint`;
  const team = user.role === "senior_instructor" ? ` OR p.senior_id = ${me}` : "";
  return `EXISTS (SELECT 1 FROM core.student_assignments a JOIN core.staff p ON p.id = a.staff_id
                  WHERE a.niat_id = ${alias}.niat_id AND a.kind = 'instructor' AND a.to_date IS NULL AND (p.id = ${me}${team}))`;
}

/** Whether the database has raised_by_staff_id (migration 20261213000001). */
async function staffRaiseReady(db: Db): Promise<boolean> {
  const { rows } = await db.query(
    "SELECT 1 FROM information_schema.columns WHERE table_schema = 'core' AND table_name = 'interaction_requests' AND column_name = 'raised_by_staff_id'",
  );
  return rows.length > 0;
}

/** What the "Request a student" form shows; null for anyone who can't raise one (or before the migration). */
export async function staffRaiseOptions(user: SessionUser): Promise<StaffRaiseOptions | null> {
  if (!requestsAvailable() || !canRaiseFor(user)) return null;
  await resumeDue();
  const db = getDb();
  if (!(await staffRaiseReady(db))) return null;
  const params: unknown[] = [];
  const scope = raisableSql(user, "s", params);
  const [{ rows: students }, { rows: topics }, slots] = await Promise.all([
    db.query<{ niat_id: string; name: string; level: number; poc: string; has_open: boolean }>(
      `SELECT s.niat_id, s.full_name AS name, COALESCE(ls.level, 0)::int AS level, COALESCE(p.name, '') AS poc,
              EXISTS (SELECT 1 FROM core.interaction_requests q WHERE q.niat_id = s.niat_id AND q.status = ANY($${params.length + 1}::text[])) AS has_open
       FROM core.students s
       LEFT JOIN logs.students ls ON upper(ls.id) = s.niat_id
       LEFT JOIN LATERAL (SELECT st.name FROM core.student_assignments a JOIN core.staff st ON st.id = a.staff_id
                          WHERE a.niat_id = s.niat_id AND a.kind = 'instructor' AND a.to_date IS NULL LIMIT 1) p ON true
       WHERE s.status = 'active' AND ${scope}
       ORDER BY s.full_name`,
      [...params, [...OPEN_STATUSES]],
    ),
    db.query<{ id: string; level: number; topic: string; subtopic: string }>(`${CHOICES_SQL} ORDER BY c.level, c.tpos, c.spos`),
    db
      .query<SlotRow>(
        `${SLOT_SQL} WHERE sl.host_staff_id = $1::bigint AND sl.status = 'open' AND (sl.slot_date + sl.start_time) > ${IST_NOW}
         ORDER BY sl.slot_date, sl.start_time LIMIT 30`,
        [staffId(user)],
      )
      .then((r) => r.rows.map(toSlot)),
  ]);
  return {
    students: students.map((s): RaiseStudent => ({ niatId: s.niat_id, name: s.name, level: s.level, poc: s.poc, hasOpen: s.has_open })),
    topics: topics.map((t): TopicChoice => ({ id: t.id, level: t.level, topic: t.topic, subtopic: t.subtopic })),
    slots,
  };
}

/**
 * Raise a request for a student: one of yours (see raisableSql) with no open request, one topic (1–5 of its
 * subtopics, or the whole topic) of one level up to the student's, and optionally one of your own open slots
 * (else your open queue). You take it; the student sees it on their page, can mark Ready, postpone or cancel.
 */
export async function raiseForStudent(
  user: SessionUser,
  input: { niatId: string; subtopicIds: string[]; slotId: string | null; note: string; level: number },
): Promise<Done<{ id?: string }>> {
  if (!requestsAvailable()) return noDb();
  if (!canRaiseFor(user)) return fail("FORBIDDEN", "Only instructors and Senior SDIs can request an interaction with a student.");
  const ids = [...new Set(input.subtopicIds.map(String))];
  if (ids.length < 1 || ids.length > MAX_TOPICS) return fail("BAD_TOPICS", `Pick 1 to ${MAX_TOPICS} topics.`);
  const note = input.note.trim();
  if (note.length > 1000) return fail("INVALID", "Keep the note under 1,000 characters.");
  const niatId = input.niatId.trim().toUpperCase();
  return tx({ kind: "staff", user }, async (db) => {
    if (!(await staffRaiseReady(db))) stop("INVALID", "This needs a database update (migration 20261213000001) first. Ask an admin.");
    const params: unknown[] = [niatId];
    const { rows: st } = await db.query<{ niat_id: string; level: number }>(
      `SELECT s.niat_id, COALESCE((SELECT ls.level FROM logs.students ls WHERE upper(ls.id) = s.niat_id LIMIT 1), 0)::int AS level
       FROM core.students s WHERE s.niat_id = $1 AND s.status = 'active' AND ${raisableSql(user, "s", params)}`,
      params,
    );
    const student = st[0] ?? stop("NOT_FOUND", "That student isn't one of yours (or isn't active).");
    const { rows: open } = await db.query("SELECT 1 FROM core.interaction_requests WHERE niat_id = $1 AND status = ANY($2::text[]) LIMIT 1", [niatId, [...OPEN_STATUSES]]);
    if (open.length) stop("ALREADY_OPEN", "This student already has an open request. Pick that one up from your queue instead.");
    if (!Number.isInteger(input.level) || input.level < 0 || input.level > student.level) stop("BAD_TOPICS", `Pick a level from 0 to ${student.level}.`);
    const { rows: picked } = await db.query<{ id: string; level: number; topic: string; subtopic: string }>(`${CHOICES_SQL} WHERE c.id = ANY($1::text[]) AND c.level = $2`, [
      ids,
      input.level,
    ]);
    if (picked.length !== ids.length) stop("BAD_TOPICS", "Some topics aren't available for that level any more. Pick again.");
    if (picked.some((p) => p.topic !== picked[0].topic)) stop("BAD_TOPICS", "Pick one topic, then its subtopics.");
    if (picked.length > 1 && picked.some((p) => !p.subtopic)) stop("BAD_TOPICS", "Pick one topic, then its subtopics.");
    // The raiser takes it; their Senior SDI approves any refusal, as for their students' own requests.
    const { rows: me } = await db.query<{ senior_id: string | null }>("SELECT senior_id::text FROM core.staff WHERE id = $1::bigint AND active", [staffId(user)]);
    if (!me[0]) stop("FORBIDDEN", "Your staff account isn't active.");
    let slotId: string | null = null;
    let slotLabel = "";
    if (input.slotId) {
      const { rows } = await db.query<{ id: string; host: string; status: string; capacity: number; booked_count: number; future: boolean; label: string }>(
        `SELECT id::text, host_staff_id::text AS host, status, capacity, booked_count, (slot_date + start_time) > ${IST_NOW} AS future,
                to_char(slot_date, 'Dy DD Mon') || ', ' || to_char(start_time, 'HH24:MI') || '–' || to_char(end_time, 'HH24:MI') AS label
         FROM core.interaction_slots WHERE id = $1::bigint FOR UPDATE`,
        [input.slotId],
      );
      const slot = rows[0];
      if (!slot || slot.host !== staffId(user) || slot.status !== "open" || !slot.future) stop("BAD_SLOT", "That slot isn't available. Pick another or use your open queue.");
      if (slot!.booked_count >= slot!.capacity) stop("SLOT_FULL", "That slot just filled up. Pick another or use your open queue.");
      slotId = slot!.id;
      slotLabel = slot!.label;
    }
    await because(db, `Raised by ${user.name} for the student`);
    const { rows: made } = await db.query<{ id: string }>(
      `INSERT INTO core.interaction_requests (niat_id, slot_id, sdi_id, senior_id, level, student_note, raised_by_staff_id)
       VALUES ($1, $2::bigint, $3::bigint, $4::bigint, $5, $6, $3::bigint) RETURNING id::text`,
      [niatId, slotId, staffId(user), me[0]!.senior_id, input.level, note],
    );
    const id = made[0].id;
    const ordered = ids.map((sid) => picked.find((p) => p.id === sid)!);
    await db.query(
      `INSERT INTO core.interaction_request_topics (request_id, position, subtopic_id, level, topic, subtopic)
       SELECT $1::bigint, x.pos, x.sid, x.level, x.topic, x.subtopic FROM jsonb_to_recordset($2::jsonb) AS x(pos int, sid text, level int, topic text, subtopic text)`,
      [id, JSON.stringify(ordered.map((p, i) => ({ pos: i + 1, sid: p.subtopic ? p.id : null, level: p.level, topic: p.topic, subtopic: p.subtopic })))],
    );
    if (slotId) {
      await db.query(
        `UPDATE core.interaction_slots SET booked_count = booked_count + 1, status = CASE WHEN booked_count + 1 >= capacity THEN 'full' ELSE status END WHERE id = $1::bigint`,
        [slotId],
      );
    }
    await event(db, id, { kind: "staff", user }, "status", `Raised the request for the student${slotId ? ` (slot ${slotLabel} IST)` : ""}`, false);
    // A Senior SDI raising it for a team member's student: that student's POC hears about it.
    const basics = await studentBasics(db, niatId);
    if (basics.poc && basics.poc.id !== staffId(user)) {
      const who = await studentLabel(db, niatId);
      await notify(
        db,
        [basics.poc.id],
        { kind: "staff", user },
        `Interaction requested with ${who}`,
        `${user.name} raised an interaction request for your student ${who} and will take it.\nTopics: ${ordered.map((t) => t.subtopic || t.topic).join(", ")}`,
        requestLink(id),
      );
    }
    return { ok: true as const, message: `Requested. It's in your queue${slotId ? ` for ${slotLabel} (IST)` : ""}, and on the student's page.`, id };
  });
}
