/*

Author : soumya ranjan sahoo
Date : 05 Dec 2026
@ Nxtwave

*/

"use server";

import { getOptionalSessionUser } from "@/common/auth/session";
import { loadStatus } from "./data";
import type { StatusData } from "./types";

/**
 * The Instructor Status page's refresh (every few seconds). Super Admins only: anyone else gets nothing,
 * even calling it directly.
 */
export async function refreshStatus(college: string, date?: string): Promise<{ ok: true; data: StatusData } | { ok: false; error: string }> {
  const user = await getOptionalSessionUser();
  if (!user || user.role !== "owner") return { ok: false, error: "Only Super Admins can see Instructor Status." };
  if (typeof college !== "string" || college.length > 40) return { ok: false, error: "Pick a batch." };
  if (date !== undefined && (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))) return { ok: false, error: "Pick a valid date." };
  const data = await loadStatus(college, date);
  return data ? { ok: true, data } : { ok: false, error: "Instructor Status needs the database." };
}
