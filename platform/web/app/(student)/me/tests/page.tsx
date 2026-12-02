/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

import { Suspense } from "react";
import { TestsSection } from "@/modules/students/components/profile/sections";
import { myRecord } from "@/modules/student/portal";
import { PageSkeleton, RecordUnavailable } from "@/modules/student/components/page-title";

export const metadata = { title: "Weekly Tests" };

/** The student's weekly test results (its section heading is the page heading). */
async function Content() {
  const { d } = await myRecord();
  if (!d) return <RecordUnavailable />;
  return <TestsSection d={d} student page />;
}

export default function MyTestsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
