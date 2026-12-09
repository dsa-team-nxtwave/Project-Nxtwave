/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

import "server-only";
import { authMode } from "@/common/auth/config";
import { isAdminRole, type Role, type SessionUser } from "@/common/auth/roles";
import { NIAT_ID } from "@/common/auth/student/session";
import { isRealDate, todayIst } from "@/common/lib/dates";
import { getDb } from "@/common/db/pool";
import { readTable } from "@/modules/admin/assignments-data";
import { isXcBatchNo, parseBatchCell, XC_BATCHES, xcBatchName, type XcBatchNo } from "@/modules/extra-classes/batches";
import type { XcClass, XcStudent } from "@/modules/extra-classes/history";
import type { XcDayClass, XcMember } from "@/modules/extra-classes/analytics";

/**
 * Extra Classes (migration 20261208000001_extra_classes): its own Titan / Platinum / Diamond lists from the
 * uploaded batch sheet, and one class per batch per day (5:00–6:30 PM) saved as ONE row with the present and
 * absent NIAT IDs. Kept apart from everything else: nothing outside this folder reads these tables, and it
 * doesn't count toward DSA attendance.
 *
 * Who: admins, Senior SDIs and SDIs mark any batch (today; admins also past days); only admins upload the sheet.
 */

const MARKERS: readonly Role[] = ["owner", "admin", "senior_instructor", "instructor"];
export const canMark = (user: Pick<SessionUser, "role">) => MARKERS.includes(user.role);
export const canUpload = (user: Pick<SessionUser, "role">) => isAdminRole(user.role);
/** SDIs and Senior SDIs mark today's class; admins also correct past days. Never a future day. */
export const canEditDay = (user: Pick<SessionUser, "role">, date: string, today = todayIst()) =>
  canMark(user) && date <= today && (date === today || isAdminRole(user.role));

export type XcState = "ready" | "no-database" | "no-tables";

/** Whether the Extra Classes tables exist in this database. */
export async function xcState(): Promise<XcState> {
  if (authMode() !== "database") return "no-database";
  const { rows } = await getDb().query<{ t: string | null }>("SELECT to_regclass('extra_classes.classes')::text AS t");
  return rows[0]?.t ? "ready" : "no-tables";
}

// ---------------------------------------------------------------- reading

export type XcSummary = { batch: XcBatchNo; students: number; lastClass: string | null; today: { present: number; absent: number } | null };

/** Per batch: students in it now, the last class date, and today's class (if saved). */
export async function batchSummaries(today = todayIst()): Promise<XcSummary[]> {
  const db = getDb();
  const [counts, classes] = await Promise.all([
    db.query<{ batch: number; n: number }>(
      `SELECT m.batch, count(*)::int AS n FROM extra_classes.members m JOIN core.students s USING (niat_id)
        WHERE s.status = 'active' GROUP BY m.batch`,
    ),
    db.query<{ batch: number; last: string; present: number | null; absent: number | null }>(
      `SELECT batch, max(class_date)::text AS last,
              max(cardinality(present)) FILTER (WHERE class_date = $1::date)::int AS present,
              max(cardinality(absent)) FILTER (WHERE class_date = $1::date)::int AS absent
         FROM extra_classes.classes GROUP BY batch`,
      [today],
    ),
  ]);
  return XC_BATCHES.map((b) => {
    const c = classes.rows.find((r) => r.batch === b.n);
    return {
      batch: b.n,
      students: counts.rows.find((r) => r.batch === b.n)?.n ?? 0,
      lastClass: c?.last ?? null,
      today: c && c.present !== null ? { present: c.present, absent: c.absent ?? 0 } : null,
    };
  });
}

/** The batch's students now (still active on the dashboard), by name. */
export async function batchStudents(batch: XcBatchNo): Promise<XcStudent[]> {
  const { rows } = await getDb().query<{ niat_id: string; name: string; college: string; section: string }>(
    `SELECT m.niat_id, s.full_name AS name, s.college, s.section
       FROM extra_classes.members m JOIN core.students s USING (niat_id)
      WHERE m.batch = $1 AND s.status = 'active'
      ORDER BY s.full_name, m.niat_id`,
    [batch],
  );
  return rows.map((r) => ({ niatId: r.niat_id, name: r.name, college: r.college, section: r.section }));
}

type ClassRow = {
  date: string;
  present: string[];
  absent: string[];
  marked_by: string;
  marked_at: Date;
  edited_by: string | null;
  edited_at: Date | null;
  version: string;
};

const CLASS_COLUMNS = `class_date::text AS date, present, absent, marked_by, marked_at, edited_by, edited_at,
  (extract(epoch FROM coalesce(edited_at, marked_at)) * 1000000)::bigint::text AS version`;

