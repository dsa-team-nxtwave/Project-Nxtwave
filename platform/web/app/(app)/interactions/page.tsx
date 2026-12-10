/*

Author : Rajveer Sharma
Date : 16 Nov 2026
@ Nxtwave

*/

import { cookies } from "next/headers";
import Link from "next/link";
import { Info, X } from "lucide-react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { StatusPill } from "@/common/components/chips";
import { PageHeader } from "@/common/components/page-header";
import { RecentLogs } from "@nxtone/interactions-ui/components/recent-logs";
import { InteractionInspect } from "@/modules/students/components/interaction-inspect";
import { OverdueBanner, OverduePill, OverdueReminder } from "@nxtone/interactions-ui/components/overdue-banner";
import { OVERDUE_COOKIE, overdueStartsOpen, parseOverduePref } from "@nxtone/interactions-ui/lib/overdue-cookie";
import { isOverdue, scopedStudents } from "@nxtone/interactions-ui/my-students-data";
import { usingSampleData } from "@/common/data/roster";
import { roomsByInteraction } from "@nxtone/interactions-ui/room/data";
import { Skeleton } from "@/common/ui/skeleton";
import { requireAccess } from "@/common/auth/guard";
import { canViewStudent, inScope } from "@/common/auth/student-access";
import { teamScope } from "@/common/auth/team";
import { addDays, todayIst } from "@/common/lib/dates";
import { listInteractions } from "@nxtone/interactions-ui/data";
import { isSupport } from "@nxtone/interactions-ui/lib/types";
import { PocSummary } from "@nxtone/interactions-ui/components/poc-summary";
import { InteractionsByDay } from "@nxtone/interactions-ui/components/day-by-day";
import { filterLog } from "@nxtone/interactions-ui/lib/log-filter";
import { viewAsScope } from "@nxtone/interactions-ui/view-as-scope";
import { canLogInteractions } from "@nxtone/interactions-ui/lib/permissions";
import { RISK_THRESHOLDS } from "@/common/domain/risk";
import { withParams, type SearchParamsRecord } from "@/common/lib/url";
import { SectionCard } from "@/common/components/section-card";
import { CollapsibleCard } from "@/common/components/collapsible-card";
import { SyncedLiveForm } from "@/common/components/synced-live-form";
import { FilterPanel } from "@/common/components/filter-panel";
import { cn } from "@/common/lib/utils";
import { Dropdown } from "@/common/components/dropdown";
import { asOptions } from "@/common/lib/options";
import { PeriodSelect } from "@/common/components/date-range";
import { searchMatcher } from "@/common/lib/search";
import { getStructure } from "@nxtone/interactions-ui/curriculum/structure";
import { getConversions } from "@/modules/analytics/evaluation";
import { LevelConversions, type ConversionItem } from "@/modules/analytics/components/evaluation-sections";
import { DailyBars } from "@/common/components/charts";
import { calendarNotes } from "@/common/data/calendar-notes";
import { eachDay, parseRange, rangeLabel, shortDay } from "@/common/lib/range";

export const metadata = { title: "Interaction Analysis" };

/** Rows per page of the interactions list. */
const PAGE = 50;

/** A picked dropdown filter: tinted, so a narrowed page shows at a glance. */
const PICKED = "border-primary/60 text-primary";

