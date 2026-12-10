"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useResetWhenShown } from "@/common/lib/use-reset-when-shown";
import { cn } from "@/common/lib/utils";
import { withParams, type SearchParamsRecord } from "@/common/lib/url";
import { InstructorLink } from "@nxtone/interactions-ui/components/instructor-link";
import { samePerson } from "@nxtone/interactions-ui/lib/types";

/** One interaction, reduced to what the By person table counts. poc = the student's instructor when it was logged. */
export type PersonRow = { date: string; takenBy: string; poc: string };

type Row = { name: string; took: number; ownTook: number; supportTook: number; studentsGot: number; byOthers: number };

type SortKey = keyof Row;
type Sort = { key: SortKey; dir: "asc" | "desc" };
/** A first click sorts names A–Z and numbers highest first; the next click flips it. */
const firstDir = (key: SortKey) => (key === "name" ? "asc" : "desc");

const n = (v: number) => v.toLocaleString("en-IN");
const field =
  "h-9 rounded-lg border border-input bg-card px-2.5 text-[13px] text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/** A column heading that sorts the table; aria-sort says how it is sorted now. */
function SortTh({
  k,
  sort,
  onSort,
  className,
  rowSpan,
  children,
}: {
  k: SortKey;
  sort: Sort | null;
  onSort: (k: SortKey) => void;
  className: string;
  rowSpan?: number;
  children: React.ReactNode;
}) {
  const dir = sort?.key === k ? sort.dir : null;
  const Icon = !dir ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th scope="col" rowSpan={rowSpan} aria-sort={dir ? (dir === "asc" ? "ascending" : "descending") : "none"} className={cn("border-b border-border font-semibold", className)}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          "-mx-1 inline-flex min-h-8 items-center gap-1 rounded-md px-1 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          dir && "text-foreground",
        )}
      >
        {children}
        <Icon aria-hidden="true" className={cn("size-3.5 shrink-0", !dir && "opacity-50")} />
      </button>
    </th>
  );
}

/**
 * Per person: interactions they took (for their own students / as support for another POC's), and
 * interactions their students got (from them / from a support POC). Its own From–To (starting from,
 * and following, the page's dates) and a name search filter it right here, without reloading.
 * Every column heading sorts. Clicking a number filters the whole page to that person.
 */
