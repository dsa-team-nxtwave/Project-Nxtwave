/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { HallSheet } from "@nxtone/attendance-ui/components/hall-sheet";
import { SectionCard } from "@/common/components/section-card";
import { Skeleton } from "@/common/ui/skeleton";
import { authMode } from "@/common/auth/config";
import { requireAccess } from "@/common/auth/guard";
import { getRoster } from "@/common/data/roster";
import { todayIst } from "@/common/lib/dates";
import { canAccess } from "@/common/lib/nav";
import { canMarkAttendance } from "@nxtone/attendance-ui/db-service";
import { CLASS_TIME } from "@/modules/extra-classes/batches";
import { BatchCards } from "@/modules/extra-classes/components/batch-cards";
import { batchSummaries, canUpload, xcState } from "@/modules/extra-classes/data";

export const metadata = { title: "DSA Attendance Marking" };

async function Sheet() {
  await connection();
  const user = await requireAccess("/attendance");
  // Instructors (and senior instructors) open on their own students and their hall, success coaches
  // on the students they coach; they can switch to everyone in the hall and mark them too.
  let mine: { ids: string[]; hall: string | null } | undefined;
  if (user.role === "instructor" || user.role === "senior_instructor" || user.role === "success_coach") {
    const own = (await getRoster()).filter((s) => (user.role === "success_coach" ? s.coach === user.name : s.instructor === user.name));
    if (own.length) {
      const halls = new Map<string, number>();
      for (const s of own) halls.set(s.hall, (halls.get(s.hall) ?? 0) + 1);
      const hall = [...halls.entries()].sort((a, b) => b[1] - a[1])[0][0];
      mine = { ids: own.map((s) => s.niatId), hall: hall === "No hall" || hall === "—" ? "" : hall };
    }
  }
  return <HallSheet canMark={canMarkAttendance(user)} savesInHub={authMode() === "database"} today={todayIst()} mine={mine} />;
}

/**
 * Extra Classes (Titan / Platinum / Diamond, 5:00–6:30 PM) under the hall sheet, for the people who mark them
 * (nav.ts PAGE_RULES). A card opens that batch. Nothing when its tables aren't set up or in sample-data mode.
 */
async function ExtraClasses() {
  await connection();
  const user = await requireAccess("/attendance");
  if (!canAccess(user.role, "/attendance/extra-classes") || (await xcState()) !== "ready") return null;
  const summaries = await batchSummaries(todayIst());
  const empty = summaries.every((s) => s.students === 0);
  return (
    <SectionCard
      title="Extra Classes"
      description={`Titan, Platinum and Diamond · one class a day, ${CLASS_TIME}. Pick a batch to mark it.`}
      action={
        empty && canUpload(user) ? (
          <Link href="/attendance/extra-classes?view=upload" className="text-[13px] font-semibold text-accent-strong hover:underline">
            Upload the batch sheet
          </Link>
        ) : (
          <Link href="/attendance/extra-classes?view=history" className="text-[13px] font-semibold text-accent-strong hover:underline">
            History
          </Link>
        )
      }
    >
      <BatchCards summaries={summaries} hrefFor={(key) => `/attendance/extra-classes?batch=${key}`} />
    </SectionCard>
  );
}

export default function MarkHallPage() {
  return (
    <div className="flex flex-col gap-5">
      <Suspense fallback={<Skeleton className="h-[560px] rounded-xl" />}>
        <Sheet />
      </Suspense>
      <Suspense fallback={null}>
        <ExtraClasses />
      </Suspense>
    </div>
  );
}
