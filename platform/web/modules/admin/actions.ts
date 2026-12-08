/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ROLES } from "@/common/auth/roles";
import { getSessionUser, viewOnly } from "@/common/auth/session";
import { invalidateRoster } from "@/common/data/roster";
import {
  applyAssignmentImport,
  assignmentHistory,
  assignStudent,
  previewAssignmentImport,
  restoreAssignment,
  transferAllStudents,
  transferPreview,
  type AssignmentHistory,
  type ImportPreview,
} from "@/modules/admin/assignments-data";
import { addStaff, deactivateStaff, deleteStaff, reactivateStaff, setStaffManager, setStaffRole, setStaffSenior, resetStaffPassword } from "@/modules/admin/staff-data";
import {
  applyClearanceImport,
  addStudent, issuePasswords,
  previewClearanceImport,
  setClearance,
  setStudentAccess,
  type ClearanceImportPreview,
  type Issued,
} from "@/modules/admin/student-access-data";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

function refreshStaff() {
  revalidatePath("/admin/staff");
  revalidatePath("/superadmin");
}

export async function changeRoleAction(staffId: string, role: string): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = z.enum(ROLES).safeParse(role);
  if (!parsed.success) return { ok: false, error: "Pick a role." };
  const result = await setStaffRole(user, String(staffId), parsed.data);
  if (result.ok) refreshStaff();
  return result;
}

const idList = z.array(z.string().max(20)).min(1).max(300);

/** Put SDIs on a Senior SDI's team, or take them off it (seniorId null). Admins and super admins. */
export async function setSeniorAction(staffIds: string[], seniorId: string | null): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = idList.safeParse(staffIds);
  if (!parsed.success) return { ok: false, error: "Pick people again." };
  if (seniorId !== null && !/^\d+$/.test(seniorId)) return { ok: false, error: "Pick a Senior SDI." };
  const result = await setStaffSenior(user, parsed.data, seniorId);
  if (result.ok) refreshStaff(); // teams are cached under the staff tag, so Home, My students etc. follow
  return result;
}

/** Set the manager (an admin) of one or more Senior SDIs, or clear it (managerId null). Admins and super admins. */
export async function setManagerAction(staffIds: string[], managerId: string | null): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = idList.safeParse(staffIds);
  if (!parsed.success) return { ok: false, error: "Pick people again." };
  if (managerId !== null && !/^\d+$/.test(managerId)) return { ok: false, error: "Pick a manager." };
  const result = await setStaffManager(user, parsed.data, managerId);
  if (result.ok) refreshStaff();
  return result;
}

/** Deactivate one or many (admins and super admins). They go to the super admins' Deactivated list. */
export async function deactivateAction(staffIds: string[]): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = idList.safeParse(staffIds);
  if (!parsed.success) return { ok: false, error: "Pick people again." };
  const result = await deactivateStaff(user, parsed.data);
  if (result.ok) refreshStaff();
  return result;
}

export async function resetPasswordAction(staffIds: string[]): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = idList.safeParse(staffIds);
  if (!parsed.success) return { ok: false, error: "Pick people again." };
  const result = await resetStaffPassword(user, parsed.data);
  if (result.ok) refreshStaff();
  return result;
}

export async function reactivateAction(staffIds: string[]): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = idList.safeParse(staffIds);
  if (!parsed.success) return { ok: false, error: "Pick people again." };
  const result = await reactivateStaff(user, parsed.data);
  if (result.ok) refreshStaff();
  return result;
}

export async function deleteStaffAction(staffIds: string[]): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = idList.safeParse(staffIds);
  if (!parsed.success) return { ok: false, error: "Pick people again." };
  const result = await deleteStaff(user, parsed.data);
  if (result.ok) {
    refreshStaff();
    invalidateRoster();
  }
  return result;
}

const addSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().max(200),
  role: z.enum(ROLES),
  password: z.string().max(200),
});

export async function addStaffAction(input: unknown): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fill in the name, email and role." };
  const result = await addStaff(user, parsed.data);
  if (result.ok) refreshStaff();
  return result;
}

// ---------------------------------------------------------------- assignments

export async function assignAction(niatId: string, kind: string, staffId: string | null): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const k = z.enum(["instructor", "coach"]).safeParse(kind);
  if (!k.success) return { ok: false, error: "Unknown assignment." };
  const result = await assignStudent(user, String(niatId), k.data, staffId ? String(staffId) : null);
  if (result.ok) {
    invalidateRoster(String(niatId));
    revalidatePath("/admin/assignments");
  }
  return result;
}

export async function assignmentHistoryAction(niatId: string): Promise<{ ok: true; history: AssignmentHistory } | { ok: false; error: string }> {
  const user = await getSessionUser();
  return assignmentHistory(user, String(niatId));
}

