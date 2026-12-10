/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

import "server-only";
import { randomInt } from "node:crypto";
import { authMode } from "@/common/auth/config";
import { hashPassword } from "@/common/auth/core/password";
import { isAdminRole, type Role, type SessionUser } from "@/common/auth/roles";
import { getRoster } from "@/common/data/roster";
import { withChange } from "@/common/db/change";
import { getDb } from "@/common/db/pool";
import { isRealDate } from "@/common/lib/dates";
import { readTable } from "@/modules/admin/assignments-data";

/**
 * Student sign-in management (super admins, admins, Senior SDIs and SDIs). Issuing a password stores only its hash,
 * signs the student out everywhere and makes them choose their own at next sign-in. Every
 * issue, reset and on/off switch goes to the change log with the name of whoever did it.
 */

export type AccountStatus = "none" | "waiting" | "active" | "disabled";
export type AccessRow = {
  niatId: string;
  name: string;
  college: string;
  section: string;
  hall: string;
  status: AccountStatus;
  lastSignIn: string | null;
  /** Interaction requests clearance (core.student_clearance): a student may raise requests only with both on. */
  feePaid: boolean;
  approved: boolean;
};
export type ClearanceField = "fee_paid" | "approved";
export const CLEARANCE_LABEL: Record<ClearanceField, string> = { fee_paid: "Fee paid", approved: "Approved for interactions" };
export type Issued = { niatId: string; name: string; password: string };
type Fail = { ok: false; error: string };

export const MAX_ISSUE = 200;

/** Who uses Student Access (the page and its actions); clearance stays with admins. Same roles as its sidebar entry. */
const SIGN_IN_MANAGERS: readonly Role[] = ["owner", "admin", "senior_instructor", "instructor"];
export const canManageSignIn = (role: Role) => SIGN_IN_MANAGERS.includes(role);
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/l/I

/** A temporary password like "Kp7m-x9Qa-Rt4v": easy to read out, 71 bits of randomness. */
export function temporaryPassword() {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}

export async function listAccess(viewer: SessionUser): Promise<AccessRow[] | null> {
  if (authMode() !== "database" || !canManageSignIn(viewer.role)) return null;
  const [roster, { rows }, clearance] = await Promise.all([
    getRoster(),
    getDb().query<{ niat_id: string; active: boolean; must_change_password: boolean; last_sign_in_at: string | null }>(
      "SELECT niat_id, active, must_change_password, last_sign_in_at FROM core.student_accounts",
    ),
    clearanceRows(),
  ]);
  const byId = new Map(rows.map((r) => [r.niat_id, r]));
  const cleared = new Map(clearance.map((r) => [r.niat_id, r]));
  return roster.map((s) => {
    const a = byId.get(s.niatId);
    const status: AccountStatus = !a ? "none" : !a.active ? "disabled" : a.must_change_password ? "waiting" : "active";
    return {
      niatId: s.niatId,
      name: s.name,
      college: s.college,
      section: s.section,
      hall: s.hall,
      status,
      lastSignIn: a?.last_sign_in_at ? new Date(a.last_sign_in_at).toISOString() : null,
      feePaid: cleared.get(s.niatId)?.fee_paid ?? false,
      approved: cleared.get(s.niatId)?.approved ?? false,
    };
  });
}

/** NIAT IDs the roster accepts: real ones (N24H01A0077) and test ones (NIATTEST1234), as core.students checks. */
const NIAT_ID = /^(N\d{2}H\d{2}[AB]\d{4}|NIATTEST\d{4})$/;

export type NewStudent = { niatId: string; name: string; college: string; section: string; hall: string; joinedOn: string; giveSignIn: boolean };

/** The colleges a new student can belong to (core.colleges). */
export async function collegeCodes(): Promise<string[]> {
  if (authMode() !== "database") return [];
  const { rows } = await getDb().query<{ code: string }>("SELECT code FROM core.colleges ORDER BY code");
  return rows.map((r) => r.code);
}

