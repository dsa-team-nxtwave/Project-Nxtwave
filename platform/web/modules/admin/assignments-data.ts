/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { expire, TAGS } from "@/common/data/cache";
import { readSheet } from "read-excel-file/node";
import { authMode } from "@/common/auth/config";
import { platformRole } from "@/common/auth/core/sessions";
import type { Db } from "@/common/auth/core/db";
import { hasPanel, isAdminRole, type SessionUser } from "@/common/auth/roles";
import { getRoster } from "@/common/data/roster";
import { toCsv } from "@/common/lib/csv";
import { withChange, type ChangeSource } from "@/common/db/change";
import { getDb } from "@/common/db/pool";

/**
 * Who teaches and coaches whom. Every change goes through core.assign_staff() inside
 * withChange(), so history is kept and core.change_log records the person and the source
 * ("ui" for a single change, "excel" with the file name for an import). An instructor change is
 * also written to logs.students, so the Interactions service sees the same instructor.
 */

export type Kind = "instructor" | "coach";
export type StaffOption = { id: string; name: string; email: string; code: string | null };

type Result = { ok: true; message: string } | { ok: false; error: string };

const fromDb = () => authMode() === "database";

/** Active staff who can take students: instructors (with an Interactions code) and success coaches. */
export async function staffOptions(): Promise<Record<Kind, StaffOption[]>> {
  if (!fromDb()) return { instructor: [], coach: [] };
  return cachedStaffOptions();
}

async function cachedStaffOptions(): Promise<Record<Kind, StaffOption[]>> {
  "use cache: remote";
  cacheLife({ stale: 30, revalidate: 60, expire: 900 });
  cacheTag(TAGS.staff);
  const { rows } = await getDb().query<{ id: string; name: string; email: string; code: string | null; roles: { module: string; role: string }[] }>(
    `SELECT s.id::text, s.name, lower(s.email::text) AS email, s.instructor_code AS code,
            COALESCE((SELECT json_agg(json_build_object('module', r.module, 'role', r.role)) FROM core.staff_roles r WHERE r.staff_id = s.id), '[]') AS roles
     FROM core.staff s WHERE s.active AND s.left_on IS NULL ORDER BY s.name`,
  );
  const out: Record<Kind, StaffOption[]> = { instructor: [], coach: [] };
  for (const r of rows) {
    const role = platformRole(r.roles);
    const option = { id: r.id, name: r.name, email: r.email, code: r.code };
    if ((role === "instructor" || role === "senior_instructor") && r.code) out.instructor.push(option);
    if (role === "success_coach") out.coach.push(option);
  }
  return out;
}

/** The change itself, inside the caller's withChange() transaction. Returns whether anything changed. */
async function applyOne(db: Db, niatId: string, kind: Kind, staff: StaffOption | null): Promise<boolean> {
  const { rows } = await db.query<{ changed: boolean }>("SELECT core.assign_staff($1, $2, $3) AS changed", [
    niatId,
    kind,
    staff ? Number(staff.id) : null,
  ]);
  if (kind === "instructor") {
    // Keep the Interactions service's own field in step (its trigger then finds core already up to date).
    await db.query(
      `UPDATE logs.students st
       SET instructor_id = i.id, instructor_raw = COALESCE(i.first_name, ''), instructor_match = CASE WHEN i.id IS NULL THEN 'unmatched' ELSE 'matched' END,
           updated_at = now()
       FROM (SELECT $2::text AS code) x LEFT JOIN logs.instructors i ON i.id = x.code
       WHERE upper(st.id) = $1 AND st.instructor_id IS DISTINCT FROM i.id`,
      [niatId, staff?.code ?? null],
    );
  }
  return rows[0]?.changed ?? false;
}

function permissionError(user: SessionUser): string | null {
  if (!fromDb()) return "Changing assignments needs the database.";
  if (!hasPanel(user.role)) return "Only admins and senior instructors change assignments.";
  return null;
}

export async function assignStudent(user: SessionUser, niatId: string, kind: Kind, staffId: string | null, detail: string | null = null): Promise<Result> {
  const problem = permissionError(user);
  if (problem) return { ok: false, error: problem };
  const student = (await getRoster()).find((s) => s.niatId === niatId.toUpperCase());
  if (!student) return { ok: false, error: "That student isn't on the roster." };
  const options = (await staffOptions())[kind];
  const staff = staffId ? (options.find((o) => o.id === staffId) ?? null) : null;
  if (staffId && !staff) {
    return { ok: false, error: kind === "instructor" ? "Pick an active instructor (with an Interactions instructor code)." : "Pick an active success coach." };
  }
  const changed = await withChange(user, "ui", detail, (db) => applyOne(db, student.niatId, kind, staff));
  if (!changed) return { ok: true, message: "No change." };
  expire(TAGS.staff); // student counts per person
  return { ok: true, message: `${student.name}: ${kind === "coach" ? "coach" : "instructor"} ${staff ? `is now ${staff.name}` : "removed"}.` };
}

