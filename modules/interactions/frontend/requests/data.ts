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
import {
  MAX_TOPICS,
  MIN_REASON,
  type Allowed,
  type Done,
  type ErrorCode,
  type Fail,
  type Feedback,
  type NotTakenKind,
  type PerformanceTag,
  type QueueItem,
  type RequestDetail,
  type RequestEvent,
  type RequestStatus,
  type Slot,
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

export const REQUEST_TABLES = [
  "student_clearance",
  "interaction_slots",
  "interaction_requests",
  "interaction_request_topics",
  "interaction_request_events",
  "interaction_feedback",
] as const;
export const REQUESTS_MIGRATION = "platform/db/core/migrations/20261130000001_interaction_requests.sql";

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
                      AND has_table_privilege(current_user, 'core.' || t.name, 'INSERT')
                      AND has_table_privilege(current_user, 'core.' || t.name, 'UPDATE') END AS usable,
            current_user AS role
     FROM unnest($1::text[]) AS t(name)`,
    [[...REQUEST_TABLES]],
  );
  const missingTables = rows.filter((r) => !r.present).map((r) => r.name);
  const noAccess = rows.filter((r) => r.present && !r.usable).map((r) => r.name);
  return missingTables.length || noAccess.length ? { ready: false, role: rows[0]?.role ?? "", missingTables, noAccess } : { ready: true };
}

type Actor = { kind: "staff"; user: SessionUser } | { kind: "student"; student: StudentUser };

/** One transaction that tells the change log who is acting. Errors thrown as RequestError come back as a Fail. */
async function tx<T>(actor: Actor, work: (db: Db) => Promise<T>): Promise<T | Fail> {
  const client = await (getDb() as unknown as Pool).connect();
  try {
    await client.query("BEGIN");
    const who =
      actor.kind === "staff"
        ? { id: /^\d+$/.test(actor.user.id) ? actor.user.id : "", name: actor.user.name, email: actor.user.email, role: actor.user.role, detail: "interaction requests" }
        : { id: "", name: actor.student.name, email: "", role: "student", detail: `student portal · ${actor.student.niatId}` };
    await client.query(
      `SELECT set_config('app.source', 'ui', true), set_config('app.source_detail', $1, true), set_config('app.actor_staff_id', $2, true),
              set_config('app.actor_name', $3, true), set_config('app.actor_email', $4, true), set_config('app.actor_role', $5, true)`,
      [who.detail, who.id, who.name, who.email, who.role],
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
    throw err;
  } finally {
    client.release();
  }
}

const staffId = (user: SessionUser) => (/^\d+$/.test(user.id) ? user.id : null);

/** The WHERE condition limiting requests (alias) to the ones this staff member may see. */
function scopeSql(user: SessionUser, alias: string, params: unknown[]): string {
  if (isAdminRole(user.role)) return "TRUE";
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

/** One row per request with everything a queue card needs (the queue position is among the POC's waiting requests). */
const ITEM_SQL = `
SELECT q.id::text, q.niat_id, s.full_name AS student_name, q.level, q.sdi_id::text, sdi.name AS sdi_name, q.senior_id::text, sen.name AS senior_name,
       q.slot_id::text, sl.slot_date::text AS slot_date, to_char(sl.start_time, 'HH24:MI') AS slot_start, to_char(sl.end_time, 'HH24:MI') AS slot_end,
       q.status, q.sdi_outcome, q.not_taken_kind, q.sdi_reason, q.interaction_id, q.approval_status, q.approval_reason, q.student_note,
       q.requested_at, q.ready_at, q.started_at, q.outcome_at, q.closed_at,
       COALESCE((SELECT json_agg(json_build_object('subtopicId', t.subtopic_id, 'level', t.level, 'topic', t.topic, 'subtopic', t.subtopic) ORDER BY t.position)
                 FROM core.interaction_request_topics t WHERE t.request_id = q.id), '[]') AS topics,
       EXISTS (SELECT 1 FROM core.interaction_feedback f WHERE f.request_id = q.id) AS has_feedback,
       (SELECT count(*)::int FROM core.interaction_request_events e WHERE e.request_id = q.id) AS events,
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
  topics: QueueItem["topics"];
  has_feedback: boolean;
  events: number;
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
  };
}

