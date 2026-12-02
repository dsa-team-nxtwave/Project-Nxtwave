/*

Author : Rajveer Sharma
Date : 27 Nov 2026
@ Nxtwave

*/

"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser, viewOnly } from "@/common/auth/session";
import { isBatchNo, type BatchNo } from "@/modules/top-k/batches";
import { setBatch, type MarkResult } from "@/modules/top-k/data";

/** Puts students in a DSA batch, moves them, or (batch null) takes them out (permission checked in setBatch), then refreshes the pages that show it. */
export async function setBatchAction(niatIds: string[], batch: BatchNo | null): Promise<MarkResult> {
  const blocked = await viewOnly();
  if (blocked) return blocked;
  if (batch !== null && !isBatchNo(batch)) return { ok: false, error: "Pick Titan, Platinum or Diamond." };
  const result = await setBatch(await getSessionUser(), niatIds, batch);
  if (result.ok) {
    revalidatePath("/titan-batch");
    revalidatePath("/contests");
  }
  return result;
}