// ---------------------------------------------------------------- history, undo and restore

export type HistoryPeriod = { staffId: string; name: string; from: string; to: string | null; available: boolean };
export type HistoryEvent = {
  id: string;
  at: string;
  before: { staffId: string | null; name: string | null };
  after: { staffId: string | null; name: string | null };
  by: string;
  source: string;
  detail: string | null;
};
export type KindHistory = {
  current: { staffId: string | null; name: string | null };
  events: HistoryEvent[];
  periods: HistoryPeriod[];
  /** People who can be set again (active, and for instructors with an Interactions code). */
  available: string[];
};
export type AssignmentHistory = { niatId: string; student: string; instructor: KindHistory; coach: KindHistory };

const SOURCE: Record<string, string> = {
  ui: "NxtOne",
  excel: "Excel import",
  "interactions-api": "Interactions app",
  "attendance-api": "DSA attendance app",
  database: "Database edit",
  migration: "Data migration",
};

/**
 * One student's instructor and coach history: every change (from core.change_log, with who and
 * from where) and every assignment period (core.student_assignments). Senior instructors see a
 * change by an admin or super admin as "an admin".
 */
export async function assignmentHistory(user: SessionUser, niatId: string): Promise<{ ok: true; history: AssignmentHistory } | { ok: false; error: string }> {
  const problem = permissionError(user);
  if (problem) return { ok: false, error: problem };
  const id = niatId.trim().toUpperCase();
  const student = (await getRoster()).find((s) => s.niatId === id);
  if (!student) return { ok: false, error: "That student isn't on the roster." };
  const db = getDb();
  const [periods, events] = await Promise.all([
    db.query<{ kind: Kind; staff_id: string; name: string; active: boolean; deleted: boolean; from_date: string; to_date: string | null }>(
      `SELECT a.kind, a.staff_id::text, st.name, st.active AND st.left_on IS NULL AS active, st.deleted_at IS NOT NULL AS deleted,
              a.from_date::text, a.to_date::text
       FROM core.student_assignments a JOIN core.staff st ON st.id = a.staff_id
       WHERE a.niat_id = $1 AND a.kind IN ('instructor', 'coach')
       ORDER BY a.to_date IS NULL DESC, a.from_date DESC`,
      [id],
    ),
    db.query<{ id: string; at: string; txid: string; field: Kind; action: string; staff_id: string | null; old_value: string | null; new_value: string | null; detail: Record<string, unknown>; actor_name: string | null; actor_role: string | null; source: string; source_detail: string | null }>(
      `SELECT id::text, at, txid::text, field, action, staff_id::text, old_value, new_value, detail, actor_name, actor_role, source, source_detail
       FROM core.change_log WHERE entity = 'student_assignment' AND niat_id = $1 AND field IN ('instructor', 'coach')
       ORDER BY at DESC, id DESC LIMIT 200`,
      [id],
    ),
  ]);
  const options = await staffOptions();
  const nameOf = new Map<string, string>(periods.rows.map((p) => [p.staff_id, p.name]));
  const masked = user.role === "senior_instructor";

  const build = (kind: Kind): KindHistory => {
    const own = events.rows.filter((e) => e.field === kind);
    const out: HistoryEvent[] = [];
    const used = new Set<string>();
    for (const e of own) {
      if (used.has(e.id)) continue;
      used.add(e.id);
      // An "ended" + "assigned" pair in one transaction is one change.
      const pair = own.find((x) => !used.has(x.id) && x.txid === e.txid && ((e.action === "ended" && x.action === "assigned") || (e.action === "assigned" && x.action === "ended")));
      if (pair) used.add(pair.id);
      const ended = e.action === "ended" ? e : pair?.action === "ended" ? pair : null;
      const assigned = e.action === "assigned" ? e : pair?.action === "assigned" ? pair : null;
      let before: HistoryEvent["before"] = { staffId: null, name: null };
      let after: HistoryEvent["after"] = { staffId: null, name: null };
      if (e.action === "changed") {
        const prev = e.detail?.previous_staff_id ? String(e.detail.previous_staff_id) : null;
        before = { staffId: prev, name: e.old_value };
        after = { staffId: e.staff_id, name: e.new_value };
      } else if (e.action === "removed") {
        before = { staffId: e.staff_id, name: e.old_value };
      } else {
        if (ended) before = { staffId: ended.staff_id, name: ended.old_value };
        if (assigned) after = { staffId: assigned.staff_id, name: assigned.new_value };
      }
      if (e.action === "dates_changed") continue;
      const byAdmin = e.actor_role === "owner" || e.actor_role === "admin";
      out.push({
        id: e.id,
        at: new Date(e.at).toISOString(),
        before,
        after,
        by: masked && byAdmin ? "an admin" : (e.actor_name ?? (e.source === "database" ? "Direct database edit" : "System")),
        source: SOURCE[e.source] ?? e.source,
        detail: masked && byAdmin ? null : e.source_detail,
      });
    }
    const available = new Set(options[kind].map((o) => o.id));
    const current = periods.rows.find((p) => p.kind === kind && !p.to_date);
    return {
      current: current ? { staffId: current.staff_id, name: current.name } : { staffId: null, name: null },
      events: out.map((ev) => ({
        ...ev,
        before: { ...ev.before, name: ev.before.name ?? (ev.before.staffId ? (nameOf.get(ev.before.staffId) ?? null) : null) },
      })),
      periods: periods.rows
        .filter((p) => p.kind === kind)
        .map((p) => ({ staffId: p.staff_id, name: p.name, from: p.from_date, to: p.to_date, available: available.has(p.staff_id) && !p.deleted })),
      available: [...available],
    };
  };

  return { ok: true, history: { niatId: id, student: student.name, instructor: build("instructor"), coach: build("coach") } };
}

