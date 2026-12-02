/*

Author : Rajveer Sharma
Date : 19 Nov 2026
@ Nxtwave

*/

"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { SectionCard } from "@/common/components/section-card";
import { Button } from "@/common/ui/button";
import { formatDate } from "@/common/lib/dates";
import { attendanceApi } from "@nxtone/attendance-ui/api";
import type { CalendarImportResult, CalendarImportRow } from "@nxtone/attendance-ui/types";
import { ConfirmRow } from "./import-attendance";
import {
  ACTION,
  Badge,
  Code,
  Count,
  FilePicker,
  FormatRules,
  Notice,
  RecheckStatus,
  RowFilter,
  RowNotes,
  SampleLink,
  previewTableWrap,
  rechecking,
  stickyHead,
  td,
  th,
  theadRow,
  useRowFilter,
  type RowGroup,
} from "./import-ui";

const TYPE_LABEL: Record<string, string> = { working: "Working", holiday: "Holiday", exam: "Exam", exam_prep: "Exam preparation", event: "Event" };
const rowGroup = (r: CalendarImportRow): RowGroup => (r.action === "error" ? "error" : r.action === "unchanged" ? "same" : "change");
const NO_ROWS: CalendarImportRow[] = [];

/** Calendar sheet import (ported from the attendance dashboard). Entries are matched by date and Applies To. */
export function ImportCalendar() {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CalendarImportResult | null>(null);
  const [skipErrors, setSkipErrors] = useState(false);
  const [done, setDone] = useState<React.ReactNode>(null);

  const reset = () => {
    setFile(null);
    setPreview(null);
    setSkipErrors(false);
    if (inputRef.current) inputRef.current.value = "";
  };
  const check = useMutation({ mutationFn: (f: File) => attendanceApi.importCalendar(f), onSuccess: setPreview });
  const save = useMutation({
    mutationFn: () => attendanceApi.importCalendar(file!, { commit: true, skipErrors }),
    onSuccess: (res) => {
      setDone(
        <>
          {`Imported ${res.file_name}: ${res.summary.new} new, ${res.summary.updated} updated${res.summary.errors ? `, ${res.summary.errors} row(s) with errors skipped` : ""}. `}
          Find this upload and its entries under{" "}
          <Link href="/attendance/calendar?tab=history" className="font-semibold underline underline-offset-2">
            DSA attendance › Calendar › Import history
          </Link>
          .
        </>,
      );
      reset();
      // Calendar entries change which days count, so refresh every attendance view.
      void queryClient.invalidateQueries({ queryKey: ["attendance"] });
    },
  });

  const s = preview?.summary;
  const toSave = s ? s.new + s.updated : 0;
  const error = check.error ?? save.error;
  const rows = useRowFilter(preview?.rows ?? NO_ROWS, rowGroup);

  return (
    <SectionCard
      title="Import Calendar"
      description="Entries are matched by date and Applies To, so uploading the same file again changes nothing. Attendance marks are never deleted."
      action={<SampleLink kind="calendar" />}
      bodyClassName="flex flex-col gap-3"
    >
      <FormatRules
        rows={[
          {
            term: "Columns",
            detail: (
              <>
                Upload a .xlsx or .csv file (max 10 MB) with columns <Code>Date</Code>, <Code>Day Type</Code>, <Code>Applies To</Code>, <Code>Label</Code> and optional <Code>Counts</Code>.
              </>
            ),
          },
          {
            term: "Values",
            detail: (
              <span className="flex flex-col gap-0.5">
                <span>
                  Day Type: <Code>Working</Code>, <Code>Holiday</Code>, <Code>Exam</Code>, <Code>Exam Preparation</Code> or <Code>Event</Code>
                </span>
                <span>
                  Applies To: <Code>All</Code>, <Code>BITS</Code> or <Code>CDU</Code>
                </span>
                <span>
                  Counts: <Code>Yes</Code>/<Code>No</Code>, for events
                </span>
              </span>
            ),
          },
        ]}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <FilePicker
          inputRef={inputRef}
          file={file}
          label="Calendar sheet"
          onPick={(f) => {
            setFile(f);
            setPreview(null);
            setDone(null);
            check.reset();
            save.reset();
          }}
        />
        <div className="flex gap-2">
          <Button variant={file && !preview ? "default" : "outline"} className="h-10 px-4" disabled={!file || check.isPending} onClick={() => file && check.mutate(file)}>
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
            <div className="flex flex-wrap gap-2">
              <Count label="Rows" n={s.total} tone="neutral" />
              <Count label="New" n={s.new} tone="green" />
              <Count label="Update" n={s.updated} tone="blue" />
              <Count label="Unchanged" n={s.unchanged} tone="neutral" />
              <Count label="Errors" n={s.errors} tone="red" />
              {s.warnings > 0 ? <Count label="Warnings" n={s.warnings} tone="amber" /> : null}
            </div>

            <RowFilter label="Show rows" value={rows.value} counts={rows.counts} onChange={rows.onChange} />
            <div className={previewTableWrap}>
              <table className="w-full min-w-[760px] text-sm">
                <thead className={stickyHead}>
                  <tr className={theadRow}>
                    <th className={th}>Row</th>
                    <th className={th}>Date</th>
                    <th className={th}>Type</th>
                    <th className={th}>Applies to</th>
                    <th className={th}>Label</th>
                    <th className={th}>Counts</th>
                    <th className={th}>Result</th>
                    <th className={th}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.shown.map((r) => (
                    <tr key={r.row} className={`border-t border-border align-top ${r.action === "error" ? "bg-red-50/40 dark:bg-red-950/20" : ""}`}>
                      <td className={`${td} text-muted-foreground tabular`}>{r.row}</td>
                      <td className={`${td} whitespace-nowrap`}>{/^\d{4}-\d{2}-\d{2}$/.test(r.date) ? formatDate(r.date) : r.date || "—"}</td>
                      <td className={td}>{TYPE_LABEL[r.day_type] ?? (r.day_type || "—")}</td>
                      <td className={td}>{r.applies_to === "ALL" ? "All" : r.applies_to || "—"}</td>
                      <td className={td}>{r.label || "—"}</td>
                      {/* Whether the day counts toward attendance: working always, holiday / exam / exam preparation never, events as the sheet says. */}
                      <td className={td}>{r.action === "error" ? "—" : r.counts ? "Yes" : "No"}</td>
                      <td className={td}>
                        <Badge tone={ACTION[r.action].tone}>{ACTION[r.action].label}</Badge>
                      </td>
                      <td className={`${td} text-xs`}>
                        <RowNotes errors={r.errors} warnings={r.warnings} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ConfirmRow
            hasErrors={s.errors > 0}
            canUnlock={toSave > 0}
            skipErrors={skipErrors}
            onSkipErrors={setSkipErrors}
            partial={false}
            skipText={`Skip the ${s.errors} row(s) with errors and import the rest`}
            disabled={toSave === 0 || (s.errors > 0 && !skipErrors) || save.isPending || check.isPending}
            onCancel={reset}
            onConfirm={() => save.mutate()}
            label={save.isPending ? "Importing…" : toSave === 0 ? "Nothing to import" : `Import ${toSave} entr${toSave === 1 ? "y" : "ies"}`}
          />
        </>
      ) : null}
    </SectionCard>
  );
}
