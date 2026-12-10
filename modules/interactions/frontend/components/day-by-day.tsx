/*

Author : Rajveer Sharma
Date : 08 Dec 2026
@ Nxtwave

*/

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { cn } from "@/common/lib/utils";
import { dayLabel } from "@/common/lib/range";
import { InstructorLink } from "@nxtone/interactions-ui/components/instructor-link";
import { isSupport, STATUS_LABEL, type Interaction } from "@nxtone/interactions-ui/lib/types";

const n = (v: number) => v.toLocaleString("en-IN");
const num = (v: number, tone?: "good" | "warn" | "info", strong = false) => (
  <span
    className={cn(
      "tabular",
      v === 0 ? "text-muted-foreground/50" : tone === "good" ? "text-accent-strong" : tone === "warn" ? "text-warning" : tone === "info" ? "text-chart-4" : "",
      strong && v !== 0 && "font-semibold",
    )}
  >
    {n(v)}
  </span>
);
const STATUS_TONE: Record<Interaction["status"], string> = { Cleared: "text-accent-strong", "Need to Revisit": "text-warning", "In Progress": "text-chart-4" };

/**
 * Interactions day by day, latest day first, for the page's dates and filters: how many were taken,
 * how many students got one, their outcomes, and how many a support instructor took. A day with any
 * opens to that day's interactions; "Open in the full list" shows them with Inspect.
 */
export function InteractionsByDay({
  days,
  rows,
  dayHref,
  canOpenStudent = () => false,
  heading = true,
}: {
  /** Every day in the chosen dates, latest first. */
  days: string[];
  /** The interactions in those dates, already filtered like the rest of the page. */
  rows: Interaction[];
  /** The full list for one day, with the page's filters. */
  dayHref: (day: string) => string;
  /** Whether the viewer may open this student's profile (their name then links to it). */
  canOpenStudent?: (niatId: string) => boolean;
  /** Its own "Day by day" heading (off when a collapsible bar above already says it). */
  heading?: boolean;
}) {
  const byDay = new Map<string, Interaction[]>();
  for (const it of rows) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);
  const grid = "grid grid-cols-[minmax(7rem,1.3fr)_repeat(6,minmax(3.75rem,1fr))] items-center gap-2";
  const withAny = days.filter((d) => byDay.has(d)).length;
  return (
    <div className="flex flex-col gap-1.5">
      {heading ? (
        <h3 className="text-[13px] font-semibold text-sidebar-foreground">
          Day by day{" "}
          <span className="font-normal text-muted-foreground">
            · {withAny} of {days.length} {days.length === 1 ? "day" : "days"} had interactions · open a day to see them
          </span>
        </h3>
      ) : null}
      <div className="max-h-[520px] overflow-auto rounded-lg border border-border">
        <div className="min-w-[640px] text-[13px]">
          <div className={cn(grid, "sticky top-0 z-10 border-b border-border bg-surface-subtle px-3 py-2 text-xs font-semibold text-muted-foreground")}>
            <span>Day</span>
            <span className="text-right">Interactions</span>
            <span className="text-right">Students</span>
            <span className="text-right">Cleared</span>
            <span className="text-right">Needs revisit</span>
            <span className="text-right">In progress</span>
            <span className="text-right" title="Taken by someone other than the student's own POC">
              By support
            </span>
          </div>
          {days.map((day) => {
            const list = (byDay.get(day) ?? []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            const count = (s: Interaction["status"]) => list.filter((it) => it.status === s).length;
            const cells = (
              <>
                <span className="flex items-center gap-1.5 font-medium">
                  {dayLabel(day)}
                  {list.length ? <ChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground transition-transform group-open:rotate-180" /> : null}
                </span>
                <span className="text-right">{num(list.length, undefined, true)}</span>
                <span className="text-right">{num(new Set(list.map((it) => it.niatId)).size)}</span>
                <span className="text-right">{num(count("Cleared"), "good")}</span>
                <span className="text-right">{num(count("Need to Revisit"), "warn")}</span>
                <span className="text-right">{num(count("In Progress"), "info")}</span>
                <span className="text-right">{num(list.filter(isSupport).length, "warn")}</span>
              </>
            );
            if (!list.length) {
              return (
                <div key={day} className={cn(grid, "border-b border-muted px-3 py-1.5 opacity-70")}>
                  {cells}
                </div>
              );
            }
            return (
              <details key={day} className="group border-b border-muted">
                <summary className={cn(grid, "cursor-pointer list-none px-3 py-1.5 hover:bg-surface-subtle [&::-webkit-details-marker]:hidden")}>{cells}</summary>
                <div className="flex flex-col gap-2 px-3 pb-3">
                  <table className="w-full text-xs">
                    <caption className="sr-only">Interactions on {dayLabel(day)}</caption>
                    <thead className="text-muted-foreground">
                      <tr>
                        <th scope="col" className="py-1.5 pr-3 text-left font-medium">Student</th>
                        <th scope="col" className="px-3 py-1.5 text-left font-medium">Level · topic</th>
                        <th scope="col" className="px-3 py-1.5 text-left font-medium">Interaction taken by</th>
                        <th scope="col" className="px-3 py-1.5 text-left font-medium">Student&apos;s POC</th>
                        <th scope="col" className="px-3 py-1.5 text-left font-medium">Outcome</th>
                        <th scope="col" className="py-1.5 pl-3 text-right font-medium">Rating</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((it) => (
                        <tr key={it.id} className="border-t border-muted">
                          <td className="py-1.5 pr-3">
                            {canOpenStudent(it.niatId) ? (
                              <Link href={`/students/${it.niatId}`} className="font-medium text-foreground hover:text-primary">
                                {it.studentName}
                              </Link>
                            ) : (
                              <span className="font-medium">{it.studentName}</span>
                            )}
                            <span className="ml-1.5 text-muted-foreground tabular">{it.niatId}</span>
                          </td>
                          <td className="px-3 py-1.5">
                            L{it.level} · {it.topics.join(", ")}
                            {it.subtopics.length ? <span className="text-muted-foreground"> › {it.subtopics.join(", ")}</span> : null}
                          </td>
                          <td className="px-3 py-1.5">
                            <InstructorLink name={it.takenBy} />
                            {isSupport(it) ? <span className="ml-1.5 text-warning">· support</span> : null}
                          </td>
                          <td className="px-3 py-1.5"><InstructorLink name={it.pocAtTime} /></td>
                          <td className={cn("px-3 py-1.5 font-medium", STATUS_TONE[it.status])}>{STATUS_LABEL[it.status]}</td>
                          <td className="py-1.5 pl-3 text-right tabular">{it.rating}/5</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <Link href={dayHref(day)} className="self-start text-[13px] font-semibold text-primary hover:text-accent-strong">
                    Open {dayLabel(day)} in the full list →
                  </Link>
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </div>
  );
}
