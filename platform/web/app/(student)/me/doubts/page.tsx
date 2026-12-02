/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireStudent } from "@/common/auth/student/session";
import { getStructure } from "@nxtone/interactions-ui/curriculum/structure";
import { subtopicNames, topicNames } from "@nxtone/interactions-ui/curriculum/lib/structure";
import { doubtsReady, myStudentTickets, studentContext } from "@nxtone/interactions-ui/doubts/data";
import { RaiseDoubt, StudentTicket } from "@nxtone/interactions-ui/doubts/components/student";
import type { DoubtTopic } from "@nxtone/interactions-ui/doubts/lib/types";
import { EmptyState } from "@/common/components/empty-state";
import { LiveRefresh } from "@/common/components/live";
import { PageTitle, PageSkeleton } from "@/modules/student/components/page-title";

export const metadata = { title: "Doubts" };

async function Content() {
  const student = await requireStudent();
  if (student.mustChangePassword) redirect("/me/password");
  if (!(await doubtsReady()))
    return <p className="rounded-xl border border-border bg-card px-4 py-3.5 text-sm text-muted-foreground">Doubt tickets aren&apos;t available yet.</p>;
  const [ctx, tickets, structure] = await Promise.all([studentContext(student), myStudentTickets(student), getStructure()]);
  // Topics of their level and below, so a doubt on something earlier can be raised too.
  const topics: DoubtTopic[] = [];
  for (let level = ctx.level; level >= 0; level--)
    for (const topic of topicNames(structure, level)) topics.push({ level, topic, subtopics: subtopicNames(structure, level, topic) });
  const active = tickets.filter((t) => t.status !== "closed" && t.status !== "cancelled");
  const done = tickets.filter((t) => t.status === "closed" || t.status === "cancelled");

  return (
    <>
      {/* Status updates by itself every minute (common/lib/live.ts). */}
      <LiveRefresh />
      <RaiseDoubt topics={topics} level={ctx.level} hall={ctx.hall} active={ctx.active} sdis={ctx.sdis} />
      <section aria-labelledby="active-h" className="flex flex-col gap-3">
        <h2 id="active-h" className="text-base font-semibold">
          Open Doubts <span className="font-normal text-muted-foreground">· {active.length}</span>
        </h2>
        {active.length ? (
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {active.map((t) => (
              <StudentTicket key={t.id} t={t} />
            ))}
          </ul>
        ) : (
          <EmptyState title="No open doubts" description="Raise one above when you're stuck." />
        )}
      </section>
      {done.length ? (
        <section aria-labelledby="done-h" className="flex flex-col gap-3">
          <h2 id="done-h" className="text-base font-semibold">
            Past Doubts <span className="font-normal text-muted-foreground">· {done.length}</span>
          </h2>
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {done.map((t) => (
              <StudentTicket key={t.id} t={t} />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/** The student's doubt tickets: raise one, follow it, confirm when it's cleared, and every past doubt. */
export default function MyDoubtsPage() {
  return (
    <>
      <PageTitle title="Doubts" sub="Stuck on a problem? Raise a ticket and an SDI of your hall comes to help." />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