/**
 * Adds one student to the roster (core.students), the list every page reads; with giveSignIn, also
 * their portal sign-in with a temporary password, returned once and never stored. Their POC is set on
 * Assign POC as for anyone else.
 */
export async function addStudent(viewer: SessionUser, input: NewStudent): Promise<{ ok: true; niatId: string; name: string; password: string | null } | Fail> {
  if (authMode() !== "database") return { ok: false, error: "Adding students needs the database." };
  if (!canManageSignIn(viewer.role)) return { ok: false, error: "Only admins and instructors add students." };
  const niatId = input.niatId.trim().toUpperCase();
  const name = input.name.trim().replace(/\s+/g, " ");
  const section = input.section.trim();
  const hall = input.hall.trim();
  if (!NIAT_ID.test(niatId)) return { ok: false, error: "NIAT ID looks like N24H01A0077 (or NIATTEST1234 for a test student)." };
  if (name.length < 2 || name.length > 120) return { ok: false, error: "Enter the student's full name." };
  if (!section || section.length > 30) return { ok: false, error: "Enter the section, e.g. IB-1 or S001." };
  if (hall.length > 30) return { ok: false, error: "Keep the hall short, e.g. Hall 8." };
  if (input.joinedOn && !isRealDate(input.joinedOn)) return { ok: false, error: "Pick a valid joining date." };
  const { rows: found } = await getDb().query<{ full_name: string; status: string }>("SELECT full_name, status FROM core.students WHERE niat_id = $1", [niatId]);
  if (found[0]) {
    return {
      ok: false,
      error: found[0].status === "active" ? `${niatId} is already on the list (${found[0].full_name}).` : `${niatId} is on the list as dropped (${found[0].full_name}).`,
    };
  }
  const password = input.giveSignIn ? temporaryPassword() : null;
  const hash = password ? await hashPassword(password) : null;
  try {
    await withChange(viewer, "ui", "added on Student Access", async (db) => {
      await db.query(
        "INSERT INTO core.students (niat_id, full_name, college, section, hall, joined_on) VALUES ($1, $2, $3, $4, NULLIF($5, ''), NULLIF($6, '')::date)",
        [niatId, name, input.college, section, hall, input.joinedOn],
      );
      if (hash) {
        await db.query("INSERT INTO core.student_accounts (niat_id, password_hash, must_change_password, active) VALUES ($1, $2, true, true)", [niatId, hash]);
      }
    });
  } catch (err) {
    const pg = err as { code?: string };
    if (pg.code === "23503") return { ok: false, error: "Pick a college from the list." };
    if (pg.code === "23505") return { ok: false, error: `${niatId} is already on the list.` };
    if (pg.code === "23514") return { ok: false, error: "Check the NIAT ID and name." };
    throw err;
  }
  return { ok: true, niatId, name, password };
}

/** New temporary passwords for these students (creating their sign-in if needed). Shown once, never stored. */
export async function issuePasswords(viewer: SessionUser, niatIds: string[]): Promise<{ ok: true; issued: Issued[] } | Fail> {
  if (authMode() !== "database") return { ok: false, error: "Student sign-in needs the database." };
  if (!canManageSignIn(viewer.role)) return { ok: false, error: "Only admins and instructors manage student sign-in." };
  const ids = [...new Set(niatIds.map((id) => id.trim().toUpperCase()))];
  if (!ids.length) return { ok: false, error: "Pick at least one student." };
  if (ids.length > MAX_ISSUE) return { ok: false, error: `Up to ${MAX_ISSUE} students at a time.` };
  const roster = new Map((await getRoster()).map((s) => [s.niatId, s]));
  const unknown = ids.filter((id) => !roster.has(id));
  if (unknown.length) return { ok: false, error: `Not on the roster: ${unknown.slice(0, 5).join(", ")}${unknown.length > 5 ? "…" : ""}` };

  const issued = ids.map((id) => ({ niatId: id, name: roster.get(id)!.name, password: temporaryPassword() }));
  const hashes = await Promise.all(issued.map((i) => hashPassword(i.password)));
  await withChange(viewer, "ui", ids.length > 1 ? `issued ${ids.length} student passwords` : null, async (db) => {
    await db.query(
      `INSERT INTO core.student_accounts (niat_id, password_hash, must_change_password, active)
       SELECT x.niat_id, x.hash, true, true FROM jsonb_to_recordset($1::jsonb) AS x(niat_id text, hash text)
       ON CONFLICT (niat_id) DO UPDATE
         SET password_hash = EXCLUDED.password_hash, must_change_password = true, active = true,
             session_version = core.student_accounts.session_version + 1`,
      [JSON.stringify(issued.map((i, n) => ({ niat_id: i.niatId, hash: hashes[n] })))],
    );
    await db.query("DELETE FROM core.student_sessions WHERE niat_id = ANY($1::text[])", [ids]);
  });
  return { ok: true, issued };
}