/** Undo a change or set a past assignment again; a new, logged change (history is never rewritten). */
export async function restoreAssignment(user: SessionUser, niatId: string, kind: Kind, staffId: string | null, how: "undo" | "restore"): Promise<Result> {
  return assignStudent(user, niatId, kind, staffId, how === "undo" ? "undo from history" : "restored from history");
}

// ---------------------------------------------------------------- Excel / CSV import

export type ImportRow = {
  line: number;
  niatId: string;
  student: string | null;
  instructor: { from: string; to: string | null } | null;
  coach: { from: string; to: string | null } | null;
  /** Optional Senior SDI column (admins only): the student's instructor joins (or leaves, "none") that Senior SDI's team. */
  senior?: { sdi: string; from: string; to: string | null } | null;
  error: string | null;
};
export type ImportPreview = { id: string; fileName: string; rows: ImportRow[]; changes: number; errors: number; unchanged: number };

const HEADERS = {
  niat: ["niat id", "niat_id", "niatid", "roll no", "roll number", "roll_no", "student id"],
  instructor: ["instructor", "instructor email", "instructor code", "instructor name"],
  coach: ["coach", "success coach", "coach email", "coach name"],
  senior: ["senior sdi", "senior sdi email", "senior_sdi_email", "senior_sdi", "senior instructor", "senior instructor email"],
};
const norm = (v: unknown) => String(v ?? "").trim();

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export async function readTable(fileName: string, data: Buffer): Promise<string[][]> {
  if (/\.csv$/i.test(fileName)) return parseCsv(data.toString("utf8").replace(/^﻿/, ""));
  if (/\.xlsx$/i.test(fileName)) return (await readSheet(data)).map((row) => row.map((cell) => norm(cell)));
  throw new Error("unsupported");
}

/**
 * Blank import file: the header the importer reads, plus example rows. The examples use
 * made-up NIAT IDs, so if someone uploads them by mistake they are skipped as "Not on the roster".
 */
export function assignmentTemplateCsv(): string {
  return toCsv(
    ["NIAT ID", "Instructor", "Coach"],
    [
      ["EXAMPLE-1", "instructor.email@nxtwave.co.in", ""],
      ["EXAMPLE-2", "INS012", "none"],
      ["EXAMPLE-3", "", "Coach Full Name"],
    ],
  );
}

/**
 * Every student with their current instructor and coach, ready to edit and upload again.
 * A person is written by name, or by email when two active people share the name. A person who
 * is no longer active is left blank (blank = leave as is), so re-uploading the file unchanged
 * gives no errors. Student and Class are for reading only; the importer ignores those columns.
 */
