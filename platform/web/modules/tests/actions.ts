/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser, viewOnly } from "@/common/auth/session";
import { publishFormat, saveResults, submitResults, unlockResults, createCodingTest, uploadResults, type UploadCheck } from "@/modules/tests/data";
import { FIELD_TYPES } from "@/modules/tests/types";
import { isRealDate } from "@/common/lib/dates";

const value = z.union([z.number(), z.string().max(4000), z.array(z.string().max(200)).max(50), z.boolean(), z.null()]);
const rowsSchema = z
  .array(
    z.object({
      niatId: z.string().regex(/^N\d{2}H\d{2}[AB]\d{4}$/),
      present: z.boolean(),
      values: z.record(z.string(), value),
      valuesTe: z.record(z.string(), z.string().max(4000)).optional(),
    }),
  )
  .max(500);

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string; problems?: Record<string, string[]> };

export async function saveTestResults(testId: string, rows: unknown): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = rowsSchema.safeParse(rows);
  if (!parsed.success) return { ok: false, error: "Some values couldn't be read. Nothing was saved." };
  const result = await saveResults(user, testId, parsed.data);
  if (result.ok) revalidatePath(`/tests/${testId}`);
  return result.ok ? { ok: true, message: `Saved ${result.saved} student${result.saved === 1 ? "" : "s"}.` } : result;
}

export async function submitTestResults(testId: string): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const result = await submitResults(user, testId);
  if (result.ok) revalidatePath(`/tests/${testId}`);
  return result;
}

export async function unlockTestResults(testId: string, instructor: string): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const result = await unlockResults(user, testId, instructor);
  if (result.ok) revalidatePath(`/tests/${testId}`);
  return result;
}

const uploadRows = z
  .array(
    z.object({
      niatId: z.string().trim().max(20),
      name: z.string().trim().max(200),
      score: z.number().finite().nullable(),
      present: z.boolean(),
    }),
  )
  .min(1)
  .max(5000);

/** A new weekly coding test (every level); its results are uploaded on the test's page. */
export async function createWeeklyCodingTest(input: unknown): Promise<{ ok: true; testId: string } | { ok: false; error: string }> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = z.object({ name: z.string().trim().min(1).max(80), heldOn: z.string().refine(isRealDate) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Give the test a name and the day it was held." };
  const result = await createCodingTest(user, parsed.data);
  if (!result.ok) return result;
  revalidatePath("/tests");
  return { ok: true, testId: result.test.id };
}

/** Check (commit: false) or save (commit: true) a coding test's results from an uploaded sheet; see uploadResults. */
export async function uploadCodingResults(testId: string, input: unknown): Promise<{ ok: true; check: UploadCheck } | { ok: false; error: string }> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = z.object({ rows: uploadRows, commit: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "The sheet has no rows that could be read." };
  const result = await uploadResults(user, testId, parsed.data.rows, parsed.data.commit);
  if (result.ok && parsed.data.commit) revalidatePath(`/tests/${testId}`);
  return result;
}

const fieldSchema = z.object({
  id: z.string().regex(/^f[0-9a-z]{1,12}$/),
  label: z.string().trim().max(80),
  type: z.enum(FIELD_TYPES),
  help: z.string().max(200),
  required: z.boolean(),
  column: z.boolean(),
  max: z.number().int().min(0).max(1000).optional(),
  options: z.array(z.string().trim().min(1).max(80)).max(40).optional(),
  labelTe: z.string().trim().max(120).optional(),
});

export async function publishResultFormat(formatId: string, input: unknown): Promise<ActionResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  const parsed = z.object({ passMark: z.number().min(0).max(10000), fields: z.array(fieldSchema).min(1).max(30) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "The format has a field that isn't valid. Check names, marks and options." };
  const result = await publishFormat(user, formatId, parsed.data);
  if (result.ok) revalidatePath("/tests/formats");
  return result.ok ? { ok: true, message: `Published version ${result.version}. New tests will use it.` } : result;
}
