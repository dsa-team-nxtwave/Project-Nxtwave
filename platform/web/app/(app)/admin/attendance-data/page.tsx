/*

Author : Rajveer Sharma
Date : 19 Nov 2026
@ Nxtwave

*/

import { redirect } from "next/navigation";

/** Moved to DSA attendance › Import & export (2 Dec 2026); keep old links and bookmarks working. */
export default async function AttendanceDataPage({ searchParams }: PageProps<"/admin/attendance-data">) {
  const tab = (await searchParams).tab;
  redirect(typeof tab === "string" && /^[a-z]+$/.test(tab) ? `/attendance/data?tab=${tab}` : "/attendance/data");
}
