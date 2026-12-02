/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { CalendarMonth, type CalendarCell } from "@/common/components/calendar-month";
import { Dropdown } from "@/common/components/dropdown";
import { Button } from "@/common/ui/button";
import { cn } from "@/common/lib/utils";

export type AttendanceMonth = { key: string; label: string; cells: CalendarCell[]; present: number; absent: number; pct: number };

/**
 * The DSA attendance calendar, one month at a time: opens on the latest month; Previous / Next and the
 * month picker show any month since the student's first attendance. Same on the staff student page and
 * the student's own page (all months are sent with the page, so switching is instant).
 */
export function AttendanceCalendar({ months }: { months: AttendanceMonth[] }) {
  const [index, setIndex] = useState(months.length - 1);
  const m = months[Math.min(index, months.length - 1)];
  const first = index <= 0;
  const last = index >= months.length - 1;
  return (
    <div className="min-w-0 flex-[1_1_380px] rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="size-8" aria-label="Previous month" disabled={first} onClick={() => setIndex((i) => Math.max(0, i - 1))}>
            <ChevronLeft />
          </Button>
          {months.length > 1 ? (
            <Dropdown
              aria-label="Month"
              value={m.key}
              onValueChange={(key) => {
                const i = months.findIndex((x) => x.key === key);
                if (i >= 0) setIndex(i);
              }}
              options={[...months].reverse().map((x) => ({ value: x.key, label: x.label }))}
              className="h-8 w-44 text-[15px] font-medium"
            />
          ) : (
            <h3 className="px-1 text-[15px] font-semibold">{m.label}</h3>
          )}
          <Button variant="outline" size="icon" className="size-8" aria-label="Next month" disabled={last} onClick={() => setIndex((i) => Math.min(months.length - 1, i + 1))}>
            <ChevronRight />
          </Button>
        </div>
        <span className="text-[13px] text-muted-foreground" aria-live="polite">
          {m.present} present · {m.absent} absent · <b className={cn("text-foreground", m.present + m.absent > 0 && m.pct < 75 && "text-warning")}>{m.present + m.absent ? `${m.pct}%` : "no classes marked"}</b>
        </span>
      </div>
      <CalendarMonth label={`${m.label} attendance`} cells={m.cells} />
      {!last ? (
        <button type="button" className="mt-2 text-[13px] font-medium text-primary hover:text-accent-strong" onClick={() => setIndex(months.length - 1)}>
          Back to {months[months.length - 1].label}
        </button>
      ) : null}
    </div>
  );
}
