/*

Author : Rajveer Sharma
Date : 21 Nov 2026
@ Nxtwave

*/

import { Check } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/common/components/empty-state";
import { StudentsFilters, StudentsFiltersFallback } from "@/modules/students/components/students-filters";
import { LevelChart } from "@/modules/students/components/level-chart";
import { StudentsTable } from "@/modules/students/components/students-table";
import { Skeleton } from "@/common/ui/skeleton";
import { requireAccess } from "@/common/auth/guard";
import { studentScope, type StudentScope } from "@/common/auth/student-access";
import { listStudents, PAGE_SIZE, parseStudentQuery, type FlagFilter } from "@/modules/students/data";
import { batchNames } from "@/modules/top-k/data";
import { getRoster } from "@/common/data/roster";
import { getStructure } from "@nxtone/interactions-ui/curriculum/structure";
import { withParams, type SearchParamsRecord } from "@/common/lib/url";
import { cn } from "@/common/lib/utils";

const CHIPS: { key: FlagFilter | "all"; label: string }[] = [
  { key: "all", label: "All students" },
  { key: "any", label: "Needs attention" },
  { key: "attendance", label: "DSA attendance < 75%" },
  { key: "interaction", label: "No interaction in 14+ days" },
  { key: "tests", label: "Below pass in tests" },
  { key: "contests", label: "Missed contests" },
  { key: "level", label: "Stuck on level" },
];

const PAGE_LINK = "flex min-h-9 items-center rounded-lg border border-input bg-card px-3 font-medium text-foreground hover:bg-muted";

/** Every filter off (the sort order stays), for the empty state's Clear filters. */
const CLEARED = { q: null, college: null, section: null, hall: null, instructor: null, level: null, standing: null, flag: null, page: null };

/** Page numbers to show: the first, the last and two either side of the current one, with null for a gap. */
function pageList(page: number, count: number): (number | null)[] {
  const out: (number | null)[] = [];
  for (let n = 1; n <= count; n++) {
    if (n === 1 || n === count || Math.abs(n - page) <= 2) out.push(n);
    else if (out.at(-1) !== null) out.push(null);
  }
  return out;
}

/**
 * The student list with its filters, quick filters and paging.
 * - /students:    everyone the viewer may see (instructors and coaches: their own students)
 * - /my-students: senior instructors' own students (they see everyone on /students)
 */
