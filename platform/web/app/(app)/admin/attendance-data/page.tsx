/*

Author : Rajveer Sharma
Date : 19 Nov 2026
@ Nxtwave

*/

import { connection } from "next/server";
import { Suspense } from "react";
import { Skeleton } from "@/common/ui/skeleton";
import { requireAccess } from "@/common/auth/guard";
import { ImportsView } from "@nxtone/attendance-ui/components/imports-view";

export const metadata = { title: "DSA attendance data" };

async function Content() {
  await connection();
  // Owners and admins (nav.ts); the service checks it again. Imports and export share this page.
  await requireAccess("/admin/attendance-data");
  return <ImportsView />;
}

export default function AttendanceDataPage() {
  return (
    <Suspense
      fallback={
        // The page's own shape (header, tabs, first card), so nothing jumps when it loads.
        <div aria-busy="true" className="flex flex-col gap-5">
          <Skeleton className="h-16 w-full max-w-80" />
          <Skeleton className="h-10 w-full max-w-[420px] rounded-lg" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      }
    >
      <Content />
    </Suspense>
  );
}
