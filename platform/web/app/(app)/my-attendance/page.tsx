/*

Author : soumya ranjan sahoo
Date : 11 Dec 2026
@ Nxtwave

*/

import { connection } from "next/server";
import { Suspense } from "react";
import { DailyBars } from "@/common/components/charts";
import { PeriodSelect } from "@/common/components/date-range";
import { EmptyState } from "@/common/components/empty-state";
import { IntentLink } from "@/common/components/intent-link";
import { LiveForm } from "@/common/components/live-form";
import { PageHeader } from "@/common/components/page-header";
import { SectionCard } from "@/common/components/section-card";
import { StatCard } from "@/common/components/stat-card";
import { authMode } from "@/common/auth/config";
import { requireAccess } from "@/common/auth/guard";
import { getRoster } from "@/common/data/roster";
import { addDays, todayIst } from "@/common/lib/dates";
import { dayLabel, parseRange, rangeLabel, shortDay } from "@/common/lib/range";
import type { SearchParamsRecord } from "@/common/lib/url";
import { cn } from "@/common/lib/utils";
import { Skeleton } from "@/common/ui/skeleton";
import { studentMarks } from "@/modules/students/attendance";
import { AttendanceByStudent, type AttendanceRow } from "@/modules/students/components/attendance-by-student";

export const metadata = { title: "My Students' Attendance" };

/** The attendance everyone is expected to keep (the same 75% as the "DSA attendance < 75%" flag). */
const TARGET = 75;
/** Longest period, in days. */
const MAX_DAYS = 180;
/** Class days across the day-by-day grid (the latest ones). */
const GRID_DAYS = 30;
const BANDS = [
  { label: "Below 60%", from: 0, to: 59 },
  { label: "60–74%", from: 60, to: 74 },
  { label: "75–89%", from: 75, to: 89 },
  { label: "90–100%", from: 90, to: 100 },
];

const pctOf = (present: number, total: number) => (total ? Math.round((present / total) * 100) : null);

