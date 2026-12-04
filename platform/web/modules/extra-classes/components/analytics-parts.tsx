/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

"use client";

import { Download } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { SearchField } from "@/common/components/search-field";
import { cn } from "@/common/lib/utils";
import { Button } from "@/common/ui/button";
import type { XcAnalytics } from "@/modules/extra-classes/analytics";
import { XC_BATCHES, xcBatchName } from "@/modules/extra-classes/batches";
import { downloadAnalytics } from "@/modules/extra-classes/export";

const PAGE = 100;
const LOW = 75;

/** Excel of the analytics on screen (By batch, By day, Students). */
export function AnalyticsDownload({ analytics, period }: { analytics: XcAnalytics; period: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending || (!analytics.overall.classes && !analytics.students.length)}
      onClick={() =>
        startTransition(async () => {
          try {
            await downloadAnalytics(analytics, period);
          } catch {
            toast.error("The download didn't work. Try again.");
          }
        })
      }
    >
      <Download aria-hidden="true" className="size-4" />
      {pending ? "Preparing…" : "Excel"}
    </Button>
  );
}

/** Students in the batches, lowest attendance first: search, a batch filter and "below 75%". */
export function AnalyticsStudents({ students }: { students: XcAnalytics["students"] }) {
  const [query, setQuery] = useState("");
  const [batch, setBatch] = useState<number | null>(null);
  const [low, setLow] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const q = query.trim().toLowerCase();
  const shown = students.filter(
    (s) =>
      (batch === null || s.batch === batch) &&
      (!low || (s.percent !== null && s.percent < LOW)) &&
      (!q || s.name.toLowerCase().includes(q) || s.niatId.toLowerCase().includes(q)),
  );
  const chip = (on: boolean) =>
    cn(
      "h-8 rounded-full border px-3 text-[13px] font-semibold transition-colors",
      on ? "border-accent-strong bg-accent-strong text-white" : "border-border bg-card text-muted-foreground hover:text-foreground",
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField label="Search students" value={query} onChange={(v) => { setQuery(v); setLimit(PAGE); }} placeholder="Search name or NIAT ID" className="w-64" />
        <button type="button" className={chip(batch === null)} onClick={() => { setBatch(null); setLimit(PAGE); }}>
          All batches
        </button>
        {XC_BATCHES.map((b) => (
          <button key={b.n} type="button" className={chip(batch === b.n)} onClick={() => { setBatch(b.n); setLimit(PAGE); }}>
            {b.name}
          </button>
        ))}
        <button type="button" className={chip(low)} aria-pressed={low} onClick={() => { setLow(!low); setLimit(PAGE); }}>
          Below {LOW}%
        </button>
        <span className="ml-auto text-[13px] text-muted-foreground">
          {shown.length} student{shown.length === 1 ? "" : "s"}
        </span>
      </div>
      {shown.length ? (
        <div className="max-h-[560px] overflow-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 bg-surface-subtle text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2">NIAT ID</th>
                <th scope="col" className="px-3 py-2">Name</th>
                <th scope="col" className="px-3 py-2">Batch</th>
                <th scope="col" className="px-3 py-2">College · Section</th>
                <th scope="col" className="px-3 py-2 text-right">Attended</th>
                <th scope="col" className="px-3 py-2 text-right">Attendance</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, limit).map((s) => (
                <tr key={s.niatId} className="border-t border-muted">
                  <td className="px-3 py-1.5 font-mono text-xs text-muted-foreground">{s.niatId}</td>
                  <td className="px-3 py-1.5">{s.name}</td>
                  <td className="px-3 py-1.5">{xcBatchName(s.batch)}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{[s.college, s.section].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="px-3 py-1.5 text-right tabular">
                    {s.attended} / {s.held}
                  </td>
                  <td className={cn("px-3 py-1.5 text-right font-semibold tabular", s.percent !== null && s.percent < LOW && "text-warning")}>
                    {s.percent === null ? "—" : `${s.percent}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length > limit ? (
            <div className="border-t border-border p-2 text-center">
              <Button variant="outline" size="sm" onClick={() => setLimit(limit + PAGE)}>
                Show {Math.min(PAGE, shown.length - limit)} more
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">No students match.</p>
      )}
    </div>
  );
}
