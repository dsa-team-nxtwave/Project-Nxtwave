/*

Author : soumya ranjan sahoo
Date : 11 Dec 2026
@ Nxtwave

*/

import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PeriodSelect } from "@/common/components/date-range";
import { EmptyState } from "@/common/components/empty-state";
import { IntentLink } from "@/common/components/intent-link";
import { LiveForm } from "@/common/components/live-form";
import { PageHeader } from "@/common/components/page-header";
import { SectionCard } from "@/common/components/section-card";
import { authMode } from "@/common/auth/config";
import { activeStaffNames, findActiveStaffById } from "@/common/auth/core/sessions";
import { requireAccess } from "@/common/auth/guard";
import { canViewAs, hasPanel, type SessionUser } from "@/common/auth/roles";
import { canViewStudent } from "@/common/auth/student-access";
import { getDb } from "@/common/db/pool";
import { getRoster } from "@/common/data/roster";
import { todayIst } from "@/common/lib/dates";
import { parseRange, rangeLabel } from "@/common/lib/range";
import { withParams, type SearchParamsRecord } from "@/common/lib/url";
import { Skeleton } from "@/common/ui/skeleton";
import { ViewAsButton } from "@/modules/shell/view-as";
import { InteractionInspect } from "@/modules/students/components/interaction-inspect";
import { RecentLogs } from "@nxtone/interactions-ui/components/recent-logs";
import { listInteractions } from "@nxtone/interactions-ui/data";
import { isSupport, samePerson } from "@nxtone/interactions-ui/lib/types";
import { roomsByInteraction } from "@nxtone/interactions-ui/room/data";
import { viewAsScope } from "@nxtone/interactions-ui/view-as-scope";

export const metadata = { title: "Instructor" };

/** Interactions per page. */
const PAGE = 25;

/**
 * The staff id to "View as" for this name: for admins, super admins and Senior SDIs, among the active
 * accounts with this name that they may view as. Someone can have two (e.g. a Super Admin and an Instructor one): the
 * instructor account is used. None when it's still unclear which. The API checks it again (app/api/view-as).
 */
async function viewAsId(user: SessionUser, name: string): Promise<string | null> {
  if (authMode() !== "database" || user.viewedBy || !hasPanel(user.role)) return null;
  const matches = (await activeStaffNames(getDb())).filter((s) => samePerson(s.name, name));
  const accounts = await Promise.all(matches.map((s) => findActiveStaffById(getDb(), s.id)));
  const allowed = accounts.filter((a) => a !== null && a.id !== user.id && canViewAs(user.role, a.role)) as SessionUser[];
  const instructors = allowed.filter((a) => a.role === "instructor");
  const pick = instructors.length ? instructors : allowed;
  return pick.length === 1 ? pick[0].id : null;
}

/**
 * An instructor's profile (?name=…), opened from their name on Interaction Analysis: their current students and the
 * interactions they took in the chosen dates. Nobody sees more here than elsewhere: the interactions are the ones
 * the viewer sees on Interaction Analysis, the students the ones whose page they may open.
 */
