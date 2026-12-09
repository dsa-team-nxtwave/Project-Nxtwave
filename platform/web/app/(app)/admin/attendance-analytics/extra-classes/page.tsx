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
import { StatCard } from "@/common/components/stat-card";
import { requireAccess } from "@/common/auth/guard";
import { addDays, formatDate, isRealDate, todayIst } from "@/common/lib/dates";
import { canAccess } from "@/common/lib/nav";
import { cn } from "@/common/lib/utils";
import { Skeleton } from "@/common/ui/skeleton";
import { buildAnalytics, isXcRange, rangeStart, XC_RANGES, type Tally } from "@/modules/extra-classes/analytics";
import { CLASS_TIME, XC_BATCHES, xcBatchName } from "@/modules/extra-classes/batches";
import { AnalyticsDownload, AnalyticsStudents } from "@/modules/extra-classes/components/analytics-parts";
import { allMembers, classesSince, xcState } from "@/modules/extra-classes/data";

export const metadata = { title: "Extra Classes Analytics" };

type Params = Record<string, string | string[] | undefined>;

const pctText = (p: number | null) => (p === null ? "—" : `${p}%`);

/** A thin bar for an attendance %. */
function Bar({ value }: { value: number | null }) {
  return (
    <span className="inline-block h-1.5 w-24 overflow-hidden rounded-full bg-muted align-middle" aria-hidden="true">
      <span className="block h-full rounded-full bg-accent-strong" style={{ width: `${value ?? 0}%` }} />
    </span>
  );
}

function DayCell({ t }: { t: Tally | null }) {
  if (!t) return <span className="text-muted-foreground">Not marked</span>;
  return (
    <span className="tabular">
      {t.present} / {t.present + t.absent} <b className="ml-1">{pctText(t.percent)}</b>
    </span>
  );
}

/**
 * DSA Attendance Analytics › Extra classes: Titan, Platinum and Diamond, from the classes marked in DSA Attendance ›
 * Extra Classes. Same people as the regular analytics (nav.ts). ?range=today|7|30|all (default: last 7 days), or
 * ?range=custom&from=…&to=… for dates of your choice.
 */
