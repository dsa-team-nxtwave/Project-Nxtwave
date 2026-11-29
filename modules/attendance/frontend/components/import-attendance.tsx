/*

Author : Rajveer Sharma
Date : 19 Nov 2026
@ Nxtwave

*/

"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CalendarPlus, Check, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Dropdown } from "@/common/components/dropdown";
import { SectionCard } from "@/common/components/section-card";
import { Button } from "@/common/ui/button";
import { formatDate } from "@/common/lib/dates";
import { cn } from "@/common/lib/utils";
import { attendanceApi } from "@nxtone/attendance-ui/api";
import type { AttendanceImportResult, AttendanceImportRow, MissingDate } from "@nxtone/attendance-ui/types";
import {
  Badge,
  CATEGORY,
  Code,
  Count,
  FilePicker,
  FormatRules,
  Notice,
  RecheckStatus,
  RowFilter,
  RowNotes,
  SampleLink,
  control,
  formatDay,
  previewTableWrap,
  rechecking,
  stickyHead,
  td,
  th,
  theadRow,
  useRowFilter,
  type RowGroup,
  type Tone,
} from "./import-ui";
import { STICKY_ACTION_BAR } from "./states";

const STATUS: Record<AttendanceImportRow["status"], { label: string; tone: Tone }> = {
  update: { label: "Will update", tone: "blue" },
  unchanged: { label: "No change", tone: "neutral" },
  error: { label: "Error", tone: "red" },
};
const rowGroup = (r: AttendanceImportRow): RowGroup => (r.status === "error" ? "error" : r.status === "update" ? "change" : "same");

/** Errors that block Confirm unless the admin chooses to skip them. */
export const attendanceHasErrors = (p: AttendanceImportResult) => p.summary.error_rows > 0 || p.header_errors.length > 0 || p.bad_columns.length > 0;

/** The admin's mapping of unsupported values to Present or Absent. */
export type ValueMap = Record<string, "P" | "A">;

/** "and 2 internship / registration period(s)" for the saved message; "" when none. */
export const periodsSaved = (n: number) => (n > 0 ? ` and ${n} internship / registration period${n === 1 ? "" : "s"}` : "");

