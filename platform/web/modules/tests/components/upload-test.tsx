/*

Author : Rajveer Sharma
Date : 9 Dec 2026
@ Nxtwave

*/

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { uploadTestSheet } from "@/modules/tests/actions";
import type { UploadCheck } from "@/modules/tests/data";
import { Button } from "@/common/ui/button";
import { Dropdown } from "@/common/components/dropdown";

const input =
  "h-10 rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

const NIAT = /^N\d{2}H\d{2}[AB]\d{4}$/i;

/** A CSV file's rows (quoted cells, commas and line breaks inside quotes, a UTF-8 BOM). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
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
  return rows.filter((r) => r.some((x) => x.trim()));
}

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

type Sheet = {
  file: string;
  headers: string[];
  body: string[][];
  idCol: number;
  nameCol: number;
  scoreCol: number;
  statusCol: number;
};

/** Which columns hold the NIAT ID, name, score and attempted/absent (Topin exports and plain sheets). */
function readSheet(file: string, text: string): Sheet | string {
  const [head, ...body] = parseCsv(text);
  if (!head || !body.length) return `${file} has no rows.`;
  const headers = head.map((h) => h.trim());
  const n = headers.map(norm);
  const idCol = n.findIndex((_, i) => {
    const vals = body.map((r) => (r[i] ?? "").trim()).filter(Boolean);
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
  if (scoreCol < 0) return `${file}: no score column found (looked for "score", "marks" or "overall_candidate_score").`;
  return { file, headers, body, idCol, nameCol, scoreCol, statusCol };
}

const ABSENT = /^(not[ _]?attempted|absent|a|no|false|0|not present)$/i;

function rowsOf(s: Sheet) {
  return s.body.map((r) => {
    const raw = (r[s.scoreCol] ?? "").trim();
    const score = raw === "" || Number.isNaN(Number(raw)) ? null : Number(raw);
    const status = s.statusCol >= 0 ? (r[s.statusCol] ?? "").trim() : "";
    return {
      niatId: s.idCol >= 0 ? (r[s.idCol] ?? "").trim() : "",
      name: s.nameCol >= 0 ? (r[s.nameCol] ?? "").trim() : "",
      score,
      present: score !== null && !ABSENT.test(status),
    };
  });
}

/**
 * Upload a test (admins, super admins and Senior SDIs): a name, the day it was held, the result format and one or more
 * CSV sheets (a Topin export works as it is). "Check sheet" shows who matched before anything is saved.
 */
export function UploadTestForm({ formats, suggestedName, today }: { formats: { id: string; name: string; version: number }[]; suggestedName: string; today: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(suggestedName);
  const [heldOn, setHeldOn] = useState(today);
  const [formatId, setFormatId] = useState((formats.find((f) => /coding|topin/i.test(f.name)) ?? formats[0])?.id ?? "");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [check, setCheck] = useState<UploadCheck | null>(null);
  const [inputKey, setInputKey] = useState(0);

  async function choose(files: FileList | null) {
    setCheck(null);
    const read: Sheet[] = [];
    for (const f of Array.from(files ?? [])) {
      const s = readSheet(f.name, await f.text());
      if (typeof s === "string") {
        toast.error(s);
        continue;
      }
      read.push(s);
    }
    setSheets(read);
  }

  const setScoreCol = (i: number, col: number) => {
    setCheck(null);
    setSheets((prev) => prev.map((s, j) => (j === i ? { ...s, scoreCol: col } : s)));
  };

  function send(commit: boolean) {
    startTransition(async () => {
      const rows = sheets.flatMap(rowsOf);
      const result = await uploadTestSheet({ name, heldOn, formatId, rows, commit });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setCheck(result.check);
      if (commit && result.testId) {
        toast.success(`${name.trim()} uploaded: ${result.check.matched} students (${result.check.absent} absent).`);
        setSheets([]);
        setCheck(null);
        setInputKey((k) => k + 1);
        router.push(`/tests/${result.testId}`);
      }
    });
  }

  const ready = !!(sheets.length && name.trim() && heldOn && formatId);

  return (
    <form
      aria-label="Upload a test"
      onSubmit={(e) => {
        e.preventDefault();
        send(false);
      }}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
    >
      <div>
        <h2 className="text-base font-semibold">Upload a Test</h2>
        <p className="text-xs text-muted-foreground">
          A CSV with a score per student (a Topin export works as it is). Students are matched by NIAT ID, or by name when there is none. Every level sees the test; admins, super admins and Senior SDIs can correct a result afterwards.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Name
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setCheck(null);
            }}
            className={`${input} w-56`}
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Held on
          <input type="date" value={heldOn} max={today} onChange={(e) => setHeldOn(e.target.value)} className={input} required />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Result format
          <Dropdown
            value={formatId}
            onValueChange={(v) => {
              setFormatId(v);
              setCheck(null);
            }}
            options={formats.map((f) => ({ value: f.id, label: `${f.name} · v${f.version}` }))}
            searchPlaceholder="Search formats…"
            className="w-full"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Sheet (CSV, one or more)
          <input key={inputKey} type="file" accept=".csv,text/csv" multiple onChange={(e) => void choose(e.target.files)} className={`${input} w-72 py-1.5 file:mr-2 file:rounded file:border-0 file:bg-muted file:px-2 file:text-xs`} />
        </label>
      </div>

      {sheets.length ? (
        <ul className="flex flex-col gap-1.5 text-[13px]">
          {sheets.map((s, i) => (
            <li key={s.file} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-surface-subtle px-3 py-2">
              <span className="font-semibold">{s.file}</span>
              <span className="text-muted-foreground">{s.body.length} rows</span>
              <span className="text-muted-foreground">Student by: {s.idCol >= 0 ? `NIAT ID (${s.headers[s.idCol]})` : `name (${s.headers[s.nameCol]})`}</span>
              <label className="flex items-center gap-1.5 text-muted-foreground">
                Score column
                <select value={s.scoreCol} onChange={(e) => setScoreCol(i, Number(e.target.value))} className="h-8 rounded-md border border-input bg-background px-2 text-[13px] text-foreground">
                  {s.headers.map((h, j) => (
                    <option key={j} value={j}>
                      {h || `Column ${j + 1}`}
                    </option>
                  ))}
                </select>
              </label>
              {s.statusCol >= 0 ? <span className="text-muted-foreground">Absent from: {s.headers[s.statusCol]}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {check ? (
        <div className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2.5 text-[13px]">
          <p>
            <strong>{check.matched}</strong> students matched · <strong>{check.matched - check.absent}</strong> with a score ({check.scoreField}) · <strong>{check.absent}</strong> absent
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
        <Button type="submit" variant={check ? "outline" : "default"} className="h-10" disabled={pending || !ready}>
          {pending && !check ? "Checking…" : "Check sheet"}
        </Button>
        {check ? (
          <Button type="button" className="h-10" disabled={pending || !ready} onClick={() => send(true)}>
            {pending ? "Uploading…" : `Upload ${check.matched} results`}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