export async function setStudentAccess(viewer: SessionUser, niatIds: string[], active: boolean): Promise<{ ok: true; message: string } | Fail> {
  if (authMode() !== "database") return { ok: false, error: "Student sign-in needs the database." };
  if (!canManageSignIn(viewer.role)) return { ok: false, error: "Only admins and instructors manage student sign-in." };
  const ids = [...new Set(niatIds.map((id) => id.trim().toUpperCase()))];
  if (!ids.length) return { ok: false, error: "Pick at least one student." };
  const changed = await withChange(viewer, "ui", ids.length > 1 ? `switched ${active ? "on" : "off"} sign-in for ${ids.length} students` : null, async (db) => {
    const { rows } = await db.query(
      "UPDATE core.student_accounts SET active = $2, session_version = session_version + 1 WHERE niat_id = ANY($1::text[]) AND active <> $2 RETURNING niat_id",
      [ids, active],
    );
    if (!active) await db.query("DELETE FROM core.student_sessions WHERE niat_id = ANY($1::text[])", [ids]);
    return rows.length;
  });
  if (!changed) return { ok: false, error: "Nothing to change: those students have no sign-in yet, or it's already like that." };
  return { ok: true, message: `Sign-in switched ${active ? "on" : "off"} for ${changed} student${changed === 1 ? "" : "s"}${active ? "" : " and signed out everywhere"}.` };
}

// ---------------------------------------------------------------- interaction requests clearance

/** Every clearance row; none at all before the interaction-requests migration has run (the page still works). */
async function clearanceRows(): Promise<{ niat_id: string; fee_paid: boolean; approved: boolean }[]> {
  try {
    return (await getDb().query<{ niat_id: string; fee_paid: boolean; approved: boolean }>("SELECT niat_id, fee_paid, approved FROM core.student_clearance")).rows;
  } catch (err) {
    if ((err as { code?: string }).code === "42P01") return []; // table not there yet
    throw err;
  }
}

