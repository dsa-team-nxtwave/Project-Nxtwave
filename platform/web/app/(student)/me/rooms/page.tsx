/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

import { Suspense } from "react";
import { Code } from "lucide-react";
import { EmptyState } from "@/common/components/empty-state";
import { requireStudent } from "@/common/auth/student/session";
import { redirect } from "next/navigation";
import { PageSkeleton, PageTitle } from "@/modules/student/components/page-title";
import { JoinBanner } from "@nxtone/interactions-ui/room/components/join-banner";
import { RoomsList } from "@nxtone/interactions-ui/room/components/rooms-list";
import { openRoomsFor, roomsForStudent } from "@nxtone/interactions-ui/room/data";

export const metadata = { title: "Code Rooms" };

/** A code room the POC has opened right now (Join), then every code room so far. */
async function Content() {
  const student = await requireStudent();
  if (student.mustChangePassword) redirect("/me/password");
  const [openRooms, rooms] = await Promise.all([openRoomsFor(student.niatId), roomsForStudent(student.niatId)]);
  return (
    <>
      <JoinBanner initial={openRooms} />
      {rooms.length ? (
        <RoomsList niatId={student.niatId} title="Your code rooms" />
      ) : (
        <EmptyState
          icon={Code}
          title="No code rooms yet"
          description="When your POC opens a code room during an interaction, it shows up here with a Join button, and stays here with its code afterwards."
        />
      )}
    </>
  );
}

export default function MyRoomsPage() {
  return (
    <>
      <PageTitle title="Code Rooms" sub="Live coding with your POC during an interaction." />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
