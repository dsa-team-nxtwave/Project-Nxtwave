/*

Author : Rajveer Sharma
Date : 28 Nov 2026
@ Nxtwave

*/

import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { authMode } from "@/common/auth/config";
import type { SessionUser } from "@/common/auth/roles";
import { studentScope, type StudentScope } from "@/common/auth/student-access";
import { TAGS } from "@/common/data/cache";
import { getDb } from "@/common/db/pool";

/**
 * Teams: each SDI reports to one Senior SDI (core.staff.senior_id, set on Staff & roles). A Senior
 * SDI's Home, Interactions and Titan batch cover their team (My students stays their own): the students of their SDIs and
 * their own. They can still open any student. A Senior SDI with nobody on their team keeps the
 * whole-cohort view they had before teams.
 */

export type TeamMember = { id: string; name: string; seniorId: string; active: boolean };

/** Everyone on a team, shared by all viewers (empty before migration 20261128000001_staff_senior). */
async function cachedMembers(): Promise<TeamMember[]> {
  "use cache: remote";
  cacheLife({ stale: 30, revalidate: 60, expire: 900 });
  cacheTag(TAGS.staff);
  try {
    const { rows } = await getDb().query<TeamMember>(
      `SELECT id::text, name, senior_id::text AS "seniorId", active AND left_on IS NULL AS active
       FROM core.staff WHERE senior_id IS NOT NULL AND deleted_at IS NULL ORDER BY name`,
    );
    return rows;
  } catch (err) {
    if ((err as { code?: string }).code === "42703") return []; // no senior_id column yet
    throw err;
  }
}

export async function teamMembers(): Promise<TeamMember[]> {
  return authMode() === "database" ? cachedMembers() : [];
}

/** The active SDIs on this Senior SDI's team. */
export async function myTeam(user: Pick<SessionUser, "id" | "role">): Promise<TeamMember[]> {
  if (user.role !== "senior_instructor") return [];
  return (await teamMembers()).filter((m) => m.seniorId === user.id && m.active);
}

/** Instructor names whose students a Senior SDI's team covers (their SDIs and themselves), or null with no team. */
export async function teamInstructors(user: SessionUser): Promise<string[] | null> {
  const team = await myTeam(user);
  return team.length ? [user.name, ...team.map((m) => m.name)] : null;
}

/** Whose students someone sees on Home, Interactions and Titan batch: a Senior SDI's team, otherwise studentScope(). */
export async function teamScope(user: SessionUser): Promise<StudentScope | undefined> {
  if (user.role !== "senior_instructor") return studentScope(user);
  const names = await teamInstructors(user);
  return names ? { instructors: names } : undefined;
}
