/*

Author : Rajveer Sharma
Date : 28 Nov 2026
@ Nxtwave

*/

"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { addDays } from "@/common/lib/dates";
import { cn } from "@/common/lib/utils";
import { InlineError, STALE_CLASS } from "@nxtone/attendance-ui/components/states";
import { BAND_INFO, fmtDate, inputClass, NOTICE, pctText } from "@nxtone/attendance-ui/components/students/ui";
import type { RangeResult, Term } from "@nxtone/attendance-ui/types";

/*
 * Attendance between two dates. The service counts the days with the attendance rules; working
 * days are Present + Absent (the marked class days the % is taken over), and class days nobody
 * marked are shown apart.
 */

const monthStart = (day: string) => day.slice(0, 8) + "01";

/** Quick ranges ending today (IST, from the service). */
export function rangePresets(today: string, term: Term): { label: string; from: string; to: string }[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return []; // not loaded yet
  const lastMonthEnd = addDays(monthStart(today), -1);
  const out = [
    { label: "Last 7 days", from: addDays(today, -6), to: today },
    { label: "This month", from: monthStart(today), to: today },
    { label: "Last month", from: monthStart(lastMonthEnd), to: lastMonthEnd },
  ];
  if (term) out.push({ label: "Whole term", from: term.start, to: term.end < today ? term.end : today });
  return out;
}

/**
 * From / To inputs with quick presets. `fieldsClassName` replaces the From / To row's layout and
 * `dateClassName` the width of the two date inputs (the Students list uses two columns on a phone);
 * left out, the row is the usual wrapping one with 10rem inputs.
 */
export function RangePicker({
  from,
  to,
  today,
  term,
  onChange,
  fieldsClassName = "flex flex-wrap items-end gap-2",
  dateClassName = "w-40",
}: {
  from: string;
  to: string;
  today: string;
  term: Term;
  onChange: (from: string, to: string) => void;
  fieldsClassName?: string;
  dateClassName?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className={fieldsClassName}>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          From
          <input type="date" className={cn(inputClass, dateClassName)} value={from} max={to || today || undefined} onChange={(e) => onChange(e.target.value, to)} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          To
          <input type="date" className={cn(inputClass, dateClassName)} value={to} min={from || undefined} onChange={(e) => onChange(from, e.target.value)} />
        </label>
        {from || to ? (
          <button type="button" className="h-9 justify-self-start px-1 text-[13px] font-semibold text-primary hover:underline" onClick={() => onChange("", "")}>
            Clear dates
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {rangePresets(today, term).map((p) => {
          const on = p.from === from && p.to === to;
          return (
            <button
              key={p.label}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(p.from, p.to)}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
                on ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-foreground ring-input hover:bg-muted",
              )}
            >
              {p.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg bg-surface-subtle px-3 py-2.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn("text-2xl font-semibold tabular", tone ?? "text-foreground")}>{value}</span>
    </div>
  );
}

/** The result for one range: working days = present + absent, and the %. `placementThreshold` adds a line when the % is under it. */
export function RangeResultView({ r, placementThreshold }: { r: RangeResult; placementThreshold?: number }) {
  const s = r.summary;
  if (r.outside_term) return <p className={NOTICE.muted}>These dates are outside the current term, so no day counts.</p>;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Working days" value={s.marked_days} />
        <Stat label="Present" value={s.days_attended} tone="text-emerald-700 dark:text-emerald-400" />
        <Stat label="Absent" value={s.days_absent} tone="text-red-700 dark:text-red-400" />
        <Stat
          label="Attendance"
          tone="text-primary"
          value={
            <span className="flex items-baseline gap-2">
              {pctText(s.pct)}
              {s.band !== "none" ? (
                <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset", BAND_INFO[s.band].cls)}>{BAND_INFO[s.band].label}</span>
              ) : null}
            </span>
          }
        />
      </div>
      <p className="text-[13px] text-sidebar-foreground">
        {fmtDate(r.from)} – {fmtDate(r.to)}: present <b>{s.days_attended}</b> + absent <b>{s.days_absent}</b> = <b>{s.marked_days}</b> working day
        {s.marked_days === 1 ? "" : "s"}
        {s.marked_days > 0 ? (
          <>
            {" "}
            · present on {s.days_attended} of {s.marked_days}
          </>
        ) : null}
        .
      </p>
      {s.pct !== null && placementThreshold && s.pct < placementThreshold ? (
        <p className="text-xs text-muted-foreground">Below the {placementThreshold}% placement target.</p>
      ) : null}
      {s.not_marked_days > 0 ? (
        <p className="text-xs text-muted-foreground">
          {s.not_marked_days} class day{s.not_marked_days === 1 ? "" : "s"} in this range {s.not_marked_days === 1 ? "has" : "have"} no mark yet, so{" "}
          {s.not_marked_days === 1 ? "it is not counted as a working day" : "they are not counted as working days"}.
        </p>
      ) : null}
      {r.clipped ? <p className="text-xs text-muted-foreground">Shown for the part of the dates inside the current term.</p> : null}
      <p className="text-xs text-muted-foreground">Holidays, exams, exam preparation days and Sundays are never working days.</p>
    </div>
  );
}

/** One student's counts for a date range (student detail page). */
export function DateRangeCard({
  niatId,
  today,
  term,
  fetchRange,
  placementThreshold,
}: {
  niatId: string;
  today: string;
  term: Term;
  fetchRange: (from: string, to: string) => Promise<RangeResult>;
  placementThreshold?: number;
}) {
  const [range, setRange] = useState({ from: "", to: "" });
  const ready = range.from !== "" && range.to !== "" && range.from <= range.to;
  const result = useQuery({
    queryKey: ["attendance", "student-range", niatId, range.from, range.to],
    queryFn: () => fetchRange(range.from, range.to),
    enabled: ready,
    placeholderData: (p) => p,
  });
  return (
    <section aria-labelledby="att-range-h" className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <div>
        <h2 id="att-range-h" className="text-[15px] font-bold">
          Attendance between dates
        </h2>
        <p className="text-[13px] text-muted-foreground">Pick a From and To date to see the working days, present and absent days and the % for just those days.</p>
      </div>
      <RangePicker from={range.from} to={range.to} today={today} term={term} onChange={(from, to) => setRange({ from, to })} />
      {!ready ? (
        <p className="text-[13px] text-muted-foreground">{range.from && range.to ? "The To date must be on or after the From date." : "Choose both dates."}</p>
      ) : null}
      {ready && result.error ? <InlineError message={result.error.message} onRetry={() => void result.refetch()} /> : null}
      {ready && result.data ? (
        <div aria-busy={result.isPlaceholderData} className={cn("transition-opacity", result.isPlaceholderData && STALE_CLASS)}>
          <RangeResultView r={result.data} placementThreshold={placementThreshold} />
        </div>
      ) : null}
    </section>
  );
}
