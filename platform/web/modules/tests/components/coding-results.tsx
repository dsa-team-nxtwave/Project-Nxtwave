/*

Author : Rajveer Sharma
Date : 08 Dec 2026
@ Nxtwave

*/

"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Download, Pencil, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveTestResults } from "@/modules/tests/actions";
import { FieldInput } from "@/modules/tests/components/field-input";
import { Button } from "@/common/ui/button";
import { cn } from "@/common/lib/utils";
import { maxTotal, outcomeWords, totalOf, valueText, type FormatVersion, type ResultValue } from "@/modules/tests/types";

/** One student of a coding test, with their result (null: nothing entered yet). */
export type CodingRow = {
  niatId: string;
  name: string;
  college: string;
  batch: string | null;
  level: number;
  poc: string;
  result: { present: boolean; values: Record<string, ResultValue> } | null;
};

type Outcome = "passed" | "below" | "absent" | "none";
const OUTCOME_TONE: Record<Outcome, string> = { passed: "text-accent-strong", below: "text-warning", absent: "text-muted-foreground", none: "text-muted-foreground" };
type SortKey = "name" | "college" | "batch" | "level" | "poc" | "score" | "outcome" | `f:${string}`;

const field =
  "h-9 rounded-lg border border-input bg-card px-2.5 text-[13px] text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
const n = (v: number) => v.toLocaleString("en-IN");

/**
 * A coding test's results: every student in one table, with filters (search, college, DSA batch, level, POC,
 * outcome, and each choice field such as the sitting) and sorting on every column. Admins, super admins and Senior SDIs can
 * edit a row; everyone else reads. Summary numbers and the CSV follow the filters.
 */
