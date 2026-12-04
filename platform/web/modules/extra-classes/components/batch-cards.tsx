/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

import Link from "next/link";
import { formatDate } from "@/common/lib/dates";
import { cn } from "@/common/lib/utils";
import { XC_BATCHES, type XcBatchNo } from "@/modules/extra-classes/batches";
import type { XcSummary } from "@/modules/extra-classes/data";

/**
 * Titan, Platinum and Diamond as cards: students now, today's class, last class. Used on DSA Attendance › Mark Hall
 * (to open a batch) and on the Extra Classes page (to switch batch). Server component.
 */
export function BatchCards({ summaries, hrefFor, active }: { summaries: XcSummary[]; hrefFor: (key: string) => string; active?: XcBatchNo }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {summaries.map((s) => {
        const b = XC_BATCHES.find((x) => x.n === s.batch)!;
        const on = b.n === active;
        return (
          <Link
            key={b.key}
            href={hrefFor(b.key)}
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
  );
}