/** Staff queues. Each tab is a fixed set of states; scope always applies. */
export type QueueQuery = {
  tab: "upcoming" | "ongoing" | "fulfilled" | "approvals" | "team" | "closed";
  /** Fulfilled tab: also approved Not taken / No-show (and cancelled). */
  allClosed?: boolean;
};

const TAB_STATUSES: Record<QueueQuery["tab"], RequestStatus[]> = {
  upcoming: ["requested", "ready"],
  ongoing: ["in_progress", "pending_approval"],
  fulfilled: ["completed"],
  approvals: ["pending_approval"],
  team: ["requested", "ready", "in_progress", "pending_approval"],
  closed: ["completed", "not_taken", "no_show", "cancelled"],
};

export async function listQueue(user: SessionUser, query: QueueQuery): Promise<QueueItem[]> {
  if (!requestsAvailable()) return [];
  const params: unknown[] = [];
  const where = [scopeSql(user, "q", params)];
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
      ? "ORDER BY q.sdi_id, position NULLS LAST, q.requested_at"
      : query.tab === "fulfilled" || query.tab === "closed"
        ? "ORDER BY COALESCE(q.closed_at, q.updated_at) DESC LIMIT 200"
        : "ORDER BY COALESCE(q.outcome_at, q.started_at, q.requested_at)";
  const { rows } = await getDb().query<ItemRow>(`${ITEM_SQL} WHERE ${where.join(" AND ")} ${order}`, params);
  return rows.map(toItem);
}

/** How many requests wait for this person's approval (the tab badge). */
export async function pendingApprovalCount(user: SessionUser): Promise<number> {
  if (!requestsAvailable() || !(isAdminRole(user.role) || user.role === "senior_instructor")) return 0;
  const params: unknown[] = [];
  const mine = isAdminRole(user.role) ? "TRUE" : (params.push(staffId(user)), `senior_id = $1::bigint`);
  const { rows } = await getDb().query<{ n: number }>(`SELECT count(*)::int AS n FROM core.interaction_requests WHERE status = 'pending_approval' AND ${mine}`, params);
  return rows[0]?.n ?? 0;
}

/** Admin / super admin table: server-side filters and paging. */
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
  q?: string;
  page?: number;
};
export const ADMIN_PAGE = 25;