/** An SDI's (or a Senior SDI's own) students' DSA attendance: totals, per day, per student and day by day. */
async function MyAttendance({ searchParams }: { searchParams: Promise<SearchParamsRecord> }) {
  await connection();
  const user = await requireAccess("/my-attendance");
  const params = await searchParams;
  const today = todayIst();
  const range = parseRange(params, today, 30, MAX_DAYS);
  const header = (
    <PageHeader
      title="My Students' Attendance"
      description={`DSA attendance of the students assigned to you · ${rangeLabel(range)}`}
      actions={
        <LiveForm aria-label="Period">
          <PeriodSelect from={range.from} to={range.to} today={today} max={MAX_DAYS} />
        </LiveForm>
      }
    />
  );
  const empty = (title: string, description?: string) => (
    <>
      {header}
      <SectionCard>
        <EmptyState title={title} description={description} />
      </SectionCard>
    </>
  );
  if (authMode() !== "database") return empty("Attendance needs the database", "The sample data has no day-by-day attendance.");

  const students = (await getRoster()).filter((s) => s.instructor === user.name);
  if (!students.length) return empty("No students are assigned to you yet", "Students an admin assigns to you appear here.");

  const ids = students.map((s) => s.niatId).sort();
  // The chosen dates, the same number of days before them (for the change), and today.
  const prevFrom = addDays(range.from, -range.days);
  const [fetched, todayMarks] = await Promise.all([studentMarks(prevFrom, range.to, ids), studentMarks(today, today, ids)]);
  const marks = fetched.filter((m) => m.date >= range.from);
  const before = fetched.filter((m) => m.date < range.from);
  /** Students present on an average class day (a day with at least one of them marked), as a whole number. */
  const perDay = (list: typeof marks) => {
    const classDays = new Set(list.map((m) => m.date)).size;
    return classDays ? Math.round(list.filter((m) => m.present).length / classDays) : null;
  };

  const byDay = new Map<string, { present: number; absent: number }>();
  const byStudent = new Map<string, typeof marks>();
  const markOf = new Map<string, boolean>();
  for (const m of marks) {
    const day = byDay.get(m.date) ?? { present: 0, absent: 0 };
    day[m.present ? "present" : "absent"]++;
    byDay.set(m.date, day);
    byStudent.set(m.niatId, [...(byStudent.get(m.niatId) ?? []), m]);
    markOf.set(`${m.niatId}|${m.date}`, m.present);
  }
  // Class days with at least one of their students marked, oldest first.
  const days = [...byDay].map(([day, c]) => ({ day, label: shortDay(day), ...c, pct: pctOf(c.present, c.present + c.absent) }));

  const rows: AttendanceRow[] = students.map((s) => {
    const own = byStudent.get(s.niatId) ?? [];
    const present = own.filter((m) => m.present).length;
    const streak = own.length - 1 - own.findLastIndex((m) => m.present);
    return { niatId: s.niatId, name: s.name, section: s.section, hall: s.hall, present, absent: own.length - present, pct: pctOf(present, own.length), streak };
  });
  const marked = rows.filter((r) => r.pct !== null);
  const low = marked.filter((r) => r.pct! < TARGET).length;

  const overall = perDay(marks);
  const previous = perDay(before);
  const change = overall !== null && previous !== null ? overall - previous : null;
  const todayPresent = todayMarks.filter((m) => m.present).length;
  const todayAbsent = todayMarks.length - todayPresent;
  const gridDays = days.slice(-GRID_DAYS);
  const gridRows = [...rows].sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101) || a.name.localeCompare(b.name));

  return (
    <>
      {header}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-3">
        <StatCard
          label="Present per class day"
          value={overall === null ? "—" : `${overall}`}
          sub={`of ${students.length} on average · ${rangeLabel(range)}`}
          delta={
            change === null
              ? undefined
              : change === 0
                ? `Same as the ${range.days} days before`
                : `${change > 0 ? "▲" : "▼"} ${Math.abs(change)} ${Math.abs(change) === 1 ? "student" : "students"} ${change > 0 ? "more" : "fewer"} than the ${range.days} days before`
          }
          trend={!change ? "neutral" : change > 0 ? "good" : "bad"}
        />
        <StatCard
          label="Today"
          value={todayMarks.length ? `${todayPresent} of ${todayMarks.length}` : "—"}
          sub={
            todayMarks.length
              ? `present · ${todayAbsent} absent${students.length > todayMarks.length ? ` · ${students.length - todayMarks.length} not marked` : ""}`
              : "Not marked yet, or no class"
          }
        />
        <StatCard label={`Below ${TARGET}%`} value={`${low}`} sub={`of ${marked.length} ${marked.length === 1 ? "student" : "students"} with attendance marked`} />
        <StatCard
          label="Students"
          value={`${students.length}`}
          sub={marked.length < students.length ? `${students.length - marked.length} with no attendance in these dates` : "All have attendance in these dates"}
        />
      </div>

      {days.length ? (
        <>
          <SectionCard title="Students present by day" description={`How many of your ${students.length} students were present on each class day.`}>
            <DailyBars
              data={days.map((d) => ({ day: d.day, label: d.label, value: d.present, detail: `${d.present} of ${d.present + d.absent} marked · ${d.pct}%` }))}
              valueLabel="Present"
              height={260}
              max={students.length}
              showValues
            />
          </SectionCard>

          <SectionCard title="Students by attendance" description="How many of your students are in each range">
            <DailyBars
              data={BANDS.map((b) => ({ day: b.label, label: b.label, value: marked.filter((r) => r.pct! >= b.from && r.pct! <= b.to).length }))}
              valueLabel="Students"
              height={240}
            />
          </SectionCard>

          <SectionCard title="Attendance by student" description={`Lowest first. Click a heading to sort. The line on each bar is ${TARGET}%.`} bodyClassName="px-0 pb-2">
            <AttendanceByStudent rows={rows} target={TARGET} />
          </SectionCard>

          <SectionCard
            title="Day by day"
            description={`P = present, A = absent, blank = not marked.${days.length > GRID_DAYS ? ` The latest ${GRID_DAYS} class days of these dates.` : ""}`}
            bodyClassName="px-0 pb-3"
          >
            <div className="max-h-[560px] overflow-auto">
              <table className="border-separate border-spacing-0.5 px-4 text-[11px]">
                <caption className="sr-only">Each student on each class day</caption>
                <thead>
                  <tr>
                    <th scope="col" className="sticky top-0 left-0 z-20 min-w-44 bg-card px-1 py-1.5 text-left text-xs font-semibold text-muted-foreground">
                      Student
                    </th>
                    {gridDays.map((d) => (
                      <th key={d.day} scope="col" className="sticky top-0 z-10 min-w-8 bg-card py-1.5 text-center font-medium whitespace-nowrap text-muted-foreground" title={dayLabel(d.day)}>
                        {d.label.split(" ").map((part) => (
                          <span key={part} className="block">
                            {part}
                          </span>
                        ))}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {gridRows.map((r) => (
                    <tr key={r.niatId}>
                      <th scope="row" className="sticky left-0 z-10 max-w-56 truncate bg-card px-1 py-1 text-left text-[13px] font-medium">
                        <IntentLink href={`/students/${r.niatId}`} className="hover:text-primary hover:underline">
                          {r.name}
                        </IntentLink>
                      </th>
                      {gridDays.map((d) => {
                        const present = markOf.get(`${r.niatId}|${d.day}`);
                        const status = present === undefined ? "Not marked" : present ? "Present" : "Absent";
                        return (
                          <td
                            key={d.day}
                            title={`${r.name} · ${dayLabel(d.day)} · ${status}`}
                            className={cn(
                              "h-7 min-w-8 rounded text-center font-semibold",
                              present === undefined ? "bg-muted/50" : present ? "bg-primary/15 text-primary" : "bg-warning-soft text-warning",
                            )}
                          >
                            {present === undefined ? <span className="sr-only">Not marked</span> : present ? "P" : "A"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
          <p className="px-1 text-xs text-muted-foreground">Attendance % = present ÷ (present + absent), class days only. A day that isn&apos;t marked never counts as absent.</p>
        </>
      ) : (
        <SectionCard>
          <EmptyState title="No attendance marked in these dates" description="Choose a longer period, or mark attendance on DSA Attendance Marking." />
        </SectionCard>
      )}
    </>
  );
}

export default function MyAttendancePage({ searchParams }: PageProps<"/my-attendance">) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading attendance">
          <Skeleton className="h-14 w-96" />
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      }
    >
      <MyAttendance searchParams={searchParams} />
    </Suspense>
  );
}
