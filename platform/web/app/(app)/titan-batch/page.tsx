/*

Author : Rajveer Sharma
Date : 27 Nov 2026
@ Nxtwave

*/

import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PeriodSelect } from "@/common/components/date-range";
import { LiveForm } from "@/common/components/live-form";
import { todayIst } from "@/common/lib/dates";
import { parseRange, rangeLabel } from "@/common/lib/range";
import { cn } from "@/common/lib/utils";
import { getStructure } from "@nxtone/interactions-ui/curriculum/structure";
import { listInteractions } from "@nxtone/interactions-ui/data";
import { getConversions } from "@/modules/analytics/evaluation";
import { BatchAnalytics } from "@/modules/top-k/components/batch-analytics";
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
  hall: s.hall,
  instructor: s.instructor,
  level: s.level,
  topic: s.topic,
  subtopic: s.subtopic,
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
  const analytics = params.view === "analytics";
  // Batches (the boards) | Analytics (the batches side by side). Each keeps its own address, so either can be shared.
  const tabs = (
    <div role="tablist" aria-label="DSA batches view" className="flex w-fit gap-1 rounded-lg bg-muted p-1">
      {[
        { key: "batches", label: "Batches", href: "/titan-batch", on: !analytics },
        { key: "analytics", label: "Analytics", href: "/titan-batch?view=analytics", on: analytics },
      ].map((t) => (
        <Link
          key={t.key}
          href={t.href}
          role="tab"
          aria-selected={t.on}
          className={cn("h-8 rounded-md px-3.5 py-1.5 text-xs font-semibold", t.on ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );

  if (analytics) {
    const today = todayIst();
    const range = parseRange(params, today, 30);
    const [students, all, conversions, structure] = await Promise.all([listBatches(user), listInteractions({}), getConversions(), getStructure()]);
    return (
      <>
        {tabs}
        <LiveForm className="flex flex-wrap items-end gap-3" aria-label="Analytics period">
          <input type="hidden" name="view" value="analytics" />
          <PeriodSelect from={range.from} to={range.to} today={today} />
        </LiveForm>
        <BatchAnalytics
          students={students}
          interactions={all.filter((it) => it.date >= range.from && it.date <= range.to)}
          conversions={conversions.filter((c) => c.counted && c.date >= range.from && c.date <= range.to)}
          levels={Math.max(structure.levels.length, 1)}
          period={rangeLabel(range)}
        />
      </>
    );
  }

  const [students, candidates, days, structure] = await Promise.all([listBatches(user), topKCandidates(user), interactionDays(), getStructure()]);
  const first = batchByKey(typeof params.batch === "string" ? params.batch : undefined)?.n ?? 1;
  return (
    <>
      {tabs}
      <TopKBoard
        rows={students.map((s) => row(s, days))}
        candidates={candidates.map((s) => row(s, days))}
        editsAll={seesAllTopK(user)}
        canAdd={user.role !== "success_coach"}
        me={user.name}
        initialBatch={first}
        topicOrder={structure.levels.flatMap((l) => l.topics.map((t) => `${l.level}|${t.name}`))}
      />
    </>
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