async function Content({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const user = await requireAccess("/admin/attendance-analytics/extra-classes");
  const params = await searchParams;
  const state = await xcState();
  if (state === "no-database") return <EmptyState title="Extra Classes needs the database" description="It isn't available in sample-data mode." />;
  if (state === "no-tables") {
    return <EmptyState title="Extra Classes isn't set up yet" description="Its tables (migration 20261208000001_extra_classes) haven't been added to this database." />;
  }

  const today = todayIst();
  // Custom dates: ?range=custom&from=YYYY-MM-DD&to=YYYY-MM-DD (to defaults to today; the two are swapped if reversed).
  const custom = params.range === "custom";
  const one = (v: string | string[] | undefined) => (typeof v === "string" && isRealDate(v) && v <= today ? v : null);
  let from = one(params.from) ?? addDays(today, -6);
  let to = one(params.to) ?? today;
  if (from > to) [from, to] = [to, from];
  const range = isXcRange(params.range) ? params.range : "7";
  const period = custom ? (from === to ? formatDate(from) : `${formatDate(from)} – ${formatDate(to)}`) : XC_RANGES.find((r) => r.key === range)!.label;
  const [classes, members, todayClasses] = await Promise.all([
    custom ? classesSince(from, to) : classesSince(rangeStart(range, today)),
    allMembers(),
    custom && to < today ? classesSince(today) : Promise.resolve(null),
  ]);
  const a = buildAnalytics(classes, members, today, todayClasses ?? classes);
  const canOpen = canAccess(user.role, "/attendance/extra-classes");

  const tabCls = (on: boolean) =>
    cn("rounded-md px-3 py-1.5 text-[13px] font-semibold transition-colors", on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground");
  const dateField =
    "h-9 rounded-lg border border-input bg-card px-2.5 text-[13px] text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
  const rangePicker = (
    <div className="flex flex-wrap items-center gap-2">
      <nav aria-label="Period" className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1">
        {XC_RANGES.map((r) => (
          <Link
            key={r.key}
            href={`/admin/attendance-analytics/extra-classes${r.key === "7" ? "" : `?range=${r.key}`}`}
            aria-current={!custom && r.key === range ? "page" : undefined}
            className={tabCls(!custom && r.key === range)}
          >
            {r.label}
          </Link>
        ))}
        <Link href={`/admin/attendance-analytics/extra-classes?range=custom&from=${from}&to=${to}`} aria-current={custom ? "page" : undefined} className={tabCls(custom)}>
          Custom
        </Link>
      </nav>
      {custom ? (
        <form method="get" action="/admin/attendance-analytics/extra-classes" aria-label="Custom dates" className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="range" value="custom" />
          <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            From
            <input type="date" name="from" defaultValue={from} max={today} required className={dateField} />
          </label>
          <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            To
            <input type="date" name="to" defaultValue={to} max={today} required className={dateField} />
          </label>
          <button type="submit" className="h-9 rounded-lg bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90">
            Apply
          </button>
        </form>
      ) : null}
    </div>
  );

  if (!members.length && !classes.length) {
    return (
      <div className="flex flex-col gap-5">
        {rangePicker}
        <EmptyState title="No Extra Classes data yet" description="It appears once the batch sheet is uploaded and classes are marked in DSA Attendance Marking › Extra Classes." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {rangePicker}
        <AnalyticsDownload analytics={a} period={period} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Extra class attendance" value={pctText(a.overall.percent)} sub={`${period} · all batches`} />
        <StatCard label="Students in batches" value={String(a.overall.students)} sub={XC_BATCHES.map((b) => `${b.name} ${a.batches.find((x) => x.batch === b.n)!.students}`).join(" · ")} />
        <StatCard label="Classes held" value={String(a.overall.classes)} sub={`${a.overall.present} present · ${a.overall.absent} absent`} />
        <StatCard
          label="Today"
          value={a.notMarkedToday.length ? `${a.notMarkedToday.length} not marked` : "All marked"}
          sub={a.notMarkedToday.length ? a.notMarkedToday.map(xcBatchName).join(", ") : `${formatDate(today)} · ${CLASS_TIME}`}
          trend={a.notMarkedToday.length ? "bad" : "good"}
        />
      </div>

      <SectionCard title="By batch" description={period}>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-[13px]">
            <thead className="bg-surface-subtle text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2">Batch</th>
                <th scope="col" className="px-3 py-2 text-right">Students</th>
                <th scope="col" className="px-3 py-2 text-right">Classes</th>
                <th scope="col" className="px-3 py-2 text-right">Present</th>
                <th scope="col" className="px-3 py-2 text-right">Absent</th>
                <th scope="col" className="px-3 py-2">Attendance</th>
                <th scope="col" className="px-3 py-2">Today</th>
              </tr>
            </thead>
            <tbody>
              {a.batches.map((b) => {
                const info = XC_BATCHES.find((x) => x.n === b.batch)!;
                return (
                  <tr key={b.batch} className="border-t border-muted">
                    <td className="px-3 py-2 font-semibold">
                      {canOpen ? (
                        <Link href={`/attendance/extra-classes?batch=${info.key}&view=history`} className="text-accent-strong hover:underline">
                          {info.name}
                        </Link>
                      ) : (
                        info.name
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular">{b.students}</td>
                    <td className="px-3 py-2 text-right tabular">{b.classes}</td>
                    <td className="px-3 py-2 text-right tabular">{b.present}</td>
                    <td className="px-3 py-2 text-right tabular">{b.absent}</td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2">
                        <Bar value={b.percent} />
                        <b className="tabular">{pctText(b.percent)}</b>
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {b.today ? (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {b.today.present} present · {b.today.absent} absent
                        </span>
                      ) : b.students ? (
                        <span className="text-warning">Not marked yet</span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="By day" description={a.days.length ? "Present / marked and attendance %, newest first" : "No classes saved in this period"}>
        {a.days.length ? (
          <div className="max-h-[420px] overflow-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-[13px]">
              <thead className="sticky top-0 bg-surface-subtle text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2">Date</th>
                  {XC_BATCHES.map((b) => (
                    <th key={b.n} scope="col" className="px-3 py-2">
                      {b.name}
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 text-right">All</th>
                </tr>
              </thead>
              <tbody>
                {a.days.map((d) => (
                  <tr key={d.date} className="border-t border-muted">
                    <td className="px-3 py-2 whitespace-nowrap">{formatDate(d.date)}</td>
                    {XC_BATCHES.map((b) => (
                      <td key={b.n} className="px-3 py-2">
                        <DayCell t={d.cells[b.n]} />
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-semibold tabular">{pctText(d.all.percent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-[13px] text-muted-foreground">Pick a longer period above.</p>
        )}
      </SectionCard>

      <SectionCard title="Students" description={`${period} · lowest attendance first · classes they were marked in`}>
        <AnalyticsStudents students={a.students} />
      </SectionCard>
    </div>
  );
}

export default function ExtraClassesAnalyticsPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="DSA Attendance Analytics"
        description={
          <>
            <Link href="/admin/attendance-analytics" className="font-semibold text-accent-strong hover:underline">
              Regular
            </Link>{" "}
            · <b className="text-foreground">Extra classes</b> (Titan, Platinum and Diamond, {CLASS_TIME})
          </>
        }
      />
      <Suspense fallback={<Skeleton className="h-[640px] rounded-xl" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
