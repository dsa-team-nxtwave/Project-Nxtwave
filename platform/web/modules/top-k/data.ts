/*

Author : Rajveer Sharma
Date : 27 Nov 2026
@ Nxtwave

*/

import "server-only";
import { authMode } from "@/common/auth/config";
import type { SessionUser } from "@/common/auth/roles";
import { teamInstructors } from "@/common/auth/team";
import { getDb } from "@/common/db/pool";
import { withChange } from "@/common/db/change";
import { getRoster } from "@/common/data/roster";
import type { RosterStudent } from "@/common/sample-data/roster";
import { batchName, type BatchNo } from "@/modules/top-k/batches";

/**
 * Titan batch: the students each instructor counts among their best (core.top_k; NxtRank kept them as
 * Group = "Top K"). Whose Titan batch a student is follows the student's instructor (POC), so it moves with
 * them. The student's instructor marks their own students; senior instructors, admins and super
 * admins mark anyone. No fixed K.
 *
 * Since 2 Dec 2026 the table holds all three DSA batches (modules/top-k/batches.ts): Titan = batch 1,
 * Platinum = 2, Diamond = 3. "Titan batch" (listTopK, topKIds, contests) still means batch 1.
 */

export type TopKMark = { niatId: string; batch: BatchNo; markedBy: string; markedAt: string; source: "nxtone" | "nxtrank" | "sheet" };
export type TopKStudent = RosterStudent & { mark: TopKMark };

/** Senior instructors, admins and super admins see and mark every Titan batch student. */
export const seesAllTopK = (user: Pick<SessionUser, "role">) => user.role === "owner" || user.role === "admin" || user.role === "senior_instructor";

export function canMarkTopK(user: Pick<SessionUser, "role" | "name">, student: Pick<RosterStudent, "instructor">) {
  return seesAllTopK(user) || (user.role === "instructor" && student.instructor === user.name);
}

// ---------------------------------------------------------------- sample data (no database)

const g = globalThis as unknown as { __topK?: Map<string, TopKMark> };
async function sampleMarks(): Promise<Map<string, TopKMark>> {
  if (!g.__topK) {
    g.__topK = new Map();
    // A few per instructor to start, like the NxtRank import.
    const byInstructor = new Map<string, number>();
    for (const s of await getRoster()) {
      const n = byInstructor.get(s.instructor) ?? 0;
      if (n < 2 && s.attendance30d !== null && s.attendance30d >= 80) {
        g.__topK.set(s.niatId, { niatId: s.niatId, batch: 1, markedBy: "NxtRank import", markedAt: "2026-11-27T10:00:00+05:30", source: "nxtrank" });
        byInstructor.set(s.instructor, n + 1);
      }
    }
  }
  return g.__topK;
}

// ---------------------------------------------------------------- database

/** Whether core.top_k exists yet (migration 20261127000002_top_k). */
export async function topKReady(): Promise<boolean> {
  if (authMode() !== "database") return true;
  const { rows } = await getDb().query<{ t: string | null }>("SELECT to_regclass('core.top_k')::text AS t");
  return !!rows[0]?.t;
}

async function marks(): Promise<Map<string, TopKMark>> {
  if (authMode() !== "database") return sampleMarks();
  if (!(await topKReady())) return new Map();
  const { rows } = await getDb().query<{ niat_id: string; batch: BatchNo; marked_by: string; marked_at: string; source: TopKMark["source"] }>(
    "SELECT niat_id, batch, marked_by, marked_at, source FROM core.top_k",
  );
  return new Map(rows.map((r) => [r.niat_id, { niatId: r.niat_id, batch: r.batch, markedBy: r.marked_by, markedAt: new Date(r.marked_at).toISOString(), source: r.source }]));
}

/** Whose students a Titan batch list covers: an instructor's own, a Senior SDI's team (everyone with no team yet), everyone for admins. */
async function shownFor(user: SessionUser): Promise<(s: RosterStudent) => boolean> {
  const team = user.role === "senior_instructor" ? await teamInstructors(user) : null;
  if (team) return (s) => team.includes(s.instructor);
  return (s) => seesAllTopK(user) || s.instructor === user.name;
}