export function CodingResults({ testId, testName, format, rows, canEdit }: { testId: string; testName: string; format: FormatVersion; rows: CodingRow[]; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const marks = format.fields.filter((f) => f.type === "marks");
  const shown = format.fields.filter((f) => f.column);
  const choices = format.fields.filter((f) => f.type === "single" && f.column && (f.options ?? []).length);
  const max = maxTotal(format.fields);
  const words = outcomeWords(true, format.passMark);
  const OUTCOME_LABEL: Record<Outcome, string> = { passed: words.pass, below: words.below, absent: "Absent", none: "No result" };

  const scoreOf = (r: CodingRow) => (r.result?.present ? totalOf(format.fields, r.result.values) : null);
  const outcomeOf = (r: CodingRow): Outcome => {
    if (!r.result) return "none";
    if (!r.result.present) return "absent";
    const s = scoreOf(r);
    return s !== null && s >= format.passMark ? "passed" : "below";
  };
  // A pass mark of one question (10 marks, 10 per question solved): the outcome says how many were solved.
  const perQuestion = format.passMark === 10;
  const questions = Math.floor(max / 10);
  const solvedOf = (r: CodingRow) => {
    const s = scoreOf(r);
    return s === null ? null : Math.floor(s / 10);
  };
  const outcomeText = (r: CodingRow) => {
    const o = outcomeOf(r);
    return perQuestion && (o === "passed" || o === "below") ? `Solved ${solvedOf(r)} of ${questions}` : OUTCOME_LABEL[o];
  };

  // filters
  const [q, setQ] = useState("");
  const [college, setCollege] = useState("");
  const [batch, setBatch] = useState("");
  const [level, setLevel] = useState("");
  const [poc, setPoc] = useState("");
  const [outcome, setOutcome] = useState<"" | Outcome>("");
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [minScore, setMinScore] = useState("");
  const [maxScore, setMaxScore] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "score", dir: -1 });

  const opts = useMemo(() => {
    const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b));
    return {
      colleges: uniq(rows.map((r) => r.college)),
      batches: uniq(rows.map((r) => r.batch)),
      levels: [...new Set(rows.map((r) => r.level))].sort((a, b) => a - b),
      pocs: uniq(rows.map((r) => r.poc)),
    };
  }, [rows]);

  const filtered = useMemo(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const lo = minScore === "" ? null : Number(minScore);
    const hi = maxScore === "" ? null : Number(maxScore);
    const list = rows.filter((r) => {
      if (terms.length && !terms.every((w) => `${r.name} ${r.niatId}`.toLowerCase().includes(w))) return false;
      if (college && r.college !== college) return false;
      if (batch && (batch === "none" ? r.batch !== null : r.batch !== batch)) return false;
      if (level !== "" && String(r.level) !== level) return false;
      if (poc && r.poc !== poc) return false;
      if (outcome && outcomeOf(r) !== outcome) return false;
      for (const [id, v] of Object.entries(choice)) if (v && (!r.result?.present || r.result.values[id] !== v)) return false;
      const s = scoreOf(r);
      if ((lo !== null || hi !== null) && (s === null || (lo !== null && s < lo) || (hi !== null && s > hi))) return false;
      return true;
    });
    const key = (r: CodingRow): string | number => {
      switch (sort.key) {
        case "name": return r.name.toLowerCase();
        case "college": return r.college;
        case "batch": return r.batch ?? "~";
        case "level": return r.level;
        case "poc": return r.poc.toLowerCase();
        case "score": return scoreOf(r) ?? -1;
        // Questions solved (absent, then no result, below 0 solved), or pass / below / absent / none.
        case "outcome": return perQuestion ? (solvedOf(r) ?? (outcomeOf(r) === "absent" ? -1 : -2)) : ["passed", "below", "absent", "none"].indexOf(outcomeOf(r));
        default: {
          const v = r.result?.present ? r.result.values[sort.key.slice(2)] : null;
          return typeof v === "number" ? v : v === null || v === undefined ? "~" : String(v);
        }
      }
    };
    return [...list].sort((a, b) => {
      const x = key(a), y = key(b);
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return c * sort.dir || a.name.localeCompare(b.name);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- scoreOf / outcomeOf only read format and rows
  }, [rows, q, college, batch, level, poc, outcome, choice, minScore, maxScore, sort]);

  const summary = useMemo(() => {
    const scores = filtered.map(scoreOf).filter((s): s is number => s !== null);
    const count = (o: Outcome) => filtered.filter((r) => outcomeOf(r) === o).length;
    return {
      students: filtered.length,
      attempted: scores.length,
      passed: count("passed"),
      below: count("below"),
      absent: count("absent"),
      none: count("none"),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- scoreOf / outcomeOf only read format and rows
  }, [filtered]);

  const anyFilter = !!(q || college || batch || level !== "" || poc || outcome || minScore || maxScore || Object.values(choice).some(Boolean));
  const clear = () => {
    setQ(""); setCollege(""); setBatch(""); setLevel(""); setPoc(""); setOutcome(""); setChoice({}); setMinScore(""); setMaxScore("");
  };

  // editing one row at a time
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ present: boolean; values: Record<string, ResultValue> }>({ present: true, values: {} });
  const startEdit = (r: CodingRow) => {
    setEditing(r.niatId);
    setDraft({ present: r.result?.present ?? true, values: { ...(r.result?.values ?? {}) } });
  };
  const save = (r: CodingRow) =>
    startTransition(async () => {
      const values = Object.fromEntries(format.fields.map((f) => [f.id, draft.present ? (draft.values[f.id] ?? null) : null]));
      const res = await saveTestResults(testId, [{ niatId: r.niatId, present: draft.present, values }]);
      if (!res.ok) {
        toast.error(res.problems?.[r.niatId]?.join(", ") || res.error);
        return;
      }
      toast.success(`Saved ${r.name}.`);
      setEditing(null);
      router.refresh();
    });

  const csv = () => {
    const head = ["NIAT ID", "Student", "College", "DSA batch", "Level", "POC", ...shown.map((f) => f.label), "Total", "Outcome"];
    const lines = filtered.map((r) => [
      r.niatId, r.name, r.college, r.batch ?? "", `Level ${r.level}`, r.poc,
      ...shown.map((f) => (r.result?.present ? valueText(f, r.result.values[f.id]) : "")),
      scoreOf(r) ?? "", outcomeText(r),
    ]);
    const esc = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const blob = new Blob([[head, ...lines].map((l) => l.map(esc).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${testName} - results${anyFilter ? " (filtered)" : ""}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const Th = ({ k, children, right }: { k: SortKey; children: React.ReactNode; right?: boolean }) => {
    const on = sort.key === k;
    return (
      <th scope="col" aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={cn("border-b border-border px-3 py-2 font-semibold", right ? "text-right" : "text-left")}>
        <button
          type="button"
          onClick={() => setSort((s) => (s.key === k ? { key: k, dir: s.dir === 1 ? -1 : 1 } : { key: k, dir: k === "score" ? -1 : 1 }))}
          className={cn("inline-flex items-center gap-1 hover:text-foreground", on && "text-foreground", right && "flex-row-reverse")}
        >
          {children}
          {on ? sort.dir === 1 ? <ArrowUp aria-hidden className="size-3.5" /> : <ArrowDown aria-hidden className="size-3.5" /> : <ArrowUpDown aria-hidden className="size-3.5 opacity-40" />}
        </button>
      </th>
    );
  };

  const select = (label: string, value: string, set: (v: string) => void, options: { value: string; label: string }[], all: string) => (
    <label key={label} className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
      {label}
      <select value={value} onChange={(e) => set(e.target.value)} className={cn(field, value && "border-primary/60 text-primary")}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Students", n(summary.students)],
          ["Attempted", n(summary.attempted)],
          [words.pass, n(summary.passed)],
          [words.below, n(summary.below)],
          ["Absent", n(summary.absent)],
          ["No result", n(summary.none)],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col rounded-xl border border-border bg-card px-3.5 py-2.5">
            <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
            <dd className="font-heading text-xl font-semibold tabular">{value}</dd>
          </div>
        ))}
      </dl>

      <section aria-label="Filters" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-medium text-muted-foreground">
            Search
            <span className="relative">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Student name or NIAT ID" className={cn(field, "w-full pl-8")} />
            </span>
          </label>
          {select("Outcome", outcome, (v) => setOutcome(v as "" | Outcome), (Object.keys(OUTCOME_LABEL) as Outcome[]).map((o) => ({ value: o, label: OUTCOME_LABEL[o] })), "Any outcome")}
          {select("College", college, setCollege, opts.colleges.map((c) => ({ value: c, label: c })), "Every college")}
          {select("DSA batch", batch, setBatch, [...opts.batches.map((b) => ({ value: b, label: b })), { value: "none", label: "No batch" }], "Every batch")}
          {select("Level", level, setLevel, opts.levels.map((l) => ({ value: String(l), label: `Level ${l}` })), "Every level")}
          {select("POC", poc, setPoc, opts.pocs.map((p) => ({ value: p, label: p })), "Every POC")}
          {choices.map((f) =>
            select(f.label, choice[f.id] ?? "", (v) => setChoice((c) => ({ ...c, [f.id]: v })), (f.options ?? []).map((o) => ({ value: o, label: o })), `Any ${f.label.toLowerCase()}`),
          )}
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Score from
            <input type="number" min={0} max={max} value={minScore} onChange={(e) => setMinScore(e.target.value)} className={cn(field, "w-20")} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            to
            <input type="number" min={0} max={max} value={maxScore} onChange={(e) => setMaxScore(e.target.value)} className={cn(field, "w-20")} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[13px]">
          <span className="text-muted-foreground">
            {anyFilter ? `${n(filtered.length)} of ${n(rows.length)} students` : `${n(rows.length)} students`} · sorted by {sort.key.startsWith("f:") ? format.fields.find((f) => f.id === sort.key.slice(2))?.label : sort.key}{" "}
            {sort.dir === 1 ? "ascending" : "descending"}
          </span>
          {anyFilter ? (
            <button type="button" onClick={clear} className="font-semibold text-primary hover:text-accent-strong">
              Clear filters
            </button>
          ) : null}
          <Button type="button" variant="outline" className="ml-auto h-9" onClick={csv} disabled={!filtered.length}>
            <Download aria-hidden className="size-4" />
            Download CSV
          </Button>
        </div>
      </section>

      <section aria-label="Results" className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-[900px] border-collapse text-[13px]">
            <caption className="sr-only">{testName}: every student&apos;s result</caption>
            <thead className="sticky top-0 z-10 text-xs text-muted-foreground [&_th]:bg-surface-subtle">
              <tr>
                <Th k="name">Student</Th>
                <Th k="college">College</Th>
                <Th k="batch">DSA batch</Th>
                <Th k="level">Level</Th>
                <Th k="poc">POC</Th>
                {shown.map((f) => (
                  <Th key={f.id} k={`f:${f.id}`} right={f.type === "marks" || f.type === "number"}>
                    {f.label}
                    {f.type === "marks" ? ` /${f.max}` : ""}
                  </Th>
                ))}
                {marks.length > 1 ? <Th k="score" right>Total /{max}</Th> : null}
                <Th k="outcome">{perQuestion ? "Solved" : "Outcome"}</Th>
                {canEdit ? <th scope="col" className="border-b border-border px-3 py-2"><span className="sr-only">Edit</span></th> : null}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const o = outcomeOf(r);
                const isEditing = editing === r.niatId;
                return (
                  <tr key={r.niatId} className={cn("hover:bg-surface-subtle", isEditing && "bg-accent/40")}>
                    <td className="border-b border-muted px-3 py-2">
                      <Link href={`/students/${r.niatId}`} className="font-semibold hover:text-primary">
                        {r.name}
                      </Link>
                      <div className="text-xs text-muted-foreground tabular">{r.niatId}</div>
                    </td>
                    <td className="border-b border-muted px-3 py-2">{r.college}</td>
                    <td className="border-b border-muted px-3 py-2">{r.batch ?? <span className="text-muted-foreground">—</span>}</td>
                    <td className="border-b border-muted px-3 py-2 tabular">Level {r.level}</td>
                    <td className="border-b border-muted px-3 py-2">{r.poc || "—"}</td>
                    {isEditing ? (
                      <>
                        {shown.map((f, i) => (
                          <td key={f.id} className="border-b border-muted px-3 py-1.5">
                            {i === 0 ? (
                              <label className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                                <input type="checkbox" checked={!draft.present} onChange={(e) => setDraft((d) => ({ ...d, present: !e.target.checked }))} className="size-3.5 accent-primary" />
                                Absent
                              </label>
                            ) : null}
                            {draft.present ? (
                              <FieldInput field={f} compact value={draft.values[f.id]} onChange={(v) => setDraft((d) => ({ ...d, values: { ...d.values, [f.id]: v } }))} label={`${f.label} for ${r.name}`} />
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                        ))}
                        {marks.length > 1 ? <td className="border-b border-muted px-3 py-2" /> : null}
                        <td className="border-b border-muted px-3 py-2" />
                        <td className="border-b border-muted px-3 py-1.5 text-right whitespace-nowrap">
                          <Button type="button" className="h-8" disabled={pending} onClick={() => save(r)}>
                            {pending ? "Saving…" : "Save"}
                          </Button>
                          <Button type="button" variant="ghost" className="ml-1 h-8" disabled={pending} onClick={() => setEditing(null)}>
                            Cancel
                          </Button>
                        </td>
                      </>
                    ) : (
                      <>
                        {shown.map((f) => (
                          <td key={f.id} className={cn("border-b border-muted px-3 py-2", (f.type === "marks" || f.type === "number") && "text-right tabular font-semibold")}>
                            {r.result?.present ? valueText(f, r.result.values[f.id]) : <span className="text-muted-foreground">—</span>}
                          </td>
                        ))}
                        {marks.length > 1 ? <td className="border-b border-muted px-3 py-2 text-right font-semibold tabular">{scoreOf(r) ?? "—"}</td> : null}
                        <td className={cn("border-b border-muted px-3 py-2 font-semibold", OUTCOME_TONE[o])}>{outcomeText(r)}</td>
                        {canEdit ? (
                          <td className="border-b border-muted px-3 py-1.5 text-right">
                            <Button type="button" variant="ghost" className="h-8" disabled={pending || (editing !== null && !isEditing)} onClick={() => startEdit(r)} aria-label={`Edit ${r.name}'s result`}>
                              <Pencil aria-hidden className="size-3.5" />
                              Edit
                            </Button>
                          </td>
                        ) : null}
                      </>
                    )}
                  </tr>
                );
              })}
              {!filtered.length ? (
                <tr>
                  <td colSpan={20} className="px-4 py-10 text-center text-muted-foreground">
                    No students match these filters.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
