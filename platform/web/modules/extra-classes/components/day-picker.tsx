/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

"use client";

import { useRouter } from "next/navigation";
import { addDays, isRealDate } from "@/common/lib/dates";
import { Button } from "@/common/ui/button";

/** Picks the day to mark or look at (never after today); the page reloads for that day. */
export function DayPicker({ batchKey, date, today }: { batchKey: string; date: string; today: string }) {
  const router = useRouter();
  const go = (d: string) => {
    if (isRealDate(d) && d <= today) router.push(`/attendance/extra-classes?batch=${batchKey}&date=${d}`);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={() => go(addDays(date, -1))} aria-label="Previous day">
        ‹
      </Button>
      <label className="flex items-center gap-2 text-[13px]">
        <span className="text-muted-foreground">Class on</span>
        <input
          type="date"
          value={date}
          max={today}
          onChange={(e) => go(e.target.value)}
          className="h-9 rounded-lg border border-input bg-card px-2.5 text-[13px] text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        />
      </label>
      <Button variant="outline" size="sm" onClick={() => go(addDays(date, 1))} disabled={date >= today} aria-label="Next day">
        ›
      </Button>
      {date !== today ? (
        <Button variant="ghost" size="sm" onClick={() => go(today)}>
          Today
        </Button>
      ) : null}
    </div>
  );
}
