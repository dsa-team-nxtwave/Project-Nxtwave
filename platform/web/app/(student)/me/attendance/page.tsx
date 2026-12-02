/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

import { Suspense } from "react";
import { AttendanceSection } from "@/modules/students/components/profile/attendance-progress";
import { myRecord } from "@/modules/student/portal";
import { PageSkeleton, RecordUnavailable } from "@/modules/student/components/page-title";

export const metadata = { title: "DSA Attendance" };

/** The student's DSA attendance (its section heading is the page heading). */
async function Content() {
  const { d } = await myRecord();
  if (!d) return <RecordUnavailable />;
  return <AttendanceSection d={d} student page />;
}

export default function MyAttendancePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