export async function StudentsResults({ searchParams, mine = false }: { searchParams: Promise<SearchParamsRecord>; mine?: boolean }) {
  const basePath = mine ? "/my-students" : "/students";
  const user = await requireAccess(basePath);
  const params = await searchParams;
  const scope: StudentScope | undefined = mine ? { instructor: user.name } : studentScope(user);
  const query = { ...parseStudentQuery(params), ...(scope ?? {}) };
  // My Students (an SDI's, or a Senior SDI's own) opens with their students by level (all of them, whatever the filters)
  // and shows each student's DSA batch.
  const ownList = mine || user.role === "instructor";
  const batches = ownList ? await batchNames() : null;
  const [result, roster, structure] = await Promise.all([
    listStudents(query, batches),
    ownList ? getRoster() : null,
    ownList ? getStructure() : null,
  ]);
  const own = roster?.filter((s) => s.instructor === user.name) ?? [];
  if (scope?.instructor) result.options.instructors = [scope.instructor];
  const picked = query.flag ?? [];
  // Clicking a chip adds or removes it; several can be on at once (a student must match all of them).
  // "Needs attention" and "All students" each stand alone.
  const hrefFor = (key: FlagFilter | "all") => {
    if (key === "all") return withParams(basePath, params, { flag: null });
    if (key === "any") return withParams(basePath, params, { flag: picked.includes("any") ? null : "any" });
    const rest = picked.filter((f) => f !== "any");
    const next = rest.includes(key) ? rest.filter((f) => f !== key) : [...rest, key];
    return withParams(basePath, params, { flag: next.join(",") || null });
  };
  const first = (result.page - 1) * PAGE_SIZE + 1;

  if (mine && result.flagCounts.all === 0) {
    return (
      <section className="rounded-xl border border-border bg-card p-5">
        <EmptyState
          title="No students are assigned to you yet"
          description="Students an admin assigns to you on Assignments appear here. Every student is under Students."
        />
      </section>
    );
  }

  return (
    <>
      {own.length ? <LevelChart students={own} topLevel={Math.max(0, (structure?.levels.length ?? 1) - 1)} /> : null}
      <Suspense fallback={<StudentsFiltersFallback />}>
        <StudentsFilters options={result.options} hide={scope?.instructor ? ["college", "section", "hall", "instructor"] : []} />
      </Suspense>

      <nav aria-label="Quick filters (pick one or more)" className="flex flex-wrap gap-2">
        {CHIPS.map((chip) => {
          const active = chip.key === "all" ? picked.length === 0 : picked.includes(chip.key);
          return (
            <Link
              key={chip.key}
              href={hrefFor(chip.key)}
              scroll={false}
              aria-pressed={chip.key === "all" ? undefined : active}
              aria-current={chip.key === "all" && active ? "true" : undefined}
              className={cn(
                "flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold",
                active ? "border-foreground bg-foreground text-background" : "border-input bg-card text-sidebar-foreground hover:bg-muted",
              )}
            >
              {active && chip.key !== "all" ? <Check aria-hidden="true" className="size-3.5" /> : null}
              {chip.label}
              <span className="font-medium opacity-80 tabular">{result.flagCounts[chip.key]}</span>
            </Link>
          );
        })}
      </nav>

      <section aria-label="Student list" className="overflow-hidden rounded-xl border border-border bg-card">
        {result.rows.length ? (
          <StudentsTable rows={result.rows} query={query} params={params} viewer={user} basePath={basePath} hideInstructor={mine} batches={batches} />
        ) : (
          <div className="p-5">
            <EmptyState
              title="No students match these filters"
              description="Clear a filter or search for a different name or NIAT ID."
              action={
                <Link href={withParams(basePath, params, CLEARED)} scroll={false} className={PAGE_LINK}>
                  Clear filters
                </Link>
              }
            />
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 text-[13px] text-muted-foreground">
          <span aria-live="polite">
            {result.rows.length && result.pageCount > 1 ? (
              <>
                Showing <span className="font-semibold text-foreground tabular">{first}–{first + result.rows.length - 1}</span> of{" "}
              </>
            ) : null}
            <span className="font-semibold text-foreground tabular">{result.total}</span> student{result.total === 1 ? "" : "s"}
          </span>
          {result.pageCount > 1 ? (
            <nav aria-label="Pages" className="flex flex-wrap items-center gap-1.5">
              {result.page > 1 ? (
                <Link href={withParams(basePath, params, { page: result.page - 1 })} className={PAGE_LINK}>
                  Previous
                </Link>
              ) : null}
              {pageList(result.page, result.pageCount).map((n, i) =>
                n === null ? (
                  <span key={`gap-${i}`} aria-hidden="true" className="px-1">
                    …
                  </span>
                ) : (
                  <Link
                    key={n}
                    href={withParams(basePath, params, { page: n })}
                    aria-label={`Page ${n}`}
                    aria-current={n === result.page ? "page" : undefined}
                    className={cn(PAGE_LINK, "min-w-9 justify-center px-2 tabular", n === result.page && "border-foreground bg-foreground text-background hover:bg-foreground")}
                  >
                    {n}
                  </Link>
                ),
              )}
              {result.page < result.pageCount ? (
                <Link href={withParams(basePath, params, { page: result.page + 1 })} className={PAGE_LINK}>
                  Next
                </Link>
              ) : null}
            </nav>
          ) : null}
        </div>
      </section>
    </>
  );
}

export function StudentsResultsSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading students">
      <Skeleton className="h-[78px] rounded-xl" />
      <Skeleton className="h-10 w-2/3 rounded-full" />
      <Skeleton className="h-[480px] rounded-xl" />
    </div>
  );
}
