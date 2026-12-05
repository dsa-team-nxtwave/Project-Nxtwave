/*

Author : soumya ranjan sahoo
Date : 05 Dec 2026
@ Nxtwave

*/

import "server-only";
import { authMode } from "@/common/auth/config";
import { getDb } from "@/common/db/pool";
import { todayIst } from "@/common/lib/dates";
import { sessionsReady } from "@nxtone/interactions-ui/sessions/data";
import { conversionsAmong } from "./conversions";
import { hallOrder } from "./layout";
import type { BusyWith, DoneInteraction, HallStatus, Role, StaffStatus, StatusData } from "./types";

/*
 * Instructor Status (Super Admin only; the caller checks). For one college ("batch"):
 *   - halls, POCs and Support POCs: core.hall_staff (kind instructor = POC, support = Support POC), active staff
 *   - Busy: an ONGOING core.interaction_sessions row, in ANY college (Busy in BITS is Busy in CDU too)
 *   - completed: interaction logs saved that day (IST; today unless a past date is picked) by that instructor for students of this college,
 *     whether or not they were timed. Cancelled sessions have no log, so they never count; a log is one
 *     row, so it can't count twice. Matched by the logger's email, or for rows without one by the
 *     "Taken by" name.
 *   - conversions (golden dots): the interactions that completed the student's level, worked out from the
 *     interactions themselves (./conversions.ts), so past days have them too
 */

export const statusAvailable = () => authMode() === "database";

/** `date` (YYYY-MM-DD, IST): a past day shows what was completed that day; Busy is only ever now (today). */
export async function loadStatus(college: string, date?: string): Promise<StatusData | null> {
  if (!statusAvailable()) return null;
  const db = getDb();
  const today = todayIst();
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && date <= today ? date : today;
  const isToday = day === today;
  const timing = await sessionsReady();

  const { rows: colleges } = await db.query<{ college: string }>("SELECT DISTINCT college FROM core.hall_staff ORDER BY college");
  const names = colleges.map((c) => c.college);
  const chosen = names.includes(college) ? college : (names[0] ?? college);

  const { rows: staff } = await db.query<{ hall: string; kind: Role; id: string; name: string }>(
    `SELECT hs.hall, hs.kind, s.id::text, s.name
     FROM core.hall_staff hs JOIN core.staff s ON s.id = hs.staff_id
     WHERE hs.college = $1 AND s.active AND s.deleted_at IS NULL`,
    [chosen],
  );
  const ids = [...new Set(staff.map((s) => s.id))];

  // Every interaction saved that day, per instructor (one dot each): its start and duration when it was timed,
  // and the level it completed when it was a conversion.
  const done = new Map<string, DoneInteraction[]>();
  if (ids.length) {
    const duration = timing
      ? "(SELECT se.duration_seconds FROM core.interaction_sessions se WHERE se.interaction_id = it.id AND se.status = 'COMPLETED')"
      : "NULL::int";
    const started = timing
      ? "(SELECT se.started_at FROM core.interaction_sessions se WHERE se.interaction_id = it.id AND se.status = 'COMPLETED')"
      : "NULL::timestamptz";
    const { rows } = await db.query<{
      staff_id: string;
      id: string;
      niat_id: string;
      student_name: string;
      poc: string | null;
      created_at: Date;
      topics: string;
      subtopics: string | null;
      outcome: string;
      rating: string | number;
      duration_seconds: number | null;
      started_at: Date | null;
      level: number | null;
    }>(
      `SELECT sf.id::text AS staff_id, it.id, upper(it.student_id) AS niat_id, it.student_name, it.assigned_instructor_name AS poc, it.created_at, it.topics, it.subtopics,
              it.status_post_interaction AS outcome, it.rating, ${duration} AS duration_seconds,
              ${started} AS started_at, it.level
       FROM logs.interactions it
       JOIN core.students st ON st.niat_id = upper(it.student_id)
       JOIN core.staff sf ON CASE WHEN coalesce(it.instructor_email, '') <> '' THEN lower(it.instructor_email) = lower(sf.email) ELSE it.instructor_name = sf.name END
       WHERE it.date = $2::date AND st.college = $1 AND sf.id = ANY($3::bigint[])
       ORDER BY it.created_at`,
      [chosen, day, ids],
    );
    const conversions = await conversionsAmong(rows.map((r) => r.id), timing);
    for (const r of rows) {
      const list = done.get(r.staff_id) ?? [];
      list.push({
        id: r.id,
        niatId: r.niat_id,
        studentName: r.student_name,
        pocName: r.poc ?? "",
        savedAt: new Date(r.created_at).toISOString(),
        covered: [r.topics, r.subtopics].filter(Boolean).join(" › "),
        outcome: r.outcome,
        rating: Number(r.rating),
        durationSeconds: r.duration_seconds,
        startedAt: r.started_at ? new Date(r.started_at).toISOString() : null,
        level: r.level,
        conversion: conversions.get(r.id) ?? null,
      });
      done.set(r.staff_id, list);
    }
  }

  const busy = new Map<string, BusyWith>();
  let ongoing = 0;
  if (timing && isToday) {
    const { rows } = await db.query<{ id: string; staff_id: string; niat_id: string; name: string | null; poc: string | null; college: string; hall: string; started_at: Date }>(
      `SELECT s.id::text, s.staff_id::text, s.niat_id, st.full_name AS name, s.college, s.hall, s.started_at,
              (SELECT f.name FROM core.student_assignments a JOIN core.staff f ON f.id = a.staff_id
               WHERE a.niat_id = s.niat_id AND a.kind = 'instructor' AND a.to_date IS NULL) AS poc
       FROM core.interaction_sessions s LEFT JOIN core.students st ON st.niat_id = s.niat_id
       WHERE s.status = 'ONGOING'`,
    );
    for (const r of rows) {
      if (r.college === chosen) ongoing++;
      busy.set(r.staff_id, { sessionId: r.id, niatId: r.niat_id, studentName: r.name ?? r.niat_id, pocName: r.poc, college: r.college, hall: r.hall, startedAt: new Date(r.started_at).toISOString() });
    }
  }

  const halls = new Map<string, HallStatus>();
  for (const s of staff) {
    const hall = halls.get(s.hall) ?? { hall: s.hall, pocs: [], support: [] };
    const mine = done.get(s.id) ?? [];
    const row: StaffStatus = { id: s.id, name: s.name, completed: mine.length, done: mine, busy: busy.get(s.id) ?? null };
    (s.kind === "support" ? hall.support : hall.pocs).push(row);
    halls.set(s.hall, hall);
  }

  return {
    college: chosen,
    colleges: names,
    halls: [...halls.values()].sort((a, b) => hallOrder(a.hall, b.hall)),
    ongoing,
    timing,
    date: day,
    today,
    at: new Date().toISOString(),
  };
}