/** Ported from the attendance dashboard's Import attendance card. Saves marks only, for existing students. */
export function ImportAttendance() {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<AttendanceImportResult | null>(null);
  const [columnDates, setColumnDates] = useState<Record<number, string>>({});
  const [valueMap, setValueMap] = useState<ValueMap>({});
  const [skipErrors, setSkipErrors] = useState(false);
  const [done, setDone] = useState("");

  const reset = () => {
    setFile(null);
    setPreview(null);
    setColumnDates({});
    setValueMap({});
    setSkipErrors(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const check = useMutation({
    mutationFn: (v: { file: File; columnDates: Record<number, string>; valueMap: ValueMap }) => attendanceApi.importAttendance(v.file, { columnDates: v.columnDates, valueMap: v.valueMap }),
    onSuccess: setPreview,
  });
  const recheck = (cd: Record<number, string>) => {
    setColumnDates(cd);
    if (file) check.mutate({ file, columnDates: cd, valueMap });
  };
  const remap = (vm: ValueMap) => {
    setValueMap(vm);
    if (file) check.mutate({ file, columnDates, valueMap: vm });
  };
  const save = useMutation({
    mutationFn: () => attendanceApi.importAttendance(file!, { commit: true, skipErrors, columnDates, valueMap }),
    onSuccess: (res) => {
      setDone(`Imported ${res.file_name}: saved ${res.saved} mark(s) for ${res.summary.students_affected} student(s)${periodsSaved(res.summary.periods_to_save)}.`);
      reset();
      void queryClient.invalidateQueries({ queryKey: ["attendance"] });
    },
  });

  const s = preview?.summary;
  const hasErrors = !!preview && attendanceHasErrors(preview);
  const error = check.error ?? save.error;
  const nothing = !!s && s.records_to_update === 0 && s.periods_to_save === 0;
  const partial = !!preview && preview.unsupported.length > 0;

  return (
    <SectionCard
      title="Import attendance"
      description="Saves marks only, for students who already exist. To add or update students too, use Import students."
      action={<SampleLink kind="attendance" />}
      bodyClassName="flex flex-col gap-3"
    >
      <FormatRules
        rows={[
          {
            term: "Columns",
            detail: (
              <>
                Takes the same sheet: <Code>NIAT ID</Code>, <Code>Student Name</Code>, <Code>Degree</Code>, <Code>Section</Code>, <Code>Hall No.</Code>, <Code>Level</Code>, then one column per
                date; only NIAT ID and the date columns are required.
              </>
            ),
          },
          {
            term: "Date headers",
            detail: (
              <>
                <Code>19-Aug-2026</Code>, <Code>19-Aug-26</Code>, <Code>19/08/2026</Code> or <Code>2026-08-19</Code>
              </>
            ),
          },
          {
            term: "Values",
            detail: (
              <span className="flex flex-col gap-1">
                <span>
                  <Code>Present</Code>, <Code>Absent</Code>, <Code>P</Code>, <Code>A</Code>, <Code>1</Code> or <Code>0</Code>, plus:
                </span>
                <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <Badge tone={CATEGORY.INTERNSHIP.tone}>{CATEGORY.INTERNSHIP.label}</Badge> (saved as Present)
                </span>
                <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <Badge tone={CATEGORY.REGISTRATION_PENDING.tone}>{CATEGORY.REGISTRATION_PENDING.label}</Badge> (saved as Absent)
                </span>
              </span>
            ),
          },
          {
            term: "Rules",
            detail: (
              <>
                Blank cells change nothing. Any other value (like <Code>#REF!</Code>) is listed in the preview and not saved unless you map it.
              </>
            ),
          },
        ]}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <FilePicker
          inputRef={inputRef}
          file={file}
          label="DSA attendance sheet"
          onPick={(f) => {
            setFile(f);
            setPreview(null);
            setColumnDates({});
            setValueMap({});
            setDone("");
            check.reset();
            save.reset();
          }}
        />
        <div className="flex gap-2">
          <Button
            variant={file && !preview ? "default" : "outline"}
            className="h-10 px-4"
            disabled={!file || check.isPending}
            onClick={() => file && check.mutate({ file, columnDates, valueMap })}
          >
            {check.isPending ? "Checking…" : "Check file"}
          </Button>
          {file || preview ? (
            <Button variant="ghost" className="h-10" onClick={reset}>
              Cancel
            </Button>
          ) : null}
        </div>
      </div>

      {/* Always mounted, so the success message is announced when it appears. */}
      <div role="status" aria-live="polite" className="empty:-mt-3">
        {done ? (
          <Notice tone="green" icon={CheckCircle2}>
            {done}
          </Notice>
        ) : null}
      </div>
      {error ? (
        <Notice tone="red" role="alert" icon={AlertCircle}>
          {error.message}
        </Notice>
      ) : null}

      {preview && s ? (
        <>
          <RecheckStatus pending={check.isPending} />
          <div aria-busy={check.isPending} className={rechecking(check.isPending)}>
            <AttendancePreview
              source="attendance"
              preview={preview}
              columnDates={columnDates}
              onColumnDates={recheck}
              valueMap={valueMap}
              onValueMap={remap}
              pending={check.isPending}
            />
          </div>
          <ConfirmRow
            hasErrors={hasErrors}
            canUnlock={!nothing}
            skipErrors={skipErrors}
            onSkipErrors={setSkipErrors}
            partial={partial}
            disabled={nothing || (hasErrors && !skipErrors) || save.isPending || check.isPending}
            onCancel={reset}
            onConfirm={() => save.mutate()}
            label={save.isPending ? "Importing…" : nothing ? "Nothing to import" : partial ? "Continue with valid data" : "Confirm import"}
          />
        </>
      ) : null}
    </SectionCard>
  );
}

/** The bottom row of a preview: skip-errors choice and the confirm button. */
export function ConfirmRow({
  hasErrors,
  canUnlock = true,
  skipErrors,
  onSkipErrors,
  partial,
  disabled,
  label,
  onCancel,
  onConfirm,
  skipText = "Skip the rows and columns with errors and import the rest",
}: {
  hasErrors: boolean;
  /** False when ticking the skip box still leaves nothing to import, so the "Confirm unlocks" hint would be wrong. */
  canUnlock?: boolean;
  skipErrors: boolean;
  onSkipErrors: (v: boolean) => void;
  partial: boolean;
  disabled: boolean;
  label: string;
  onCancel: () => void;
  onConfirm: () => void;
  skipText?: string;
}) {
  return (
    // Sticks to the bottom of the screen while the preview scrolls, so Confirm is always in reach.
    <div className={cn(STICKY_ACTION_BAR, "sm:flex-row sm:items-center sm:justify-between")}>
      {hasErrors ? (
        <div className="flex flex-col gap-0.5">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={skipErrors} onChange={(e) => onSkipErrors(e.target.checked)} />
            {skipText}
          </label>
          {!skipErrors && canUnlock ? <span className="pl-6 text-xs text-muted-foreground">Confirm unlocks once you tick this, or fix the sheet and check it again.</span> : null}
        </div>
      ) : (
        <span className="text-sm text-muted-foreground">
          {partial ? "Unsupported values above will not be saved. Map them, or continue with the valid data." : "No errors found. Nothing is saved until you confirm."}
        </span>
      )}
      <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:shrink-0 sm:flex-row">
        <Button variant="outline" className="h-10 w-full sm:w-auto" onClick={onCancel}>
          Cancel
        </Button>
        <Button className="h-auto min-h-10 w-full px-4 py-2 text-balance whitespace-normal sm:w-auto sm:max-w-md" disabled={disabled} onClick={onConfirm}>
          {label}
        </Button>
      </div>
    </div>
  );
}

/**
 * The attendance part of an import preview: dates read, counts, column problems (with a date
 * picker for unreadable headers), missing-date suggestions and one row per student. Shared by
 * both import cards. onColumnDates re-runs the preview; it also refreshes it after calendar
 * entries are saved.
 */
export function AttendancePreview({
  preview,
  columnDates,
  onColumnDates,
  valueMap,
  onValueMap,
  source,
  pending = false,
}: {
  /** The import tab, recorded with calendar entries saved from this preview. */
  source: "attendance" | "students";
  preview: AttendanceImportResult;
  columnDates: Record<number, string>;
  onColumnDates: (next: Record<number, string>) => void;
  valueMap: ValueMap;
  onValueMap: (next: ValueMap) => void;
  /** A re-check is running: the re-check buttons say so. */
  pending?: boolean;
}) {
  const queryClient = useQueryClient();
  const s = preview.summary;
  const given = Object.entries(columnDates);
  const rows = useRowFilter(preview.rows, rowGroup);
  // ISO dates sort as text; the full list below keeps the sheet's column order.
  const sorted = [...preview.dates].sort();

  return (
    <>
      <div className="rounded-lg bg-surface-subtle px-3.5 py-2.5 text-sm ring-1 ring-border ring-inset">
        <div>
          <span className="text-muted-foreground">File:</span> <b>{preview.file_name}</b>
        </div>
        <div>
          <span className="text-muted-foreground">Dates:</span>{" "}
          {sorted.length ? (
            <>
              <b className="tabular">{sorted.length}</b> · {formatDate(sorted[0])}
              {sorted.length > 1 ? ` – ${formatDate(sorted[sorted.length - 1])}` : null}
            </>
          ) : (
            "none"
          )}
        </div>
        {preview.dates.length > 1 ? (
          <details className="mt-1">
            <summary className="w-fit cursor-pointer rounded text-xs font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Show all dates</summary>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {preview.dates.map((d, i) => (
                <Badge tone="neutral" key={`${d}-${i}`}>
                  {formatDate(d)}
                </Badge>
              ))}
            </div>
          </details>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <Count label="Rows" n={s.rows} tone="neutral" />
        <Count label="Students affected" n={s.students_affected} tone="blue" />
        <Count label="Marks to save" n={s.records_to_update} tone="blue" />
        <Count label="Already the same" n={s.unchanged_records} tone="neutral" />
        <Count label="Blank cells (no change)" n={s.blank_cells} tone="neutral" />
        {s.skipped_cells > 0 ? <Count label="Skipped cells" n={s.skipped_cells} tone="amber" /> : null}
        <Count label="Error rows" n={s.error_rows} tone="red" />
        {s.periods_to_save > 0 ? <Count label="Periods to save" n={s.periods_to_save} tone="violet" /> : null}
      </div>

      <CategoriesFound preview={preview} />
      <UnsupportedValues key={preview.unsupported.map((u) => u.value).join()} preview={preview} valueMap={valueMap} onValueMap={onValueMap} pending={pending} />
      {preview.ignored_columns.length > 0 ? (
        <Notice tone="neutral" className="text-foreground">
          <b>Columns not read ({preview.ignored_columns.length}):</b> {preview.ignored_columns.map((c) => `“${c}”`).join(", ")}. They are neither a date nor a student column, so nothing in them is saved.
        </Notice>
      ) : null}

      {preview.bad_columns.map((c) => (
        <BadColumnPicker key={`${c.column}-${c.suggested}`} col={c} pending={pending} onUse={(d) => onColumnDates({ ...columnDates, [c.column]: d })} />
      ))}
      {given.length > 0 ? (
        <ul className="flex flex-col gap-1 rounded-lg px-3.5 py-2.5 text-sm ring-1 ring-border ring-inset">
          {given.map(([col, d]) => (
            <li key={col} className="flex items-center justify-between gap-2">
              <span>
                Column {Number(col) + 1} is read as <b>{formatDay(d)}</b> (date given by you).
              </span>
              <Button type="button" size="sm" variant="outline" onClick={() => onColumnDates(Object.fromEntries(given.filter(([c]) => c !== col)))}>
                Undo
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {preview.header_errors.length > 0 ? (
        <Notice tone="red">
          <ul>
            {preview.header_errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {preview.header_warnings.length > 0 ? (
        <Notice tone="amber">
          <ul>
            {preview.header_warnings.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      {preview.missing_dates.length > 0 ? (
        <MissingDateSuggestions
          key={preview.missing_dates.map((m) => m.date + m.entries.length).join()}
          missing={preview.missing_dates}
          upload={{ file_name: preview.file_name, kind: source }}
          onSaved={() => {
            void queryClient.invalidateQueries({ queryKey: ["attendance"] });
            onColumnDates(columnDates); // refresh the preview with the new calendar
          }}
        />
      ) : null}

      <RowFilter label="Show students" value={rows.value} counts={rows.counts} onChange={rows.onChange} />
      <div className={previewTableWrap}>
        <table className="w-full min-w-[640px] text-sm">
          <thead className={stickyHead}>
            <tr className={theadRow}>
              <th className={th}>Row</th>
              <th className={th}>NIAT ID</th>
              <th className={th}>Name</th>
              <th className={th}>Result</th>
              <th className={`${th} text-right`}>Marks</th>
              <th className={th}>Details</th>
            </tr>
          </thead>
          <tbody>
            {rows.shown.map((r) => (
              <tr key={r.row} className={`border-t border-border align-top ${r.status === "error" ? "bg-red-50/40 dark:bg-red-950/20" : ""}`}>
                <td className={`${td} text-muted-foreground tabular`}>{r.row}</td>
                <td className={`${td} font-mono text-xs`}>{r.niat_id || "—"}</td>
                <td className={td}>
                  {r.status !== "error" ? (
                    <Link href={`/students/${r.niat_id}`} target="_blank" className="font-semibold hover:text-primary hover:underline">
                      {r.name || r.niat_id}
                    </Link>
                  ) : (
                    r.name || "—"
                  )}
                </td>
                <td className={td}>
                  <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                </td>
                <td className={`${td} text-right tabular`}>{r.changes}</td>
                <td className={`${td} text-xs`}>
                  <RowNotes errors={r.errors} skipped={r.skipped} warnings={r.warnings} blank={r.blank} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

const PERIOD_ACTION = { new: "New", extend: "Extended", unchanged: "No change" } as const;

/** Recognised categories (Internship Period, Term 5 Registration Pending) and the periods they make. */
function CategoriesFound({ preview }: { preview: AttendanceImportResult }) {
  if (preview.categories.length === 0 && preview.periods.length === 0) return null;
  return (
    <Notice tone="violet" className="flex flex-col gap-2 text-foreground">
      <div className="font-semibold">Categories recognised</div>
      <ul className="flex flex-col gap-1">
        {preview.categories.map((c) => (
          <li key={c.category} className="flex flex-wrap items-center gap-2">
            <Badge tone={CATEGORY[c.category].tone}>{CATEGORY[c.category].label}</Badge>
            <span>
              saved as <b>{c.status === "P" ? "Present" : "Absent"}</b>: {c.cells} cell{c.cells === 1 ? "" : "s"}, {formatDate(c.from)} to {formatDate(c.to)}
            </span>
          </li>
        ))}
      </ul>
      {preview.periods.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[560px] text-xs">
            <thead>
              <tr className={theadRow}>
                <th className="px-2.5 py-2 font-medium">Student</th>
                <th className="px-2.5 py-2 font-medium">Period</th>
                <th className="px-2.5 py-2 font-medium">Dates</th>
                <th className="px-2.5 py-2 font-medium">Result</th>
              </tr>
            </thead>
            <tbody>
              {preview.periods.map((p) => (
                <tr key={`${p.niat_id}-${p.kind}-${p.start}`} className="border-t border-border">
                  <td className="px-2.5 py-1.5">
                    {p.name || p.niat_id} <span className="font-mono text-muted-foreground">{p.niat_id}</span>
                  </td>
                  <td className="px-2.5 py-1.5">{CATEGORY[p.kind].short}</td>
                  <td className="px-2.5 py-1.5">
                    {formatDate(p.start)} – {formatDate(p.end)}
                    {p.kind === "REGISTRATION_PENDING" ? (p.completed_on ? <> · completed by {formatDate(p.completed_on)}</> : <> · still pending (no end date in the sheet)</>) : null}
                  </td>
                  <td className="px-2.5 py-1.5">{PERIOD_ACTION[p.action]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Notice>
  );
}

/** Values that are not saved (like #REF!), with the reason. The admin may map each to Present or Absent and re-check. */
function UnsupportedValues({
  preview,
  valueMap,
  onValueMap,
  pending,
}: {
  preview: AttendanceImportResult;
  valueMap: ValueMap;
  onValueMap: (next: ValueMap) => void;
  pending: boolean;
}) {
  const [draft, setDraft] = useState<Record<string, "" | "P" | "A">>({});
  const chosen = Object.entries(draft).filter(([, v]) => v !== "") as [string, "P" | "A"][];
  const total = preview.unsupported.reduce((n, u) => n + u.cells, 0);
  if (preview.unsupported.length === 0 && preview.mapped.length === 0) return null;
  const code = "rounded bg-card px-1.5 py-0.5 font-mono text-xs text-foreground ring-1 ring-warning-border";

  return (
    <Notice tone="amber" className="flex flex-col gap-2 text-foreground">
      {preview.unsupported.length > 0 ? (
        <>
          <div className="font-semibold">
            Not saved: {total} cell{total === 1 ? "" : "s"} with {preview.unsupported.length} unsupported value{preview.unsupported.length === 1 ? "" : "s"}
          </div>
          <p className="text-xs text-muted-foreground">{preview.unsupported[0].reason} The rest of the sheet is still saved.</p>
          <ul className="flex flex-col gap-1.5">
            {preview.unsupported.map((u) => (
              <li key={u.value} className="flex flex-wrap items-center gap-2">
                <code className={code}>{u.value}</code>
                <span className="text-xs text-muted-foreground">
                  {u.cells} cell{u.cells === 1 ? "" : "s"}
                </span>
                <Dropdown
                  aria-label={`Map ${u.value}`}
                  className="ml-auto h-9 w-52 text-xs"
                  value={draft[u.value] ?? ""}
                  onValueChange={(v) => setDraft({ ...draft, [u.value]: v as "" | "P" | "A" })}
                  options={[
                    { value: "", label: "Leave unmarked (skip)" },
                    { value: "P", label: "Map to Present" },
                    { value: "A", label: "Map to Absent" },
                  ]}
                />
              </li>
            ))}
          </ul>
          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={chosen.length === 0 || pending}
              onClick={() => {
                onValueMap({ ...valueMap, ...Object.fromEntries(chosen) });
                setDraft({});
              }}
            >
              {pending ? "Re-checking…" : "Apply mapping and re-check"}
            </Button>
          </div>
        </>
      ) : null}
      {preview.mapped.length > 0 ? (
        <ul className="flex flex-col gap-1 border-t border-warning-border pt-2">
          {preview.mapped.map((m) => (
            <li key={m.value} className="flex items-center justify-between gap-2">
              <span>
                <code className={code}>{m.value}</code> is saved as <b>{m.status === "P" ? "Present" : "Absent"}</b> ({m.cells} cell{m.cells === 1 ? "" : "s"}, mapped by you)
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onValueMap(Object.fromEntries(Object.entries(valueMap).filter(([k]) => k.trim().toLowerCase() !== m.value.trim().toLowerCase())))}
              >
                Undo
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </Notice>
  );
}

/** An unreadable date header: its marks are read only after the admin confirms a date. */
function BadColumnPicker({ col, onUse, pending }: { col: AttendanceImportResult["bad_columns"][number]; onUse: (date: string) => void; pending: boolean }) {
  const [date, setDate] = useState(col.suggested);
  return (
    <Notice tone="red" className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <span className="flex-1">
        Column {col.column + 1} has the header <b>“{col.header}”</b>, which is not a readable date, so its marks are not read yet.
        {col.suggested ? <> Suggested date: {formatDay(col.suggested)}, the last class day before the next column.</> : null} Check the date and click Use this date.
      </span>
      <input type="date" aria-label={`Date for column ${col.column + 1}`} className={control} value={date} onChange={(e) => setDate(e.target.value)} />
      <Button type="button" className="h-10" disabled={!date || pending} onClick={() => onUse(date)}>
        {pending ? "Re-checking…" : "Use this date"}
      </Button>
    </Notice>
  );
}

const scopeLabel = (a: string) => (a === "ALL" ? "All" : a);
const KIND_LABEL: Record<string, string> = { working: "Working", holiday: "Holiday", exam: "Exam", exam_prep: "Exam preparation", event: "Event" };

/**
 * Dates between the first and last date column that have no column (Sundays left out). Only
 * suggestions: the admin picks which to save as calendar entries. Attendance marks are never changed.
 */
function MissingDateSuggestions({ missing, upload, onSaved }: { missing: MissingDate[]; upload: { file_name: string; kind: "attendance" | "students" }; onSaved: () => void }) {
  // Start with the dates that have no calendar entry yet.
  const [selected, setSelected] = useState<Set<string>>(() => new Set(missing.filter((m) => m.entries.length === 0).map((m) => m.date)));
  const [dayType, setDayType] = useState<"holiday" | "exam" | "exam_prep">("holiday");
  const [appliesTo, setAppliesTo] = useState("ALL");
  const [label, setLabel] = useState("Holiday");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const scope = dayType === "exam" && appliesTo === "ALL" ? "" : appliesTo; // exams apply to one degree
  const toggle = (d: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });
  const replacing = missing.filter((m) => selected.has(m.date) && m.entries.some((e) => e.applies_to === scope)).length;

  const save = useMutation({
    mutationFn: () =>
      attendanceApi.saveCalendarEntries(
        missing.filter((m) => selected.has(m.date)).map((m) => ({ date: m.date, applies_to: scope, day_type: dayType, label: label.trim() })),
        upload,
      ),
    onSuccess: (r) => {
      setMsg({ ok: true, text: `Saved ${r.saved} calendar entr${r.saved === 1 ? "y" : "ies"}.${r.warning ? ` ${r.warning}` : ""}` });
      onSaved();
    },
    onError: (e: Error) => setMsg({ ok: false, text: e.message }),
  });

  return (
    // Neutral, not a warning: nothing is wrong with the sheet. This saves to the calendar on its own.
    <div className="rounded-lg bg-card p-3.5 text-sm ring-1 ring-border ring-inset">
      <div className="flex items-center gap-2 font-semibold">
        <CalendarPlus className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        Optional: add these days to the calendar ({missing.length})
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        These weekdays fall between the first and last date columns but have no column (Sundays are left out). They are only suggestions: a missing column does not prove the day was a
        holiday. Nothing is saved unless you pick dates and click Save, which saves to the calendar right away, separately from Confirm import. Attendance marks are never changed here.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setSelected(new Set(missing.map((m) => m.date)))}>
          Select all
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setSelected(new Set())}>
          Select none
        </Button>
      </div>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {missing.map((m) => (
          <li key={m.date}>
            <label className="flex items-start gap-2 rounded-md px-1.5 py-1 hover:bg-muted">
              <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={selected.has(m.date)} onChange={() => toggle(m.date)} />
              <span>
                <span className="font-semibold">{formatDay(m.date)}</span>
                {m.entries.map((e) => (
                  <span key={e.applies_to} className="ml-1 text-xs text-muted-foreground">
                    · already {KIND_LABEL[e.day_type] ?? e.day_type} ({scopeLabel(e.applies_to)}){e.label ? `: ${e.label}` : ""}
                  </span>
                ))}
                {m.has_marks ? <span className="ml-1 text-xs text-warning">· has attendance marks</span> : null}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 grid gap-2 sm:grid-cols-4 sm:items-end">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Save selected as
          <Dropdown
            className="w-full"
            value={dayType}
            onValueChange={(next) => {
              const v = next as "holiday" | "exam" | "exam_prep";
              setDayType(v);
              if (v === "exam" && appliesTo === "ALL") setAppliesTo("BITS");
              if (label === "Holiday" || label === "Exam" || label === "Exam preparation") setLabel(v === "exam" ? "Exam" : v === "exam_prep" ? "Exam preparation" : "Holiday");
            }}
            options={[
              { value: "holiday", label: "Holiday" },
              { value: "exam", label: "Exam (one degree)" },
              { value: "exam_prep", label: "Exam preparation" },
            ]}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Applies to
          <Dropdown
            className="w-full"
            value={appliesTo}
            onValueChange={setAppliesTo}
            options={[
              ...(dayType !== "exam" ? [{ value: "ALL", label: "All degrees" }] : []),
              { value: "BITS", label: "BITS only" },
              { value: "CDU", label: "CDU only" },
            ]}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Label
          <input className={control} value={label} maxLength={100} onChange={(e) => setLabel(e.target.value)} />
        </label>
        <Button type="button" variant="outline" className="h-10" disabled={selected.size === 0 || !scope || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : `Save ${selected.size} date${selected.size === 1 ? "" : "s"}`}
        </Button>
      </div>
      {replacing > 0 ? (
        <p className="mt-2 text-xs text-warning">
          {replacing} selected date(s) already have a {scopeLabel(scope)} entry; it will be replaced.
        </p>
      ) : null}
      {msg ? (
        <p role="status" className={cn("mt-2 flex items-start gap-1.5 text-sm", msg.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300")}>
          {msg.ok ? <Check className="mt-0.5 size-4 shrink-0" aria-hidden /> : <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
