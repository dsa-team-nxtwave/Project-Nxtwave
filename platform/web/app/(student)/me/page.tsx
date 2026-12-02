/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

import { Suspense } from "react";
import { ActivityHeatmap, HybridHeader, NextSteps, StatCards } from "@/modules/students/components/profile/hybrid";
import { studentInteractions } from "@/modules/students/components/profile/cards-data";
import { UpcomingContests } from "@/modules/students/components/profile/upcoming-contests";
import { upcomingContests } from "@/modules/students/upcoming-contests";
import { myRecord } from "@/modules/student/portal";
import { PageSkeleton, RecordUnavailable } from "@/modules/student/components/page-title";
import { getStructure } from "@nxtone/interactions-ui/curriculum/structure";
import { JoinBanner } from "@nxtone/interactions-ui/room/components/join-banner";
import { openRoomsFor } from "@nxtone/interactions-ui/room/data";
import { StudentRequestsCard } from "@nxtone/interactions-ui/requests/components/student-card";
import { studentBatch } from "@/modules/top-k/data";

export const metadata = { title: "Home" };

/**
 * The student portal's home: a code room to join, where they are and what to work on next, the next
 * LeetCode contests, their interaction request, next steps, the numbers at a glance and interaction
 * activity. The rest of their record has its own page in the side panel. Built only from their own
 * record; no other student, no risk flags, no staff remarks, no change history.
 */
async function Content() {
  const { student, d } = await myRecord();
  if (!d) return <RecordUnavailable />;
  const s = d.student;
  const [openRooms, contests, { raw }, structure, batch] = await Promise.all([
    openRoomsFor(student.niatId),
    upcomingContests(),
    studentInteractions(s.niatId, true),
    getStructure(),
    studentBatch(s.niatId),
  ]);
  const stepLabel = structure.steps.find((x) => x.code === d.snapshot.step)?.label ?? null;
  return (
    <>
      <JoinBanner initial={openRooms} />
      <HybridHeader d={d} stepLabel={stepLabel} logHref={null} title={`Hi, ${s.name.split(" ")[0]}`} batch={batch} />
      {/* The next LeetCode contests with a live countdown, as NxtRank showed them. */}
      <UpcomingContests contests={contests} />
      <Suspense fallback={null}>
        <StudentRequestsCard student={student} />
      </Suspense>
      <NextSteps d={d} interactions={raw} />
      <StatCards d={d} interactions={raw} student />
      <ActivityHeatmap interactions={raw} />
    </>
  );
}

export default function MyHomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