async function InteractionsContent({ searchParams }: { searchParams: Promise<SearchParamsRecord> }) {
  // "Today" and the logs are request-time data: render per request, never from a prerender.
  await connection();
  const user = await requireAccess("/interactions");
  const params = await searchParams;
  // Old links opened the form here; logging has its own page now.
  if (typeof params.student === "string" && params.student) redirect(`/log-interaction?niat=${encodeURIComponent(params.student.toUpperCase())}`);
  // Instructors and senior instructors log for their own students; coaches read their coached students' logs.
  const logging = canLogInteractions(user);
  // Admins, super admins and senior instructors get the all-students view (every interaction, the
  // person filters, the By-person table).
  const adminView = !logging || user.role === "senior_instructor";
  const sample = usingSampleData();
  const { roster, students: myStudents } = await scopedStudents(user);
  // A Senior SDI's team (their SDIs' students and their own); null with no team yet, so they see everyone.
  const team = user.role === "senior_instructor" ? await teamScope(user) : undefined;
  const teamStudents = team ? roster.filter((s) => inScope(team, s)) : null;
  // Every interaction is visible to everyone (read-only); editing stays with the assigned POC, who took
  // it, senior instructors and admins (Inspect → Edit). The overdue reminder below stays about the
  // person's own (or a Senior SDI's team's) students.
  // View as an instructor, Senior SDI or coach: every number below is only that person's interactions.
  // An SDI (instructor) signed in as themselves sees only their own: the ones they took or their students got.
  const { rows: all, person: viewedPerson } = await viewAsScope(user, await listInteractions({}));
  const selfScoped = user.role === "instructor" && !user.viewedBy;
  const overdue = (user.role === "senior_instructor" ? (teamStudents ?? roster) : myStudents).filter(isOverdue);
  // Whether the Overdue banner starts open (its toggle is remembered in a cookie).
  const overduePref = parseOverduePref((await cookies()).get(OVERDUE_COOKIE)?.value);
  const today = todayIst();
  const weekAgo = addDays(today, -7);
  const thisWeek = all.filter((it) => it.date > weekAgo).length;

  // Activity for the chosen dates, optionally for one person who took the interactions ("by") and/or
  // one POC whose students got them ("poc": the student's instructor when the interaction was logged).
  const range = parseRange(params, today, 30);
  const takenBy = typeof params.by === "string" && params.by ? params.by : null;
  const poc = typeof params.poc === "string" && params.poc ? params.poc : null;
  const q = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const people = [...new Set(all.map((it) => it.takenBy))].sort();
  const pocs = [...new Set(all.map((it) => it.pocAtTime).filter(Boolean))].sort();
  // Same filter as the CSV export, so Export holds exactly the listed rows. Newest first.
  const filter = { from: range.from, to: range.to, q, takenBy, poc };
  const inRange = filterLog(all, filter).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const bySupport = inRange.filter(isSupport).length;
  // One list for any period (it replaces Recent interactions and the separate Today's interactions page), a page at a time.
  const pageCount = Math.max(1, Math.ceil(inRange.length / PAGE));
  const page = Math.min(Math.max(1, Number(params.page) || 1), pageCount);
  const recent = inRange.slice((page - 1) * PAGE, page * PAGE);
  const pageHref = (p: number) => `${withParams("/interactions", params, { page: p > 1 ? p : null })}#interactions-list`;
  const exportHref = withParams("/api/logs/interactions/export", {}, { from: range.from, to: range.to, q: q.trim() || null, by: takenBy, poc });
  const codeRooms = await roomsByInteraction(recent.map((it) => it.id));

  // Level conversions in the period, for the students in view: everyone's, or (View as) the viewed
  // instructor's current students / the viewed coach's students. The POC filter and the search apply too.
  const [conversions, structure, dayNotes] = await Promise.all([getConversions(), getStructure(), calendarNotes(range.from, range.to)]);
  const viewedIds = viewedPerson
    ? new Set((user.role === "success_coach" ? myStudents : roster.filter((s) => s.instructor === viewedPerson)).map((s) => s.niatId.toUpperCase()))
    : null;
  const byId = new Map(roster.map((s) => [s.niatId.toUpperCase(), s]));
  // A student's name opens their profile when the viewer may see that student (and they are still on the roster).
  const canOpenStudent = (niatId: string) => {
    const s = byId.get(niatId.toUpperCase());
    return !!s && canViewStudent(user, s);
  };
  const matchConversion = searchMatcher(q);
  const toItem = (c: (typeof conversions)[number]): ConversionItem | null => {
    const s = byId.get(c.niatId.toUpperCase());
    if (!s || (viewedIds && !viewedIds.has(c.niatId.toUpperCase())) || (poc && s.instructor !== poc) || !matchConversion(s.name, s.niatId, s.instructor)) return null;
    return { niatId: s.niatId, name: s.name, college: s.college, instructor: s.instructor, from: c.from, date: c.date };
  };
  const conversionsInRange = conversions.filter((c) => c.date >= range.from && c.date <= range.to);
  const counted = conversionsInRange.filter((c) => c.counted).map(toItem).filter((c) => c !== null);
  const notCounted = conversionsInRange
    .filter((c) => !c.counted)
    .map(toItem)
    .filter((c) => c !== null)
    .sort((x, y) => x.from - y.from || x.name.localeCompare(y.name));
  const conversionColleges = [...new Set(roster.map((s) => s.college))].sort();
  const perDay = new Map<string, number>();
  for (const it of inRange) perDay.set(it.date, (perDay.get(it.date) ?? 0) + 1);
  // Hovering a day also says what the attendance calendar has for it (a holiday, an exam, …).
  const daily = eachDay(range).map((day) => ({ day, label: shortDay(day), value: perDay.get(day) ?? 0, notes: dayNotes[day] }));
  const busiest = daily.reduce((best, d) => (d.value > (best?.value ?? 0) ? d : best), null as (typeof daily)[number] | null);
  const reached = new Set(inRange.map((it) => it.niatId)).size;
  const n = (v: number) => v.toLocaleString("en-IN");
  const plural = (v: number, one: string) => `${n(v)} ${one}${v === 1 ? "" : "s"}`;
  // Each card: what it counts, the number, and a line that says how to read it.
  const activity: { label: string; value: string; note: string }[] = [
    { label: "Total interactions", value: n(inRange.length), note: "Logged in the selected dates" },
    {
      label: "Day with the most interactions",
      value: busiest && busiest.value ? busiest.label : "—",
      note: busiest && busiest.value ? `${plural(busiest.value, "interaction")} that day` : "No interactions in these dates",
    },
    { label: "Unique students given an interaction", value: n(reached), note: "Each student counted once" },
    {
      label: "Interactions taken by a support instructor",
      // "0", not "0 · 0%": the share only means something when there is at least one.
      value: bySupport ? `${n(bySupport)} · ${Math.round((bySupport / inRange.length) * 100)}%` : "0",
      note: "Taken by someone other than the student's own POC",
    },
  ];
  // Everyone sees every interaction, so everyone gets the POC / Taken by filters and the By person table.
  const showPeople = true;
  // Anything narrowing the page beyond its default dates (the last 30 days); "Clear filters" undoes it all.
  const defaultRange = parseRange({}, today, 30);
  const filtered = !!q.trim() || !!takenBy || !!poc || range.from !== defaultRange.from || range.to !== defaultRange.to;
  // The Students list's "No interaction in 14+ days" quick filter holds these same students for Owner,
  // admin and coach (it is scoped like this count); a Senior SDI's count is their team, which that list isn't.
  const overdueHref = overdue.length && user.role !== "senior_instructor" ? "/students?flag=interaction" : null;
  // Applied filters as removable chips: the POC, who took it, and dates other than the default 30 days.
  const customDates = range.from !== defaultRange.from || range.to !== defaultRange.to;
  const applied = [
    ...(customDates ? [{ key: "dates", text: `Dates: ${rangeLabel(range)}`, href: withParams("/interactions", params, { from: null, to: null, page: null }) }] : []),
    ...(poc ? [{ key: "poc", text: `POC: ${poc}`, href: withParams("/interactions", params, { poc: null, page: null }) }] : []),
    ...(takenBy ? [{ key: "by", text: `Interaction taken by: ${takenBy}`, href: withParams("/interactions", params, { by: null, page: null }) }] : []),
  ];

  const overdueLabel = `${overdue.length} ${adminView ? "students" : "of my students"} overdue (${RISK_THRESHOLDS.interactionGapDays}d+)`;
  // Instructors with overdue students: the pill is a button that shows/hides the list below it.
  const overdueReminder = !adminView && overdue.length > 0;

  return (
    <OverdueReminder
      count={overdue.length}
      initialOpen={overdueStartsOpen(overduePref, overdue.length)}
      seen={overduePref.open ? null : overduePref.seen}
    >
      <PageHeader
        title="Interaction Analysis"
        actions={
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            {overdueReminder ? (
              <OverduePill>{overdueLabel}</OverduePill>
            ) : overdueHref ? (
              <Link href={overdueHref} className="rounded-full underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" title="See these students">
                <StatusPill tone="warning">{overdueLabel} →</StatusPill>
              </Link>
            ) : (
              <StatusPill tone={overdue.length ? "warning" : "accent"}>{overdueLabel}</StatusPill>
            )}
            <StatusPill tone="accent">{thisWeek} logged this week</StatusPill>
            {sample ? <StatusPill>Sample data</StatusPill> : null}
            {logging ? (
              <Link href="/log-interaction" className="ml-1 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90">
                Log interaction
              </Link>
            ) : null}
          </div>
        }
      />

      {overdueReminder ? (
        <OverdueBanner students={overdue.map((s) => ({ niatId: s.niatId, name: s.name, days: s.lastInteractionDays }))} />
      ) : null}

      <p className="-mt-2 flex items-start gap-2 text-[13px] text-muted-foreground">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          {selfScoped ? (
            <>
              <strong className="font-semibold text-foreground">Your interactions:</strong> only the interactions you took, or your
              students got, are shown and counted here (and in Export).{" "}
            </>
          ) : viewedPerson ? (
            <>
              <strong className="font-semibold text-foreground">Viewing as {viewedPerson}:</strong>{" "}
              {user.role === "success_coach"
                ? `only the interactions ${viewedPerson}'s students got are counted here.`
                : `only interactions ${viewedPerson} took, or ${viewedPerson}'s students got, are counted here.`}{" "}
            </>
          ) : null}
          {selfScoped ? "" : "SDIs see only their own interactions here; everyone else can read and export every interaction. "}An interaction can be edited by the student&apos;s assigned POC, the
          instructor the interaction was taken by, senior instructors, admins and super admins.
        </span>
      </p>

      <SectionCard
        title="Overview"
        description={`${rangeLabel(range)}${poc ? ` · ${poc}'s students` : ""}${takenBy ? ` · interactions taken by ${takenBy}` : ""}${q.trim() ? ` · matching “${q.trim()}”` : ""}`}
      >
        <div className="flex flex-col gap-4">
          {/* Search and the dates (they set the period of everything below) stay in view; POC and Taken by
              sit behind "Filters" and apply as they're picked, like the other list pages. */}
          <SyncedLiveForm
            className="flex flex-col gap-3"
            aria-label="Filter interactions"
            values={{ q: q.trim(), from: range.from, to: range.to, ...(showPeople ? { poc: poc ?? "", by: takenBy ?? "" } : {}) }}
          >
            <FilterPanel
              count={(poc ? 1 : 0) + (takenBy ? 1 : 0)}
              alignEnd
              bar={
                <>
                  <input
                    type="search"
                    name="q"
                    defaultValue={q}
                    aria-label="Search student, NIAT ID, topic or instructor"
                    placeholder="Search student, topic or instructor"
                    className="h-10 w-full max-w-80 rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  />
                  {/* One period dropdown (Today, Yesterday, Last 7 / 30 / 90 days, This month) or Custom dates. */}
                  <PeriodSelect from={range.from} to={range.to} today={today} />
                </>
              }
              after={
                filtered ? (
                  <Link href="/interactions" scroll={false} className="flex h-10 items-center text-[13px] font-semibold text-primary hover:text-accent-strong">
                    Clear all
                  </Link>
                ) : null
              }
            >
              {showPeople ? (
                <div className="grid gap-3 rounded-xl border border-border bg-surface-subtle p-4 sm:grid-cols-2">
                  <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-muted-foreground">
                    POC (students of)
                    <Dropdown
                      name="poc"
                      defaultValue={poc ?? ""}
                      options={[{ value: "", label: "Every POC" }, ...asOptions(pocs)]}
                      searchPlaceholder="Search POCs…"
                      className={cn("w-full", poc && PICKED)}
                    />
                  </label>
                  <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Interaction taken by
                    <Dropdown
                      name="by"
                      defaultValue={takenBy ?? ""}
                      options={[{ value: "", label: "Every instructor" }, ...asOptions(people)]}
                      searchPlaceholder="Search instructors…"
                      className={cn("w-full", takenBy && PICKED)}
                    />
                  </label>
                </div>
              ) : null}
            </FilterPanel>
          </SyncedLiveForm>
          {applied.length ? (
            <ul aria-label="Applied filters" className="-mt-1 flex flex-wrap gap-1.5">
              {applied.map((a) => (
                <li key={a.key}>
                  <Link
                    href={a.href}
                    scroll={false}
                    aria-label={`Remove filter ${a.text}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 pr-2 pl-3 text-[13px] font-medium hover:border-primary"
                  >
                    {a.text}
                    <X aria-hidden="true" className="size-3.5" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
            {activity.map(({ label, value, note }) => (
              <div key={label} className="flex flex-col rounded-xl border border-border px-3.5 py-2.5">
                <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
                <dd className="font-heading text-xl font-semibold tabular">{value}</dd>
                <dd className="text-xs text-muted-foreground">{note}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-1.5">
            <h3 className="text-[13px] font-semibold text-sidebar-foreground">Interactions per Day</h3>
            {inRange.length ? (
              <>
                <DailyBars data={daily} valueLabel="Interactions" />
                <p className="sr-only">{daily.map((d) => `${d.label}: ${d.value}`).join(", ")}</p>
              </>
            ) : (
              // An empty grid reads like a broken chart: say plainly that nothing matches.
              <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-[13px] text-muted-foreground">
                No interactions {filtered ? "match these filters" : "in these dates"}.
              </p>
            )}
          </div>
        </div>
      </SectionCard>

      {/* Day by day, the interactions list and By Instructor are bars that open like a dropdown (the arrow on the right). */}
      <CollapsibleCard
        title="Day by day"
        description={`${rangeLabel(range)} · ${daily.filter((d) => d.value > 0).length} of ${daily.length} ${daily.length === 1 ? "day" : "days"} had interactions · open a day to see them`}
      >
        <InteractionsByDay
          heading={false}
          days={[...eachDay(range)].reverse()}
          rows={inRange}
          dayHref={(day) => `${withParams("/interactions", {}, { from: day, to: day, q: q.trim() || null, by: takenBy, poc })}#interactions-list`}
          canOpenStudent={canOpenStudent}
        />
      </CollapsibleCard>

      {/* Conversions sit with the interaction analytics: same period, same students in view. */}
      <CollapsibleCard
        title="Level Conversions"
        description={`Students who moved up a level · ${rangeLabel(range)}${poc ? ` · ${poc}'s students` : ""}${viewedPerson ? ` · ${selfScoped ? "your" : `${viewedPerson}'s`} students` : ""}${q.trim() ? ` · matching “${q.trim()}”` : ""} · ${n(counted.length)} ${counted.length === 1 ? "conversion" : "conversions"} · open a row to see who`}
      >
        <LevelConversions
          counted={counted}
          notCounted={notCounted}
          colleges={conversionColleges}
          levels={Math.max(structure.levels.length, 1)}
          days={range.from === range.to ? null : [...eachDay(range)].reverse()}
        />
      </CollapsibleCard>

      {showPeople ? (
        <CollapsibleCard
          title="Interactions taken by instructor"
          description="Interactions taken by each instructor, and interactions their own students got"
          bodyClassName="px-0 pt-4 pb-2"
        >
          <PocSummary rows={all.map((it) => ({ date: it.date, takenBy: it.takenBy, poc: it.pocAtTime }))} from={range.from} to={range.to} today={today} params={params} current={[takenBy, poc].filter((p): p is string => !!p)} only={user.role === "success_coach" ? null : viewedPerson} />
        </CollapsibleCard>
      ) : null}

      <RecentLogs
        id="interactions-list"
        period={rangeLabel(range)}
        rows={recent}
        total={inRange.length}
        pages={{ page, count: pageCount, size: PAGE, href: pageHref }}
        exportHref={exportHref}
        codeRooms={codeRooms}
        canOpenStudent={canOpenStudent}
        filtered={filtered}
        actions={Object.fromEntries(recent.map((it) => [it.id, <InteractionInspect key={it.id} niatId={it.niatId} interactionId={it.id} studentName={it.studentName} />]))}
      />
    </OverdueReminder>
  );
}

export default function InteractionsPage({ searchParams }: PageProps<"/interactions">) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading interactions">
          <Skeleton className="h-16 w-96" />
          <div className="flex flex-wrap gap-5">
            <Skeleton className="h-[640px] flex-[1_1_440px] rounded-xl" />
            <Skeleton className="h-[480px] flex-[1.5_1_560px] rounded-xl" />
          </div>
        </div>
      }
    >
      <InteractionsContent searchParams={searchParams} />
    </Suspense>
  );
}
