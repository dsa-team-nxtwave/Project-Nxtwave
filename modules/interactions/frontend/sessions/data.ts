/*

Author : soumya ranjan sahoo
Date : 05 Dec 2026
@ Nxtwave

*/

import "server-only";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { SessionUser } from "@/common/auth/roles";
import { authMode } from "@/common/auth/config";
import { getDb } from "@/common/db/pool";
import { getRosterStudent } from "@/common/data/roster";
import { canSeeInstructorStatus } from "@/common/auth/page-access";
import { canLogFor, canLogForOthers } from "@nxtone/interactions-ui/lib/permissions";
import type { OngoingSession, SessionDone, SessionResult } from "./types";

/*
 * Interaction sessions (core.interaction_sessions): Start Interaction opens one, a saved log completes it,
 * Cancel ends it. Busy = has an ONGOING session; the database allows one per instructor. Every time is the
 * database clock (now()), never the browser's.
 *
 * Until the migration has run (sessionsReady() false) nothing here is used and the Log Interaction page
 * works exactly as before: no lock, no Start button.
 */

const staffId = (user: SessionUser) => (/^\d+$/.test(user.id) ? user.id : null);

/** Whether the table exists here. */
export async function sessionsReady(): Promise<boolean> {
  if (authMode() !== "database") return false;
  try {
    const { rows } = await getDb().query<{ ok: boolean }>("SELECT to_regclass('core.interaction_sessions') IS NOT NULL AS ok");
    return !!rows[0]?.ok;
  } catch {
    return false;
  }
}

type Row = { id: string; niat_id: string; student_name: string | null; college: string; hall: string; request_id: string | null; started_at: Date; interaction_id: string };

const SELECT = `SELECT s.id::text, s.niat_id, st.full_name AS student_name, s.college, s.hall, s.request_id::text, s.started_at, s.interaction_id
  FROM core.interaction_sessions s LEFT JOIN core.students st ON st.niat_id = s.niat_id`;

const toSession = (r: Row): OngoingSession => ({
  id: r.id,
  niatId: r.niat_id,
  studentName: r.student_name ?? r.niat_id,
  college: r.college,
  hall: r.hall,
  requestId: r.request_id,
  startedAt: new Date(r.started_at).toISOString(),
});

/** The log saved under this id, if that save went through: its round and student. */
export async function logSaved(interactionId: string): Promise<{ round: number; studentName: string } | null> {
  const { rows } = await getDb().query<{ round: number; student_name: string }>(
    "SELECT interaction_round::int AS round, student_name FROM logs.interactions WHERE id = $1",
    [interactionId],
  );
  return rows[0] ? { round: rows[0].round, studentName: rows[0].student_name } : null;
}

/** Completes an ongoing session whose log is saved. Running it twice changes nothing. Returns the duration (seconds). */
export async function completeSession(sessionId: string): Promise<number | null> {
  const { rows } = await getDb().query<{ duration_seconds: number }>(
    "UPDATE core.interaction_sessions SET status = 'COMPLETED', ended_at = now(), ended_by = staff_id WHERE id = $1::bigint AND status = 'ONGOING' RETURNING duration_seconds",
    [sessionId],
  );
  return rows[0]?.duration_seconds ?? null;
}

/**
 * This person's ongoing interaction, if any. A session whose log is already saved (the save went through
 * but completing it didn't) is completed here instead, so it never stays Busy by mistake.
 */
export async function myOngoing(user: SessionUser): Promise<OngoingSession | null> {
  const me = staffId(user);
  if (!me || !(await sessionsReady())) return null;
  const { rows } = await getDb().query<Row>(`${SELECT} WHERE s.staff_id = $1::bigint AND s.status = 'ONGOING'`, [me]);
  const row = rows[0];
  if (!row) return null;
  if (await logSaved(row.interaction_id)) {
    await completeSession(row.id);
    return null;
  }
  return toSession(row);
}

