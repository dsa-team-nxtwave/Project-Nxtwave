/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import "server-only";
import type { Pool } from "pg";
import { authMode } from "@/common/auth/config";
import type { Db } from "@/common/auth/core/db";
import { isAdminRole, type SessionUser } from "@/common/auth/roles";
import type { StudentUser } from "@/common/auth/student/session";
import { getDb } from "@/common/db/pool";
import { ACTIONS, ACTIVE, can, MAX_ACTIVE_PER_STUDENT, ticketCode, type TicketAction, type TicketStatus } from "./lib/lifecycle";
import type { HallStaffRow, HallStats, InProgressRow, Ticket, TicketDetail, TicketDone, TicketErrorCode, TicketEvent, TicketFail, TicketStats } from "./lib/types";

/*
 * Doubt tickets: every query and rule (platform/db/core/migrations/20261205000001, docs/DOUBT_TICKETS_PLAN.md).
 *
 * Who sees what:
 *   - a student: their own tickets only (keyed by their session, never by an id they send)
 *   - SDIs (instructors, senior instructors, admins): their halls' open tickets in the queue, the ones they
 *     hold, and any ticket by its number (an SDI sent to another hall searches for it)
 *   - Senior SDIs and admins: every hall, the stats, who has what in progress
 * Every change is one transaction: the ticket row is locked (FOR UPDATE), the move is checked against
 * lib/lifecycle.ts, and an event is added to the ticket's history.
 */

class TicketError extends Error {
  constructor(public readonly fail: TicketFail) {
    super(fail.error);
  }
}
const fail = (code: TicketErrorCode, error: string): TicketFail => ({ ok: false, code, error });
const stop = (code: TicketErrorCode, error: string): never => {
  throw new TicketError(fail(code, error));
};
export const doubtsAvailable = () => authMode() === "database";

/** Who may pick up and solve tickets. */
export const isSdi = (user: Pick<SessionUser, "role">) => user.role === "instructor" || user.role === "senior_instructor" || isAdminRole(user.role);
/** Who sees every hall and the stats. */
export const seesAllHalls = (user: Pick<SessionUser, "role">) => user.role === "senior_instructor" || isAdminRole(user.role);
const staffId = (user: SessionUser) => (/^\d+$/.test(user.id) ? user.id : null);

/** Whether the migration has run here (the pages show a notice instead of failing). */
export async function doubtsReady(): Promise<boolean> {
  if (!doubtsAvailable()) return false;
  const { rows } = await getDb().query<{ ok: boolean }>("SELECT to_regclass('core.doubt_tickets') IS NOT NULL AND to_regclass('core.hall_staff') IS NOT NULL AS ok");
  return !!rows[0]?.ok;
}