const toClass = (r: ClassRow): XcClass => ({
  date: r.date,
  present: r.present,
  absent: r.absent,
  markedBy: r.marked_by,
  markedAt: new Date(r.marked_at).toISOString(),
  editedBy: r.edited_by,
  editedAt: r.edited_at ? new Date(r.edited_at).toISOString() : null,
});

/** One day's class, with `version` (when it was last saved) so two people saving at once can't overwrite each other unseen. */
export async function classOn(batch: XcBatchNo, date: string): Promise<(XcClass & { version: string }) | null> {
  const { rows } = await getDb().query<ClassRow>(`SELECT ${CLASS_COLUMNS} FROM extra_classes.classes WHERE batch = $1 AND class_date = $2::date`, [batch, date]);
  return rows[0] ? { ...toClass(rows[0]), version: rows[0].version } : null;
}

/** Every class the batch has had, newest first, plus names for students who were marked but have since left the batch. */
export async function batchHistory(batch: XcBatchNo): Promise<{ classes: XcClass[]; former: XcStudent[] }> {
  const db = getDb();
  const { rows } = await db.query<ClassRow>(`SELECT ${CLASS_COLUMNS} FROM extra_classes.classes WHERE batch = $1 ORDER BY class_date DESC`, [batch]);
  const former = await db.query<{ niat_id: string; name: string; college: string; section: string }>(
    `SELECT s.niat_id, s.full_name AS name, s.college, s.section
       FROM core.students s
      WHERE s.niat_id IN (SELECT unnest(present || absent) FROM extra_classes.classes WHERE batch = $1)
        AND NOT EXISTS (SELECT 1 FROM extra_classes.members m WHERE m.niat_id = s.niat_id AND m.batch = $1 AND s.status = 'active')
      ORDER BY s.full_name`,
    [batch],
  );
  return {
    classes: rows.map(toClass),
    former: former.rows.map((r) => ({ niatId: r.niat_id, name: r.name, college: r.college, section: r.section })),
  };
}

/** Every batch's saved classes from `from` (null = all) up to `to` (null = no end), for DSA Attendance Analytics › Extra classes. */
export async function classesSince(from: string | null, to: string | null = null): Promise<XcDayClass[]> {
  const { rows } = await getDb().query<{ batch: XcBatchNo; date: string; present: string[]; absent: string[] }>(
    `SELECT batch, class_date::text AS date, present, absent FROM extra_classes.classes
      WHERE ($1::date IS NULL OR class_date >= $1::date) AND ($2::date IS NULL OR class_date <= $2::date)
      ORDER BY class_date DESC, batch`,
    [from, to],
  );
  return rows;
}

/** Everyone in a batch now (still active on the dashboard), with their batch. */
export async function allMembers(): Promise<XcMember[]> {
  const { rows } = await getDb().query<{ niat_id: string; name: string; college: string; section: string; batch: XcBatchNo }>(
    `SELECT m.niat_id, s.full_name AS name, s.college, s.section, m.batch
       FROM extra_classes.members m JOIN core.students s USING (niat_id)
      WHERE s.status = 'active'
      ORDER BY m.batch, s.full_name, m.niat_id`,
  );
  return rows.map((r) => ({ niatId: r.niat_id, name: r.name, college: r.college, section: r.section, batch: r.batch }));
}

// ---------------------------------------------------------------- marking

export type XcResult = { ok: true; message?: string } | { ok: false; error: string };

export type SaveInput = { batch: number; date: string; present: string[]; absent: string[]; version: string | null };

/**
 * Saves one batch's class for a day: every student in the batch must be Present or Absent. One row per class;
 * saving the day again replaces it (refused if someone else saved it after this person opened it).
 */
