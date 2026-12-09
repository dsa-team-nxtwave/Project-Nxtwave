/*

Author : Rajveer Sharma
Date : 9 Dec 2026
@ Nxtwave

*/

"use client";

import { Download, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createWeeklyCodingTest, uploadCodingResults } from "@/modules/tests/actions";
import type { UploadCheck } from "@/modules/tests/data";
import { Button } from "@/common/ui/button";

const input =
  "h-10 rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/** Create a weekly coding test (every level); its results are added on the test's page. */
export function NewCodingTestForm({ suggestedName, today }: { suggestedName: string; today: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(suggestedName);
  const [heldOn, setHeldOn] = useState(today);

  return (
    <form
      aria-label="Create a weekly coding test"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await createWeeklyCodingTest({ name, heldOn });
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success(`${name.trim()} created. Add its results from an Excel sheet.`);
          router.push(`/tests/${result.testId}`);
        });
      }}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
    >
      <h2 className="text-base font-semibold">Create a Weekly Coding Test</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} className={`${input} w-60`} required />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Held on
          <input type="date" value={heldOn} max={today} onChange={(e) => setHeldOn(e.target.value)} className={input} required />
        </label>
        <Button type="submit" className="ml-auto h-10" disabled={pending || !name.trim() || !heldOn}>
          {pending ? "Creating…" : "Create"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Every level takes it. After creating it, open the test and use Add test results to upload the scores from Excel.</p>
    </form>
  );
}

// ---------------------------------------------------------------- reading a sheet

