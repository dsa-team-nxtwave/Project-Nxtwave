/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

import { connection } from "next/server";
import { Suspense } from "react";
import { InternshipsList } from "@nxtone/attendance-ui/components/attendance-lists";
import { Skeleton } from "@/common/ui/skeleton";
import { requireAccess } from "@/common/auth/guard";
import { canAccess } from "@/common/lib/nav";
import { todayIst } from "@/common/lib/dates";

export const metadata = { title: "Internships" };

async function Content() {
  await connection();
  const user = await requireAccess("/attendance");
  // Owners and admins (who may open the Students tab, the same rule as its tab) get the Manage shortcut and hint.
  return <InternshipsList today={todayIst()} canManage={canAccess(user.role, "/attendance/students")} />;
}

export default function InternshipsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-60 rounded-xl" />}>
      <Content />
    </Suspense>
  );
}
