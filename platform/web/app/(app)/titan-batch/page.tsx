/*

Author : Rajveer Sharma
Date : 27 Nov 2026
@ Nxtwave

*/

import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/common/components/empty-state";
import { PageHeader } from "@/common/components/page-header";
import { requireAccess } from "@/common/auth/guard";
import type { RosterStudent } from "@/common/sample-data/roster";
import { Skeleton } from "@/common/ui/skeleton";
import { TopKBoard, type TopKRow } from "@/modules/top-k/components/top-k-board";
import { listTopK, seesAllTopK, topKCandidates, topKReady, type TopKStudent } from "@/modules/top-k/data";

export const metadata = { title: "Titan Batch" };

const row = (s: RosterStudent | TopKStudent): TopKRow => ({
  niatId: s.niatId,
  name: s.name,
  college: s.college,
  section: s.section,
  instructor: s.instructor,
  level: s.level,
  topic: s.topic,
  attendance30d: s.attendance30d,
  lastInteractionDays: s.lastInteractionDays,
  contestsAttended: s.contestsAttended,
  ...("mark" in s ? { markedBy: s.mark.markedBy, markedAt: s.mark.markedAt, source: s.mark.source } : {}),
});

/**
 * Titan batch: every staff member sees every instructor's Titan batch (by student or by instructor). Instructors
 * mark their own students, Senior SDIs their team, admins and super admins anyone; success coaches only view.
 */
async function Content() {
  await connection();
  const user = await requireAccess("/titan-batch");
  if (!(await topKReady())) {
    return <EmptyState title="The Titan batch isn't set up yet" description="Its table (migration 20261127000002_top_k) hasn't been added to this database." />;
  }
  const [students, candidates] = await Promise.all([listTopK(user), topKCandidates(user)]);
  return <TopKBoard rows={students.map(row)} candidates={candidates.map(row)} editsAll={seesAllTopK(user)} canAdd={user.role !== "success_coach"} me={user.name} />;
}

export default function TopKPage() {
  return (
    <>
      <PageHeader
        title="Titan Batch"
      />
      <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
        <Content />
      </Suspense>
    </>
  );
}
