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
import { batchByKey } from "@/modules/top-k/batches";
import { interactionDays, listBatches, seesAllTopK, topKCandidates, topKReady, type TopKStudent } from "@/modules/top-k/data";

export const metadata = { title: "DSA Batches" };

const row = (s: RosterStudent | TopKStudent, days: Map<string, string[]>): TopKRow => ({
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
  interactionDays: days.get(s.niatId) ?? [],
  ...("mark" in s ? { batch: s.mark.batch, markedBy: s.mark.markedBy, markedAt: s.mark.markedAt, source: s.mark.source } : {}),
});

/**
 * DSA batches (Titan = Batch 1, Platinum = Batch 2, Diamond = Batch 3): every staff member sees every batch (by
 * student or by instructor). Instructors add and move their own students, Senior SDIs their team, admins and super
 * admins anyone; success coaches only view. ?batch=titan|platinum|diamond opens that batch.
 */
async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const user = await requireAccess("/titan-batch");
  const params = await searchParams;
  if (!(await topKReady())) {
    return <EmptyState title="The DSA batches aren't set up yet" description="Their table (migration 20261127000002_top_k) hasn't been added to this database." />;
  }
  const [students, candidates, days] = await Promise.all([listBatches(user), topKCandidates(user), interactionDays()]);
  const first = batchByKey(typeof params.batch === "string" ? params.batch : undefined)?.n ?? 1;
  return (
    <TopKBoard
      rows={students.map((s) => row(s, days))}
      candidates={candidates.map((s) => row(s, days))}
      editsAll={seesAllTopK(user)}
      canAdd={user.role !== "success_coach"}
      me={user.name}
      initialBatch={first}
    />
  );
}

export default function TopKPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <PageHeader title="DSA Batches" description="Titan (Batch 1), Platinum (Batch 2) and Diamond (Batch 3), from the DSA for placements batch division." />
      <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
