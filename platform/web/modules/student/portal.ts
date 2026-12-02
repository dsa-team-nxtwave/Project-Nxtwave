/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

import "server-only";
import { redirect } from "next/navigation";
import { requireStudent } from "@/common/auth/student/session";
import { getStudent } from "@/modules/students/data";

/**
 * The signed-in student and their own record, for each page of the student portal. Anyone else goes
 * to the student sign-in; a student who must still choose a password goes there first. `d` is null
 * when the record can't be read right now.
 */
export async function myRecord() {
  const student = await requireStudent();
  if (student.mustChangePassword) redirect("/me/password");
  const d = await getStudent(student.niatId);
  return { student, d };
}
