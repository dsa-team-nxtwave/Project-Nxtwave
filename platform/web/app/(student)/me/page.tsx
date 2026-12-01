/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/common/ui/skeleton";
import { requireStudent } from "@/common/auth/student/session";
import { getStudent } from "@/modules/students/data";
import { AttendanceSection } from "@/modules/students/components/profile/attendance-progress";
import { ContestsSection, TestsSection } from "@/modules/students/components/profile/sections";
import { JumpBar } from "@/modules/students/components/profile/jump-bar";
import { ActivityHeatmap, HybridHeader, NextSteps, Roadmap, StatCards } from "@/modules/students/components/profile/hybrid";
import { InteractionCards } from "@/modules/students/components/profile/interaction-cards";
import { UpcomingContests } from "@/modules/students/components/profile/upcoming-contests";
import { upcomingContests } from "@/modules/students/upcoming-contests";
import { studentInteractions } from "@/modules/students/components/profile/cards-data";
import { getStructure } from "@nxtone/interactions-ui/curriculum/structure";
import { JoinBanner } from "@nxtone/interactions-ui/room/components/join-banner";
import { RoomsList } from "@nxtone/interactions-ui/room/components/rooms-list";
import { openRoomsFor } from "@nxtone/interactions-ui/room/data";
import { StudentRequestsCard } from "@nxtone/interactions-ui/requests/components/student-card";

export const metadata = { title: "My progress" };

/**
 * A student's own page, in the same layout as the staff Student page: where they are and what to
 * work on next, stat cards, the roadmap (click a level or topic for its steps), interaction activity
 * and feedback cards, then attendance, weekly tests and contests. Built only from their own record; no other
 * student, no risk flags, no staff remarks, no change history, no staff-only links or transcripts.
 */
async function Content() {
  const student = await requireStudent();
  if (student.mustChangePassword) redirect("/me/password");
  const [d, openRooms, contests] = await Promise.all([getStudent(student.niatId), openRoomsFor(student.niatId), upcomingContests()]);
  if (!d) {
    return (
      <p className="rounded-xl border border-border bg-card px-4 py-3.5 text-sm text-muted-foreground">
        Your record isn&apos;t available right now. Please try again later.
      </p>
    );
  }
  const s = d.student;
  // The same layout as the staff Student page, with only what's the student's own: no flags, remarks,
  // Inspect / Edit or change history.
  const [{ raw, cards }, structure] = await Promise.all([studentInteractions(s.niatId, true), getStructure()]);
  const stepLabel = structure.steps.find((x) => x.code === d.snapshot.step)?.label ?? null;
  return (
    <>
      <JoinBanner initial={openRooms} />
      <HybridHeader d={d} stepLabel={stepLabel} logHref={null} title={`Hi, ${s.name.split(" ")[0]}`} />
      {/* The next LeetCode contests with a live countdown, as NxtRank showed them. */}
      <UpcomingContests contests={contests} />
      {/* Asking for an interaction (staging's interaction requests). */}
      <Suspense fallback={null}>
        <StudentRequestsCard student={student} />
      </Suspense>
      <NextSteps d={d} interactions={raw} />
      <StatCards d={d} interactions={raw} />
      {/* Section links, pinned while the page scrolls. */}
      <JumpBar forStudent />
      <Roadmap d={d} interactions={raw} />
      <ActivityHeatmap interactions={raw} />
      <InteractionCards items={cards} niatId={s.niatId} studentName={s.name} student />
      <Suspense fallback={null}>
        <RoomsList niatId={student.niatId} title="Your code rooms" />
      </Suspense>
      <AttendanceSection d={d} student />
      <TestsSection d={d} student />
      <ContestsSection d={d} student />
    </>
  );
}

export default function MyPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading">
          <Skeleton className="h-20 w-80" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      }
    >
      <Content />
    </Suspense>
  );
}
