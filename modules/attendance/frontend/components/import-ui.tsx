/*

Author : Rajveer Sharma
Date : 19 Nov 2026
@ Nxtwave

*/

"use client";

import { Download, FileUp, Loader2, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/common/ui/button";
import { cn } from "@/common/lib/utils";
import type { PeriodKind } from "@nxtone/attendance-ui/types";
import { downloadSample, type SAMPLE_SHEETS } from "@nxtone/attendance-ui/sample-sheets";
import { STALE_CLASS } from "./states";

/** Shared pieces of the import and export screens, in the Student Hub theme (light and dark). */

export const TONE = {
  neutral: "bg-muted text-muted-foreground ring-border",
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800",
  blue: "bg-accent text-accent-strong ring-accent-border",
  red: "bg-red-50 text-red-800 ring-red-200 dark:bg-red-950/50 dark:text-red-300 dark:ring-red-800",
  amber: "bg-warning-soft text-warning ring-warning-border",
  violet: "bg-violet-50 text-violet-800 ring-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:ring-violet-800",
  // Registration pending, matching CATEGORY_INFO in students/ui.tsx (warnings stay amber).
  orange: "bg-orange-50 text-orange-800 ring-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-900",
  sky: "bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-800",
} as const;
export type Tone = keyof typeof TONE;

export const ACTION: Record<"new" | "update" | "unchanged" | "error", { label: string; tone: Tone }> = {
  new: { label: "New", tone: "green" },
  update: { label: "Update", tone: "blue" },
  unchanged: { label: "Unchanged", tone: "neutral" },
  error: { label: "Error", tone: "red" },
};

/** Display names and colours for the two attendance categories. */
export const CATEGORY: Record<PeriodKind, { label: string; short: string; tone: Tone }> = {
  INTERNSHIP: { label: "Internship Period", short: "Internship", tone: "violet" },
  REGISTRATION_PENDING: { label: "Term 5 Registration Pending", short: "Registration pending", tone: "orange" },
};

export const control =
  "h-10 rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
/** "2026-11-16" → "Mon, 16 Nov" */
export const formatDay = (ymd: string) => dayFmt.format(new Date(`${ymd}T00:00:00Z`));

export function Badge({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset", TONE[tone], className)}>{children}</span>;
}

/** A preview count. Zero is always neutral, so a clean file does not look alarming. */
export function Count({ label, n, tone }: { label: string; n: number; tone: Tone }) {
  return (
    <Badge tone={n === 0 ? "neutral" : tone} className="py-1">
      {label} <span className="tabular">{n.toLocaleString("en-IN")}</span>
    </Badge>
  );
}

/**
 * A tinted message box. `role` gets it announced ("alert" for failures); `icon` adds a leading icon so
 * success and failure differ by more than colour. Both are optional, so the other uses render as before.
 */
export function Notice({
  tone,
  children,
  className,
  role,
  icon: Icon,
}: {
  tone: "green" | "red" | "amber" | "neutral" | "violet";
  children: React.ReactNode;
  className?: string;
  role?: "status" | "alert";
  icon?: LucideIcon;
}) {
  if (!Icon)
    return (
      <div role={role} className={cn("rounded-lg px-3.5 py-2.5 text-sm ring-1 ring-inset", TONE[tone], className)}>
        {children}
      </div>
    );
  return (
    <div role={role} className={cn("flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-sm ring-1 ring-inset", TONE[tone], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** A themed file picker: the native input stays (keyboard and screen readers), styled as a button row. */
export function FilePicker({
  inputRef,
  file,
  label,
  onPick,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  file: File | null;
  label: string;
  onPick: (file: File | null) => void;
}) {
  return (
    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-input bg-surface-subtle px-3.5 py-2.5 transition-colors hover:border-primary/60 focus-within:ring-3 focus-within:ring-ring/50">
      <FileUp className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{file ? file.name : "Choose a .xlsx or .csv file"}</span>
        <span className="block text-xs text-muted-foreground">{file ? `${(file.size / 1024).toFixed(0)} KB` : "Max 10 MB. Nothing is saved until you confirm."}</span>
      </span>
      <input ref={inputRef} type="file" accept=".xlsx,.csv" aria-label={label} className="sr-only" onChange={(e) => onPick(e.target.files?.[0] ?? null)} />
    </label>
  );
}

/** The sample sheet download, shown in an import card's header (SectionCard `action`). */
export function SampleLink({ kind }: { kind: keyof typeof SAMPLE_SHEETS }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={() => downloadSample(kind)}>
      <Download aria-hidden /> Download sample CSV
    </Button>
  );
}

/** A column name or sheet value in the format rules. */
export function Code({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-card px-1 font-mono text-xs whitespace-nowrap text-foreground ring-1 ring-border">{children}</code>;
}

/** An import's sheet format as a short definition list (Columns, Date headers, Values, Rules) at the top of the card. */
export function FormatRules({ rows }: { rows: { term: string; detail: React.ReactNode }[] }) {
  return (
    <dl className="grid gap-x-4 gap-y-1 rounded-lg bg-surface-subtle p-3 text-[13px] sm:grid-cols-[7rem_1fr] sm:gap-y-1.5">
      {rows.map((r) => (
        <div key={r.term} className="contents">
          <dt className="font-medium text-muted-foreground">{r.term}</dt>
          <dd className="mb-1.5 leading-relaxed last:mb-0 sm:mb-0">{r.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Errors and warnings listed under a preview row. */
export function RowNotes({ errors = [], warnings = [], skipped = [], blank = 0 }: { errors?: string[]; warnings?: string[]; skipped?: string[]; blank?: number }) {
  return (
    <>
      {errors.map((e) => (
        <div key={e} className="text-red-700 dark:text-red-300">
          {e}
        </div>
      ))}
      {skipped.map((e) => (
        <div key={e} className="text-warning">
          Skipped: {e}
        </div>
      ))}
      {warnings.map((w) => (
        <div key={w} className="text-warning">
          {w}
        </div>
      ))}
      {blank > 0 ? <div className="text-muted-foreground">{blank} blank cell(s): no change</div> : null}
    </>
  );
}

export const th = "px-3 py-2.5 font-medium";
export const td = "px-3 py-2";
export const tableWrap = "overflow-x-auto rounded-xl border border-border";
export const theadRow = "bg-surface-subtle text-left text-xs text-muted-foreground";
/** The row-preview tables: a capped height with their own scroll, so the sticky header stays in view. */
export const previewTableWrap = "max-h-[32rem] overflow-auto rounded-xl border border-border";
/** Sticky header for a table inside previewTableWrap (the theadRow keeps its bg-surface-subtle). */
export const stickyHead = "sticky top-0 z-[1]";

/** Classes for a preview while it is being re-checked: dimmed and not clickable (pair with aria-busy). */
export const rechecking = (pending: boolean) => cn("flex flex-col gap-3 transition-opacity", pending && [STALE_CLASS, "pointer-events-none"]);

/**
 * "Re-checking with your changes…" just above a preview while it is re-checked. The region stays
 * mounted (empty when idle, with no gap of its own), so the line is announced when it appears.
 */
export function RecheckStatus({ pending }: { pending: boolean }) {
  return (
    <div role="status" className="empty:-mt-3">
      {pending ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Re-checking with your changes…
        </p>
      ) : null}
    </div>
  );
}

/** How a preview row is grouped by RowFilter. */
export type RowGroup = "error" | "change" | "same";
export type RowFilterValue = "all" | RowGroup;
const ROW_FILTERS: { id: RowFilterValue; label: string }[] = [
  { id: "all", label: "All" },
  { id: "error", label: "Errors" },
  { id: "change", label: "Changes" },
  { id: "same", label: "No change" },
];

/**
 * Display-only filter for one preview table. It goes back to All whenever a new preview (a new rows
 * array) arrives, so a re-check never leaves rows hidden by accident. What is saved is unaffected.
 */
export function useRowFilter<T>(rows: T[], groupOf: (r: T) => RowGroup) {
  const [state, setState] = useState<{ rows: T[]; value: RowFilterValue }>({ rows, value: "all" });
  const value: RowFilterValue = state.rows === rows ? state.value : "all";
  const counts: Record<RowFilterValue, number> = { all: rows.length, error: 0, change: 0, same: 0 };
  for (const r of rows) counts[groupOf(r)] += 1;
  return {
    value,
    counts,
    onChange: (v: RowFilterValue) => setState({ rows, value: v }),
    shown: value === "all" ? rows : rows.filter((r) => groupOf(r) === value),
  };
}

/**
 * All / Errors / Changes / No change, with counts, above a preview table. Options with no rows are
 * hidden, and so is the whole control when it could not narrow the list (every row in one group).
 */
export function RowFilter({
  label,
  value,
  counts,
  onChange,
}: {
  label: string;
  value: RowFilterValue;
  counts: Record<RowFilterValue, number>;
  onChange: (v: RowFilterValue) => void;
}) {
  const options = ROW_FILTERS.filter((o) => o.id === "all" || counts[o.id] > 0);
  if (options.length < 3) return null;
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = Math.max(
      0,
      options.findIndex((o) => o.id === value),
    );
    const last = options.length - 1;
    const keys: Record<string, number> = { ArrowRight: i === last ? 0 : i + 1, ArrowDown: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, ArrowUp: i === 0 ? last : i - 1, Home: 0, End: last };
    const next = keys[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onChange(options[next].id);
    e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]")[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="inline-flex max-w-full flex-wrap self-start rounded-lg bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          tabIndex={value === o.id ? 0 : -1}
          onClick={() => onChange(o.id)}
          className={cn(
            "h-8 rounded-md px-3 text-xs font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            value === o.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label} <span className="tabular">{counts[o.id].toLocaleString("en-IN")}</span>
        </button>
      ))}
    </div>
  );
}
