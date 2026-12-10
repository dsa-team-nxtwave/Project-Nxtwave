/*

Author : soumya ranjan sahoo
Date : 11 Dec 2026
@ Nxtwave

*/

"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useState } from "react";
import { IntentLink } from "@/common/components/intent-link";
import { cn } from "@/common/lib/utils";

export type AttendanceRow = {
  niatId: string;
  name: string;
  section: string;
  hall: string;
  present: number;
  absent: number;
  /** Present ÷ marked days; null when no day is marked. */
  pct: number | null;
  /** Absences in a row up to the student's latest marked day. */
  streak: number;
};

type SortKey = "name" | "section" | "hall" | "pct" | "present" | "absent" | "streak";
const COLUMNS: { key: SortKey; label: string; right?: boolean; first: "asc" | "desc" }[] = [
  { key: "name", label: "Student", first: "asc" },
  { key: "section", label: "Section", first: "asc" },
  { key: "hall", label: "Hall", first: "asc" },
  { key: "pct", label: "Attendance", first: "asc" },
  { key: "present", label: "Days present", right: true, first: "desc" },
  { key: "absent", label: "Days absent", right: true, first: "desc" },
  { key: "streak", label: "Absent in a row", right: true, first: "desc" },
];

function compare(a: AttendanceRow, b: AttendanceRow, key: SortKey, dir: "asc" | "desc") {
  // Students with no marked day stay at the end either way.
  if (key === "pct" && (a.pct === null || b.pct === null)) return Number(a.pct === null) - Number(b.pct === null);
  const x = a[key];
  const y = b[key];
  const by = typeof x === "string" ? x.localeCompare(String(y), undefined, { numeric: true }) : Number(x) - Number(y);
  return dir === "asc" ? by : -by;
}

/** Each student's attendance as a bar (the line on it is the target), lowest first; every column sorts. */
export function AttendanceByStudent({ rows, target }: { rows: AttendanceRow[]; target: number }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "pct", dir: "asc" });
  const list = [...rows].sort((a, b) => compare(a, b, sort.key, sort.dir) || a.name.localeCompare(b.name));
  const td = "border-b border-muted px-3 py-2";
  return (
    <div className="max-h-[560px] overflow-auto">
      <table className="w-full min-w-[860px] border-collapse text-[13px]">
        <caption className="sr-only">Attendance by student</caption>
        <thead className="sticky top-0 z-10 text-xs text-muted-foreground [&_th]:bg-surface-subtle">
          <tr>
            {COLUMNS.map((c, i) => {
              const dir = sort.key === c.key ? sort.dir : null;
              const Icon = !dir ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={dir ? (dir === "asc" ? "ascending" : "descending") : "none"}
                  className={cn("border-b border-border px-3 py-1.5 font-semibold", c.right ? "text-right" : "text-left", i === 0 && "pl-5", i === COLUMNS.length - 1 && "pr-5")}
                >
                  <button
                    type="button"
                    onClick={() => setSort({ key: c.key, dir: dir ? (dir === "asc" ? "desc" : "asc") : c.first })}
                    className={cn(
                      "-mx-1 inline-flex min-h-8 items-center gap-1 rounded-md px-1 whitespace-nowrap hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      dir && "text-foreground",
                    )}
                  >
                    {c.label}
                    <Icon aria-hidden="true" className={cn("size-3.5 shrink-0", !dir && "opacity-50")} />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {list.map((r) => {
            const low = r.pct !== null && r.pct < target;
            return (
              <tr key={r.niatId} className="hover:bg-surface-subtle">
                <th scope="row" className={`${td} pl-5 text-left font-normal`}>
                  <IntentLink href={`/students/${r.niatId}`} className="font-semibold hover:text-primary hover:underline">
                    {r.name}
                  </IntentLink>
                  <div className="text-xs text-muted-foreground tabular">{r.niatId}</div>
                </th>
                <td className={`${td} whitespace-nowrap`}>{r.section}</td>
                <td className={`${td} whitespace-nowrap`}>{r.hall}</td>
                <td className={td}>
                  {r.pct === null ? (
                    <span className="text-muted-foreground">Not marked</span>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <span className="relative h-2 w-36 rounded-full bg-muted" aria-hidden="true">
                        <span className={cn("block h-full rounded-full", low ? "bg-warning-strong" : "bg-primary")} style={{ width: `${r.pct}%` }} />
                        <span className="absolute -inset-y-1 w-px bg-muted-foreground" style={{ left: `${target}%` }} />
                      </span>
                      <span className={cn("font-semibold tabular", low && "text-warning")}>
                        {r.pct}%{low ? <span className="ml-1.5 text-[11px]">Low</span> : null}
                      </span>
                    </div>
                  )}
                </td>
                <td className={`${td} text-right tabular`}>{r.present}</td>
                <td className={`${td} text-right tabular`}>{r.absent}</td>
                <td className={cn(td, "pr-5 text-right tabular", r.streak >= 3 && "font-semibold text-warning")}>{r.streak || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