export async function assignmentsCsv(user: SessionUser): Promise<{ ok: true; csv: string } | { ok: false; error: string }> {
  if (!hasPanel(user.role)) return { ok: false, error: "Only admins and senior instructors change assignments." };
  const [roster, options] = await Promise.all([getRoster(), staffOptions()]);
  const cell = (name: string, list: StaffOption[]) => {
    if (!name || name === "Unassigned") return "";
    if (!list.length) return name; // sample data: no staff table to check against
    const same = list.filter((o) => o.name.toLowerCase() === name.toLowerCase()); // how the importer matches names
    if (same.length === 1) return name;
    const exact = same.filter((o) => o.name === name);
    return exact.length === 1 ? exact[0].email : "";
  };
  return {
    ok: true,
    csv: toCsv(
      ["NIAT ID", "Student", "Class", "Instructor", "Coach"],
      roster.map((s) => [s.niatId, s.name, `${s.college} · ${s.section} · ${s.hall}`, cell(s.instructor, options.instructor), cell(s.coach, options.coach)]),
    ),
  };
}

/** For the optional Senior SDI column: every active Senior SDI, each staff member's role and team, and each student's current instructor. */
async function teamInfo() {
  const db = getDb();
  const [{ rows: staff }, { rows: current }] = await Promise.all([
    db.query<{ id: string; name: string; email: string; senior_id: string | null; active: boolean; roles: { module: string; role: string }[] }>(
      `SELECT s.id::text, s.name, lower(s.email::text) AS email, s.senior_id::text, s.active AND s.left_on IS NULL AS active,
              COALESCE((SELECT json_agg(json_build_object('module', r.module, 'role', r.role)) FROM core.staff_roles r WHERE r.staff_id = s.id), '[]') AS roles
       FROM core.staff s`,
    ),
    db.query<{ niat_id: string; staff_id: string }>("SELECT niat_id, staff_id::text FROM core.student_assignments WHERE kind = 'instructor' AND to_date IS NULL"),
  ]);
  const byId = new Map(staff.map((r) => [r.id, { id: r.id, name: r.name, role: platformRole(r.roles), seniorId: r.senior_id }]));
  const seniors: StaffOption[] = staff
    .filter((r) => r.active && platformRole(r.roles) === "senior_instructor")
    .map((r) => ({ id: r.id, name: r.name, email: r.email, code: null }));
  return { staff: byId, seniors, instructorOf: new Map(current.map((r) => [r.niat_id, r.staff_id])) };
}

/** Matches a cell to a person: email, instructor code (e.g. INS012) or exact full name. */
function resolveStaff(value: string, options: StaffOption[]): { staff: StaffOption | null; error: string | null } {
  const v = value.trim().toLowerCase();
  if (!v || v === "-" || v === "none") return { staff: null, error: null };
  const hits = options.filter((o) => o.email === v || o.code?.toLowerCase() === v || o.name.toLowerCase() === v);
  if (hits.length === 1) return { staff: hits[0], error: null };
  return { staff: null, error: hits.length ? `"${value}" matches more than one person; use their email.` : `"${value}" isn't an active person in this role.` };
}