async function InstructorContent({ searchParams }: { searchParams: Promise<SearchParamsRecord> }) {
  await connection();
  const user = await requireAccess("/interactions");
  const params = await searchParams;
  const name = typeof params.name === "string" ? params.name.trim().slice(0, 200) : "";
  const [roster, everything] = await Promise.all([getRoster(), listInteractions({})]);
  const assigned = roster.filter((s) => samePerson(s.instructor, name));
  if (!name || (!assigned.length && !everything.some((it) => samePerson(it.takenBy, name) || samePerson(it.pocAtTime, name)))) notFound();

  const viewAs = await viewAsId(user, name);
  const visible = (await viewAsScope(user, everything)).rows;
  const students = assigned.filter((s) => canViewStudent(user, s)).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  // Some of this instructor's records aren't the viewer's to see (an SDI looking at another SDI).
  const limited = visible.length < everything.length && !samePerson(user.name, name);

  const today = todayIst();
  const range = parseRange(params, today, 30);
  const taken = visible
    .filter((it) => samePerson(it.takenBy, name) && it.date >= range.from && it.date <= range.to)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const pageCount = Math.max(1, Math.ceil(taken.length / PAGE));
  const page = Math.min(Math.max(1, Number(params.page) || 1), pageCount);
  const rows = taken.slice((page - 1) * PAGE, page * PAGE);
  const codeRooms = await roomsByInteraction(rows.map((it) => it.id));

  const open = new Set(roster.filter((s) => canViewStudent(user, s)).map((s) => s.niatId.toUpperCase()));
  const colleges = [...new Set(assigned.map((s) => s.college))].sort();
  const cleared = taken.filter((it) => it.status === "Cleared").length;
  const support = taken.filter(isSupport).length;
  const pct = (v: number) => `${Math.round((v / taken.length) * 100)}% of them`;
  const n = (v: number) => v.toLocaleString("en-IN");
  const tiles: { label: string; value: string; note: string }[] = [
    { label: "Students now", value: n(assigned.length), note: "Assigned to them as POC" },
    { label: "Interactions taken", value: n(taken.length), note: rangeLabel(range) },
    { label: "Unique students", value: n(new Set(taken.map((it) => it.niatId)).size), note: "Each student counted once" },
    { label: "Cleared", value: n(cleared), note: taken.length ? pct(cleared) : "No interactions in these dates" },
    { label: "As support", value: n(support), note: "Taken for another POC's students" },
    {
      label: "Average rating given",
      value: taken.length ? (taken.reduce((sum, it) => sum + it.rating, 0) / taken.length).toFixed(1) : "—",
      note: "Out of 5",
    },
  ];
  const th = "border-b border-border px-3 py-2 text-left font-semibold";
  const td = "border-b border-muted px-3 py-2";

  return (
    <>
      <Link href="/interactions" className="flex min-h-8 items-center self-start text-[13px] font-semibold text-primary hover:text-accent-strong">
        ← Interaction Analysis
      </Link>
      <PageHeader
        title={name}
        description={["Instructor", ...colleges, `${n(assigned.length)} ${assigned.length === 1 ? "student" : "students"}`].join(" · ")}
        actions={
          <div className="flex flex-wrap items-end gap-2">
            {viewAs ? <ViewAsButton staffId={viewAs} name={name} label="View as instructor" variant="outline" className="h-10 px-3.5" /> : null}
            <LiveForm aria-label="Period">
              <input type="hidden" name="name" value={name} />
              <PeriodSelect from={range.from} to={range.to} today={today} />
            </LiveForm>
          </div>
        }
      />
      {limited ? <p className="-mt-2 text-[13px] text-muted-foreground">Only the interactions and students you have access to are shown here.</p> : null}

      <dl className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        {tiles.map(({ label, value, note }) => (
          <div key={label} className="flex flex-col rounded-xl border border-border bg-card px-3.5 py-2.5">
            <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
            <dd className="font-heading text-xl font-semibold tabular">{value}</dd>
            <dd className="text-xs text-muted-foreground">{note}</dd>
          </div>
        ))}
      </dl>

      <SectionCard title="Students" description="Currently assigned" bodyClassName="px-0 pb-2">
        {students.length ? (
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full min-w-[720px] border-collapse text-[13px]">
              <caption className="sr-only">{name}&apos;s current students</caption>
              <thead className="sticky top-0 z-10 text-xs text-muted-foreground [&_th]:bg-surface-subtle">
                <tr>
                  <th scope="col" className={`${th} pl-5`}>Student</th>
                  <th scope="col" className={th}>College · section</th>
                  <th scope="col" className={th}>Level · topic</th>
                  <th scope="col" className={th}>Last interaction</th>
                  <th scope="col" className={`${th} pr-5 text-right`}>DSA attendance · 30 days</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.niatId}>
                    <th scope="row" className={`${td} pl-5 text-left font-normal`}>
                      <IntentLink href={`/students/${s.niatId}`} className="font-semibold hover:text-primary hover:underline">
                        {s.name}
                      </IntentLink>
                      <span className="ml-1.5 text-xs text-muted-foreground tabular">{s.niatId}</span>
                    </th>
                    <td className={td}>
                      {s.college} · {s.section}
                    </td>
                    <td className={td}>
                      L{s.level} · {[s.topic, s.subtopic].filter(Boolean).join(" › ")}
                    </td>
                    <td className={td}>
                      {s.lastInteractionDays === null ? "Never" : s.lastInteractionDays === 0 ? "Today" : s.lastInteractionDays === 1 ? "Yesterday" : `${s.lastInteractionDays} days ago`}
                    </td>
                    <td className={`${td} pr-5 text-right tabular`}>{s.attendance30d === null ? "—" : `${s.attendance30d}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 pb-3">
            <EmptyState title={assigned.length ? "You can't open this instructor's students" : "No students assigned now"} />
          </div>
        )}
      </SectionCard>

      <RecentLogs
        id="interactions-list"
        period={rangeLabel(range)}
        rows={rows}
        total={taken.length}
        pages={{ page, count: pageCount, size: PAGE, href: (p) => `${withParams("/interactions/instructor", params, { page: p > 1 ? p : null })}#interactions-list` }}
        exportHref={withParams("/api/logs/interactions/export", {}, { from: range.from, to: range.to, by: name })}
        codeRooms={codeRooms}
        canOpenStudent={(id) => open.has(id.toUpperCase())}
        actions={Object.fromEntries(rows.map((it) => [it.id, <InteractionInspect key={it.id} niatId={it.niatId} interactionId={it.id} studentName={it.studentName} />]))}
      />
    </>
  );
}

export default function InstructorPage({ searchParams }: PageProps<"/interactions/instructor">) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading instructor">
          <Skeleton className="h-16 w-96" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      }
    >
      <InstructorContent searchParams={searchParams} />
    </Suspense>
  );
}