/** Sets one clearance flag for these students (a missing row counts as both off). Logged with the admin's name. */
export async function setClearance(viewer: SessionUser, niatIds: string[], field: ClearanceField, value: boolean): Promise<{ ok: true; message: string } | Fail> {
  if (authMode() !== "database") return { ok: false, error: "Clearance needs the database." };
  if (!isAdminRole(viewer.role)) return { ok: false, error: "Only admins change clearance." };
  const ids = [...new Set(niatIds.map((id) => id.trim().toUpperCase()))];
  if (!ids.length) return { ok: false, error: "Pick at least one student." };
  if (ids.length > 500) return { ok: false, error: "Up to 500 students at a time." };
  const roster = new Set((await getRoster()).map((s) => s.niatId));
  const unknown = ids.filter((id) => !roster.has(id));
  if (unknown.length) return { ok: false, error: `Not on the roster: ${unknown.slice(0, 5).join(", ")}${unknown.length > 5 ? "…" : ""}` };
  const label = CLEARANCE_LABEL[field];
  const changed = await withChange(viewer, "ui", ids.length > 1 ? `${label} ${value ? "on" : "off"} for ${ids.length} students` : null, async (db) => {
    // field is one of two fixed column names (checked by the type and the action's zod schema).
    const { rows: changedRows } = await db.query(
      `INSERT INTO core.student_clearance (niat_id, ${field}, updated_by)
       SELECT unnest($1::text[]), $2, $3
       ON CONFLICT (niat_id) DO UPDATE SET ${field} = EXCLUDED.${field}, updated_by = EXCLUDED.updated_by, updated_at = now()
         WHERE core.student_clearance.${field} IS DISTINCT FROM EXCLUDED.${field}
       RETURNING niat_id`,
      [ids, value, viewer.name],
    );
    return changedRows.length;
  });
  if (!changed) return { ok: true, message: "No change." };
  return { ok: true, message: `${label}: ${value ? "on" : "off"} for ${changed} student${changed === 1 ? "" : "s"}.` };
}

export type ClearanceImportRow = { line: number; niatId: string; student: string | null; feePaid: { from: boolean; to: boolean } | null; approved: { from: boolean; to: boolean } | null; error: string | null };
export type ClearanceImportPreview = { id: string; fileName: string; rows: ClearanceImportRow[]; changes: number; errors: number; unchanged: number };

const YES = ["yes", "y", "true", "1", "paid", "approved"];
const NO = ["no", "n", "false", "0", "unpaid", "not approved"];
/** A yes/no cell: true, false, or undefined when blank (leave as is); null when unreadable. */
function yesNo(cell: unknown): boolean | undefined | null {
  const v = String(cell ?? "").trim().toLowerCase();
  if (!v) return undefined;
  if (YES.includes(v)) return true;
  if (NO.includes(v)) return false;
  return null;
}

/** Columns: NIAT ID, Fee paid, Approved (yes / no; blank = leave as is). Nothing changes until the preview is applied. */
export async function previewClearanceImport(viewer: SessionUser, fileName: string, data: Buffer): Promise<{ ok: true; preview: ClearanceImportPreview } | Fail> {
  if (authMode() !== "database") return { ok: false, error: "Clearance needs the database." };
  if (!isAdminRole(viewer.role)) return { ok: false, error: "Only admins change clearance." };
  let table: string[][];
  try {
    table = (await readTable(fileName, data)).filter((r) => r.some((c) => String(c).trim()));
  } catch {
    return { ok: false, error: "Upload an Excel (.xlsx) or CSV file. Older .xls files: save as .xlsx first." };
  }
  if (table.length < 2) return { ok: false, error: "The file has no rows under the header." };
  const header = table[0].map((h) => String(h).trim().toLowerCase());
  const col = (names: string[]) => header.findIndex((h) => names.includes(h));
  const niatCol = col(["niat id", "niat_id", "niatid", "roll no", "roll number", "roll_no", "student id"]);
  const feeCol = col(["fee paid", "fee_paid", "is_fee_paid", "fee"]);
  const apprCol = col(["approved", "admin approved", "is_admin_approved", "approved for interactions"]);
  if (niatCol < 0) return { ok: false, error: 'Add a "NIAT ID" column.' };
  if (feeCol < 0 && apprCol < 0) return { ok: false, error: 'Add a "Fee paid" and/or an "Approved" column (yes / no).' };
  if (table.length - 1 > 3000) return { ok: false, error: "Up to 3,000 rows per file." };

  const roster = new Map((await getRoster()).map((s) => [s.niatId, s]));
  const current = new Map((await clearanceRows()).map((r) => [r.niat_id, r]));
  const seen = new Set<string>();
  const rows: ClearanceImportRow[] = table.slice(1).map((cells, i) => {
    const niatId = String(cells[niatCol] ?? "").trim().toUpperCase();
    const s = roster.get(niatId);
    const row: ClearanceImportRow = { line: i + 2, niatId, student: s?.name ?? null, feePaid: null, approved: null, error: null };
    if (!s) return { ...row, error: niatId ? "Not on the roster." : "No NIAT ID." };
    if (seen.has(niatId)) return { ...row, error: "This student is in the file twice." };
    seen.add(niatId);
    const now = current.get(niatId);
    const fee = feeCol >= 0 ? yesNo(cells[feeCol]) : undefined;
    const appr = apprCol >= 0 ? yesNo(cells[apprCol]) : undefined;
    const errors = [fee === null ? "Fee paid: write yes or no." : "", appr === null ? "Approved: write yes or no." : ""].filter(Boolean);
    if (errors.length) return { ...row, error: errors.join(" ") };
    if (fee !== undefined && fee !== (now?.fee_paid ?? false)) row.feePaid = { from: now?.fee_paid ?? false, to: fee! };
    if (appr !== undefined && appr !== (now?.approved ?? false)) row.approved = { from: now?.approved ?? false, to: appr! };
    return row;
  });
  const changes = rows.filter((r) => !r.error && (r.feePaid || r.approved)).length;
  const errors = rows.filter((r) => r.error).length;
  const summary = { changes, errors, unchanged: rows.length - changes - errors };
  const { rows: saved } = await getDb().query<{ id: string }>(
    `INSERT INTO core.roster_imports (file_name, uploaded_by, status, summary, rows) VALUES ($1, $2, 'previewed', $3, $4) RETURNING id::text`,
    [fileName.slice(0, 200), /^\d+$/.test(viewer.id) ? viewer.id : null, JSON.stringify({ kind: "clearance", ...summary }), JSON.stringify(rows)],
  );
  return { ok: true, preview: { id: saved[0].id, fileName, rows, ...summary } };
}