async function tx<T>(work: (db: Db) => Promise<T>): Promise<T | TicketFail> {
  if (!doubtsAvailable()) return fail("NO_DATABASE", "Doubt tickets need the database.");
  const client = await (getDb() as unknown as Pool).connect();
  try {
    await client.query("BEGIN");
    const result = await work(client as unknown as Db);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    if (err instanceof TicketError) return err.fail;
    const pg = err as { code?: string; constraint?: string };
    if (pg.code === "23505" && pg.constraint === "doubt_tickets_one_in_progress")
      return fail("BUSY", "You already have a ticket in progress. Close it (or reject it) before starting another.");
    throw err;
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------- reading

/** Lists leave the (long) transcripts out; one ticket, and a student's own tickets, include them. */
const selectWith = (transcript: boolean) => `
  SELECT t.id::text, t.niat_id, s.full_name AS student_name, t.college, t.hall, t.level, t.topic, t.subtopic, t.question, t.link,
         t.status, t.sdi_id::text, st.name AS sdi_name, t.resolution, ${transcript ? "t.transcript" : "NULL::text AS transcript"}, t.student_ack,
         t.raised_at, t.accepted_at, t.started_at, t.resolved_at, t.closed_at
  FROM core.doubt_tickets t
  JOIN core.students s ON s.niat_id = t.niat_id
  LEFT JOIN core.staff st ON st.id = t.sdi_id`;
const SELECT = selectWith(false);

type Row = {
  id: string;
  niat_id: string;
  student_name: string;
  college: string;
  hall: string;
  level: number | null;
  topic: string;
  subtopic: string | null;
  question: string;
  link: string | null;
  status: TicketStatus;
  sdi_id: string | null;
  sdi_name: string | null;
  resolution: string | null;
  transcript: string | null;
  student_ack: "cleared" | "still_stuck" | null;
  raised_at: Date;
  accepted_at: Date | null;
  started_at: Date | null;
  resolved_at: Date | null;
  closed_at: Date | null;
};
const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
function toTicket(r: Row): Ticket {
  return {
    id: r.id,
    code: ticketCode(r.id),
    niatId: r.niat_id,
    studentName: r.student_name,
    college: r.college,
    hall: r.hall,
    level: r.level,
    topic: r.topic,
    subtopic: r.subtopic,
    question: r.question,
    link: r.link,
    status: r.status,
    sdiId: r.sdi_id,
    sdiName: r.sdi_name,
    resolution: r.resolution,
    transcript: r.transcript,
    studentAck: r.student_ack,
    raisedAt: iso(r.raised_at)!,
    acceptedAt: iso(r.accepted_at),
    startedAt: iso(r.started_at),
    resolvedAt: iso(r.resolved_at),
    closedAt: iso(r.closed_at),
  };
}

async function eventsFor(db: Db, ids: string[]): Promise<Map<string, TicketEvent[]>> {
  const out = new Map<string, TicketEvent[]>();
  if (!ids.length) return out;
  const { rows } = await db.query<{ ticket_id: string; kind: TicketEvent["kind"]; actor_name: string; student: boolean; message: string; created_at: Date }>(
    `SELECT ticket_id::text, kind, actor_name, actor_staff_id IS NULL AS student, message, created_at
     FROM core.doubt_ticket_events WHERE ticket_id = ANY($1::bigint[]) ORDER BY created_at, id`,
    [ids],
  );
  for (const r of rows) {
    const list = out.get(r.ticket_id) ?? [];
    list.push({ kind: r.kind, by: r.actor_name, byStudent: r.student, message: r.message, at: iso(r.created_at)! });
    out.set(r.ticket_id, list);
  }
  return out;
}

async function withEvents(db: Db, tickets: Ticket[]): Promise<TicketDetail[]> {
  const events = await eventsFor(db, tickets.map((t) => t.id));
  return tickets.map((t) => ({ ...t, events: events.get(t.id) ?? [] }));
}

/** The halls this person works in (core.hall_staff). */
export async function myHalls(user: SessionUser): Promise<{ college: string; hall: string; kind: "instructor" | "support" }[]> {
  const id = staffId(user);
  if (!id) return [];
  const { rows } = await getDb().query<{ college: string; hall: string; kind: "instructor" | "support" }>(
    "SELECT college, hall, kind FROM core.hall_staff WHERE staff_id = $1 ORDER BY college, hall",
    [id],
  );
  return rows;
}

/** Open tickets in this person's halls, oldest first (the bucket any of them can pick from). */
export async function hallQueue(user: SessionUser): Promise<Ticket[]> {
  const id = staffId(user);
  if (!id) return [];
  const { rows } = await getDb().query<Row>(
    `${SELECT}
     WHERE t.status = 'open' AND EXISTS (SELECT 1 FROM core.hall_staff h WHERE h.staff_id = $1 AND h.college = t.college AND h.hall = t.hall)
     ORDER BY t.raised_at`,
    [id],
  );
  return rows.map(toTicket);
}

/** How many tickets wait in this person's halls (the sidebar's number). 0 when the feature isn't set up. */
export async function openCount(user: SessionUser): Promise<number> {
  const id = staffId(user);
  if (!id || !doubtsAvailable()) return 0;
  try {
    const { rows } = await getDb().query<{ n: number }>(
      `SELECT count(*)::int AS n FROM core.doubt_tickets t
       WHERE t.status = 'open' AND EXISTS (SELECT 1 FROM core.hall_staff h WHERE h.staff_id = $1 AND h.college = t.college AND h.hall = t.hall)`,
      [id],
    );
    return rows[0]?.n ?? 0;
  } catch {
    return 0;
  }
}

/** Tickets this person holds and hasn't finished: in progress first, then accepted, then waiting for the student. */
export async function myOpenTickets(user: SessionUser): Promise<TicketDetail[]> {
  const id = staffId(user);
  if (!id) return [];
  const db = getDb();
  const { rows } = await db.query<Row>(
    `${SELECT} WHERE t.sdi_id = $1 AND t.status IN ('accepted', 'in_progress', 'resolved')
     ORDER BY CASE t.status WHEN 'in_progress' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END, t.raised_at`,
    [id],
  );
  return withEvents(db, rows.map(toTicket));
}

/** Tickets this person has worked on (held now or before), newest first. */
export async function myHistory(user: SessionUser, limit = 100): Promise<Ticket[]> {
  const id = staffId(user);
  if (!id) return [];
  const { rows } = await getDb().query<Row>(
    `${SELECT}
     WHERE t.sdi_id = $1 OR EXISTS (SELECT 1 FROM core.doubt_ticket_events e WHERE e.ticket_id = t.id AND e.actor_staff_id = $1)
     ORDER BY t.raised_at DESC LIMIT $2`,
    [id, limit],
  );
  return rows.map(toTicket);
}

/** One ticket with its history, for any SDI (search by number). Null when there is no such ticket. */
export async function getTicket(user: SessionUser, ticketId: string): Promise<TicketDetail | null> {
  if (!isSdi(user) && user.role !== "success_coach") return null;
  const db = getDb();
  const { rows } = await db.query<Row>(`${selectWith(true)} WHERE t.id = $1`, [ticketId]);
  if (!rows[0]) return null;
  return (await withEvents(db, [toTicket(rows[0])]))[0];
}

/** A student's tickets on the staff pages (their POC and anyone else who may see the student). */
export async function studentTickets(niatId: string, limit = 50): Promise<TicketDetail[]> {
  const db = getDb();
  const { rows } = await db.query<Row>(`${selectWith(true)} WHERE t.niat_id = $1 ORDER BY t.raised_at DESC LIMIT $2`, [niatId.toUpperCase(), limit]);
  return withEvents(db, rows.map(toTicket));
}

/**
 * Logged doubts (closed by an SDI with a transcript), newest first: the Doubt logs tab, like the
 * Interactions page. Senior SDIs and admins see every one (filter by hall or SDI); an SDI sees the doubts
 * they logged and the doubts of their own students (POC), whoever logged them.
 */
export async function doubtLogs(user: SessionUser, filter: { hall?: string; sdi?: string } = {}, limit = 300): Promise<Ticket[]> {
  const id = staffId(user);
  const all = seesAllHalls(user);
  if (!all && !id) return [];
  const [college, hall] = filter.hall?.includes("|") ? filter.hall.split("|") : [null, null];
  const { rows } = await getDb().query<Row>(
    `${SELECT}
     WHERE t.status IN ('resolved', 'closed')
       AND ($1 OR t.sdi_id = $2::bigint OR EXISTS (
             SELECT 1 FROM core.student_assignments a
             WHERE a.niat_id = t.niat_id AND a.kind = 'instructor' AND a.to_date IS NULL AND a.staff_id = $2::bigint))
       AND ($3::text IS NULL OR (t.college = $3 AND t.hall = $4))
       AND ($5::bigint IS NULL OR t.sdi_id = $5::bigint)
     ORDER BY t.resolved_at DESC NULLS LAST LIMIT $6`,
    [all, id, college, hall, all && filter.sdi && /^\d+$/.test(filter.sdi) ? filter.sdi : null, limit],
  );
  return rows.map(toTicket);
}

/** SDIs who have logged a doubt (the Doubt logs filter). */
export async function doubtLoggers(): Promise<{ id: string; name: string }[]> {
  const { rows } = await getDb().query<{ id: string; name: string }>(
    `SELECT DISTINCT s.id::text, s.name FROM core.doubt_tickets t JOIN core.staff s ON s.id = t.sdi_id
     WHERE t.status IN ('resolved', 'closed') ORDER BY s.name`,
  );
  return rows;
}

// ---------------------------------------------------------------- Senior SDI and admin

/** A period of whole IST days, both ends included (YYYY-MM-DD). */
export type DayRange = { from: string; to: string };
const todayIst = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const RANGE_SQL = `range AS (SELECT ($1::date::timestamp AT TIME ZONE 'Asia/Kolkata') AS start, (($2::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata') AS stop)`;

/** Every hall that has students or SDIs: its tickets right now, and those raised and cleared in the period (IST; today by default). */
export async function hallStats(period?: DayRange): Promise<HallStats[]> {
  const p = period ?? { from: todayIst(), to: todayIst() };
  const { rows } = await getDb().query<{
    college: string;
    hall: string;
    sdis: number;
    open: number;
    accepted: number;
    in_progress: number;
    waiting: number;
    cleared: number;
    raised: number;
  }>(
    `WITH halls AS (
       SELECT college, hall FROM core.hall_staff
       UNION SELECT college, hall FROM core.doubt_tickets
     ), ${RANGE_SQL}
     SELECT h.college, h.hall,
            (SELECT count(*) FROM core.hall_staff x WHERE x.college = h.college AND x.hall = h.hall)::int AS sdis,
            count(t.id) FILTER (WHERE t.status = 'open')::int AS open,
            count(t.id) FILTER (WHERE t.status = 'accepted')::int AS accepted,
            count(t.id) FILTER (WHERE t.status = 'in_progress')::int AS in_progress,
            count(t.id) FILTER (WHERE t.status = 'resolved')::int AS waiting,
            count(t.id) FILTER (WHERE t.status = 'closed' AND t.closed_at >= (SELECT start FROM range) AND t.closed_at < (SELECT stop FROM range))::int AS cleared,
            count(t.id) FILTER (WHERE t.raised_at >= (SELECT start FROM range) AND t.raised_at < (SELECT stop FROM range))::int AS raised
     FROM halls h LEFT JOIN core.doubt_tickets t ON t.college = h.college AND t.hall = h.hall
     GROUP BY h.college, h.hall
     ORDER BY h.college, NULLIF(regexp_replace(h.hall, '\\D', '', 'g'), '')::int NULLS LAST, h.hall`,
    [p.from, p.to],
  );
  return rows.map((r) => ({
    college: r.college,
    hall: r.hall,
    sdis: r.sdis,
    open: r.open,
    accepted: r.accepted,
    inProgress: r.in_progress,
    waiting: r.waiting,
    cleared: r.cleared,
    raised: r.raised,
  }));
}

/** Totals for the tickets raised in the period (IST, both days included). */
export async function ticketStats(period: DayRange): Promise<TicketStats> {
  const { rows } = await getDb().query<{
    raised: number;
    cleared: number;
    cancelled: number;
    pickup: number | null;
    solve: number | null;
    stuck: number;
  }>(
    `WITH ${RANGE_SQL}, p AS (
       SELECT * FROM core.doubt_tickets
       WHERE raised_at >= (SELECT start FROM range) AND raised_at < (SELECT stop FROM range)
     )
     SELECT count(*)::int AS raised,
            count(*) FILTER (WHERE status = 'closed')::int AS cleared,
            count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM LEAST(accepted_at, started_at) - raised_at) / 60)
              FILTER (WHERE COALESCE(accepted_at, started_at) IS NOT NULL) AS pickup,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM resolved_at - raised_at) / 60)
              FILTER (WHERE resolved_at IS NOT NULL) AS solve,
            (SELECT count(*) FROM core.doubt_ticket_events e JOIN p ON p.id = e.ticket_id WHERE e.kind = 'still_stuck')::int AS stuck
     FROM p`,
    [period.from, period.to],
  );
  const r = rows[0];
  return {
    raised: r?.raised ?? 0,
    cleared: r?.cleared ?? 0,
    cancelled: r?.cancelled ?? 0,
    pickupMinutes: r?.pickup == null ? null : Math.round(r.pickup),
    solveMinutes: r?.solve == null ? null : Math.round(r.solve),
    stillStuck: r?.stuck ?? 0,
  };
}

/** Tickets in progress now, and the SDI solving each, longest first. */
export async function inProgressNow(): Promise<InProgressRow[]> {
  const { rows } = await getDb().query<Row>(`${SELECT} WHERE t.status = 'in_progress' ORDER BY t.started_at`);
  const now = Date.now();
  return rows.map((r) => ({ ...toTicket(r), minutes: r.started_at ? Math.max(0, Math.round((now - new Date(r.started_at).getTime()) / 60_000)) : 0 }));
}

/** Every unfinished ticket (optionally one hall), oldest first. */
export async function allActive(filter: { college?: string; hall?: string; status?: TicketStatus } = {}): Promise<Ticket[]> {
  const { rows } = await getDb().query<Row>(
    `${SELECT}
     WHERE t.status = ANY($1::text[]) AND ($2::text IS NULL OR t.college = $2) AND ($3::text IS NULL OR t.hall = $3)
     ORDER BY t.raised_at LIMIT 500`,
    [filter.status ? [filter.status] : [...ACTIVE], filter.college ?? null, filter.hall ?? null],
  );
  return rows.map(toTicket);
}

/** Recently finished tickets (cleared or cancelled), newest first. */
export async function recentFinished(limit = 100): Promise<Ticket[]> {
  const { rows } = await getDb().query<Row>(`${SELECT} WHERE t.status IN ('closed', 'cancelled') ORDER BY COALESCE(t.closed_at, t.updated_at) DESC LIMIT $1`, [limit]);
  return rows.map(toTicket);
}

// ---------------------------------------------------------------- hall SDIs (admin)

export async function listHallStaff(): Promise<HallStaffRow[]> {
  const { rows } = await getDb().query<{ college: string; hall: string; staff_id: string; name: string; kind: "instructor" | "support" }>(
    `SELECT h.college, h.hall, h.staff_id::text, s.name, h.kind FROM core.hall_staff h JOIN core.staff s ON s.id = h.staff_id
     ORDER BY h.college, NULLIF(regexp_replace(h.hall, '\\D', '', 'g'), '')::int NULLS LAST, h.hall, h.kind, s.name`,
  );
  return rows.map((r) => ({ college: r.college, hall: r.hall, staffId: r.staff_id, name: r.name, kind: r.kind }));
}

/** Halls students sit in (to add SDIs to), by college. */
export async function studentHalls(): Promise<{ college: string; hall: string }[]> {
  const { rows } = await getDb().query<{ college: string; hall: string }>(
    `SELECT DISTINCT college, hall FROM core.students WHERE status = 'active' AND hall IS NOT NULL AND btrim(hall) <> ''
     ORDER BY college, hall`,
  );
  return rows;
}

/** Active instructors, senior instructors and admins (who can be put in a hall). */
export async function sdiChoices(): Promise<{ id: string; name: string }[]> {
  const { rows } = await getDb().query<{ id: string; name: string }>(
    `SELECT DISTINCT s.id::text, s.name FROM core.staff s JOIN core.staff_roles r ON r.staff_id = s.id AND r.module = 'platform'
     WHERE s.active AND s.deleted_at IS NULL AND r.role IN ('instructor', 'senior_instructor', 'admin') ORDER BY s.name`,
  );
  return rows;
}

export async function addHallStaff(user: SessionUser, college: string, hall: string, staff: string, kind: "instructor" | "support"): Promise<TicketDone> {
  if (!isAdminRole(user.role)) return fail("FORBIDDEN", "Only admins change who works in a hall.");
  return tx(async (db) => {
    const ok = await db.query("SELECT 1 FROM core.students WHERE college = $1 AND hall = $2 LIMIT 1", [college, hall]);
    if (!ok.rows.length) stop("INVALID", "No students sit in that hall.");
    const { rows } = await db.query<{ added: boolean }>(
      `INSERT INTO core.hall_staff (college, hall, staff_id, kind, added_by) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (college, hall, staff_id) DO UPDATE SET kind = EXCLUDED.kind RETURNING (xmax = 0) AS added`,
      [college, hall, staff, kind, user.name],
    );
    return { ok: true as const, message: rows[0]?.added ? `Added to ${college} · ${hall}.` : `Updated in ${college} · ${hall}.` };
  });
}

export async function removeHallStaff(user: SessionUser, college: string, hall: string, staff: string): Promise<TicketDone> {
  if (!isAdminRole(user.role)) return fail("FORBIDDEN", "Only admins change who works in a hall.");
  return tx(async (db) => {
    await db.query("DELETE FROM core.hall_staff WHERE college = $1 AND hall = $2 AND staff_id = $3", [college, hall, staff]);
    return { ok: true as const, message: `Removed from ${college} · ${hall}.` };
  });
}

// ---------------------------------------------------------------- changes

type Locked = { id: string; niat_id: string; status: TicketStatus; sdi_id: string | null; topic: string; subtopic: string | null };

async function lock(db: Db, ticketId: string): Promise<Locked> {
  const { rows } = await db.query<Locked>(
    "SELECT id::text, niat_id, status, sdi_id::text, topic, subtopic FROM core.doubt_tickets WHERE id = $1 FOR UPDATE",
    [ticketId],
  );
  return rows[0] ?? stop("NOT_FOUND", "There's no ticket with that number.");
}

function check(action: TicketAction, t: Locked) {
  if (!can(action, t.status)) stop("BAD_STATE", "This ticket has moved on. Refresh and try again.");
}

async function event(db: Db, ticketId: string, kind: TicketEvent["kind"], who: { staffId?: string | null; niatId?: string | null; name: string }, message = "") {
  await db.query(
    "INSERT INTO core.doubt_ticket_events (ticket_id, kind, actor_staff_id, actor_niat_id, actor_name, message) VALUES ($1, $2, $3, $4, $5, $6)",
    [ticketId, kind, who.staffId ?? null, who.niatId ?? null, who.name, message.slice(0, 2000)],
  );
}

function asSdi(user: SessionUser): string {
  const id = staffId(user);
  if (!id || !isSdi(user)) stop("FORBIDDEN", "Only SDIs pick up doubt tickets.");
  return id!;
}

/** Take it from the bucket (any number of them). */
export async function acceptTicket(user: SessionUser, ticketId: string): Promise<TicketDone> {
  return tx(async (db) => {
    const me = asSdi(user);
    const t = await lock(db, ticketId);
    check("accept", t);
    await db.query("UPDATE core.doubt_tickets SET status = 'accepted', sdi_id = $2, accepted_at = now() WHERE id = $1", [t.id, me]);
    await event(db, t.id, "accepted", { staffId: me, name: user.name });
    return { ok: true as const, message: `${ticketCode(t.id)} accepted. Start it when you're with the student.` };
  });
}

/** Start solving a ticket you accepted (every ticket is accepted first). One in progress at a time (the database enforces it too). */
export async function startTicket(user: SessionUser, ticketId: string): Promise<TicketDone> {
  return tx(async (db) => {
    const me = asSdi(user);
    const t = await lock(db, ticketId);
    check("start", t);
    if (t.sdi_id !== me) stop("FORBIDDEN", "Another SDI has accepted this ticket.");
    const busy = await db.query<{ id: string }>("SELECT id::text FROM core.doubt_tickets WHERE sdi_id = $1 AND status = 'in_progress' AND id <> $2", [me, t.id]);
    if (busy.rows[0]) stop("BUSY", `You already have ${ticketCode(busy.rows[0].id)} in progress. Close it (or reject it) before starting another.`);
    await db.query(
      "UPDATE core.doubt_tickets SET status = 'in_progress', started_at = now() WHERE id = $1",
      [t.id],
    );
    await event(db, t.id, "started", { staffId: me, name: user.name });
    return { ok: true as const, message: `${ticketCode(t.id)} started.` };
  });
}

/** Give it up: back to the hall's bucket. The holder, or a Senior SDI / admin for anyone's. */
export async function rejectTicket(user: SessionUser, ticketId: string, reason: string): Promise<TicketDone> {
  return tx(async (db) => {
    const me = asSdi(user);
    const t = await lock(db, ticketId);
    check("reject", t);
    if (t.sdi_id !== me && !seesAllHalls(user)) stop("FORBIDDEN", "Only the SDI who has this ticket can reject it.");
    await db.query("UPDATE core.doubt_tickets SET status = 'open', sdi_id = NULL, accepted_at = NULL, started_at = NULL WHERE id = $1", [t.id]);
    await event(db, t.id, "rejected", { staffId: me, name: user.name }, reason.trim());
    return { ok: true as const, message: `${ticketCode(t.id)} is back in the hall's open tickets.` };
  });
}

/** Shortest and longest transcript the SDI can log. */
export const TRANSCRIPT_MIN = 20;
export const TRANSCRIPT_MAX = 100_000;

/** Log the doubt: the SDI pastes the transcript, which closes the ticket. The student confirms next. */
export async function logDoubt(user: SessionUser, ticketId: string, transcript: string): Promise<TicketDone> {
  return tx(async (db) => {
    const me = asSdi(user);
    const t = await lock(db, ticketId);
    check("resolve", t);
    if (t.sdi_id !== me) stop("FORBIDDEN", "Only the SDI solving this ticket can log it.");
    const text = transcript.trim();
    if (text.length < TRANSCRIPT_MIN) stop("INVALID", "Paste the transcript of the doubt.");
    if (text.length > TRANSCRIPT_MAX) stop("INVALID", "That transcript is too long (100,000 characters at most).");
    await db.query("UPDATE core.doubt_tickets SET status = 'resolved', transcript = $2, resolved_at = now() WHERE id = $1", [t.id, text]);
    await event(db, t.id, "resolved", { staffId: me, name: user.name });
    return { ok: true as const, message: `${ticketCode(t.id)} logged and closed. The student confirms it next.` };
  });
}

/**
 * Admins and super admins delete a ticket and its history. The database records the deletion in the
 * change log (migration 20261206000001), so the change says who did it.
 */
export async function deleteTicket(user: SessionUser, ticketId: string): Promise<TicketDone> {
  if (!isAdminRole(user.role)) return fail("FORBIDDEN", "Only admins can delete a doubt ticket.");
  return tx(async (db) => {
    await db.query(
      `SELECT set_config('app.source', 'ui', true), set_config('app.source_detail', 'doubt tickets', true),
              set_config('app.actor_staff_id', $1, true), set_config('app.actor_name', $2, true),
              set_config('app.actor_email', $3, true), set_config('app.actor_role', $4, true)`,
      [staffId(user) ?? "", user.name, user.email, user.role],
    );
    const t = await lock(db, ticketId);
    await db.query("DELETE FROM core.doubt_tickets WHERE id = $1", [t.id]);
    return { ok: true as const, message: `${ticketCode(t.id)} deleted.` };
  });
}

// ---------------------------------------------------------------- the student

async function studentDb(student: StudentUser): Promise<{ level: number | null; college: string; hall: string | null }> {
  const { rows } = await getDb().query<{ level: number | null; college: string; hall: string | null }>(
    `SELECT (SELECT l.level FROM logs.students l WHERE upper(l.id) = s.niat_id) AS level, s.college, s.hall
     FROM core.students s WHERE s.niat_id = $1`,
    [student.niatId],
  );
  return rows[0] ?? stop("NOT_FOUND", "Your student record wasn't found.");
}

/** The student's hall and level, and whether they may raise another ticket now. */
export async function studentContext(student: StudentUser): Promise<{ level: number; hall: string | null; college: string; active: number; sdis: number }> {
  const me = await studentDb(student);
  const { rows } = await getDb().query<{ active: number; sdis: number }>(
    `SELECT (SELECT count(*) FROM core.doubt_tickets WHERE niat_id = $1 AND status = ANY($2::text[]))::int AS active,
            (SELECT count(*) FROM core.hall_staff WHERE college = $3 AND hall = $4)::int AS sdis`,
    [student.niatId, [...ACTIVE], me.college, me.hall],
  );
  return { level: me.level ?? 0, hall: me.hall, college: me.college, active: rows[0]?.active ?? 0, sdis: rows[0]?.sdis ?? 0 };
}

export async function raiseTicket(
  student: StudentUser,
  input: { level: number; topic: string; subtopic: string | null; question: string; link: string | null },
  allowed: (level: number, topic: string, subtopic: string | null) => boolean,
): Promise<TicketDone & { id?: string }> {
  return tx(async (db) => {
    // One student at a time (two tabs can't both slip under the limit).
    await db.query("SELECT pg_advisory_xact_lock(hashtext('doubt:' || $1))", [student.niatId]);
    const me = await studentDb(student);
    if (!me.hall) stop("NO_HALL", "Your hall isn't set yet, so there's nobody to send the ticket to. Tell your instructor.");
    if (input.level > (me.level ?? 0) || !allowed(input.level, input.topic, input.subtopic)) stop("INVALID", "Pick a topic from your roadmap.");
    const { rows: n } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM core.doubt_tickets WHERE niat_id = $1 AND status = ANY($2::text[])", [
      student.niatId,
      [...ACTIVE],
    ]);
    if ((n[0]?.n ?? 0) >= MAX_ACTIVE_PER_STUDENT) stop("LIMIT", `You have ${MAX_ACTIVE_PER_STUDENT} open doubts. Wait for one to be cleared, or cancel one.`);
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO core.doubt_tickets (niat_id, college, hall, level, topic, subtopic, question, link)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id::text`,
      [student.niatId, me.college, me.hall, input.level, input.topic, input.subtopic, input.question.trim(), input.link?.trim() || null],
    );
    const id = rows[0].id;
    await event(db, id, "raised", { niatId: student.niatId, name: student.name });
    return { ok: true as const, id, message: `Ticket ${ticketCode(id)} raised. The SDIs of ${me.hall} can see it now.` };
  });
}

/** The student's own tickets, newest first, with each one's history. */
export async function myStudentTickets(student: StudentUser): Promise<TicketDetail[]> {
  return studentTickets(student.niatId, 100);
}

async function studentMove(student: StudentUser, ticketId: string, action: "confirm" | "stillStuck" | "cancel", note: string): Promise<TicketDone> {
  return tx(async (db) => {
    const t = await lock(db, ticketId);
    if (t.niat_id !== student.niatId) stop("NOT_FOUND", "There's no such ticket of yours.");
    check(action, t);
    const to = ACTIONS[action].to;
    if (action === "confirm") {
      await db.query("UPDATE core.doubt_tickets SET status = $2, student_ack = 'cleared', closed_at = now() WHERE id = $1", [t.id, to]);
      await event(db, t.id, "cleared", { niatId: student.niatId, name: student.name }, note.trim());
      return { ok: true as const, message: `Great, ${ticketCode(t.id)} is cleared.` };
    }
    if (action === "stillStuck") {
      if (note.trim().length < 5) stop("INVALID", "Say what is still unclear, so the SDI knows where to pick up.");
      await db.query("UPDATE core.doubt_tickets SET status = $2, student_ack = 'still_stuck', resolved_at = NULL, started_at = NULL WHERE id = $1", [t.id, to]);
      await event(db, t.id, "still_stuck", { niatId: student.niatId, name: student.name }, note.trim());
      return { ok: true as const, message: `${ticketCode(t.id)} is back with your SDI.` };
    }
    await db.query("UPDATE core.doubt_tickets SET status = $2, closed_at = now() WHERE id = $1", [t.id, to]);
    await event(db, t.id, "cancelled", { niatId: student.niatId, name: student.name }, note.trim());
    return { ok: true as const, message: `${ticketCode(t.id)} cancelled.` };
  });
}

export const confirmTicket = (student: StudentUser, ticketId: string, note: string) => studentMove(student, ticketId, "confirm", note);
export const stillStuckTicket = (student: StudentUser, ticketId: string, note: string) => studentMove(student, ticketId, "stillStuck", note);
export const cancelTicket = (student: StudentUser, ticketId: string, note: string) => studentMove(student, ticketId, "cancel", note);
