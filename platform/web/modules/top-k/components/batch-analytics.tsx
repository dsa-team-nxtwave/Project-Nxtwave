/*

Author : Rajveer Sharma
Date : 08 Dec 2026
@ Nxtwave

*/

import Link from "next/link";
import { SectionCard } from "@/common/components/section-card";
import { RISK_THRESHOLDS } from "@/common/domain/risk";
import { cn } from "@/common/lib/utils";
import type { Interaction } from "@nxtone/interactions-ui/lib/types";
import type { Conversion } from "@/modules/analytics/evaluation";
import { BATCHES } from "@/modules/top-k/batches";
import type { TopKStudent } from "@/modules/top-k/data";

/**
 * DSA Batches › Analytics: Titan, Platinum and Diamond side by side (and all three together). Who is in each
 * batch, their levels, level conversions and interactions in the chosen period, how many have gone 14+ days
 * without an interaction, DSA attendance (last 30 days) and contests attended. Nothing is stored: it is worked
 * out from the batch marks, the roster, the interactions and the conversions.
 */

type Column = { key: string; name: string; href: string | null; students: TopKStudent[] };

const n = (v: number) => v.toLocaleString("en-IN");
const pct = (part: number, of: number) => (of ? `${Math.round((part / of) * 100)}%` : "—");
const avg = (values: number[], digits = 0) => (values.length ? (values.reduce((s, v) => s + v, 0) / values.length).toFixed(digits) : null);