export async function adminList(user: SessionUser, f: AdminFilter): Promise<{ rows: QueueItem[]; total: number; page: number; pageCount: number }> {
  if (!requestsAvailable() || !isAdminRole(user.role)) return { rows: [], total: 0, page: 1, pageCount: 1 };
  const params: unknown[] = [];
  const where: string[] = ["TRUE"];
  const add = (sql: (p: string) => string, value: unknown) => {
    params.push(value);
    where.push(sql(`$${params.length}`));
  };
  if (f.sdi && /^\d+$/.test(f.sdi)) add((p) => `q.sdi_id = ${p}::bigint`, f.sdi);
  if (f.senior === "none") where.push("q.senior_id IS NULL");
  else if (f.senior && /^\d+$/.test(f.senior)) add((p) => `q.senior_id = ${p}::bigint`, f.senior);
  if (f.from && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(f.from)) add((p) => `q.requested_at >= (${p}::timestamp AT TIME ZONE 'Asia/Kolkata')`, f.from);
  if (f.to && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(f.to))
    add((p) => (f.to!.includes("T") ? `q.requested_at <= (${p}::timestamp AT TIME ZONE 'Asia/Kolkata')` : `q.requested_at < ((${p}::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')`), f.to);
  if (f.status) add((p) => `q.status = ${p}`, f.status);
  if (f.outcome === "taken" || f.outcome === "not_taken") add((p) => `q.sdi_outcome = ${p}`, f.outcome);
  else if (f.outcome === "none") where.push("q.sdi_outcome IS NULL");
  if (f.approval === "pending" || f.approval === "approved" || f.approval === "rejected") add((p) => `q.approval_status = ${p}`, f.approval);
  if (f.hasResponse) {
    where.push(
      `${f.hasResponse === "yes" ? "" : "NOT "}EXISTS (SELECT 1 FROM core.interaction_request_events e WHERE e.request_id = q.id AND e.author_staff_id IS NOT NULL AND e.kind <> 'status')`,
    );
  }
  if (f.hasFeedback) where.push(`${f.hasFeedback === "yes" ? "" : "NOT "}EXISTS (SELECT 1 FROM core.interaction_feedback fb WHERE fb.request_id = q.id)`);
  if (f.level && /^\d{1,2}$/.test(f.level)) add((p) => `q.level = ${p}::smallint`, f.level);
  if (f.topic?.trim())
    add((p) => `EXISTS (SELECT 1 FROM core.interaction_request_topics t WHERE t.request_id = q.id AND (t.topic ILIKE ${p} OR t.subtopic ILIKE ${p}))`, `%${f.topic.trim()}%`);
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

/** People a request can be handed to: a Senior SDI's team (and themselves); for admins every POC. */
async function reassignTargets(db: Db, user: SessionUser, r: { sdi_id: string }): Promise<{ id: string; name: string }[]> {
  const staff = await activeStaff(db);
  const list = isAdminRole(user.role)
    ? staff.filter((s) => s.role === "instructor" || s.role === "senior_instructor")
    : staff.filter((s) => s.id === user.id || (s.role === "instructor" && s.seniorId === user.id));
  return list.filter((s) => s.id !== r.sdi_id).map(({ id, name }) => ({ id, name }));
}

/** One request with its history and feedback (staff only; internal entries included). */
export async function getRequest(user: SessionUser, id: string): Promise<RequestDetail | null> {
  if (!requestsAvailable() || !/^\d+$/.test(id)) return null;
  const params: unknown[] = [id];
  const { rows } = await getDb().query<ItemRow>(`${ITEM_SQL} WHERE q.id = $1::bigint AND ${scopeSql(user, "q", params)}`, params);
  if (!rows[0]) return null;
  const item = toItem(rows[0]);
  const db = getDb();
  const [{ rows: ev }, { rows: fb }] = await Promise.all([
    db.query<{ id: string; created_at: Date; author_name: string; author_role: string; kind: RequestEvent["kind"]; message: string; internal: boolean }>(
      "SELECT id::text, created_at, author_name, author_role, kind, message, internal FROM core.interaction_request_events WHERE request_id = $1::bigint ORDER BY created_at, id",
      [id],
    ),
    db.query<{ id: string; created_at: Date; author: string; tag: PerformanceTag; student_message: string; internal_note: string }>(
      `SELECT f.id::text, f.created_at, st.name AS author, f.tag, f.student_message, f.internal_note
       FROM core.interaction_feedback f JOIN core.staff st ON st.id = f.author_staff_id WHERE f.request_id = $1::bigint ORDER BY f.created_at`,
      [id],
    ),
  ]);
  const r = { sdi_id: item.sdiId, senior_id: item.seniorId };
  const work = canWork(user, r) && !user.viewedBy;
  const approver = isApprover(user, r) && !user.viewedBy;
  const allowed: Allowed = {
    start: work && (item.status === "requested" || item.status === "ready"),
    markTaken: work && ["requested", "ready", "in_progress"].includes(item.status),
    markNotTaken: work && ["requested", "ready", "in_progress"].includes(item.status),
    decide: approver && item.status === "pending_approval",
    feedback: approver && (item.status === "completed" || (item.status === "pending_approval" && item.outcome === "taken")),
    note: user.role !== "success_coach" && !user.viewedBy,
    reassignTo: approver && (item.status === "pending_approval" || item.status === "requested" || item.status === "ready") ? await reassignTargets(db, user, r) : [],
  };
  return {
    item,
    events: ev.map((e) => ({ id: e.id, at: iso(e.created_at)!, author: e.author_name, role: e.author_role, kind: e.kind, message: e.message, internal: e.internal })),
    feedback: fb.map((f): Feedback => ({ id: f.id, at: iso(f.created_at)!, author: f.author, tag: f.tag, studentMessage: f.student_message, internalNote: f.internal_note })),
    allowed,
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

async function event(db: Db, requestId: string, who: Actor, kind: RequestEvent["kind"], message: string, internal: boolean) {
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
    if (r.status !== "requested" && r.status !== "ready") stop("BAD_STATE", r.status === "in_progress" ? "Someone already started this request." : "This request can't be started any more.");
    await db.query(
      "UPDATE core.interaction_requests SET status = 'in_progress', started_by = $2::bigint, started_at = now(), approval_status = NULL, approval_reason = NULL WHERE id = $1::bigint",
      [id, user.id],
    );
    await event(db, id, { kind: "staff", user }, "status", "Started the interaction", false);
    return { ok: true as const, message: "Started. Log the interaction when it's done, or mark it not taken." };
  });
}

/**
 * Records the outcome. From the POC it waits for the Senior SDI; from the approver (Senior SDI or an
 * admin) it is approved at once, since nobody approves their own work twice.
 */
async function recordOutcome(
  db: Db,
  user: SessionUser,
  r: Locked,
  outcome: { kind: "taken"; interactionId: string } | { kind: "not_taken"; reason: string; notTaken: NotTakenKind },
): Promise<string> {
  const direct = isApprover(user, r);
  const finalStatus: RequestStatus = outcome.kind === "taken" ? "completed" : outcome.notTaken === "no_show" ? "no_show" : "not_taken";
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
      direct ? "approved" : "pending",
      direct ? `Recorded by ${user.name}` : null,
      direct ? user.id : null,
      direct ? new Date().toISOString() : null,
    ],
  );
  const what = outcome.kind === "taken" ? "Taken (interaction logged)" : `Not taken: ${outcome.reason}`;
  await event(db, r.id, { kind: "staff", user }, "sdi_outcome", what, true);
  if (direct) await event(db, r.id, { kind: "staff", user }, "status", outcome.kind === "taken" ? "Completed" : finalStatus === "no_show" ? "Missed (no-show)" : "Not taken", false);
  return direct ? "Recorded and approved." : "Recorded. It now waits for the Senior SDI's approval.";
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
    if (!["requested", "ready", "in_progress"].includes(r.status)) stop("BAD_STATE", "This request already has an outcome.");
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
    if (!["requested", "ready", "in_progress"].includes(r.status)) stop("BAD_STATE", "This request already has an outcome.");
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
    const actor: Actor = { kind: "staff", user };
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