/** One ongoing session of this person, with the log id reserved for it. */
export async function ongoingForSave(user: SessionUser, sessionId: string): Promise<(OngoingSession & { interactionId: string }) | null> {
  const me = staffId(user);
  if (!me) return null;
  const { rows } = await getDb().query<Row>(`${SELECT} WHERE s.id = $1::bigint AND s.staff_id = $2::bigint AND s.status = 'ONGOING'`, [sessionId, me]);
  return rows[0] ? { ...toSession(rows[0]), interactionId: rows[0].interaction_id } : null;
}

/**
 * Start Interaction. Anyone who may log for this student may start. Pressing it again for the same student
 * returns the same session; while one is ongoing for another student it is refused.
 */
export async function startSession(user: SessionUser, niatId: string, requestId: string | null): Promise<SessionResult> {
  const me = staffId(user);
  if (!me || !(await sessionsReady())) return { ok: false, error: "Interaction timing isn't available here." };
  const student = await getRosterStudent(niatId);
  if (!student) return { ok: false, error: "That student isn't in the roster." };
  if (!canLogFor(user, student) && !canLogForOthers(user)) return { ok: false, error: "You can't log interactions for this student." };

  const existing = await myOngoing(user);
  if (existing) {
    if (existing.niatId === student.niatId) return { ok: true, session: existing };
    return { ok: false, error: `You already have an interaction in progress with ${existing.studentName} (${existing.niatId}). Save or cancel it first.`, ongoing: existing };
  }

  const { rows: where } = await getDb().query<{ college: string | null; hall: string | null }>("SELECT college, hall FROM core.students WHERE niat_id = $1", [student.niatId]);
  try {
    const { rows } = await getDb().query<{ id: string }>(
      `INSERT INTO core.interaction_sessions (staff_id, niat_id, college, hall, request_id, interaction_id)
       VALUES ($1::bigint, $2, $3, $4, $5::bigint, $6) RETURNING id::text`,
      [me, student.niatId, where[0]?.college ?? "", where[0]?.hall ?? "", requestId, randomUUID()],
    );
    const made = await getDb().query<Row>(`${SELECT} WHERE s.id = $1::bigint`, [rows[0]!.id]);
    return { ok: true, session: toSession(made.rows[0]!) };
  } catch (err) {
    // Two Starts at once (double click, another tab or device): the database kept one. Use it.
    if ((err as { code?: string }).code === "23505") {
      const now = await myOngoing(user);
      if (now?.niatId === student.niatId) return { ok: true, session: now };
      if (now) return { ok: false, error: `You already have an interaction in progress with ${now.studentName} (${now.niatId}). Save or cancel it first.`, ongoing: now };
    }
    throw err;
  }
}

/** Cancel: the instructor's own session, or any session for whoever sees Instructor Status (a forgotten one). No log, no count. */
export async function cancelSession(user: SessionUser, sessionId: string, reason: string): Promise<SessionDone> {
  const me = staffId(user);
  if (!me || !(await sessionsReady())) return { ok: false, error: "Interaction timing isn't available here." };
  const db = getDb() as unknown as Pool;
  const { rows } = await db.query<{ interaction_id: string; staff_id: string }>(
    "SELECT interaction_id, staff_id::text FROM core.interaction_sessions WHERE id = $1::bigint AND status = 'ONGOING'",
    [sessionId],
  );
  const row = rows[0];
  if (!row) return { ok: false, error: "This interaction isn't in progress any more." };
  if (row.staff_id !== me && !(await canSeeInstructorStatus(user)))
    return { ok: false, error: "Only the instructor (or someone with Instructor Availability Status) can cancel this interaction." };
  // Already saved (in another tab): it is complete, not cancelled.
  if (await logSaved(row.interaction_id)) {
    await completeSession(sessionId);
    return { ok: false, error: "This interaction was already saved, so it can't be cancelled." };
  }
  const done = await db.query(
    "UPDATE core.interaction_sessions SET status = 'CANCELLED', ended_at = now(), ended_by = $2::bigint, cancel_reason = $3 WHERE id = $1::bigint AND status = 'ONGOING'",
    [sessionId, me, reason.trim().slice(0, 500)],
  );
  return done.rowCount ? { ok: true, message: "Interaction cancelled." } : { ok: false, error: "This interaction isn't in progress any more." };
}