export async function previewAssignmentImport(user: SessionUser, fileName: string, data: Buffer): Promise<{ ok: true; preview: ImportPreview } | { ok: false; error: string }> {
  const problem = permissionError(user);
  if (problem) return { ok: false, error: problem };
  let table: string[][];
  try {
    table = (await readTable(fileName, data)).filter((r) => r.some((c) => c.trim()));
  } catch {
    return { ok: false, error: "Upload an Excel (.xlsx) or CSV file. Older .xls files: save as .xlsx first." };
  }
  if (table.length < 2) return { ok: false, error: "The file has no rows under the header." };

  const header = table[0].map((h) => h.trim().toLowerCase());
  const col = (names: string[]) => header.findIndex((h) => names.includes(h));
  const niatCol = col(HEADERS.niat);
  const insCol = col(HEADERS.instructor);
  const coachCol = col(HEADERS.coach);
  const seniorCol = col(HEADERS.senior);
  if (niatCol < 0) return { ok: false, error: 'Add a "NIAT ID" column, or use "Download blank template" above.' };
  if (insCol < 0 && coachCol < 0 && seniorCol < 0)
    return { ok: false, error: 'Add an "Instructor" and/or a "Coach" column (email, instructor code or full name), or use "Download blank template" above.' };
  const usesSenior = seniorCol >= 0 && table.slice(1).some((cells) => norm(cells[seniorCol]));
  if (usesSenior && !isAdminRole(user.role)) return { ok: false, error: 'Only admins and super admins change teams: remove the "Senior SDI" column (or leave it empty).' };
  if (table.length - 1 > 3000) return { ok: false, error: "Up to 3,000 rows per file." };

  const roster = new Map((await getRoster()).map((s) => [s.niatId, s]));
  const options = await staffOptions();
  const teams = usesSenior ? await teamInfo() : null;
  // One Senior SDI per SDI in a file; the change shows on the first row that makes it.
  const seniorFor = new Map<string, string | null>();
  const seniorIds = new Map<string, { sdiId: string; seniorId: string | null }>();
  const seen = new Set<string>();
  const rows: ImportRow[] = table.slice(1).map((cells, i) => {
    const niatId = norm(cells[niatCol]).toUpperCase();
    const s = roster.get(niatId);
    const row: ImportRow = { line: i + 2, niatId, student: s?.name ?? null, instructor: null, coach: null, error: null };
    if (!s) return { ...row, error: niatId ? "Not on the roster." : "No NIAT ID." };
    if (seen.has(niatId)) return { ...row, error: "This student is in the file twice." };
    seen.add(niatId);
    const errors: string[] = [];
    if (insCol >= 0 && norm(cells[insCol])) {
      const r = resolveStaff(norm(cells[insCol]), options.instructor);
      if (r.error) errors.push(`Instructor: ${r.error}`);
      else if ((r.staff?.name ?? "Unassigned") !== s.instructor) row.instructor = { from: s.instructor, to: r.staff?.name ?? null };
    }
    if (coachCol >= 0 && norm(cells[coachCol])) {
      const r = resolveStaff(norm(cells[coachCol]), options.coach);
      if (r.error) errors.push(`Coach: ${r.error}`);
      else if ((r.staff?.name ?? "") !== s.coach) row.coach = { from: s.coach || "None", to: r.staff?.name ?? null };
    }
    if (teams && norm(cells[seniorCol]) && !errors.length) {
      // The SDI is the instructor this row leaves the student with: the new one, else the current one.
      const sdiId = row.instructor ? (options.instructor.find((o) => o.name === row.instructor!.to)?.id ?? null) : (teams.instructorOf.get(niatId) ?? null);
      const sdi = sdiId ? teams.staff.get(sdiId) : undefined;
      const r = resolveStaff(norm(cells[seniorCol]), teams.seniors);
      if (!sdi) errors.push("Senior SDI: this student has no instructor to put on a team.");
      else if (sdi.role !== "instructor") errors.push(`Senior SDI: ${sdi.name} isn't an instructor (SDI), so can't join a team.`);
      else if (r.error) errors.push(`Senior SDI: ${r.error}`);
      else {
        const to = r.staff?.id ?? null;
        if (seniorFor.has(sdi.id) && seniorFor.get(sdi.id) !== to) errors.push(`Senior SDI: ${sdi.name} is given a different Senior SDI on another row.`);
        else if (!seniorFor.has(sdi.id)) {
          seniorFor.set(sdi.id, to);
          if (to !== sdi.seniorId) {
            row.senior = { sdi: sdi.name, from: sdi.seniorId ? (teams.staff.get(sdi.seniorId)?.name ?? "Unknown") : "None", to: r.staff?.name ?? null };
            seniorIds.set(niatId, { sdiId: sdi.id, seniorId: to });
          }
        }
      }
    }
    return { ...row, error: errors.length ? errors.join(" ") : null };
  });

  const changes = rows.filter((r) => !r.error && (r.instructor || r.coach || r.senior)).length;
  const errors = rows.filter((r) => r.error).length;
  const summary = { changes, errors, unchanged: rows.length - changes - errors };
  const stored = rows.map((r) => ({
    ...r,
    // Resolved ids, so applying uses exactly what was previewed.
    instructorId: r.instructor ? (options.instructor.find((o) => o.name === r.instructor!.to)?.id ?? null) : undefined,
    coachId: r.coach ? (options.coach.find((o) => o.name === r.coach!.to)?.id ?? null) : undefined,
    ...(r.senior ? seniorIds.get(r.niatId) : {}),
  }));
  const { rows: saved } = await getDb().query<{ id: string }>(
    `INSERT INTO core.roster_imports (file_name, uploaded_by, status, summary, rows)
     VALUES ($1, $2, 'previewed', $3, $4) RETURNING id::text`,
    [fileName.slice(0, 200), /^\d+$/.test(user.id) ? user.id : null, JSON.stringify({ kind: "assignments", ...summary }), JSON.stringify(stored)],
  );
  return { ok: true, preview: { id: saved[0].id, fileName, rows, ...summary } };
}