/** Hands a waiting request to someone else in the team (Senior SDI or admin), before anyone starts it. */
export async function reassign(user: SessionUser, id: string, to: string): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  return tx({ kind: "staff", user }, async (db) => {
    const r = await lock(db, user, id);
    if (!isApprover(user, r)) stop("FORBIDDEN", "Only the Senior SDI or an admin can hand a request over.");
    if (r.status !== "requested" && r.status !== "ready") stop("BAD_STATE", "Only waiting requests can be handed over.");
    const targets = await reassignTargets(db, user, r);
    const target = targets.find((t) => t.id === to) ?? stop("INVALID", "Pick someone from your team.");
    const t = (await activeStaff(db)).find((s) => s.id === target.id)!;
    const senior = t.role === "senior_instructor" ? t.id : (t.seniorId ?? null);
    await db.query("UPDATE core.interaction_requests SET sdi_id = $2::bigint, senior_id = $3::bigint, slot_id = NULL WHERE id = $1::bigint", [id, t.id, senior]);
    await releaseSeat(db, r.slot_id);
    await event(db, id, { kind: "staff", user }, "reassignment", `Handed to ${t.name}`, false);
    return { ok: true as const, message: `Handed to ${t.name}.` };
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
  if (isAdminRole(user.role)) return "TRUE";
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

export async function createSlot(user: SessionUser, input: { hostId: string; date: string; start: string; end: string; capacity: number }): Promise<Done> {
  const blocked = staffGuard(user);
  if (blocked) return blocked;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^\d{2}:\d{2}$/.test(input.start) || !/^\d{2}:\d{2}$/.test(input.end)) return fail("INVALID", "Pick a date, a start and an end time.");
  if (input.end <= input.start) return fail("INVALID", "The end time must be after the start.");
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

function toStudentRequest(r: ItemRow, feedback: Map<string, StudentRequest["feedback"]>): StudentRequest {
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
    feedback: feedback.get(r.id) ?? [],
  };
}

/** Everything the student's page shows, from their own session only. */
export async function studentView(student: StudentUser): Promise<StudentView | null> {
  if (!requestsAvailable()) return null;
  const db = getDb();
  const basics = await studentBasics(db, student.niatId);
  const [{ rows }, { rows: fb }, { rows: topics }, slots] = await Promise.all([
    db.query<ItemRow>(`${ITEM_SQL} WHERE q.niat_id = $1 ORDER BY q.requested_at DESC LIMIT 50`, [student.niatId]),
    db.query<{ request_id: string; created_at: Date; author: string; tag: PerformanceTag; student_message: string }>(
      `SELECT f.request_id::text, f.created_at, st.name AS author, f.tag, f.student_message
       FROM core.interaction_feedback f JOIN core.staff st ON st.id = f.author_staff_id WHERE f.niat_id = $1 ORDER BY f.created_at DESC`,
      [student.niatId],
    ),
    db.query<{ id: string; topic: string; subtopic: string }>(
      `SELECT su.id, t.name AS topic, su.name AS subtopic FROM core.curriculum_subtopics su JOIN core.curriculum_topics t ON t.id = su.topic_id
       WHERE t.level = $1 AND NOT su.archived AND NOT t.archived ORDER BY t.position, su.position`,
      [basics.level],
    ),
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
  const all = rows.map((r) => toStudentRequest(r, feedback));
  return {
    name: student.name,
    cleared: basics.cleared,
    poc: basics.poc ? { id: basics.poc.id, name: basics.poc.name } : null,
    level: basics.level,
    open: all.find((r) => ["requested", "ready", "in_progress", "pending_approval"].includes(r.status)) ?? null,
    history: all,
    topics: topics.map((t): TopicChoice => ({ id: t.id, topic: t.topic, subtopic: t.subtopic })),
    slots,
    readOnly: !!student.viewedBy,
  };
}

function studentGuard(student: StudentUser): Fail | null {
  if (!requestsAvailable()) return noDb();
  if (student.viewedBy) return fail("FORBIDDEN", "Read-only while an admin views this portal.");
  return null;
}

/** Raise a request: clearance, POC, 1–5 topics of the student's level, and a free seat in one of their POC's slots (or the open queue). */
export async function raiseRequest(student: StudentUser, input: { subtopicIds: string[]; slotId: string | null; note: string }): Promise<Done<{ id?: string }>> {
  const blocked = studentGuard(student);
  if (blocked) return blocked;
  const ids = [...new Set(input.subtopicIds.map(String))];
  if (ids.length < 1 || ids.length > MAX_TOPICS) return fail("BAD_TOPICS", `Pick 1 to ${MAX_TOPICS} topics.`);
  const note = input.note.trim();
  if (note.length > 1000) return fail("INVALID", "Keep the note under 1,000 characters.");
  return tx({ kind: "student", student }, async (db) => {
    const basics = await studentBasics(db, student.niatId);
    if (!basics.cleared.feePaid || !basics.cleared.approved)
      stop("CLEARANCE_REQUIRED", "You can raise requests once your fee is marked paid and an admin has approved you for interactions.");
    const poc = basics.poc ?? stop("NO_POC", "You don't have a POC yet, so there's no one to send a request to. Ask your admin.");
    const { rows: picked } = await db.query<{ id: string; level: number; topic: string; subtopic: string }>(
      `SELECT su.id, t.level, t.name AS topic, su.name AS subtopic FROM core.curriculum_subtopics su JOIN core.curriculum_topics t ON t.id = su.topic_id
       WHERE su.id = ANY($1::text[]) AND t.level = $2 AND NOT su.archived AND NOT t.archived`,
      [ids, basics.level],
    );
    if (picked.length !== ids.length) stop("BAD_TOPICS", "Some topics aren't available for your level any more. Pick again.");
    let slotId: string | null = null;
    if (input.slotId) {
      const { rows } = await db.query<{ id: string; host: string; status: string; capacity: number; booked_count: number; future: boolean }>(
        `SELECT id::text, host_staff_id::text AS host, status, capacity, booked_count, (slot_date + start_time) > ${IST_NOW} AS future
         FROM core.interaction_slots WHERE id = $1::bigint FOR UPDATE`,
        [input.slotId],
      );
      const slot = rows[0];
      if (!slot || slot.host !== poc.id || slot.status === "cancelled" || slot.status === "closed" || !slot.future) stop("BAD_SLOT", "That slot isn't available. Pick another or join the open queue.");
      if (slot!.status === "full" || slot!.booked_count >= slot!.capacity) stop("SLOT_FULL", "That slot just filled up. Pick another or join the open queue.");
      slotId = slot!.id;
    }
    const { rows: made } = await db.query<{ id: string }>(
      `INSERT INTO core.interaction_requests (niat_id, slot_id, sdi_id, senior_id, level, student_note)
       VALUES ($1, $2::bigint, $3::bigint, $4::bigint, $5, $6) RETURNING id::text`,
      [student.niatId, slotId, poc.id, poc.senior_id, basics.level, note],
    );
    const id = made[0].id;
    // Topics in the order the student picked them.
    const ordered = ids.map((sid) => picked.find((p) => p.id === sid)!);
    await db.query(
      `INSERT INTO core.interaction_request_topics (request_id, position, subtopic_id, level, topic, subtopic)
       SELECT $1::bigint, x.pos, x.sid, x.level, x.topic, x.subtopic FROM jsonb_to_recordset($2::jsonb) AS x(pos int, sid text, level int, topic text, subtopic text)`,
      [id, JSON.stringify(ordered.map((p, i) => ({ pos: i + 1, sid: p.id, level: p.level, topic: p.topic, subtopic: p.subtopic })))],
    );
    if (slotId) {
      await db.query(
        `UPDATE core.interaction_slots SET booked_count = booked_count + 1, status = CASE WHEN booked_count + 1 >= capacity THEN 'full' ELSE status END WHERE id = $1::bigint`,
        [slotId],
      );
    }
    await event(db, id, { kind: "student", student }, "status", "Raised the request", false);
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
    if (r.status !== "requested") stop("BAD_STATE", r.status === "ready" ? "You're already marked ready." : "This request has moved on.");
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
    if (r.status !== "requested" && r.status !== "ready") stop("BAD_STATE", "Your POC has already started this request, so it can't be cancelled.");
    await db.query("UPDATE core.interaction_requests SET status = 'cancelled', closed_at = now() WHERE id = $1::bigint", [id]);
    if (r.slot_id) {
      await db.query("SELECT 1 FROM core.interaction_slots WHERE id = $1::bigint FOR UPDATE", [r.slot_id]);
      await releaseSeat(db, r.slot_id);
    }
    await event(db, id, { kind: "student", student }, "status", "Cancelled the request", false);
    return { ok: true as const, message: "Request cancelled." };
  });
}