export async function saveClass(user: SessionUser, input: SaveInput): Promise<XcResult> {
  if (!canMark(user)) return { ok: false, error: "Only admins, Senior SDIs and SDIs mark extra classes." };
  if (!isXcBatchNo(input.batch)) return { ok: false, error: "Pick Titan, Platinum or Diamond." };
  if (!isRealDate(input.date)) return { ok: false, error: "Pick a date." };
  const today = todayIst();
  if (input.date > today) return { ok: false, error: "That day hasn't come yet." };
  if (!canEditDay(user, input.date, today)) return { ok: false, error: "Only admins change a past day's class. Today's class can be marked." };

  const present = [...new Set(input.present.map((id) => id.trim().toUpperCase()))];
  const absent = [...new Set(input.absent.map((id) => id.trim().toUpperCase()))];
  if (present.some((id) => absent.includes(id))) return { ok: false, error: "A student is marked both present and absent." };
  const roster = new Set((await batchStudents(input.batch)).map((s) => s.niatId));
  if (!roster.size) return { ok: false, error: `${xcBatchName(input.batch)} has no students yet.` };
  const marked = new Set([...present, ...absent]);
  const unmarked = [...roster].filter((id) => !marked.has(id)).length;
  const stranger = [...marked].some((id) => !roster.has(id));
  if (stranger || unmarked) {
    return {
      ok: false,
      error: stranger
        ? "The batch list changed since you opened this page. Reload and mark again."
        : `${unmarked} student${unmarked === 1 ? " is" : "s are"} not marked yet. Tap Mark rest absent, then save.`,
    };
  }

  // First save of the day inserts; a later save updates only the version this person opened (else someone saved meanwhile).
  const { rows } =
    input.version === null
      ? await getDb().query<{ ok: number }>(
          `INSERT INTO extra_classes.classes (batch, class_date, present, absent, marked_by)
           VALUES ($1, $2::date, $3::text[], $4::text[], $5)
           ON CONFLICT (batch, class_date) DO NOTHING
           RETURNING 1 AS ok`,
          [input.batch, input.date, present, absent, user.name],
        )
      : await getDb().query<{ ok: number }>(
          `UPDATE extra_classes.classes
              SET present = $3::text[], absent = $4::text[], edited_by = $5, edited_at = now()
            WHERE batch = $1 AND class_date = $2::date
              AND (extract(epoch FROM coalesce(edited_at, marked_at)) * 1000000)::bigint::text = $6
           RETURNING 1 AS ok`,
          [input.batch, input.date, present, absent, user.name, input.version],
        );
  if (!rows.length) {
    const now = await classOn(input.batch, input.date);
    const who = now ? (now.editedBy ?? now.markedBy) : "Someone";
    return { ok: false, error: `${who} saved this class while you were marking. Reload to see their marks, then change what you need.` };
  }
  return { ok: true, message: `${xcBatchName(input.batch)}: ${present.length} present, ${absent.length} absent. Saved.` };
}

// ---------------------------------------------------------------- the batch sheet

export type UploadEntry = { niatId: string; batch: XcBatchNo };
export type UploadPreview = {
  fileName: string;
  rows: number;
  /** What would be saved: every usable row. */
  entries: UploadEntry[];
  byBatch: Record<XcBatchNo, number>;
  added: { niatId: string; name: string; batch: XcBatchNo }[];
  moved: { niatId: string; name: string; from: XcBatchNo; to: XcBatchNo }[];
  removed: { niatId: string; name: string; batch: XcBatchNo }[];
  unchanged: number;
  problems: { line: number; niatId: string; problem: string }[];
};

const header = (v: string) => v.replace(/\s+/g, " ").trim().toLowerCase().replace(/[_.]/g, " ").replace(/\s+/g, " ");

/**
 * Reads the batch sheet (Excel or CSV): the NIAT ID and Batch columns only (Batch 1 / B1 / 1 / Titan …); every other
 * column (name, Degree, score, hall …) is ignored. Nothing is saved: the preview says what an upload would change.
 * Rows are skipped when the NIAT ID isn't a NIAT ID, isn't on the dashboard (or was dropped), the batch isn't
 * 1–3, or the same student is listed in two batches.
 */