export async function restoreAssignmentAction(niatId: string, kind: string, staffId: string | null, how: string): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const k = z.enum(["instructor", "coach"]).safeParse(kind);
  const h = z.enum(["undo", "restore"]).safeParse(how);
  if (!k.success || !h.success) return { ok: false, error: "Unknown change." };
  const result = await restoreAssignment(user, String(niatId), k.data, staffId ? String(staffId) : null, h.data);
  if (result.ok) {
    invalidateRoster(String(niatId));
    revalidatePath("/admin/assignments");
  }
  return result;
}

const MAX_UPLOAD = 2 * 1024 * 1024;

export async function previewImportAction(form: FormData): Promise<{ ok: true; preview: ImportPreview } | { ok: false; error: string }> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { ok: false, error: "Choose an Excel (.xlsx) or CSV file." };
  if (file.size > MAX_UPLOAD) return { ok: false, error: "The file is larger than 2 MB." };
  return previewAssignmentImport(user, file.name, Buffer.from(await file.arrayBuffer()));
}

export async function applyImportAction(importId: string): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const result = await applyAssignmentImport(user, String(importId));
  if (result.ok) {
    invalidateRoster();
    revalidatePath("/admin/assignments");
  }
  return result;
}

// ---------------------------------------------------------------- student sign-in

export async function addStudentAction(input: unknown): Promise<{ ok: true; niatId: string; name: string; password: string | null } | { ok: false; error: string }> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = z
    .object({
      niatId: z.string().max(20),
      name: z.string().max(120),
      college: z.string().max(10),
      section: z.string().max(30),
      hall: z.string().max(30),
      joinedOn: z.string().max(10),
      giveSignIn: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the form and try again." };
  const result = await addStudent(user, parsed.data);
  if (result.ok) {
    invalidateRoster(result.niatId);
    revalidatePath("/admin/student-access");
  }
  return result;
}

export async function issuePasswordsAction(niatIds: string[]): Promise<{ ok: true; issued: Issued[] } | { ok: false; error: string }> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = z.array(z.string().max(20)).max(500).safeParse(niatIds);
  if (!parsed.success) return { ok: false, error: "Pick students again." };
  const result = await issuePasswords(user, parsed.data);
  if (result.ok) revalidatePath("/admin/student-access");
  return result;
}

export async function studentAccessAction(niatIds: string[], active: boolean): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = z.array(z.string().max(20)).min(1).max(500).safeParse(niatIds);
  if (!parsed.success) return { ok: false, error: "Pick students again." };
  const result = await setStudentAccess(user, parsed.data, !!active);
  if (result.ok) revalidatePath("/admin/student-access");
  return result;
}

// ---------------------------------------------------------------- interaction requests clearance

export async function clearanceAction(niatIds: string[], field: string, value: boolean): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = z.object({ ids: z.array(z.string().max(20)).min(1).max(500), field: z.enum(["fee_paid", "approved"]) }).safeParse({ ids: niatIds, field });
  if (!parsed.success) return { ok: false, error: "Pick students again." };
  const result = await setClearance(user, parsed.data.ids, parsed.data.field, !!value);
  if (result.ok) revalidatePath("/admin/student-access");
  return result;
}

export async function previewClearanceAction(form: FormData): Promise<{ ok: true; preview: ClearanceImportPreview } | { ok: false; error: string }> {
  const blocked = await viewOnly();
  if (blocked) return blocked;
  const user = await getSessionUser();
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { ok: false, error: "Choose a file." };
  if (file.size > 2 * 1024 * 1024) return { ok: false, error: "The file is over 2 MB." };
  return previewClearanceImport(user, file.name, Buffer.from(await file.arrayBuffer()));
}

export async function applyClearanceAction(importId: string): Promise<ActionResult> {
  const blocked = await viewOnly();
  if (blocked) return blocked;
  const user = await getSessionUser();
  const result = await applyClearanceImport(user, String(importId));
  if (result.ok) revalidatePath("/admin/student-access");
  return result;
}

/** Transfer all students: who would move from this POC (the pop-up's preview). */
export async function transferPreviewAction(fromId: string): Promise<{ ok: true; students: { niatId: string; name: string; where: string }[] } | { ok: false; error: string }> {
  return transferPreview(await getSessionUser(), String(fromId));
}

/** Transfer all students of one POC to another (with a reason). */
export async function transferAllStudentsAction(fromId: string, toId: string, reason: string): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const result = await transferAllStudents(await getSessionUser(), String(fromId), String(toId), String(reason ?? ""));
  if (result.ok) {
    invalidateRoster();
    revalidatePath("/admin/assignments");
  }
  return result;
}