export async function applyAssignmentImport(user: SessionUser, importId: string): Promise<Result> {
  const problem = permissionError(user);
  if (problem) return { ok: false, error: problem };
  if (!/^\d+$/.test(importId)) return { ok: false, error: "Unknown import." };
  const { rows } = await getDb().query<{ file_name: string; status: string; summary: { kind?: string }; rows: (ImportRow & { instructorId?: string | null; coachId?: string | null; sdiId?: string; seniorId?: string | null })[] }>(
    "SELECT file_name, status, summary, rows FROM core.roster_imports WHERE id = $1",
    [importId],
  );
  const imp = rows[0];
  if (!imp || imp.summary.kind !== "assignments") return { ok: false, error: "Unknown import." };
  if (imp.status !== "previewed") return { ok: false, error: "This file was already applied or discarded. Upload it again." };
  if (imp.rows.some((r) => r.senior && !r.error) && !isAdminRole(user.role)) return { ok: false, error: "Only admins and super admins change teams." };

  const options = await staffOptions();
  const byId = (kind: Kind, id: string | null | undefined) => (id ? (options[kind].find((o) => o.id === id) ?? null) : null);
  const source: ChangeSource = "excel";
  const changed = await withChange(user, source, `${imp.file_name} (import #${importId})`, async (db) => {
    let n = 0;
    for (const r of imp.rows) {
      if (r.error) continue;
      if (r.instructor && (await applyOne(db, r.niatId, "instructor", byId("instructor", r.instructorId)))) n++;
      if (r.coach && (await applyOne(db, r.niatId, "coach", byId("coach", r.coachId)))) n++;
      if (r.senior && r.sdiId) {
        // Same rule as Staff & roles: only an instructor joins a team, and only an active senior instructor leads one.
        const { rows: moved } = await db.query(
          `UPDATE core.staff s SET senior_id = $2::bigint
           WHERE s.id = $1::bigint AND s.senior_id IS DISTINCT FROM $2::bigint
             AND EXISTS (SELECT 1 FROM core.staff_roles r WHERE r.staff_id = s.id AND r.module = 'platform' AND r.role = 'instructor')
             AND ($2::bigint IS NULL OR EXISTS (SELECT 1 FROM core.staff x JOIN core.staff_roles r ON r.staff_id = x.id AND r.module = 'platform'
                                                WHERE x.id = $2::bigint AND x.active AND r.role = 'senior_instructor'))
           RETURNING s.id`,
          [r.sdiId, r.seniorId ?? null],
        );
        if (moved.length) n++;
      }
    }
    await db.query("UPDATE core.roster_imports SET status = 'committed' WHERE id = $1 AND status = 'previewed'", [importId]);
    return n;
  });
  expire(TAGS.staff);
  return { ok: true, message: `Applied ${changed} change${changed === 1 ? "" : "s"} from ${imp.file_name}.` };
}

// ---------------------------------------------------------------- transfer all of one POC's students

/** Everyone who is the POC of at least one active student now (people who have left included), with how many. */
export type PocOwner = { id: string; name: string; active: boolean; students: number };

export async function pocOwners(): Promise<PocOwner[]> {
  if (!fromDb()) return [];
  const { rows } = await getDb().query<PocOwner>(
    `SELECT s.id::text, s.name, (s.active AND s.left_on IS NULL AND s.deleted_at IS NULL) AS active, count(*)::int AS students
     FROM core.student_assignments a
     JOIN core.staff s ON s.id = a.staff_id
     JOIN core.students st ON st.niat_id = a.niat_id AND st.status = 'active'
     WHERE a.kind = 'instructor' AND a.to_date IS NULL
     GROUP BY s.id, s.name, s.active, s.left_on, s.deleted_at
     ORDER BY s.name`,
  );
  return rows;
}

type Moving = { niatId: string; name: string; where: string };

async function studentsOf(db: Db, staffId: string): Promise<Moving[]> {
  const { rows } = await db.query<{ niat_id: string; name: string; college: string; section: string; hall: string | null }>(
    `SELECT st.niat_id, st.full_name AS name, st.college, st.section, st.hall
     FROM core.student_assignments a JOIN core.students st ON st.niat_id = a.niat_id AND st.status = 'active'
     WHERE a.kind = 'instructor' AND a.to_date IS NULL AND a.staff_id = $1::bigint
     ORDER BY st.full_name`,
    [staffId],
  );
  return rows.map((r) => ({ niatId: r.niat_id, name: r.name, where: [r.college, r.section, r.hall].filter(Boolean).join(" · ") }));
}

