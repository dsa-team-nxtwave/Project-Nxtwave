/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/common/components/empty-state";
import { PageHeader } from "@/common/components/page-header";
import { SectionCard } from "@/common/components/section-card";
import { requireAccess } from "@/common/auth/guard";
import { formatDate, isRealDate, todayIst } from "@/common/lib/dates";
import { cn } from "@/common/lib/utils";
import { Skeleton } from "@/common/ui/skeleton";
import { CLASS_TIME, XC_BATCHES, xcBatchByKey } from "@/modules/extra-classes/batches";
import { DayPicker } from "@/modules/extra-classes/components/day-picker";
import { HistoryView } from "@/modules/extra-classes/components/history-view";
import { MarkSheet } from "@/modules/extra-classes/components/mark-sheet";
import { UploadPanel } from "@/modules/extra-classes/components/upload-panel";
import { batchHistory, batchStudents, batchSummaries, canEditDay, canUpload, classOn, xcState } from "@/modules/extra-classes/data";
import { studentStats } from "@/modules/extra-classes/history";

export const metadata = { title: "Extra Classes" };

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/**
 * Extra Classes: Titan, Platinum and Diamond (their own lists, from the uploaded batch sheet), one class a day at
 * 5:00–6:30 PM. Admins, Senior SDIs and SDIs mark any batch; admins also correct past days and upload the sheet.
 * Separate from DSA Attendance: nothing here counts toward it. ?batch=titan|platinum|diamond&view=mark|history|upload&date=YYYY-MM-DD
 */
async function Content({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const user = await requireAccess("/extra-classes");
  const params = await searchParams;
  const state = await xcState();
  if (state === "no-database") return <EmptyState title="Extra Classes needs the database" description="It isn't available in sample-data mode." />;
  if (state === "no-tables") {
    return <EmptyState title="Extra Classes isn't set up yet" description="Its tables (migration 20261208000001_extra_classes) haven't been added to this database." />;
  }

  const today = todayIst();
  const batch = xcBatchByKey(one(params.batch)) ?? XC_BATCHES[0];
  const admin = canUpload(user);
  const view = one(params.view) === "history" ? "history" : one(params.view) === "upload" && admin ? "upload" : "mark";
  const asked = one(params.date);
  const date = asked && isRealDate(asked) && asked <= today ? asked : today;

  const summaries = await batchSummaries(today);
  const empty = summaries.every((s) => s.students === 0);
  const href = (b: string, v: string) => `/extra-classes?batch=${b}${v === "mark" ? (date !== today ? `&date=${date}` : "") : `&view=${v}`}`;

  const tabs = [
    { key: "mark", label: "Mark attendance" },
    { key: "history", label: "History" },
    ...(admin ? [{ key: "upload", label: "Upload sheet" }] : []),
  ];

  let body: React.ReactNode;
  if (view === "upload") {
    body = (
      <SectionCard title="Upload the batch sheet" description="Replaces the Titan, Platinum and Diamond lists for Extra Classes only (DSA Batches isn't changed).">
        <UploadPanel />
      </SectionCard>
    );
  } else if (empty) {
    body = (
      <EmptyState
        title="No students in Extra Classes yet"
        description={admin ? "Upload the batch sheet (NIAT ID and Batch columns) to fill Titan, Platinum and Diamond." : "An admin uploads the batch sheet first."}
        action={
          admin ? (
            <Link href={href(batch.key, "upload")} className="text-[13px] font-semibold text-accent-strong hover:underline">
              Upload sheet
            </Link>
          ) : undefined
        }
      />
    );
  } else if (view === "history") {
    const [students, history] = await Promise.all([batchStudents(batch.n), batchHistory(batch.n)]);
    body = <HistoryView batch={batch.n} batchKey={batch.key} classes={history.classes} students={studentStats(history.classes, students, history.former)} />;
  } else {
    const [students, saved] = await Promise.all([batchStudents(batch.n), classOn(batch.n, date)]);
    body = (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <DayPicker batchKey={batch.key} date={date} today={today} />
          <p className="text-[13px] text-muted-foreground">
            {formatDate(date)} · {CLASS_TIME}
          </p>
        </div>
        {students.length ? (
          <MarkSheet
            key={`${batch.n}-${date}-${saved?.version ?? "new"}`}
            batch={batch.n}
            batchName={batch.name}
            date={date}
            students={students}
            saved={saved}
            canEdit={canEditDay(user, date, today)}
          />
        ) : (
          <EmptyState title={`No students in ${batch.name} yet`} description="They come from the uploaded batch sheet." />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-3">
        {summaries.map((s) => {
          const b = XC_BATCHES.find((x) => x.n === s.batch)!;
          const on = b.n === batch.n;
          return (
            <Link
              key={b.key}
              href={href(b.key, view)}
              aria-current={on ? "page" : undefined}
              className={cn(
                "flex flex-col gap-1 rounded-xl border bg-card px-4 py-3 transition-colors hover:border-accent-border",
                on ? "border-accent-strong ring-2 ring-accent-strong/20" : "border-border",
              )}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-base font-semibold">{b.name}</span>
                <span className="text-xs text-muted-foreground">Batch {b.n}</span>
              </span>
              <span className="text-[13px] text-muted-foreground">
                <b className="text-foreground tabular">{s.students}</b> student{s.students === 1 ? "" : "s"}
              </span>
              <span className="text-[13px]">
                {s.today ? (
                  <span className="text-emerald-700 dark:text-emerald-400">
                    Today: {s.today.present} present · {s.today.absent} absent
                  </span>
                ) : s.students ? (
                  <span className="text-warning">Today: not marked yet</span>
                ) : (
                  <span className="text-muted-foreground">No students yet</span>
                )}
              </span>
              <span className="text-xs text-muted-foreground">{s.lastClass ? `Last class ${formatDate(s.lastClass)}` : "No classes yet"}</span>
            </Link>
          );
        })}
      </div>

      <nav aria-label="Extra Classes" className="flex gap-1 border-b border-border">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={href(batch.key, t.key)}
            aria-current={view === t.key ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-[13px] font-semibold",
              view === t.key ? "border-accent-strong text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {body}
    </div>
  );
}

export default function ExtraClassesPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <>
      <PageHeader title="Extra Classes" description={`Titan, Platinum and Diamond · one class a day, ${CLASS_TIME}. Separate from DSA Attendance.`} />
      <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
