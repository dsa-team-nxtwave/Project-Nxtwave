/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

import { Suspense } from "react";
import { InteractionCards } from "@/modules/students/components/profile/interaction-cards";
import { studentInteractions } from "@/modules/students/components/profile/cards-data";
import { myRecord } from "@/modules/student/portal";
import { PageSkeleton, PageTitle, RecordUnavailable } from "@/modules/student/components/page-title";

export const metadata = { title: "Interactions" };

/** Every interaction with the student's POC, with its feedback and questions. */
async function Content() {
  const { d } = await myRecord();
  if (!d) return <RecordUnavailable />;
  const s = d.student;
  const { cards } = await studentInteractions(s.niatId, true);
  return <InteractionCards items={cards} niatId={s.niatId} studentName={s.name} student />;
}

export default function MyInteractionsPage() {
  return (
    <>
      <PageTitle title="Interactions" sub="Every interaction with your POC, with their feedback." />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
