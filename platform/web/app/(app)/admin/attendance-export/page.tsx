/*

Author : Rajveer Sharma
Date : 19 Nov 2026
@ Nxtwave

*/

import { redirect } from "next/navigation";

/** Export lives on DSA attendance › Import & export; keep old links working. */
export default function AttendanceExportPage() {
  redirect("/attendance/data?tab=export");
}