type Cell = string | number | boolean | Date | null | undefined;
const NIAT = /^N\d{2}H\d{2}[AB]\d{4}$/i;
const text = (c: Cell) => (c === null || c === undefined ? "" : c instanceof Date ? c.toISOString() : String(c)).trim();
const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** A CSV file's rows (quoted cells, commas and line breaks inside quotes, a UTF-8 BOM). */
function parseCsv(src: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  src = src.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

type Sheet = { file: string; headers: string[]; body: Cell[][]; idCol: number; nameCol: number; scoreCol: number; statusCol: number };

/** Which columns hold the NIAT ID, name, score and attempted/absent (the template, a Topin export or a plain sheet). */
function readTable(file: string, table: Cell[][]): Sheet | string {
  const rows = table.filter((r) => r.some((c) => text(c)));
  const [head, ...body] = rows;
  if (!head || !body.length) return `${file} has no rows.`;
  const headers = head.map(text);
  const n = headers.map(norm);
  const idCol = n.findIndex((_, i) => {
    const vals = body.map((r) => text(r[i])).filter(Boolean);
    return vals.length > 0 && vals.filter((v) => NIAT.test(v)).length >= vals.length / 2;
  });
  const nameCol = n.findIndex((h) => ["name", "student name", "full name", "candidate name", "student"].includes(h));
  const pick = (names: string[]) => {
    for (const want of names) {
      const i = n.indexOf(want);
      if (i >= 0) return i;
    }
    return -1;
  };
  let scoreCol = pick(["overall candidate score", "coding user score", "score", "total score", "marks", "total marks", "total"]);
  if (scoreCol < 0) scoreCol = n.findIndex((h) => /score|marks/.test(h) && !/max|total score|cut off/.test(h));
  const statusCol = pick(["attempt status", "present", "attendance", "status"]);
  if (idCol < 0 && nameCol < 0) return `${file}: no NIAT ID or name column found.`;
  if (scoreCol < 0) return `${file}: no score column found (looked for "Score" or "Marks").`;
  return { file, headers, body, idCol, nameCol, scoreCol, statusCol };
}

async function readFile(f: File): Promise<Sheet | string> {
  if (/\.csv$/i.test(f.name)) return readTable(f.name, parseCsv(await f.text()));
  if (/\.xlsx$/i.test(f.name)) {
    try {
      const { readSheet } = await import("read-excel-file/browser");
      return readTable(f.name, (await readSheet(f)) as Cell[][]);
    } catch {
      return `${f.name} couldn't be read as an Excel file.`;
    }
  }
  return `${f.name}: upload an Excel (.xlsx) or CSV file.`;
}

const ABSENT = /^(not[ _]?attempted|absent|a|no|false|0|not present)$/i;

function rowsOf(s: Sheet) {
  return s.body.map((r) => {
    const cell = r[s.scoreCol];
    const raw = text(cell);
    const score = typeof cell === "number" ? cell : raw === "" || Number.isNaN(Number(raw)) ? null : Number(raw);
    const status = s.statusCol >= 0 ? text(r[s.statusCol]) : "";
    return {
      niatId: s.idCol >= 0 ? text(r[s.idCol]) : "",
      name: s.nameCol >= 0 ? text(r[s.nameCol]) : "",
      score,
      present: score !== null && !ABSENT.test(status),
    };
  });
}

// ---------------------------------------------------------------- adding results

export type TemplateRow = { niatId: string; name: string; college: string; score: number | null };

/**
 * Add a coding test's results (admins, super admins and Senior SDIs): download the Excel template (every student, with
 * the scores already entered), fill in the scores and upload it; a Topin export works too. "Check" shows who matched
 * before anything is saved. Students not in the sheet keep their results.
 */
export function AddResults({ testId, testName, students, scoreLabel, max }: { testId: string; testName: string; students: TemplateRow[]; scoreLabel: string; max: number | undefined }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [check, setCheck] = useState<UploadCheck | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [open, setOpen] = useState(false);

  async function template() {
    const { default: writeXlsxFile } = await import("write-excel-file/browser");
    const head = ["NIAT ID", "Name", "College", max ? `${scoreLabel} (out of ${max})` : scoreLabel].map((value) => ({ value, fontWeight: "bold" as const, textColor: "#FFFFFF", backgroundColor: "#1F4E79" }));
    const body = [...students]
      .sort((a, b) => a.college.localeCompare(b.college) || a.name.localeCompare(b.name))
      .map((s) => [{ value: s.niatId }, { value: s.name }, { value: s.college }, s.score === null ? null : { value: s.score, type: Number }]);
    await writeXlsxFile([{ sheet: "Results", data: [head, ...body], columns: [{ width: 15 }, { width: 32 }, { width: 10 }, { width: 18 }], stickyRowsCount: 1 }]).toFile(`${testName} - results template.xlsx`);
  }

  async function choose(files: FileList | null) {
    setCheck(null);
    const read: Sheet[] = [];
    for (const f of Array.from(files ?? [])) {
      const s = await readFile(f);
      if (typeof s === "string") toast.error(s);
      else read.push(s);
    }
    setSheets(read);
  }

  function send(commit: boolean) {
    startTransition(async () => {
      const result = await uploadCodingResults(testId, { rows: sheets.flatMap(rowsOf), commit });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setCheck(result.check);
      if (commit) {
        toast.success(`Saved ${result.check.matched} results (${result.check.absent} absent).`);
        setSheets([]);
        setCheck(null);
        setInputKey((k) => k + 1);
        setOpen(false);
        router.refresh();
      }
    });
  }

  if (!open)
    return (
      <div className="flex justify-end">
        <Button type="button" className="h-10" onClick={() => setOpen(true)}>
          <Upload className="size-4" aria-hidden />
          Add test results
        </Button>
      </div>
    );

  return (
    <section aria-label="Add test results" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Add Test Results</h2>
          <p className="text-xs text-muted-foreground">
            1. Download the template (every student, with the scores already entered). 2. Fill in the {scoreLabel.toLowerCase()}s in Excel; leave a cell blank if the student was absent. 3. Upload it. A Topin export works too.
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="h-10" onClick={() => void template()}>
            <Download className="size-4" aria-hidden />
            Download template
          </Button>
          <Button type="button" variant="ghost" className="h-10" onClick={() => setOpen(false)}>
            Close
          </Button>
        </div>
      </div>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Results sheet (Excel .xlsx or CSV)
        <input
          key={inputKey}
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          multiple
          onChange={(e) => void choose(e.target.files)}
          className={`${input} w-96 max-w-full py-1.5 file:mr-2 file:rounded file:border-0 file:bg-muted file:px-2 file:text-xs`}
        />
      </label>

      {sheets.length ? (
        <ul className="flex flex-col gap-1.5 text-[13px]">
          {sheets.map((s, i) => (
            <li key={s.file} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-surface-subtle px-3 py-2">
              <span className="font-semibold">{s.file}</span>
              <span className="text-muted-foreground">{s.body.length} rows</span>
              <span className="text-muted-foreground">Student by: {s.idCol >= 0 ? `NIAT ID (${s.headers[s.idCol]})` : `name (${s.headers[s.nameCol]})`}</span>
              <label className="flex items-center gap-1.5 text-muted-foreground">
                Score column
                <select
                  value={s.scoreCol}
                  onChange={(e) => {
                    setCheck(null);
                    setSheets((prev) => prev.map((x, j) => (j === i ? { ...x, scoreCol: Number(e.target.value) } : x)));
                  }}
                  className="h-8 rounded-md border border-input bg-background px-2 text-[13px] text-foreground"
                >
                  {s.headers.map((h, j) => (
                    <option key={j} value={j}>
                      {h || `Column ${j + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            </li>
          ))}
        </ul>
      ) : null}

      {check ? (
        <div className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2.5 text-[13px]">
          <p>
            <strong>{check.matched}</strong> students matched · <strong>{check.matched - check.absent}</strong> with a score · <strong>{check.absent}</strong> absent
            {check.repeats ? ` · ${check.repeats} listed more than once (best score kept)` : ""}
            {check.unmatched.length ? (
              <>
                {" "}
                · <strong className="text-warning">{check.unmatched.length} not matched</strong> (left out)
              </>
            ) : null}
          </p>
          {check.unmatched.length ? (
            <details>
              <summary className="cursor-pointer text-primary">Show rows that didn&apos;t match</summary>
              <ul className="mt-1.5 max-h-56 overflow-y-auto text-muted-foreground">
                {check.unmatched.map((u, i) => (
                  <li key={i}>
                    {u.name || "(blank)"} — {u.reason}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button type="button" variant={check ? "outline" : "default"} className="h-10" disabled={pending || !sheets.length} onClick={() => send(false)}>
          {pending && !check ? "Checking…" : "Check"}
        </Button>
        {check ? (
          <Button type="button" className="h-10" disabled={pending} onClick={() => send(true)}>
            {pending ? "Saving…" : `Save ${check.matched} results`}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
