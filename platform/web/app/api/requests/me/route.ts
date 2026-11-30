/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

import { getOptionalStudent } from "@/common/auth/student/session";
import { studentView } from "@nxtone/interactions-ui/requests/data";

/** The signed-in student's interaction requests (their page polls this every 10 s). Never any staff-only field. */
export async function GET() {
  const student = await getOptionalStudent();
  if (!student) return Response.json({ error: "Sign in" }, { status: 401 });
  const view = await studentView(student);
  if (!view) return Response.json({ error: "Interaction requests need the database." }, { status: 503 });
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}