export function BatchAnalytics({
  students,
  interactions,
  conversions,
  levels,
  period,
}: {
  /** Every student in a batch (with their batch mark). */
  students: TopKStudent[];
  /** Interactions in the chosen period (any student; only batch students are counted). */
  interactions: Interaction[];
  /** Counted level conversions in the chosen period (any student). */
  conversions: Conversion[];
  /** How many levels the curriculum has. */
  levels: number;
  /** The chosen period, for the descriptions ("9 Nov – 8 Dec"). */
  period: string;
}) {
  const columns: Column[] = [
    ...BATCHES.map((b) => ({ key: b.key, name: b.name, href: `/titan-batch?batch=${b.key}`, students: students.filter((s) => s.mark.batch === b.n) })),
    { key: "all", name: "All batches", href: null, students },
  ];
  const byStudent = new Map<string, Interaction[]>();
  for (const it of interactions) {
    const id = it.niatId.toUpperCase();
    byStudent.set(id, [...(byStudent.get(id) ?? []), it]);
  }
  const converted = new Map<string, number>();
  for (const c of conversions) converted.set(c.niatId.toUpperCase(), (converted.get(c.niatId.toUpperCase()) ?? 0) + 1);

  const stats = columns.map((col) => {
    const ids = col.students.map((s) => s.niatId.toUpperCase());
    const its = ids.flatMap((id) => byStudent.get(id) ?? []);
    const reached = ids.filter((id) => byStudent.has(id)).length;
    const cleared = its.filter((it) => it.status === "Cleared").length;
    const attendance = col.students.map((s) => s.attendance30d).filter((v): v is number => v !== null);
    const gap = col.students.filter((s) => s.lastInteractionDays === null || s.lastInteractionDays >= RISK_THRESHOLDS.interactionGapDays).length;
    const lowAttendance = attendance.filter((v) => v < RISK_THRESHOLDS.attendancePct).length;
    const conversionCount = ids.reduce((sum, id) => sum + (converted.get(id) ?? 0), 0);
    const convertedStudents = ids.filter((id) => converted.has(id)).length;
    const perLevel = Array.from({ length: levels }, (_, level) => col.students.filter((s) => s.level === level).length);
    return {
      col,
      size: col.students.length,
      avgLevel: avg(col.students.map((s) => s.level), 1),
      conversionCount,
      convertedStudents,
      interactions: its.length,
      reached,
      cleared,
      gap,
      avgAttendance: avg(attendance),
      lowAttendance,
      avgContests: avg(col.students.map((s) => s.contestsAttended), 1),
      perLevel,
    };
  });

  // One row per measure; `warn` tints a number that needs attention.
  const rows: { label: string; note: string; cell: (s: (typeof stats)[number]) => { value: string; sub?: string; warn?: boolean } }[] = [
    { label: "Students", note: "In the batch now", cell: (s) => ({ value: n(s.size) }) },
    { label: "Average level", note: "Current DSA level", cell: (s) => ({ value: s.avgLevel ?? "—" }) },
    {
      label: "Level conversions",
      note: `Moved up a level · ${period}`,
      cell: (s) => ({ value: n(s.conversionCount), sub: s.conversionCount ? `${n(s.convertedStudents)} students · ${pct(s.convertedStudents, s.size)} of batch` : undefined }),
    },
    { label: "Interactions", note: period, cell: (s) => ({ value: n(s.interactions), sub: s.size ? `${(s.interactions / s.size).toFixed(1)} per student` : undefined }) },
    { label: "Students given an interaction", note: period, cell: (s) => ({ value: n(s.reached), sub: `${pct(s.reached, s.size)} of batch` }) },
    { label: "Cleared", note: `Share of the interactions · ${period}`, cell: (s) => ({ value: pct(s.cleared, s.interactions), sub: s.interactions ? `${n(s.cleared)} of ${n(s.interactions)}` : undefined }) },
    {
      label: `No interaction ${RISK_THRESHOLDS.interactionGapDays}d+`,
      note: "As of today",
      cell: (s) => ({ value: n(s.gap), sub: `${pct(s.gap, s.size)} of batch`, warn: s.gap > 0 }),
    },
    { label: "DSA attendance", note: "Average, last 30 days", cell: (s) => ({ value: s.avgAttendance === null ? "—" : `${s.avgAttendance}%`, warn: s.avgAttendance !== null && Number(s.avgAttendance) < RISK_THRESHOLDS.attendancePct }) },
    {
      label: `DSA attendance below ${RISK_THRESHOLDS.attendancePct}%`,
      note: "Last 30 days",
      cell: (s) => ({ value: n(s.lowAttendance), sub: `${pct(s.lowAttendance, s.size)} of batch`, warn: s.lowAttendance > 0 }),
    },
    { label: "Contests attended", note: "Average per student", cell: (s) => ({ value: s.avgContests ?? "—" }) },
  ];

  const th = "border-b border-border px-3 py-2.5 text-right font-semibold";
  return (
    <div className="flex flex-col gap-5">
      <SectionCard title="Batch overview" description={`Titan, Platinum and Diamond side by side · ${period} for conversions and interactions`} bodyClassName="px-0 pb-2">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-[13px]">
            <caption className="sr-only">Each DSA batch: students, level, conversions, interactions, attendance and contests</caption>
            <thead className="bg-surface-subtle text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="border-b border-border py-2.5 pr-3 pl-5 text-left font-semibold">
                  Measure
                </th>
                {stats.map(({ col }) => (
                  <th key={col.key} scope="col" className={cn(th, col.key === "all" && "border-l border-l-border pr-5")}>
                    {col.href ? (
                      <Link href={col.href} className="text-primary hover:text-accent-strong" title={`Open the ${col.name} batch`}>
                        {col.name}
                      </Link>
                    ) : (
                      col.name
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row" className="border-b border-muted py-2.5 pr-3 pl-5 text-left align-top">
                    <div className="font-semibold">{r.label}</div>
                    <div className="text-xs font-normal text-muted-foreground">{r.note}</div>
                  </th>
                  {stats.map((s) => {
                    const c = r.cell(s);
                    return (
                      <td key={s.col.key} className={cn("border-b border-muted px-3 py-2.5 text-right align-top", s.col.key === "all" && "border-l border-l-border pr-5")}>
                        <div className={cn("font-semibold tabular", c.warn && "text-warning")}>{c.value}</div>
                        {c.sub ? <div className="text-xs text-muted-foreground tabular">{c.sub}</div> : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Level distribution" description="Students on each DSA level now, per batch" bodyClassName="px-0 pb-2">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[13px]">
            <caption className="sr-only">Students on each level in each batch</caption>
            <thead className="bg-surface-subtle text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="border-b border-border py-2.5 pr-3 pl-5 text-left font-semibold">
                  Level
                </th>
                {stats.map(({ col }) => (
                  <th key={col.key} scope="col" className={cn(th, col.key === "all" && "border-l border-l-border pr-5")}>
                    {col.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: levels }, (_, level) => (
                <tr key={level}>
                  <th scope="row" className="border-b border-muted py-2 pr-3 pl-5 text-left font-semibold">
                    Level {level}
                  </th>
                  {stats.map((s) => {
                    const count = s.perLevel[level];
                    const share = s.size ? count / s.size : 0;
                    return (
                      <td key={s.col.key} className={cn("border-b border-muted px-3 py-2 text-right", s.col.key === "all" && "border-l border-l-border pr-5")}>
                        <span className="flex items-center justify-end gap-2">
                          {/* A small bar: the share of the batch on this level. */}
                          <span aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                            <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.round(share * 100)}%` }} />
                          </span>
                          <span className={cn("w-8 font-semibold tabular", !count && "font-normal text-muted-foreground")}>{n(count)}</span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
