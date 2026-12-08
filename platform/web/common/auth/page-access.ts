/*

Author : soumya ranjan sahoo
Date : 08 Dec 2026
@ Nxtwave

*/

import "server-only";
import { cache } from "react";
import { authMode } from "@/common/auth/config";
import type { SessionUser } from "@/common/auth/roles";
import { getDb } from "@/common/db/pool";

/*
 * Extra access to a page for one person, beyond their role (core.page_access, migration 20261212000001).
 * Pages that use it say so in common/lib/nav.ts (NavItem.grant).
 */

export type PageGrant = "instructor_status";

/** The pages this staff member was given on top of their role. Empty until the migration runs. */
export const pageGrants = cache(async (staffId: string): Promise<PageGrant[]> => {
  if (authMode() !== "database" || !/^\d+$/.test(staffId)) return [];
  try {
    const { rows } = await getDb().query<{ page: PageGrant }>("SELECT page FROM core.page_access WHERE staff_id = $1::bigint", [staffId]);
    return rows.map((r) => r.page);
  } catch {
    return [];
  }
});

/** Instructor Status: Super Admins, Senior Instructors, and anyone given it (core.page_access). */
export async function canSeeInstructorStatus(user: Pick<SessionUser, "id" | "role">): Promise<boolean> {
  if (user.role === "owner" || user.role === "senior_instructor") return true;
  return (await pageGrants(user.id)).includes("instructor_status");
}
