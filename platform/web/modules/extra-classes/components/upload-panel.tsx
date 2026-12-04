/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/common/components/confirm";
import { Button } from "@/common/ui/button";
import { applyUploadAction, previewUploadAction } from "@/modules/extra-classes/actions";
import { XC_BATCHES, xcBatchName } from "@/modules/extra-classes/batches";
import type { UploadPreview } from "@/modules/extra-classes/data";

const MAX_ROWS = 300;

function List({ title, rows, tone }: { title: string; rows: { key: string; cells: string[] }[]; tone?: "warning" }) {
  if (!rows.length) return null;
  return (
    <details className="rounded-lg border border-border bg-card" open={tone === "warning" || rows.length <= 20}>
      <summary className={`cursor-pointer px-3 py-2 text-[13px] font-semibold ${tone === "warning" ? "text-warning" : ""}`}>
        {title} ({rows.length})
      </summary>
      <div className="max-h-72 overflow-auto border-t border-border">
        <table className="w-full border-collapse text-[13px]">
          <tbody>
            {rows.slice(0, MAX_ROWS).map((r) => (
              <tr key={r.key} className="border-t border-muted first:border-t-0">
                {r.cells.map((c, i) => (
                  <td key={i} className={`px-3 py-1.5 ${i === 0 ? "font-mono text-xs text-muted-foreground" : ""}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > MAX_ROWS ? <p className="px-3 py-2 text-xs text-muted-foreground">First {MAX_ROWS} shown.</p> : null}
      </div>
    </details>
  );
}

/**
 * Admins upload the batch sheet: Check file shows what would change (added, moved, taken out, rows skipped), and
 * nothing is saved until Apply. Only the NIAT ID and Batch columns are read.
 */
export function UploadPanel() {
  const { ask, dialog } = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState<UploadPreview | null>(null);

  function check(form: FormData) {
    startTransition(async () => {
      const result = await previewUploadAction(form);
      if (result.ok) setPreview(result.preview);
      else toast.error(result.error);
    });
  }

  const changes = preview ? preview.added.length + preview.moved.length + preview.removed.length : 0;

  function apply() {
    if (!preview) return;
    ask({
      title: `Update the Extra Classes batches from ${preview.fileName}?`,
      changes: XC_BATCHES.map((b) => ({ label: `${b.name} · Batch ${b.n}`, after: `${preview.byBatch[b.n]} students` })),
      description: `${preview.added.length} added, ${preview.moved.length} moved, ${preview.removed.length} taken out${preview.problems.length ? `, ${preview.problems.length} row${preview.problems.length === 1 ? "" : "s"} skipped` : ""}. Classes already saved keep their marks.`,
      confirmLabel: "Apply",
      action: () => applyUploadAction(preview.entries),
      onSuccess: () => {
        setPreview(null);
        if (fileRef.current) fileRef.current.value = "";
      },
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <form action={check} className="flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          name="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          required
          className="text-sm file:mr-3 file:h-9 file:rounded-lg file:border file:border-input file:bg-card file:px-3 file:text-sm file:font-semibold hover:file:bg-muted"
          onChange={() => setPreview(null)}
        />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending && !preview ? "Checking…" : "Check file"}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        Columns read: <b>NIAT ID</b> and <b>Batch</b> (Batch 1 / B1 / 1 / Titan, Batch 2 = Platinum, Batch 3 = Diamond). Other columns (name, Degree,
        score, hall) are ignored. The sheet replaces the lists: anyone not in it is taken out. Only students already on the dashboard are added. Nothing
        changes until you apply.
      </p>

      {preview ? (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              <b>{preview.fileName}</b> · {preview.rows} rows ·{" "}
              {XC_BATCHES.map((b) => `${b.name} ${preview.byBatch[b.n]}`).join(" · ")}
              {preview.problems.length ? (
                <>
                  {" "}
                  · <b className="text-warning">{preview.problems.length} skipped</b>
                </>
              ) : null}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setPreview(null)} disabled={pending}>
                Cancel
              </Button>
              <Button onClick={apply} disabled={pending || !preview.entries.length || changes === 0}>
                {changes === 0 ? "Nothing to change" : `Apply ${changes} change${changes === 1 ? "" : "s"}`}
              </Button>
            </div>
          </div>
          <p className="text-[13px] text-muted-foreground">
            {preview.added.length} to add · {preview.moved.length} to move · {preview.removed.length} to take out · {preview.unchanged} already so
          </p>
          <List title="Skipped rows" tone="warning" rows={preview.problems.map((p) => ({ key: `${p.line}`, cells: [`Row ${p.line}`, p.niatId || "—", p.problem] }))} />
          <List title="To add" rows={preview.added.map((r) => ({ key: r.niatId, cells: [r.niatId, r.name, xcBatchName(r.batch)] }))} />
          <List title="To move" rows={preview.moved.map((r) => ({ key: r.niatId, cells: [r.niatId, r.name, `${xcBatchName(r.from)} → ${xcBatchName(r.to)}`] }))} />
          <List title="To take out (not in the sheet)" rows={preview.removed.map((r) => ({ key: r.niatId, cells: [r.niatId, r.name, xcBatchName(r.batch)] }))} />
        </div>
      ) : null}
      {dialog}
    </div>
  );
}