/** The students that would move, for the pop-up's preview. */
export async function transferPreview(user: SessionUser, fromId: string): Promise<{ ok: true; students: Moving[] } | { ok: false; error: string }> {
  const problem = permissionError(user);
  if (problem) return { ok: false, error: problem };
  if (!/^\d+$/.test(fromId)) return { ok: false, error: "Pick the current POC." };
  return { ok: true, students: await studentsOf(getDb(), fromId) };
}

const OPEN_REQUESTS = ["requested", "ready", "in_progress", "pending_approval", "postponed"];

/**
 * Every active student of one POC to another, in one transaction: each through applyOne (assignment history,
 * the change log with the reason, the Interactions service's field), their open interaction requests handed to
 * the new POC (with a history entry each), and one message to the new POC, the old POC (if still active), every
 * Senior Instructor, Admin and Super Admin; and to each moved student's success coach, a message with just their students.
 */
export async function transferAllStudents(user: SessionUser, fromId: string, toId: string, reason: string): Promise<Result> {
  const problem = permissionError(user);
  if (problem) return { ok: false, error: problem };
  const why = reason.trim();
  if (!/^\d+$/.test(fromId) || !/^\d+$/.test(toId)) return { ok: false, error: "Pick both POCs." };
  if (fromId === toId) return { ok: false, error: "Pick two different POCs." };
  if (why.length < 5) return { ok: false, error: "Say why (at least 5 characters)." };
  if (why.length > 500) return { ok: false, error: "Keep the reason under 500 characters." };
  const to = (await staffOptions()).instructor.find((o) => o.id === toId);
  if (!to) return { ok: false, error: "Pick an active instructor (with an Interactions instructor code) as the new POC." };
  const from = (await pocOwners()).find((o) => o.id === fromId);
  if (!from) return { ok: false, error: "That person has no students to move." };

  const detail = `Transfer all students: ${from.name} → ${to.name}. Reason: ${why}`;
  const outcome = await withChange(user, "ui", detail, async (db) => {
    const students = await studentsOf(db, fromId);
    let moved = 0;
    for (const s of students) if (await applyOne(db, s.niatId, "instructor", to)) moved++;

    // Their open interaction requests waiting on the old POC go to the new one (as a Senior SDI hand-over does).
    const { rows: seniorRows } = await db.query<{ senior: string | null }>(
      `SELECT CASE WHEN EXISTS (SELECT 1 FROM core.staff_roles r WHERE r.staff_id = s.id AND r.module = 'platform' AND r.role = 'senior_instructor')
                   THEN s.id::text ELSE s.senior_id::text END AS senior
       FROM core.staff s WHERE s.id = $1::bigint`,
      [toId],
    );
    const { rows: open } = await db.query<{ id: string; slot_id: string | null }>(
      `SELECT id::text, slot_id::text FROM core.interaction_requests
       WHERE sdi_id = $1::bigint AND status = ANY($2::text[]) AND niat_id = ANY($3::text[]) FOR UPDATE`,
      [fromId, OPEN_REQUESTS, students.map((s) => s.niatId)],
    );
    if (open.length) await db.query("SELECT set_config('app.request_reason', $1, true)", [`POC transfer by ${user.name}: ${why}`.slice(0, 1000)]);
    for (const r of open) {
      await db.query("UPDATE core.interaction_requests SET sdi_id = $2::bigint, senior_id = $3::bigint, slot_id = NULL WHERE id = $1::bigint", [
        r.id,
        toId,
        seniorRows[0]?.senior ?? null,
      ]);
      if (r.slot_id)
        await db.query(
          `UPDATE core.interaction_slots SET booked_count = booked_count - 1, status = CASE WHEN status = 'full' THEN 'open' ELSE status END
           WHERE id = $1::bigint AND booked_count > 0`,
          [r.slot_id],
        );
      await db.query(
        `INSERT INTO core.interaction_request_events (request_id, author_staff_id, author_niat_id, author_name, author_role, kind, message, internal)
         VALUES ($1::bigint, $2::bigint, NULL, $3, $4, 'reassignment', $5, false)`,
        [r.id, /^\d+$/.test(user.id) ? user.id : null, user.name, user.role, `Handed to ${to.name} (all of ${from.name}'s students moved: ${why})`.slice(0, 2000)],
      );
    }

    // One message to the people who need to know.
    if (moved) {
      const list = students.map((s) => `• ${s.name} (${s.niatId})${s.where ? ` · ${s.where}` : ""}`);
      let shown = list.join("\n");
      if (shown.length > 2800) {
        const keep: string[] = [];
        for (const line of list) {
          if ([...keep, line].join("\n").length > 2700) break;
          keep.push(line);
        }
        shown = `${keep.join("\n")}\n…and ${list.length - keep.length} more (see Assign POC › Change log).`;
      }
      const body =
        `${user.name} moved all of ${from.name}'s students to ${to.name}.\nReason: ${why}\n\n` +
        `Students (${moved}):\n${shown}` +
        (open.length ? `\n\n${open.length} open interaction request${open.length === 1 ? " was" : "s were"} handed to ${to.name} too.` : "");
      await db.query(
        `WITH r AS (
           SELECT DISTINCT s.id FROM core.staff s
           WHERE s.active AND s.left_on IS NULL AND s.deleted_at IS NULL
             AND (s.id IN ($1::bigint, $2::bigint)
                  OR EXISTS (SELECT 1 FROM core.staff_roles x WHERE x.staff_id = s.id AND x.module = 'platform'
                             AND x.role IN ('senior_instructor', 'admin', 'owner')))
         ), m AS (
           INSERT INTO core.messages (sender_staff_id, sender_name, subject, body, priority, require_ack, also_email, audience, audience_label)
           SELECT $3::bigint, $4, $5, $6, 'normal', false, false, $7::jsonb, 'POC change (automatic)'
           WHERE EXISTS (SELECT 1 FROM r) RETURNING id
         )
         INSERT INTO core.message_recipients (message_id, staff_id) SELECT m.id, r.id FROM m CROSS JOIN r`,
        [
          toId,
          fromId,
          /^\d+$/.test(user.id) ? user.id : null,
          user.name,
          `POC change: ${moved} student${moved === 1 ? "" : "s"} moved from ${from.name} to ${to.name}`.slice(0, 200),
          body.slice(0, 4000),
          JSON.stringify({ mode: "people", source: "poc_transfer", from: fromId, to: toId }),
        ],
      );

      // Each moved student's success coach: their own message, listing only their students.
      const { rows: coaches } = await db.query<{ staff_id: string; niat_ids: string[] }>(
        `SELECT a.staff_id::text, array_agg(a.niat_id ORDER BY a.niat_id) AS niat_ids
         FROM core.student_assignments a JOIN core.staff s ON s.id = a.staff_id
         WHERE a.kind = 'coach' AND a.to_date IS NULL AND a.niat_id = ANY($1::text[])
           AND s.active AND s.left_on IS NULL AND s.deleted_at IS NULL
         GROUP BY a.staff_id`,
        [students.map((s) => s.niatId)],
      );
      for (const c of coaches) {
        const mine = students.filter((s) => c.niat_ids.includes(s.niatId));
        const lines = mine.map((s) => `• ${s.name} (${s.niatId})${s.where ? ` · ${s.where}` : ""}`).join("\n");
        await db.query(
          `WITH m AS (
             INSERT INTO core.messages (sender_staff_id, sender_name, subject, body, priority, require_ack, also_email, audience, audience_label)
             VALUES ($2::bigint, $3, $4, $5, 'normal', false, false, $6::jsonb, 'POC change (automatic)') RETURNING id
           )
           INSERT INTO core.message_recipients (message_id, staff_id) SELECT m.id, $1::bigint FROM m`,
          [
            c.staff_id,
            /^\d+$/.test(user.id) ? user.id : null,
            user.name,
            `POC change for ${mine.length === 1 ? mine[0].name : `${mine.length} of your students`}: now ${to.name}`.slice(0, 200),
            `The POC of ${mine.length === 1 ? "your student" : "these students you coach"} changed from ${from.name} to ${to.name}.\nReason: ${why}\n\n${lines}`.slice(0, 4000),
            JSON.stringify({ mode: "people", source: "poc_transfer_coach", from: fromId, to: toId }),
          ],
        );
      }
    }
    return { moved, requests: open.length };
  });
  expire(TAGS.staff, TAGS.roster, TAGS.home, TAGS.interactions);
  if (!outcome.moved) return { ok: true, message: `${from.name} has no students to move.` };
  return {
    ok: true,
    message:
      `${outcome.moved} student${outcome.moved === 1 ? "" : "s"} moved from ${from.name} to ${to.name}` +
      (outcome.requests ? `, with ${outcome.requests} open interaction request${outcome.requests === 1 ? "" : "s"}` : "") +
      ". Senior Instructors, Admins and the students' success coaches were notified.",
  };
}