export function PocSummary({
  rows,
  from: pageFrom,
  to: pageTo,
  today,
  params,
  current = [],
  only = null,
}: {
  rows: PersonRow[];
  from: string;
  to: string;
  today: string;
  params: SearchParamsRecord;
  /** People the page is filtered to (Taken by / POC): their rows are highlighted. */
  current?: string[];
  /** Only this person's row (an admin viewing as them); everyone's when null. */
  only?: string | null;
}) {
  const [from, setFrom] = useState(pageFrom);
  const [to, setTo] = useState(pageTo);
  const [name, setName] = useState("");
  // Not sorted yet: the busiest first (taken + their students got).
  const [sort, setSort] = useState<Sort | null>(null);
  const onSort = (key: SortKey) => setSort({ key, dir: sort?.key === key ? (sort.dir === "asc" ? "desc" : "asc") : firstDir(key) });
  useResetWhenShown(() => {
    setFrom(pageFrom);
    setTo(pageTo);
  }, `${pageFrom}|${pageTo}`);

  const people = new Map<string, Row>();
  const get = (who: string) => {
    let r = people.get(who);
    if (!r) people.set(who, (r = { name: who, took: 0, ownTook: 0, supportTook: 0, studentsGot: 0, byOthers: 0 }));
    return r;
  };
  for (const it of rows) {
    if ((from && it.date < from) || (to && it.date > to)) continue;
    const support = !!it.poc && !samePerson(it.takenBy, it.poc);
    const taker = get(it.takenBy);
    taker.took++;
    if (support) taker.supportTook++;
    else taker.ownTook++;
    if (it.poc) {
      const poc = get(it.poc);
      poc.studentsGot++;
      if (support) poc.byOthers++;
    }
  }
  const words = name.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = [...people.values()]
    .filter((r) => (!only || r.name === only) && words.every((w) => r.name.toLowerCase().includes(w)))
    .sort((a, b) => {
      if (!sort) return b.took + b.studentsGot - (a.took + a.studentsGot) || a.name.localeCompare(b.name);
      const by = sort.key === "name" ? a.name.localeCompare(b.name) : a[sort.key] - b[sort.key];
      return (sort.dir === "asc" ? by : -by) || a.name.localeCompare(b.name);
    });

  const link = (changes: Record<string, string | null>) => withParams("/interactions", params, changes);
  const cell = "border-b border-muted px-3 py-2 text-right tabular";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3 px-5">
        <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-medium text-muted-foreground">
          Search instructor
          <span className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input type="search" value={name} onChange={(e) => setName(e.target.value)} placeholder="Instructor or POC name" className={`${field} w-full pl-8`} />
          </span>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          From
          <input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          To
          <input type="date" value={to} min={from || undefined} max={today} onChange={(e) => setTo(e.target.value)} className={field} />
        </label>
        {from !== pageFrom || to !== pageTo || name ? (
          <button
            type="button"
            onClick={() => {
              setFrom(pageFrom);
              setTo(pageTo);
              setName("");
            }}
            className="flex h-9 items-center px-1 text-sm font-semibold text-primary hover:text-accent-strong"
          >
            Reset
          </button>
        ) : null}
      </div>

      {list.length ? (
        <div className="max-h-[480px] overflow-auto">
          <table className="w-full min-w-[760px] border-collapse text-[13px]">
            <caption className="sr-only">Interactions per instructor: interactions taken by them, and interactions their own students got</caption>
            {/* Each header cell gets the background: with border-collapse, the sticky <thead>'s own background doesn't cover scrolled rows. */}
            <thead className="sticky top-0 z-10 text-xs text-muted-foreground [&_th]:bg-surface-subtle">
              <tr>
                <SortTh k="name" sort={sort} onSort={onSort} rowSpan={2} className="py-2 pr-3 pl-5 text-left align-bottom">
                  Instructor
                </SortTh>
                <th scope="colgroup" colSpan={3} className="border-b border-l border-border px-3 pt-2 pb-1 text-center font-semibold">Interactions taken</th>
                <th scope="colgroup" colSpan={2} className="border-b border-l border-border px-3 pt-2 pb-1 pr-5 text-center font-semibold">Interactions their students got (as POC)</th>
              </tr>
              <tr>
                <SortTh k="took" sort={sort} onSort={onSort} className="border-l px-3 py-1.5 text-right">
                  Total
                </SortTh>
                <SortTh k="ownTook" sort={sort} onSort={onSort} className="px-3 py-1.5 text-right">
                  For own students
                </SortTh>
                <SortTh k="supportTook" sort={sort} onSort={onSort} className="px-3 py-1.5 text-right">
                  As support (other POC&apos;s students)
                </SortTh>
                <SortTh k="studentsGot" sort={sort} onSort={onSort} className="border-l px-3 py-1.5 text-right">
                  Total
                </SortTh>
                <SortTh k="byOthers" sort={sort} onSort={onSort} className="py-1.5 pr-5 pl-3 text-right">
                  Taken by another instructor
                </SortTh>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.name} className={current.includes(r.name) ? "bg-accent/60" : undefined}>
                  <th scope="row" className="border-b border-muted py-2 pr-3 pl-5 text-left font-semibold">
                    <InstructorLink name={r.name} />
                    {current.includes(r.name) ? <span className="ml-2 text-xs font-medium text-accent-strong">· filtered</span> : null}
                  </th>
                  <td className={`${cell} border-l border-l-border`}>
                    {r.took ? (
                      <Link href={link({ by: r.name, poc: null, from, to })} className="font-semibold text-primary hover:text-accent-strong" title={`All interactions taken by ${r.name}`}>
                        {n(r.took)}
                      </Link>
                    ) : (
                      "0"
                    )}
                  </td>
                  <td className={cell}>{n(r.ownTook)}</td>
                  <td className={cell}>{r.supportTook ? <span className="font-semibold text-warning">{n(r.supportTook)}</span> : "0"}</td>
                  <td className={`${cell} border-l border-l-border`}>
                    {r.studentsGot ? (
                      <Link href={link({ poc: r.name, by: null, from, to })} className="font-semibold text-primary hover:text-accent-strong" title={`All interactions ${r.name}'s students got`}>
                        {n(r.studentsGot)}
                      </Link>
                    ) : (
                      "0"
                    )}
                  </td>
                  <td className={`${cell} pr-5`}>{r.byOthers ? <span className="font-semibold text-warning">{n(r.byOthers)}</span> : "0"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 pb-4 text-[13px] text-muted-foreground">{words.length ? `No instructor matching “${name.trim()}” in these dates.` : "No interactions in these dates."}</p>
      )}
    </div>
  );
}
