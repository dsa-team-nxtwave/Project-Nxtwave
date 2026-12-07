/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import { connection } from "next/server";
import { Suspense } from "react";
import { Skeleton } from "@/common/ui/skeleton";
import { requireAccess } from "@/common/auth/guard";
import { ImportsView } from "@nxtone/attendance-ui/components/imports-view";

export const metadata = { title: "DSA Attendance Marking · Import & Export" };

async function Content() {
  await connection();
  // Owners, admins and Senior SDIs (nav.ts PAGE_RULES); the attendance service checks it again.
  await requireAccess("/attendance/data");
  return <ImportsView />;
}

export default function AttendanceDataPage() {
  return (
    <Suspense
      fallback={
        // The tab's own shape (sub-tabs, first card), so nothing jumps when it loads.
        <div aria-busy="true" className="flex flex-col gap-5">
          <Skeleton className="h-10 w-full max-w-[420px] rounded-lg" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      }
    >
      <Content />
    </Suspense>
  );
}
