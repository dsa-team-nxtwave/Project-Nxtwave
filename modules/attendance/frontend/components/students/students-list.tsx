/*

Author : Rajveer Sharma
Date : 28 Nov 2026
@ Nxtwave

*/

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpDown, Search, SearchX, UserCheck, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Dropdown } from "@/common/components/dropdown";
import { EmptyState } from "@/common/components/empty-state";
import { Button } from "@/common/ui/button";
import { cn } from "@/common/lib/utils";
import { attendanceApi } from "@nxtone/attendance-ui/api";
import { LoadError, RowsSkeleton, STALE_CLASS } from "@nxtone/attendance-ui/components/states";
import { RangePicker } from "@nxtone/attendance-ui/components/students/date-range";
import { StudentFormCard } from "@nxtone/attendance-ui/components/students/student-form";
import {
  BAND_INFO,
  BAND_ORDER,
  byHall,
  DANGER_BUTTON,
  DemoPill,
  fmtDate,
  fmtDay,
  hallLabel,
  inputClass,
  isBand,
  NOTICE,
  PctBadge,
  pctText,
  refreshAttendance,
  selectClass,
  studentHref,
  TermPicker,
  TermRange,
  useTermParam,
  type BandKey,
} from "@nxtone/attendance-ui/components/students/ui";
import type { AdminStudent } from "@nxtone/attendance-ui/types";

/** Select value for "students with no hall" ("" already means all halls; the service uses hall=""). */
const NO_HALL = "__none__";

/** How long the search box waits after the last keystroke before it updates the URL and the list. */
const SEARCH_DELAY_MS = 300;

/** Columns the table sorts by (?sort=…&dir=…). With no ?sort the service's own order stays. */
const SORTS = {
  name: { label: "Name", value: (s: AdminStudent) => s.name.toLowerCase(), first: "asc" },
  present: { label: "Days present", value: (s: AdminStudent) => s.summary.days_attended, first: "desc" },
  absent: { label: "Days absent", value: (s: AdminStudent) => s.summary.days_absent, first: "desc" },
  working: { label: "Working days", value: (s: AdminStudent) => s.summary.marked_days, first: "desc" },
  pct: { label: "Attendance", value: (s: AdminStudent) => s.summary.pct, first: "asc" },
} as const satisfies Record<string, { label: string; value: (s: AdminStudent) => string | number | null; first: "asc" | "desc" }>;
type SortKey = keyof typeof SORTS;
type Sort = { key: SortKey; dir: "asc" | "desc" } | null;
const isSortKey = (v: string | null): v is SortKey => !!v && v in SORTS;

/** Sorted copy; students with no value (no marks yet) always go last. Ties keep the service's order. */
function sortRows(rows: AdminStudent[], sort: Sort) {
  if (!sort) return rows;
  const { value } = SORTS[sort.key];
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x < y ? -1 : x > y ? 1 : 0) * sign;
  });
}

/** Every student for the chosen term: the summary cards and filter choices never follow the filters. */
function useAllStudents() {
  const term = useTermParam();
  return useQuery({ queryKey: ["attendance", "students", "all", term], queryFn: () => attendanceApi.students({ term }) });
}

/**
 * DSA attendance › Students: every student's attendance for the term (or chosen dates), with
 * search, filters and band cards, all kept in the URL. Owners and admins add and edit students;
 * only the Owner deletes them.
 */