export async function previewUpload(user: SessionUser, fileName: string, data: Buffer): Promise<{ ok: true; preview: UploadPreview } | { ok: false; error: string }> {
  if (!canUpload(user)) return { ok: false, error: "Only admins upload the batch sheet." };
  let table: string[][];
  try {
    table = await readTable(fileName, data);
  } catch {
    return { ok: false, error: "Upload an Excel (.xlsx) or CSV file." };
  }
  const headAt = table.slice(0, 10).findIndex((r) => r.some((c) => ["niat id", "niatid"].includes(header(c))) && r.some((c) => header(c) === "batch"));
  if (headAt < 0) return { ok: false, error: "The sheet needs a NIAT ID column and a Batch column in its first rows." };
  const cols = table[headAt].map(header);
  const idCol = cols.findIndex((c) => c === "niat id" || c === "niatid");
  const batchCol = cols.indexOf("batch");

  const problems: UploadPreview["problems"] = [];
  const picked = new Map<string, { batch: XcBatchNo; line: number }>();
  const twice = new Set<string>();
  let rows = 0;
  table.slice(headAt + 1).forEach((r, i) => {
    const line = headAt + i + 2;
    if (!r.some((c) => c.trim())) return;
    rows++;
    const niatId = (r[idCol] ?? "").trim().toUpperCase();
    const cell = (r[batchCol] ?? "").trim();
    const batch = parseBatchCell(cell);
    if (!niatId) return void problems.push({ line, niatId: "", problem: "No NIAT ID" });
    if (!NIAT_ID.test(niatId)) return void problems.push({ line, niatId, problem: "Not a NIAT ID" });
    if (!batch) return void problems.push({ line, niatId, problem: cell ? `Batch "${cell}" isn't 1, 2 or 3 (Titan, Platinum, Diamond)` : "No batch" });
    const before = picked.get(niatId);
    if (before && before.batch !== batch) {
      twice.add(niatId);
      return void problems.push({ line, niatId, problem: `Also listed in ${xcBatchName(before.batch)} (row ${before.line}): left out` });
    }
    if (!before) picked.set(niatId, { batch, line });
  });
  for (const id of twice) picked.delete(id);

  const ids = [...picked.keys()];
  const db = getDb();
  const [students, members] = await Promise.all([
    db.query<{ niat_id: string; name: string; status: string }>("SELECT niat_id, full_name AS name, status FROM core.students WHERE niat_id = ANY($1::text[])", [ids]),
    db.query<{ niat_id: string; name: string; batch: XcBatchNo }>(
      "SELECT m.niat_id, s.full_name AS name, m.batch FROM extra_classes.members m JOIN core.students s USING (niat_id)",
    ),
  ]);
  const found = new Map(students.rows.map((s) => [s.niat_id, s]));
  const current = new Map(members.rows.map((m) => [m.niat_id, m]));

  const entries: UploadEntry[] = [];
  const preview: UploadPreview = { fileName, rows, entries, byBatch: { 1: 0, 2: 0, 3: 0 }, added: [], moved: [], removed: [], unchanged: 0, problems };
  for (const [niatId, { batch, line }] of picked) {
    const s = found.get(niatId);
    if (!s) {
      problems.push({ line, niatId, problem: "Not on the dashboard" });
      continue;
    }
    if (s.status !== "active") {
      problems.push({ line, niatId, problem: "Dropped on the dashboard" });
      continue;
    }
    entries.push({ niatId, batch });
    preview.byBatch[batch]++;
    const was = current.get(niatId);
    if (!was) preview.added.push({ niatId, name: s.name, batch });
    else if (was.batch !== batch) preview.moved.push({ niatId, name: s.name, from: was.batch, to: batch });
    else preview.unchanged++;
  }
  const kept = new Set(entries.map((e) => e.niatId));
  for (const m of members.rows) if (!kept.has(m.niat_id)) preview.removed.push({ niatId: m.niat_id, name: m.name, batch: m.batch });
  problems.sort((a, b) => a.line - b.line);
  return { ok: true, preview };
}

/**
 * Replaces the Extra Classes lists with the sheet's rows (checked again here): adds the new students, moves
 * the ones whose batch changed, and takes out anyone not in the sheet. One statement, all or nothing. Past
 * classes keep their own present / absent lists.
 */
export async function applyUpload(user: SessionUser, entries: UploadEntry[]): Promise<XcResult> {
  if (!canUpload(user)) return { ok: false, error: "Only admins upload the batch sheet." };
  const byId = new Map<string, XcBatchNo>();
  for (const e of entries) {
    const id = e.niatId.trim().toUpperCase();
    if (!NIAT_ID.test(id) || !isXcBatchNo(e.batch)) return { ok: false, error: "Check the file again." };
    if (byId.has(id) && byId.get(id) !== e.batch) return { ok: false, error: `${id} is in two batches. Check the file again.` };
    byId.set(id, e.batch);
  }
  if (!byId.size) return { ok: false, error: "The sheet has no students to upload." };
  const ids = [...byId.keys()];
  const db = getDb();
  const { rows: active } = await db.query<{ niat_id: string }>("SELECT niat_id FROM core.students WHERE niat_id = ANY($1::text[]) AND status = 'active'", [ids]);
  if (active.length !== ids.length) return { ok: false, error: "Some students changed on the dashboard since the check. Check the file again." };

  const { rows } = await db.query<{ added: number; moved: number; removed: number }>(
    `WITH incoming AS (SELECT * FROM unnest($1::text[], $2::smallint[]) AS t (niat_id, batch)),
          gone AS (DELETE FROM extra_classes.members m WHERE NOT EXISTS (SELECT 1 FROM incoming i WHERE i.niat_id = m.niat_id) RETURNING 1),
          up AS (
            INSERT INTO extra_classes.members AS m (niat_id, batch, uploaded_by)
            SELECT niat_id, batch, $3 FROM incoming
            ON CONFLICT (niat_id) DO UPDATE SET batch = EXCLUDED.batch, uploaded_by = EXCLUDED.uploaded_by, uploaded_at = now()
             WHERE m.batch <> EXCLUDED.batch
            RETURNING (xmax = 0) AS inserted)
     SELECT (SELECT count(*) FROM up WHERE inserted)::int AS added,
            (SELECT count(*) FROM up WHERE NOT inserted)::int AS moved,
            (SELECT count(*) FROM gone)::int AS removed`,
    [ids, ids.map((id) => byId.get(id)), user.name],
  );
  const r = rows[0];
  return { ok: true, message: `Batch lists updated: ${r.added} added, ${r.moved} moved, ${r.removed} taken out.` };
}
