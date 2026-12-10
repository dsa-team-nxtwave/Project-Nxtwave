/*

Author : Rajveer Sharma
Date : 16 Nov 2026
@ Nxtwave

*/

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import Link from "next/link";
import { IntentLink } from "@/common/components/intent-link";
import { firstSortDir, type SortKey, type StudentQuery } from "@/modules/students/data";
import type { RosterStudent } from "@/common/sample-data/roster";
import { FLAG_LABEL, flagsWithDetail, type FlagWithDetail } from "@/common/domain/risk";
import { withParams, type SearchParamsRecord } from "@/common/lib/url";
import { cn } from "@/common/lib/utils";
import type { SessionUser } from "@/common/auth/roles";
import { logHrefFor } from "@nxtone/interactions-ui/lib/permissions";
import { StudentRowActions } from "./row-actions";

function SortHeader({
  label,
  sortKey,
  query,
  params,
  basePath,
}: {
  label: string;
  sortKey: SortKey;
  basePath: string;
  query: StudentQuery;
  params: SearchParamsRecord;
}) {
  const active = (query.sort ?? "name") === sortKey;
  const dir = query.dir ?? firstSortDir(sortKey);
  const nextDir = active ? (dir === "asc" ? "desc" : "asc") : firstSortDir(sortKey);
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className="border-b border-border px-3 py-2.5 font-semibold first:pl-5"
    >
      <Link
        href={withParams(basePath, params, { sort: sortKey, dir: nextDir })}
        scroll={false}
        className="-mx-1 inline-flex min-h-8 items-center gap-1 rounded-md px-1 hover:text-foreground"
      >
        {label}
        <Icon aria-hidden="true" className={cn("size-3.5", !active && "opacity-50")} />
      </Link>
    </th>
  );
}

const SHOWN_FLAGS = 2;
const FLAG_PILL = "rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-destructive";

/** A student's warning signs as small pills: the first two, then "+N more", which shows the rest when clicked (and names them on hover). */
function FlagPills({ flags }: { flags: FlagWithDetail[] }) {
  const shown = flags.length > SHOWN_FLAGS + 1 ? flags.slice(0, SHOWN_FLAGS) : flags;
  const rest = flags.slice(shown.length);
  return (
    <ul className="flex max-w-64 flex-wrap items-center gap-1">
      {shown.map((f) => (
        <li key={f.key} title={f.detail} className={FLAG_PILL}>
          {FLAG_LABEL[f.key]}
        </li>
      ))}
      {rest.length ? (
        <li>
          {/* Click "+N more" to see the rest here; click again to hide them. */}
          <details className="group">
            <summary
              title={rest.map((f) => `${FLAG_LABEL[f.key]}: ${f.detail}`).join("\n")}
              className={cn(FLAG_PILL, "cursor-pointer list-none bg-muted text-sidebar-foreground hover:bg-muted/70 [&::-webkit-details-marker]:hidden")}
            >
              <span className="group-open:hidden">+{rest.length} more</span>
              <span className="hidden group-open:inline">Show less</span>
            </summary>
            <ul className="mt-1 flex flex-wrap gap-1">
              {rest.map((f) => (
                <li key={f.key} title={f.detail} className={FLAG_PILL}>
                  {FLAG_LABEL[f.key]}
                </li>
              ))}
            </ul>
          </details>
        </li>
      ) : null}
    </ul>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th scope="col" className="border-b border-border px-3 py-2.5 font-semibold last:pr-5">
      {children}
    </th>
  );
}

