/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import type { TopKRow } from "@/modules/top-k/components/top-k-board";
import { BATCHES, batchName } from "@/modules/top-k/batches";

/**
 * DSA batches to Excel, in the browser: one sheet for the list on screen (with its filters), or one sheet per
 * batch. The Excel library loads only when someone downloads.
 */

const HEAD = ["NIAT ID", "Name", "College", "Section", "POC (Instructor)", "Batch", "Current Level", "Current Topic", "Current Subtopic", "DSA Attendance · 30 Days (%)", "Last Interaction", "Contests Taken Part", "Added"];
const WIDTH = [15, 30, 10, 10, 26, 12, 13, 30, 30, 16, 16, 12, 30];

const ymd = (d: string) => new Date(`${d}T00:00:00Z`);
const added = (s: TopKRow) =>
  s.source === "sheet"
    ? "Batch division sheet"
    : s.source === "nxtrank"
      ? "From NxtRank"
      : `${s.markedBy ?? ""}${s.markedAt ? ` · ${new Date(s.markedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}` : ""}`;

function sheet(rows: TopKRow[], name: string) {
  const header = HEAD.map((value) => ({ value, fontWeight: "bold" as const, textColor: "#FFFFFF", backgroundColor: "#1F4E79", align: "center" as const }));
  const body = rows.map((s) => {
    const last = s.interactionDays.at(-1);
    return [
      { value: s.niatId },
      { value: s.name },
      { value: s.college },
      { value: s.section },
      { value: s.instructor },
      { value: batchName(s.batch ?? 1) },
      { value: s.level, type: Number, align: "center" as const },
      { value: s.topic },
      { value: s.subtopic ?? "—" },
      s.attendance30d === null ? { value: "—", align: "center" as const } : { value: s.attendance30d, type: Number, align: "center" as const },
      last ? { value: ymd(last), type: Date, format: "dd mmm yyyy" } : { value: "Never" },
      { value: s.contestsAttended, type: Number, align: "center" as const },
      { value: added(s) },
    ];
  });
  return { sheet: name.slice(0, 31), data: [header, ...body], columns: WIDTH.map((width) => ({ width })), stickyRowsCount: 1 };
}

const stamp = () => new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** The list on screen (one batch, with whatever filters are on). */
export async function downloadBatchList(rows: TopKRow[], batch: number, filtered: boolean) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const name = batchName(batch);
  await writeXlsxFile([sheet(rows, `${name} - Batch ${batch}`)]).toFile(`DSA Batches - ${name}${filtered ? " (filtered)" : ""} - ${stamp()}.xlsx`);
}

/** Every batch, a sheet each (no filters). */
export async function downloadAllBatches(rows: TopKRow[]) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  await writeXlsxFile(BATCHES.map((b) => sheet(rows.filter((s) => s.batch === b.n), `${b.name} - Batch ${b.n}`))).toFile(`DSA Batches - All - ${stamp()}.xlsx`);
}