/** Every student in a DSA batch (Titan, Platinum, Diamond), with their roster details: every staff member sees all of them (changes stay scoped). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept so callers needn't change if viewing gets scoped
export async function listBatches(user: SessionUser): Promise<TopKStudent[]> {
  const [roster, marked] = await Promise.all([getRoster(), marks()]);
  return roster
    .filter((s) => marked.has(s.niatId))
    .map((s) => ({ ...s, mark: marked.get(s.niatId)! }))
    .sort((a, b) => a.instructor.localeCompare(b.instructor) || a.name.localeCompare(b.name));
}

/** One student's DSA batch ("Titan · Batch 1"), or null when they're in none (the student portal and profile show it). */
export async function studentBatch(niatId: string): Promise<string | null> {
  const mark = (await marks()).get(niatId.trim().toUpperCase());
  return mark ? `${batchName(mark.batch)} · Batch ${mark.batch}` : null;
}

/** Each student's DSA batch name ("Titan"), by NIAT ID; students in no batch are left out. */
export async function batchNames(): Promise<Map<string, string>> {
  return new Map([...(await marks())].map(([id, m]) => [id, batchName(m.batch)]));
}

/** Every Titan batch (batch 1) student, with their roster details (contests read this). */
export async function listTopK(user: SessionUser): Promise<TopKStudent[]> {
  return (await listBatches(user)).filter((s) => s.mark.batch === 1);
}

/**
 * The days each student had an interaction logged (for "no interaction from … to …"), by NIAT ID.
 * Without the database: none.
 */
export async function interactionDays(): Promise<Map<string, string[]>> {
  if (authMode() !== "database") return new Map();
  const { rows } = await getDb().query<{ niat_id: string; days: string[] }>(
    "SELECT upper(student_id) AS niat_id, array_agg(DISTINCT date::text ORDER BY date::text) AS days FROM logs.interactions GROUP BY 1",
  );
  return new Map(rows.map((r) => [r.niat_id, r.days]));
}

/** NIAT IDs of every Titan batch student (for contest scopes). */
export async function topKIds(user: SessionUser): Promise<string[]> {
  return (await listTopK(user)).map((s) => s.niatId);
}

/** Students in no batch yet whom this person may add (their own for instructors, a Senior SDI's team, everyone for admins). */
export async function topKCandidates(user: SessionUser): Promise<RosterStudent[]> {
  const [roster, marked, shown] = await Promise.all([getRoster(), marks(), shownFor(user)]);
  return roster.filter((s) => !marked.has(s.niatId) && shown(s) && canMarkTopK(user, s));
}

export type MarkResult = { ok: true; changed: number } | { ok: false; error: string };

/** Puts students in a batch (adding or moving them), or takes them out of every batch (batch null). Each must be one this person may change. */
export async function setBatch(user: SessionUser, niatIds: string[], batch: BatchNo | null): Promise<MarkResult> {
  const ids = [...new Set(niatIds.map((id) => id.trim().toUpperCase()).filter(Boolean))];
  if (!ids.length) return { ok: false, error: "Pick at least one student." };
  const roster = new Map((await getRoster()).map((s) => [s.niatId, s]));
  const refused = ids.filter((id) => !roster.has(id) || !canMarkTopK(user, roster.get(id)!));
  if (refused.length) {
    return { ok: false, error: user.role === "instructor" ? "You can change only your own students." : `Not on the roster: ${refused.join(", ")}.` };
  }
  if (authMode() !== "database") {
    const m = await sampleMarks();
    let changed = 0;
    for (const id of ids) {
      if (batch === null) {
        if (m.delete(id)) changed++;
      } else if (m.get(id)?.batch !== batch) {
        m.set(id, { niatId: id, batch, markedBy: user.name, markedAt: new Date().toISOString(), source: "nxtone" });
        changed++;
      }
    }
    return { ok: true, changed };
  }
  if (!(await topKReady())) return { ok: false, error: "The DSA batches aren't set up on this database yet." };
  const changed = await withChange(user, "ui", batch === null ? "DSA batches" : `${batchName(batch)} batch`, async (db) => {
    const r =
      batch === null
        ? await db.query("DELETE FROM core.top_k WHERE niat_id = ANY($1::text[]) RETURNING niat_id", [ids])
        : await db.query(
            `INSERT INTO core.top_k (niat_id, batch, marked_by, source) SELECT unnest($1::text[]), $2, $3, 'nxtone'
             ON CONFLICT (niat_id) DO UPDATE SET batch = EXCLUDED.batch, marked_by = EXCLUDED.marked_by, marked_at = now(), source = 'nxtone'
             WHERE core.top_k.batch <> EXCLUDED.batch
             RETURNING niat_id`,
            [ids, batch, user.name],
          );
    return r.rows.length;
  });
  return { ok: true, changed };
}