export async function applyClearanceImport(viewer: SessionUser, importId: string): Promise<{ ok: true; message: string } | Fail> {
  if (authMode() !== "database") return { ok: false, error: "Clearance needs the database." };
  if (!isAdminRole(viewer.role)) return { ok: false, error: "Only admins change clearance." };
  if (!/^\d+$/.test(importId)) return { ok: false, error: "Unknown import." };
  const { rows } = await getDb().query<{ file_name: string; status: string; summary: { kind?: string }; rows: ClearanceImportRow[] }>(
    "SELECT file_name, status, summary, rows FROM core.roster_imports WHERE id = $1",
    [importId],
  );
  const imp = rows[0];
  if (!imp || imp.summary.kind !== "clearance") return { ok: false, error: "Unknown import." };
  if (imp.status !== "previewed") return { ok: false, error: "This file was already applied or discarded. Upload it again." };
  const todo = imp.rows.filter((r) => !r.error && (r.feePaid || r.approved));
  const changed = await withChange(viewer, "excel", `${imp.file_name} (import #${importId})`, async (db) => {
    let n = 0;
    for (const r of todo) {
      const { rows: done } = await db.query(
        `INSERT INTO core.student_clearance (niat_id, fee_paid, approved, updated_by) VALUES ($1, COALESCE($2, false), COALESCE($3, false), $4)
         ON CONFLICT (niat_id) DO UPDATE SET fee_paid = COALESCE($2, core.student_clearance.fee_paid), approved = COALESCE($3, core.student_clearance.approved),
           updated_by = $4, updated_at = now()
         RETURNING niat_id`,
        [r.niatId, r.feePaid ? r.feePaid.to : null, r.approved ? r.approved.to : null, viewer.name],
      );
      n += done.length;
    }
    await db.query("UPDATE core.roster_imports SET status = 'committed' WHERE id = $1 AND status = 'previewed'", [importId]);
    return n;
  });
  return { ok: true, message: `Applied clearance for ${changed} student${changed === 1 ? "" : "s"} from ${imp.file_name}.` };
}