export function StudentsTable({
  rows,
  query,
  params,
  viewer,
  basePath = "/students",
  hideInstructor = false,
  batches = null,
}: {
  rows: RosterStudent[];
  query: StudentQuery;
  params: SearchParamsRecord;
  /** Instructors only see their own students, so the Instructor column is left out for them. */
  viewer: SessionUser;
  /** The list's page, for the sort links. */
  basePath?: string;
  /** Leave out the Instructor column (a senior instructor's own students). */
  hideInstructor?: boolean;
  /** Each student's DSA batch (Titan, Platinum, Diamond) by NIAT ID, for the Batch column; null leaves the column out. */
  batches?: Map<string, string> | null;
}) {
  const showInstructor = viewer.role !== "instructor" && !hideInstructor;
  // "My students" (instructors', coaches' and a Senior SDI's own list) leaves out LeetCode.
  const showLeetCode = !(viewer.role === "instructor" || viewer.role === "success_coach" || basePath === "/my-students");
  return (
    // @container: the row buttons show their text only when this area is at least 78rem wide
    // (row-actions.tsx); below that they're icon-only, so the table needs less width.
    <div className="@container overflow-x-auto">
      <table className="w-full min-w-[1040px] border-collapse text-[13px] @[78rem]:min-w-[1240px]">
        <caption className="sr-only">Students</caption>
        <thead>
          <tr className="bg-surface-subtle text-left text-xs text-muted-foreground">
            <SortHeader label="Student" sortKey="name" query={query} params={params} basePath={basePath} />
            <Th>College · Section</Th>
            <Th>Hall</Th>
            {batches ? <SortHeader label="Batch" sortKey="batch" query={query} params={params} basePath={basePath} /> : null}
            {showInstructor ? <Th>Instructor</Th> : null}
            <SortHeader label={"DSA attendance · 30 days"} sortKey="attendance" query={query} params={params} basePath={basePath} />
            <SortHeader label="Level · Topic" sortKey="level" query={query} params={params} basePath={basePath} />
            {showLeetCode ? <SortHeader label="LeetCode" sortKey="rating" query={query} params={params} basePath={basePath} /> : null}
            <SortHeader label="Last interaction" sortKey="interaction" query={query} params={params} basePath={basePath} />
            <Th>Flags</Th>
            <th scope="col" className="border-b border-border py-2.5 pr-5 pl-3 text-right font-semibold">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const low = s.attendance30d !== null && s.attendance30d < 75;
            return (
              <tr key={s.niatId} className="hover:bg-surface-subtle">
                <td className="border-b border-muted py-2.5 pr-3 pl-5">
                  <IntentLink href={`/students/${s.niatId}`} className="font-semibold text-foreground hover:text-primary">
                    {s.name}
                  </IntentLink>
                  <div className="text-xs text-muted-foreground tabular">{s.niatId}</div>
                </td>
                <td className="border-b border-muted px-3 py-2.5 whitespace-nowrap text-sidebar-foreground">
                  {s.college} · {s.section}
                </td>
                <td className="border-b border-muted px-3 py-2.5 whitespace-nowrap text-sidebar-foreground">{s.hall}</td>
                {batches ? <td className="border-b border-muted px-3 py-2.5 whitespace-nowrap text-sidebar-foreground">{batches.get(s.niatId) ?? "—"}</td> : null}
                {/* Narrow: a long name wraps to two lines, so the row's History and Log buttons fit without sliding. */}
                {showInstructor ? <td className="w-28 max-w-28 border-b border-muted px-3 py-2.5 break-words text-sidebar-foreground">{s.instructor}</td> : null}
                <td className="border-b border-muted px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-14 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <span className={cn("block h-full", low ? "bg-warning-strong" : "bg-primary")} style={{ width: `${s.attendance30d ?? 0}%` }} />
                    </span>
                    <span className={cn("font-semibold tabular", low && "text-warning")}>{s.attendance30d === null ? "—" : `${s.attendance30d}%`}</span>
                  </div>
                </td>
                <td className="border-b border-muted px-3 py-2.5">
                  <div className="font-semibold whitespace-nowrap">Level {s.level}</div>
                  <div className="max-w-56 text-xs text-muted-foreground">{[s.topic, s.subtopic].filter(Boolean).join(" › ") || "—"}</div>
                </td>
                {showLeetCode ? (
                  <td className="border-b border-muted px-3 py-2.5 text-sidebar-foreground tabular">
                    {s.lcRating ? s.lcRating.toLocaleString("en-IN") : <span className="text-muted-foreground">No handle</span>}
                  </td>
                ) : null}
                <td className="border-b border-muted px-3 py-2.5 text-sidebar-foreground">
                  {s.lastInteractionDays === null ? "Never" : s.lastInteractionDays === 0 ? "Today" : s.lastInteractionDays === 1 ? "Yesterday" : `${s.lastInteractionDays} days ago`}
                </td>
                {/* Up to two flags as red pills, then "+N more"; hovering one shows this student's own numbers behind it. */}
                <td className="border-b border-muted px-3 py-2.5">
                  {s.flags.length ? <FlagPills flags={flagsWithDetail(s.flags, s.risk)} /> : <span className="text-xs text-muted-foreground">No flag</span>}
                </td>
                <td className="border-b border-muted py-2 pr-5 pl-3">
                  <StudentRowActions niatId={s.niatId} name={s.name} logHref={logHrefFor(viewer, s)} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
