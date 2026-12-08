/*

Author : Rajveer Sharma
Date : 08 Dec 2026
@ Nxtwave

*/

import "server-only";
import { isAdminRole, type SessionUser } from "@/common/auth/roles";
import { scopedStudents } from "@nxtone/interactions-ui/my-students-data";
import { samePerson, type Interaction } from "@nxtone/interactions-ui/lib/types";

/**
 * While an admin is viewing as an instructor, Senior SDI or success coach ("View as"), the Interactions
 * pages and the CSV export show only that person's interactions, so their numbers read as theirs:
 *   * instructors and Senior SDIs: the ones they took, and the ones their students got (they were the
 *     student's POC when it was logged), the same two things their row in By Instructor counts;
 *   * success coaches (they don't take interactions): the ones their coached students got.
 * Signed in as themselves, an SDI (instructor) also sees only their own (the ones they took or their students
 * got); everyone else signed in as themselves still sees every interaction.
 * Returns the name to show ("Paras Mer's interactions") or null when the list isn't narrowed.
 */
export async function viewAsScope(user: SessionUser, all: Interaction[]): Promise<{ rows: Interaction[]; person: string | null }> {
  if (isAdminRole(user.role) || (!user.viewedBy && user.role !== "instructor")) return { rows: all, person: null };
  if (user.role === "success_coach") {
    const ids = new Set((await scopedStudents(user)).students.map((s) => s.niatId.toUpperCase()));
    return { rows: all.filter((it) => ids.has(it.niatId.toUpperCase())), person: user.name };
  }
  return { rows: all.filter((it) => samePerson(it.takenBy, user.name) || samePerson(it.pocAtTime, user.name)), person: user.name };
}
