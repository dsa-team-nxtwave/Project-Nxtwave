/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

import { Suspense } from "react";
import { ContestsSection } from "@/modules/students/components/profile/sections";
import { UpcomingContests } from "@/modules/students/components/profile/upcoming-contests";
import { upcomingContests } from "@/modules/students/upcoming-contests";
import { myRecord } from "@/modules/student/portal";
import { PageSkeleton, RecordUnavailable } from "@/modules/student/components/page-title";

export const metadata = { title: "Online Coding Contests" };

/** The student's LeetCode contests (its section heading, with their handle, is the page heading), then the next contests. */
async function Content() {
  const [{ d }, contests] = await Promise.all([myRecord(), upcomingContests()]);
  if (!d) return <RecordUnavailable />;
  return (
    <>
      <ContestsSection d={d} student page />
      <UpcomingContests contests={contests} />
    </>
  );
}

export default function MyContestsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