export function StudentsList({ isOwner }: { isOwner: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const band = isBand(params.get("band")) ? (params.get("band") as BandKey) : null;
  const degree = params.get("degree") ?? "";
  const section = params.get("section") ?? "";
  const hall = params.has("hall") ? (params.get("hall") ?? "") : undefined;
  const presentToday = params.get("present") === "today";
  const term = params.get("term") ?? "";
  const sortParam = params.get("sort");
  const sort: Sort = isSortKey(sortParam) ? { key: sortParam, dir: params.get("dir") === "desc" ? "desc" : params.get("dir") === "asc" ? "asc" : SORTS[sortParam].first } : null;
  // Clicking the sorted column flips it; another column starts in its natural direction.
  const onSort = (key: SortKey) => {
    const dir = sort?.key === key ? (sort.dir === "asc" ? "desc" : "asc") : SORTS[key].first;
    setParam({ sort: key, dir });
  };
  // The search box and the dates keep their own state so typing stays smooth and changing From
  // then To at once never loses a value; the URL follows them. The search reaches the URL and
  // the list only after a short pause in typing (debouncedQ).
  const [q, setQ] = useState(params.get("q") ?? "");
  const [debouncedQ, setDebouncedQ] = useState(q);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dates, setDates] = useState({ from: params.get("from") ?? "", to: params.get("to") ?? "" });
  const [adding, setAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  // Owner only: NIAT IDs ticked for bulk delete, kept across searches and filters on purpose.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // After a bulk delete: "Deleted N students…", shown where the bar was until the next tick.
  const [deletedMsg, setDeletedMsg] = useState("");

  useEffect(
    () => () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    },
    [],
  );

  // The query string setParam last wrote, until the address bar shows it (or Back/Forward moves elsewhere).
  const pendingQs = useRef<string | null>(null);
  const shownQs = params.toString();
  useEffect(() => {
    if (pendingQs.current === shownQs) pendingQs.current = null;
  }, [shownQs]);
  useEffect(() => {
    const reset = () => {
      pendingQs.current = null;
    };
    window.addEventListener("popstate", reset);
    return () => window.removeEventListener("popstate", reset);
  }, []);

  // Built from the address bar at call time, so a debounced search never undoes a filter picked while it waited.
  // A filter picked while a search is still waiting takes that search along in the same write, so neither undoes
  // the other even when the server is slow to apply the first one.
  const setParam = (changes: Record<string, string | null>) => {
    if (searchTimer.current && !("q" in changes)) {
      clearTimeout(searchTimer.current);
      searchTimer.current = null;
      setDebouncedQ(q);
      changes = { q: q || null, ...changes };
    }
    // Start from the last address written here while the router hasn't shown it yet, so two quick writes both count.
    const next = new URLSearchParams(pendingQs.current ?? window.location.search);
    for (const [k, v] of Object.entries(changes)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    pendingQs.current = qs;
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const onSearch = (v: string) => {
    setQ(v);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      searchTimer.current = null;
      setDebouncedQ(v);
      setParam({ q: v || null });
    }, SEARCH_DELAY_MS);
  };

  const clearAll = () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    setQ("");
    setDebouncedQ("");
    setDates({ from: "", to: "" });
    pendingQs.current = "";
    router.replace(pathname, { scroll: false });
  };

  const select = (next: Set<string>) => {
    setSelected(next);
    if (next.size > 0) setDeletedMsg("");
  };

  const all = useAllStudents();
  const { from, to } = dates;
  const ranged = from !== "" && to !== "" && from <= to;
  const filters = { q: debouncedQ.trim(), degree, section, hall, presentToday, term, ...(ranged ? { from, to } : {}) };
  const list = useQuery({
    queryKey: ["attendance", "students", "list", filters],
    queryFn: () => attendanceApi.students(filters),
    placeholderData: (prev) => prev,
  });
  const total = all.data?.overview.students ?? 0;
  // Band filtering happens here, over the band the service returned for each row.
  const rows = sortRows(
    (list.data?.students ?? []).filter((s) => !band || s.band === band),
    sort,
  );
  const filtered = q !== "" || band !== null || degree !== "" || section !== "" || hall !== undefined || presentToday || from !== "" || to !== "";

  const everyone = all.data?.students ?? [];
  const degrees = [...new Set(everyone.map((s) => s.degree))].sort();
  const sections = [...new Set(everyone.filter((s) => !degree || s.degree === degree).map((s) => s.section))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const halls = [...new Set(everyone.map((s) => s.hall_no))].sort(byHall);
  const demoCount = everyone.filter((s) => s.demo).length;
  const t = all.data?.term ?? null;
  const today = all.data?.today ?? "";
  const hallValue = hall === undefined ? "" : hall || NO_HALL;

  // Each filter in use as a chip; its × removes only that one.
  const chips: { key: string; label: string; remove: () => void }[] = [];
  if (debouncedQ.trim())
    chips.push({
      key: "q",
      label: `Search: “${debouncedQ.trim()}”`,
      remove: () => {
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = null;
        setQ("");
        setDebouncedQ("");
        setParam({ q: null });
      },
    });
  if (band) chips.push({ key: "band", label: BAND_INFO[band].label, remove: () => setParam({ band: null }) });
  if (degree) chips.push({ key: "degree", label: `Degree: ${degree}`, remove: () => setParam({ degree: null }) });
  if (section) chips.push({ key: "section", label: `Section: ${section}`, remove: () => setParam({ section: null }) });
  if (hall !== undefined) chips.push({ key: "hall", label: hallLabel(hall), remove: () => setParam({ hall: null }) });
  if (presentToday) chips.push({ key: "present", label: "Present today", remove: () => setParam({ present: null }) });
  if (from || to)
    chips.push({
      key: "dates",
      label: ranged ? `${fmtDate(from)} – ${fmtDate(to)}` : "Dates (incomplete)",
      remove: () => {
        setDates({ from: "", to: "" });
        setParam({ from: null, to: null });
      },
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Students</h2>
          <p className="text-[13px] text-muted-foreground">
            {all.data ? (
              <>
                {t ? <TermRange term={t} /> : "No current term"} · data up to {fmtDay(t && t.end < today ? t.end : today)}
              </>
            ) : (
              "…"
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TermPicker />
          <Button ref={addButton} variant={adding ? "outline" : "default"} onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
            {adding ? (
              <>
                <X /> Close form
              </>
            ) : (
              <>
                <UserPlus /> Add student
              </>
            )}
          </Button>
        </div>
      </div>

      {adding ? (
        <StudentFormCard
          onDone={() => {
            setAdding(false);
            // Back to the button that opened the form.
            requestAnimationFrame(() => addButton.current?.focus());
          }}
        />
      ) : null}

      <p className="-mb-2 text-xs text-muted-foreground">Whole term · everyone{t ? ` in ${t.name}` : ""}</p>
      <SummaryCards data={all.data?.overview} band={band} onBand={(b) => setParam({ band: band === b ? null : b })} />

      {all.error ? <ErrorNotice message={all.error.message} onRetry={() => void all.refetch()} /> : null}

      <section
        aria-labelledby="att-students-h"
        aria-busy={list.isFetching}
        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
      >
        <div>
          <h3 id="att-students-h" className="text-[15px] font-bold">
            All students
          </h3>
          <p className="text-[13px] text-muted-foreground">Search by name or NIAT ID, filter, or pick a band above. Click a student to see everything they see.</p>
        </div>

        <div className="grid grid-cols-2 items-end gap-2 lg:grid-cols-[1fr_auto_auto_auto_auto_auto]">
          <label className="col-span-2 flex flex-col gap-1 text-xs font-medium text-muted-foreground lg:col-span-1">
            Search name or NIAT ID
            <span className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <input type="search" className={cn(inputClass, "h-10 pl-9 text-sm")} value={q} onChange={(e) => onSearch(e.target.value)} placeholder="e.g. Aditya or N24H01A0598" />
            </span>
          </label>
          <FilterField label="Degree">
            <Dropdown
              aria-label="Degree"
              className={cn("w-full lg:w-36", degree !== "" && ACTIVE_FILTER)}
              value={degree}
              onValueChange={(v) => setParam({ degree: v || null, section: null })}
              options={[{ value: "", label: "All degrees" }, ...degrees.map((d) => ({ value: d, label: d }))]}
            />
          </FilterField>
          <FilterField label="Section">
            <Dropdown
              aria-label="Section"
              className={cn("w-full lg:w-36", section !== "" && ACTIVE_FILTER)}
              value={section}
              onValueChange={(v) => setParam({ section: v || null })}
              options={[{ value: "", label: "All sections" }, ...sections.map((s) => ({ value: s, label: s }))]}
              searchPlaceholder="Search sections…"
            />
          </FilterField>
          <FilterField label="Hall" className="col-span-2 sm:col-span-1">
            <Dropdown
              aria-label="Hall"
              className={cn("w-full lg:w-36", hallValue !== "" && ACTIVE_FILTER)}
              value={hallValue}
              onValueChange={(v) => setParam({ hall: v === "" ? null : v === NO_HALL ? "" : v })}
              options={[{ value: "", label: "All halls" }, ...halls.map((h) => ({ value: h || NO_HALL, label: hallLabel(h) }))]}
              searchPlaceholder="Search halls…"
            />
          </FilterField>
          <Button variant={presentToday ? "default" : "outline"} className="h-10" aria-pressed={presentToday} onClick={() => setParam({ present: presentToday ? null : "today" })}>
            <UserCheck /> Present today
          </Button>
          <Button variant="outline" className="h-10" disabled={!filtered} onClick={clearAll}>
            Clear filters
          </Button>
        </div>

        <fieldset className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border bg-surface-subtle p-3">
          {/* Floated so it sits inside the box like a heading instead of on its border. */}
          <legend className="float-left text-xs font-semibold text-sidebar-foreground">Attendance dates</legend>
          <RangePicker
            from={from}
            to={to}
            today={today}
            term={t}
            fieldsClassName="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap"
            dateClassName="w-full sm:w-40"
            onChange={(f, tt) => {
              setDates({ from: f, to: tt });
              setParam({ from: f || null, to: tt || null });
            }}
          />
          <span className="text-xs text-muted-foreground">
            {ranged
              ? `Counts from ${fmtDate(from)} to ${fmtDate(to)}: working days = present + absent. Class days with no mark are not counted. The table and band filter use these dates; the cards above stay on the whole term.`
              : from || to
                ? "Choose both dates (To on or after From)."
                : "Leave empty for the whole term."}
          </span>
        </fieldset>

        <p className="text-xs text-muted-foreground" aria-live="polite">
          {presentToday && list.isSuccess ? (
            <>
              <b className="font-semibold text-foreground">
                {rows.length} present today{today ? ` (${fmtDate(today)})` : ""}
              </b>
              {" · "}
            </>
          ) : null}
          Showing {rows.length} of {total} students
          {demoCount > 0 ? <> · includes {demoCount} demo students (N99…)</> : null}
        </p>
        {chips.length ? (
          <ul aria-label="Filters in use" className="-mt-1 flex flex-wrap items-center gap-1.5">
            {chips.map((c) => (
              <li key={c.key}>
                <button
                  type="button"
                  onClick={c.remove}
                  aria-label={`Remove filter: ${c.label}`}
                  className="inline-flex min-h-7 items-center gap-1 rounded-full border border-primary/40 bg-primary/5 py-0.5 pr-1.5 pl-2.5 text-xs font-semibold text-primary hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {c.label}
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {list.error && list.data ? <ErrorNotice message={list.error.message} onRetry={() => void list.refetch()} /> : null}
        {list.error && !list.data ? <LoadError title="Couldn't load students" error={list.error} onRetry={() => void list.refetch()} /> : null}
        {rows.length > 0 ? (
          // Dimmed while a new search or filter loads (the previous list stays on screen meanwhile).
          <div className={cn("flex flex-col gap-3 transition-opacity", list.isPlaceholderData && STALE_CLASS)}>
            <StudentRows
              rows={rows}
              term={term}
              sort={sort}
              onSort={onSort}
              onPickSort={(s) => setParam({ sort: s?.key ?? null, dir: s?.dir ?? null })}
              selection={isOwner ? { selected, onChange: select } : undefined} />
          </div>
        ) : null}
        {list.isPending && !list.data ? <RowsSkeleton rows={6} /> : null}
        {list.isSuccess && rows.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title={presentToday ? "Nobody matching these filters is marked Present today" : "No students match these filters"}
            description="Try another search or clear the filters."
            action={
              <Button variant="outline" size="sm" onClick={clearAll}>
                Clear filters
              </Button>
            }
          />
        ) : null}
        {isOwner && selected.size > 0 ? (
          // Floats at the bottom of the window over the list, so ticking a box never moves the rows.
          <div className="sticky bottom-3 z-20 rounded-lg bg-card shadow-lg">
            <BulkDeleteBar
              ids={[...selected]}
              people={everyone}
              shownIds={new Set(rows.map((r) => r.niat_id))}
              onClear={() => select(new Set())}
              onDeleted={(n) => setDeletedMsg(`Deleted ${n} student${n === 1 ? "" : "s"} and their marks.`)}
            />
          </div>
        ) : null}
        {isOwner ? (
          <div role="status">
            {deletedMsg && selected.size === 0 ? <p className={NOTICE.success}>{deletedMsg}</p> : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}

/** A picked filter: tinted border and text, so a narrowed list is visible at a glance. */
const ACTIVE_FILTER = "border-primary/60 text-primary";

/** A filter control with its visible label above it. */
function FilterField({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1 text-xs font-medium text-muted-foreground", className)}>
      {label}
      {children}
    </label>
  );
}

/** A load error while older data is still on screen: the red notice plus a retry. */
function ErrorNotice({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <p role="alert" className={cn(NOTICE.error, "flex flex-wrap items-center gap-x-2")}>
      {message}
      <Button variant="link" size="sm" className="h-auto px-0 text-red-800 dark:text-red-300" onClick={onRetry}>
        Try again
      </Button>
    </p>
  );
}

/** Students, average and the three band cards (toggle filters). Always for everyone in the term. */
function SummaryCards({ data, band, onBand }: { data?: { students: number; average_pct: number | null; bands: Record<string, number> }; band: BandKey | null; onBand: (b: BandKey) => void }) {
  const withData = data ? data.students - (data.bands.none ?? 0) : 0;
  const card = "flex flex-col gap-1 rounded-xl border border-border bg-card px-4 py-3 text-left";
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <div className={card}>
        <span className="text-[13px] font-semibold text-sidebar-foreground">Students</span>
        <span className="text-2xl font-semibold tabular">{data ? data.students : "…"}</span>
        {data && data.bands.none > 0 ? <span className="text-xs text-muted-foreground">{data.bands.none} with no marks yet</span> : null}
      </div>
      <div className={card}>
        <span className="text-[13px] font-semibold text-sidebar-foreground">Average attendance</span>
        <span className="text-2xl font-semibold text-primary tabular">{data ? pctText(data.average_pct) : "…"}</span>
      </div>
      {BAND_ORDER.map((b) => {
        const count = data?.bands[b] ?? 0;
        const share = withData ? Math.round((count * 100) / withData) : 0;
        const on = band === b;
        return (
          <button
            key={b}
            type="button"
            aria-pressed={on}
            onClick={() => onBand(b)}
            className={cn(card, "border-l-4 transition-colors hover:border-primary/50", BAND_INFO[b].border, on && "border-primary ring-2 ring-primary/30", b === "75_plus" && "col-span-2 lg:col-span-1")}
          >
            <span className="flex items-center gap-2 text-[13px] font-semibold text-sidebar-foreground">
              <span className={cn("size-2.5 rounded-full", BAND_INFO[b].dot)} aria-hidden="true" />
              {BAND_INFO[b].label}
            </span>
            {/* The big number is the student count; the share is the small print, so it never reads as an attendance %. */}
            <span className="text-2xl font-semibold tabular">{data ? count : "…"}</span>
            <span className="text-xs text-muted-foreground">{data ? `student${count === 1 ? "" : "s"} · ${share}% of those with marks` : ""}</span>
            <span className="text-xs text-primary">{on ? "Showing these · click again to show all" : "Show these students"}</span>
          </button>
        );
      })}
    </div>
  );
}

function Attendance({ s }: { s: AdminStudent }) {
  if (s.summary.pct === null) return <span className="text-xs text-muted-foreground">No marks yet</span>;
  return <PctBadge pct={s.summary.pct} band={s.band} />;
}

type Selection = { selected: Set<string>; onChange: (next: Set<string>) => void };

/**
 * Owner only: deletes the ticked students and all their marks after typing "DELETE <count>" (the service checks it again).
 * `people` names the ticked IDs in the confirm list; `shownIds` tells how many ticked students the current filters hide.
 */
function BulkDeleteBar({
  ids,
  people,
  shownIds,
  onClear,
  onDeleted,
}: {
  ids: string[];
  people: AdminStudent[];
  shownIds: Set<string>;
  onClear: () => void;
  onDeleted: (count: number) => void;
}) {
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [confirm, setConfirm] = useState("");
  const phrase = `DELETE ${ids.length}`;
  const del = useMutation({
    mutationFn: () => attendanceApi.deleteStudents(ids, confirm),
    onSuccess: () => {
      void refreshAttendance(qc);
      setConfirming(false);
      setConfirm("");
      onDeleted(ids.length);
      onClear();
    },
  });
  const names = new Map(people.map((s) => [s.niat_id, s.name]));
  const hidden = ids.filter((id) => !shownIds.has(id)).length;

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">
          {ids.length} student{ids.length === 1 ? "" : "s"} selected
          {hidden > 0 ? <span className="font-normal"> · {hidden} not shown with the current filters</span> : null}
        </span>
        <Button variant="outline" size="sm" onClick={onClear} disabled={del.isPending}>
          Clear selection
        </Button>
        {!confirming ? (
          <Button size="sm" className={DANGER_BUTTON} onClick={() => setConfirming(true)}>
            Delete selected…
          </Button>
        ) : null}
      </div>
      {confirming ? (
        <>
          <p>
            Deletes these students and <b>all of their attendance marks</b> permanently. This cannot be undone (only a database backup brings it back). Type{" "}
            <b className="font-mono">{phrase}</b> to confirm.
          </p>
          <p className="max-h-20 overflow-y-auto text-xs">
            {ids.map((id, i) => (
              <span key={id}>
                {i > 0 ? ", " : null}
                {names.has(id) ? (
                  <>
                    {names.get(id)} (<span className="font-mono">{id}</span>)
                  </>
                ) : (
                  <span className="font-mono">{id}</span>
                )}
              </span>
            ))}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <input
              className={cn(inputClass, "w-48 font-mono uppercase")}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              aria-label={`Type ${phrase} to confirm`}
              autoComplete="off"
              spellCheck={false}
            />
            <Button className={DANGER_BUTTON} disabled={confirm.trim().toUpperCase() !== phrase || del.isPending} onClick={() => del.mutate()}>
              {del.isPending ? "Deleting…" : `Delete ${ids.length} and their marks`}
            </Button>
            <Button
              variant="outline"
              disabled={del.isPending}
              onClick={() => {
                setConfirming(false);
                setConfirm("");
              }}
            >
              Cancel
            </Button>
          </div>
        </>
      ) : null}
      {del.error ? <p role="alert" className="text-red-700 dark:text-red-400">{del.error.message}</p> : null}
    </div>
  );
}

/** The table on desktop, one card per student on phones. Working days = present + absent. */
/** A column heading that sorts the table; aria-sort says how it is sorted now. */
function SortTh({ k, sort, onSort, right = false }: { k: SortKey; sort: Sort; onSort: (k: SortKey) => void; right?: boolean }) {
  const on = sort?.key === k;
  const Icon = !on ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={cn("px-3 py-1.5 font-semibold", right && "text-right")}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          "-mx-1 inline-flex min-h-8 items-center gap-1 rounded-md px-1 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          on && "text-foreground",
        )}
      >
        {SORTS[k].label}
        <Icon aria-hidden="true" className={cn("size-3.5", !on && "opacity-50")} />
      </button>
    </th>
  );
}

/** Phones have no column headings: the same sort as one select above the cards. */
function SortSelect({ sort, onPick }: { sort: Sort; onPick: (s: Sort) => void }) {
  const value = sort ? `${sort.key}:${sort.dir}` : "";
  const options: { value: string; label: string }[] = [
    { value: "", label: "Default order" },
    { value: "name:asc", label: "Name, A to Z" },
    { value: "pct:asc", label: "Attendance, lowest first" },
    { value: "pct:desc", label: "Attendance, highest first" },
    { value: "absent:desc", label: "Most days absent" },
    { value: "present:desc", label: "Most days present" },
  ];
  return (
    <label className="flex items-center gap-2 text-[13px] font-semibold sm:hidden">
      Sort
      <select
        className={cn(selectClass, "min-w-0 flex-1")}
        value={options.some((o) => o.value === value) ? value : ""}
        onChange={(e) => {
          const [key, dir] = e.target.value.split(":");
          onPick(isSortKey(key) ? { key, dir: dir === "desc" ? "desc" : "asc" } : null);
        }}
      >
        {sort && !options.some((o) => o.value === value) ? <option value="">{`${SORTS[sort.key].label}, ${sort.dir === "asc" ? "ascending" : "descending"}`}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function StudentRows({
  rows,
  term,
  sort,
  onSort,
  onPickSort,
  selection,
}: {
  rows: AdminStudent[];
  term: string;
  sort: Sort;
  onSort: (k: SortKey) => void;
  onPickSort: (s: Sort) => void;
  selection?: Selection;
}) {
  const link = "hover:text-primary hover:underline";
  const allShown = rows.length > 0 && !!selection && rows.every((s) => selection.selected.has(s.niat_id));
  const someShown = !allShown && !!selection && rows.some((s) => selection.selected.has(s.niat_id));
  // "Select all" shows a dash when only some of the shown students are ticked.
  const partial = (el: HTMLInputElement | null) => {
    if (el) el.indeterminate = someShown;
  };
  const isSelected = (id: string) => !!selection?.selected.has(id);
  const toggle = (id: string) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selection.onChange(next);
  };
  const toggleAllShown = () => {
    if (!selection) return;
    const next = new Set(selection.selected);
    for (const s of rows) {
      if (allShown) next.delete(s.niat_id);
      else next.add(s.niat_id);
    }
    selection.onChange(next);
  };
  const box = "size-4 accent-red-700";
  const th = "px-3 py-2.5 font-semibold";
  const num = "px-3 text-right tabular";
  if (rows.length === 0) return null;
  return (
    <>
      <SortSelect sort={sort} onPick={onPickSort} />
      {selection ? (
        <label className="flex items-center gap-2 text-[13px] sm:hidden">
          <input ref={partial} type="checkbox" className={box} checked={allShown} onChange={toggleAllShown} />
          Select all {rows.length} shown
        </label>
      ) : null}
      <div className="hidden overflow-x-auto rounded-lg border border-border sm:block">
        <table className="w-full border-collapse text-[13px]">
          <caption className="sr-only">Students and their attendance</caption>
          <thead className="bg-surface-subtle text-left text-xs text-muted-foreground">
            <tr>
              {selection ? (
                <th scope="col" className="w-8 px-3 py-2.5">
                  <input ref={partial} type="checkbox" className={box} checked={allShown} onChange={toggleAllShown} aria-label={`Select all ${rows.length} shown`} />
                </th>
              ) : null}
              <th scope="col" className={th}>NIAT ID</th>
              <SortTh k="name" sort={sort} onSort={onSort} />
              <th scope="col" className={th}>Degree</th>
              <th scope="col" className={th}>Section</th>
              <th scope="col" className={th}>Hall</th>
              <SortTh k="present" sort={sort} onSort={onSort} right />
              <SortTh k="absent" sort={sort} onSort={onSort} right />
              <SortTh k="working" sort={sort} onSort={onSort} right />
              <SortTh k="pct" sort={sort} onSort={onSort} right />
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              // The Name link stretches over the whole row; the checkbox and the ID link sit above it.
              <tr
                key={s.niat_id}
                data-selected={isSelected(s.niat_id) || undefined}
                className={cn("relative cursor-pointer border-t border-border hover:bg-muted/60", isSelected(s.niat_id) && "bg-destructive/5")}
              >
                {selection ? (
                  <td className="relative z-10 px-3">
                    <input type="checkbox" className={box} checked={selection.selected.has(s.niat_id)} onChange={() => toggle(s.niat_id)} aria-label={`Select ${s.name}`} />
                  </td>
                ) : null}
                <td className="px-3 py-2 font-mono text-xs">
                  <Link href={studentHref(s.niat_id, term)} className={cn(link, "relative z-10")}>
                    {s.niat_id}
                  </Link>
                </td>
                <td className="px-3 font-semibold">
                  <Link href={studentHref(s.niat_id, term)} className={cn(link, "after:absolute after:inset-0 after:content-['']")}>
                    {s.name}
                  </Link>
                  {s.demo ? <DemoPill /> : null}
                  {s.status !== "active" ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(dropped)</span> : null}
                </td>
                <td className="px-3">{s.degree}</td>
                <td className="px-3">{s.section}</td>
                <td className="px-3">{hallLabel(s.hall_no)}</td>
                <td className={num}>{s.summary.days_attended}</td>
                <td className={num}>{s.summary.days_absent}</td>
                <td className={num}>{s.summary.marked_days}</td>
                <td className="px-3 text-right">
                  <Attendance s={s} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-2 sm:hidden">
        {rows.map((s) => (
          <li key={s.niat_id} className="flex items-start gap-1">
            {selection ? (
              // A padded label gives the small box a ~36px tap area without moving the card.
              <label className="-ml-2.5 mt-1 shrink-0 cursor-pointer p-2.5">
                <input type="checkbox" className={cn(box, "block")} checked={selection.selected.has(s.niat_id)} onChange={() => toggle(s.niat_id)} aria-label={`Select ${s.name}`} />
              </label>
            ) : null}
            <Link
              href={studentHref(s.niat_id, term)}
              data-selected={isSelected(s.niat_id) || undefined}
              className={cn("block min-w-0 flex-1 rounded-lg border border-border p-3 hover:bg-muted/60", isSelected(s.niat_id) && "bg-destructive/5")}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold">
                    {s.name}
                    {s.demo ? <DemoPill /> : null}
                    {s.status !== "active" ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(dropped)</span> : null}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    <span className="font-mono whitespace-nowrap">{s.niat_id}</span> · <span className="whitespace-nowrap">{s.degree}</span> ·{" "}
                    <span className="whitespace-nowrap">{s.section}</span> · <span className="whitespace-nowrap">{hallLabel(s.hall_no)}</span>
                  </div>
                </div>
                <Attendance s={s} />
              </div>
              <div className="mt-2 text-xs text-muted-foreground">
                Present {s.summary.days_attended} · Absent {s.summary.days_absent} · {s.summary.marked_days} working day{s.summary.marked_days === 1 ? "" : "s"}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
