/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

import { Suspense } from "react";
import { Roadmap } from "@/modules/students/components/profile/hybrid";
import { studentInteractions } from "@/modules/students/components/profile/cards-data";
import { myRecord } from "@/modules/student/portal";
import { PageSkeleton, RecordUnavailable } from "@/modules/student/components/page-title";

export const metadata = { title: "DSA Progress" };

/** The student's roadmap: levels, topics and steps, with the interactions that covered each. */
async function Content() {
  const { d } = await myRecord();
  if (!d) return <RecordUnavailable />;
  const { raw } = await studentInteractions(d.student.niatId, true);
  return <Roadmap d={d} interactions={raw} />;
}

export default function MyProgressPage() {
  return (
    <>
      {/* The roadmap card carries the visible "DSA progress" heading. */}
      <h1 className="sr-only">DSA Progress</h1>
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
