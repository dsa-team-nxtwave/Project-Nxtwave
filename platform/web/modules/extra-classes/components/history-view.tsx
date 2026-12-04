/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { SearchField } from "@/common/components/search-field";
import { SectionCard } from "@/common/components/section-card";
import { formatDate } from "@/common/lib/dates";
import { Button } from "@/common/ui/button";
import { percent } from "@/modules/extra-classes/batches";
import { downloadHistory } from "@/modules/extra-classes/export";
import type { XcClass, XcStudentStat } from "@/modules/extra-classes/history";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const pctText = (p: number | null) => (p === null ? "—" : `${p}%`);

/** A batch's past classes (newest first) and each student's extra-class attendance, with an Excel download. */
export function HistoryView({ batch, batchKey, classes, students }: { batch: number; batchKey: string; classes: XcClass[]; students: XcStudentStat[] }) {
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();
  const q = query.trim().toLowerCase();
  const shown = students.filter((s) => !q || s.name.toLowerCase().includes(q) || s.niatId.toLowerCase().includes(q));

  const download = () =>
    startTransition(async () => {
      try {
        await downloadHistory(batch, classes, students);
      } catch {
        toast.error("The download didn't work. Try again.");
      }
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button variant="outline" onClick={download} disabled={pending || !classes.length}>
          <Download aria-hidden="true" className="size-4" />
          {pending ? "Preparing…" : "Download Excel"}
        </Button>
      </div>

      <SectionCard title="Classes" description={classes.length ? `${classes.length} class${classes.length === 1 ? "" : "es"} so far` : "No classes saved yet"}>
        {classes.length ? (
          <div className="max-h-96 overflow-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-[13px]">
              <thead className="sticky top-0 bg-surface-subtle text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2">Date</th>
                  <th scope="col" className="px-3 py-2 text-right">Present</th>
                  <th scope="col" className="px-3 py-2 text-right">Absent</th>
                  <th scope="col" className="px-3 py-2 text-right">Present %</th>
                  <th scope="col" className="px-3 py-2">Marked by</th>
                </tr>
              </thead>
              <tbody>
                {classes.map((c) => (
                  <tr key={c.date} className="border-t border-muted">
                    <td className="px-3 py-1.5">
                      <Link href={`/attendance/extra-classes?batch=${batchKey}&date=${c.date}`} className="font-semibold text-accent-strong hover:underline">
                        {formatDate(c.date)}
                      </Link>
                    </td>
                    <td className="px-3 py-1.5 text-right tabular">{c.present.length}</td>
                    <td className="px-3 py-1.5 text-right tabular">{c.absent.length}</td>
                    <td className="px-3 py-1.5 text-right tabular">{pctText(percent(c.present.length, c.present.length + c.absent.length))}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">
                      {c.markedBy}, {when(c.markedAt)}
                      {c.editedBy && c.editedAt ? ` · changed by ${c.editedBy}, ${when(c.editedAt)}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-[13px] text-muted-foreground">Marked classes show here.</p>
        )}
      </SectionCard>

      <SectionCard title="Students" description="Classes attended out of the classes each student was marked in" action={<SearchField label="Search name or NIAT ID" value={query} onChange={setQuery} className="w-64" />}>
        <div className="max-h-[520px] overflow-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 bg-surface-subtle text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2">Student</th>
                <th scope="col" className="px-3 py-2">College · Section</th>
                <th scope="col" className="px-3 py-2 text-right">Attended</th>
                <th scope="col" className="px-3 py-2 text-right">%</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.niatId} className="border-t border-muted">
                  <td className="px-3 py-1.5">
                    <span className="font-semibold">{s.name}</span> <span className="font-mono text-xs text-muted-foreground">{s.niatId}</span>
                    {!s.current ? <span className="ml-2 text-xs text-muted-foreground">(no longer in this batch)</span> : null}
                  </td>
                  <td className="px-3 py-1.5 text-muted-foreground">
                    {s.college} · {s.section}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular">
                    {s.attended} / {s.held}
                  </td>
                  <td className="px-3 py-1.5 text-right font-semibold tabular">{pctText(s.percent)}</td>
                </tr>
              ))}
              {!shown.length ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                    No students match.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
