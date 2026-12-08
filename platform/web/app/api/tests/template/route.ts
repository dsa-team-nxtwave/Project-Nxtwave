/*

Author : Rajveer Sharma
Date : 9 Dec 2026
@ Nxtwave

*/

import { getOptionalSessionUser } from "@/common/auth/session";
import { getRoster } from "@/common/data/roster";
import { toCsv } from "@/common/lib/csv";
import { canUploadTests, uploadFormat } from "@/modules/tests/data";

/** The upload template for Weekly Tests: every active student, with an empty score to fill in (blank = absent). */
export async function GET() {
  const user = await getOptionalSessionUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  if (!canUploadTests(user.role)) return Response.json({ error: "Not allowed" }, { status: 403 });
  const format = await uploadFormat();
  const max = format?.score.max;
  const students = [...(await getRoster())].sort((a, b) => a.college.localeCompare(b.college) || a.name.localeCompare(b.name));
  const csv = toCsv(
    ["NIAT ID", "Name", "College", max ? `Score (out of ${max})` : "Score"],
    students.map((s) => [s.niatId, s.name, s.college, ""]),
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="weekly-test-upload-template.csv"',
      "Cache-Control": "no-store",
    },
  });
}
