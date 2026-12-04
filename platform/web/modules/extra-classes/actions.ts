/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser, viewOnly } from "@/common/auth/session";
import { applyUpload, previewUpload, saveClass, type UploadPreview, type XcResult } from "@/modules/extra-classes/data";

const MAX_UPLOAD = 2 * 1024 * 1024;
const ids = z.array(z.string().max(20)).max(3000);

/** The pages that show Extra Classes: its own page, the batch cards under Mark Hall, and the analytics. */
function refresh() {
  for (const path of ["/attendance/extra-classes", "/attendance", "/admin/attendance-analytics/extra-classes"]) revalidatePath(path);
}

/** Saves one batch's class for a day (permissions and the batch list are checked in saveClass). */
export async function saveClassAction(input: unknown): Promise<XcResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const parsed = z
    .object({ batch: z.number().int(), date: z.string().max(10), present: ids, absent: ids, version: z.string().max(40).nullable() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Reload the page and mark again." };
  const result = await saveClass(await getSessionUser(), parsed.data);
  if (result.ok) refresh();
  return result;
}

/** Reads the batch sheet and says what uploading it would change; saves nothing. */
export async function previewUploadAction(form: FormData): Promise<{ ok: true; preview: UploadPreview } | { ok: false; error: string }> {
  const blocked = await viewOnly();
  if (blocked) return blocked;
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { ok: false, error: "Choose an Excel (.xlsx) or CSV file." };
  if (file.size > MAX_UPLOAD) return { ok: false, error: "The file is larger than 2 MB." };
  return previewUpload(await getSessionUser(), file.name, Buffer.from(await file.arrayBuffer()));
}

/** Replaces the Extra Classes batch lists with the checked sheet's rows. */
export async function applyUploadAction(entries: unknown): Promise<XcResult> {
  const blocked = await viewOnly();
  if (blocked) return blocked;
  const parsed = z
    .array(z.object({ niatId: z.string().max(20), batch: z.union([z.literal(1), z.literal(2), z.literal(3)]) }))
    .max(5000)
    .safeParse(entries);
  if (!parsed.success) return { ok: false, error: "Check the file again." };
  const result = await applyUpload(await getSessionUser(), parsed.data);
  if (result.ok) refresh();
  return result;
}
