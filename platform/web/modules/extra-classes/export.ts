/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

import { CLASS_TIME, percent, xcBatchName } from "@/modules/extra-classes/batches";
import type { XcClass, XcStudentStat } from "@/modules/extra-classes/history";

/**
 * One batch's Extra Classes to Excel, in the browser: Classes (one row a day), Students (each one's %), and
 * Register (a P / A column per day). The Excel library loads only when someone downloads.
 */

const head = (labels: string[]) => labels.map((value) => ({ value, fontWeight: "bold" as const, textColor: "#FFFFFF", backgroundColor: "#1F4E79", align: "center" as const }));
const day = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const time = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const stamp = () => new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const pct = (p: number | null) => (p === null ? { value: "—", align: "center" as const } : { value: p, type: Number, align: "center" as const });

export async function downloadHistory(batch: number, classes: XcClass[], students: XcStudentStat[]) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const name = xcBatchName(batch);
  const oldestFirst = [...classes].sort((a, b) => a.date.localeCompare(b.date));

  const classSheet = {
    sheet: "Classes",
    data: [
      head(["Date", "Time", "Present", "Absent", "Present (%)", "Marked by", "Last changed by"]),
      ...classes.map((c) => [
        { value: day(c.date), type: Date, format: "dd mmm yyyy" },
        { value: CLASS_TIME },
        { value: c.present.length, type: Number, align: "center" as const },
        { value: c.absent.length, type: Number, align: "center" as const },
        pct(percent(c.present.length, c.present.length + c.absent.length)),
        { value: `${c.markedBy} · ${time(c.markedAt)}` },
        { value: c.editedBy && c.editedAt ? `${c.editedBy} · ${time(c.editedAt)}` : "" },
      ]),
    ],
    columns: [14, 14, 10, 10, 12, 30, 30].map((width) => ({ width })),
    stickyRowsCount: 1,
  };

  const studentSheet = {
    sheet: "Students",
    data: [
      head(["NIAT ID", "Name", "College", "Section", "Classes attended", "Classes held", "Attendance (%)", "In batch now"]),
      ...students.map((s) => [
        { value: s.niatId },
        { value: s.name },
        { value: s.college },
        { value: s.section },
        { value: s.attended, type: Number, align: "center" as const },
        { value: s.held, type: Number, align: "center" as const },
        pct(s.percent),
        { value: s.current ? "Yes" : "No", align: "center" as const },
      ]),
    ],
    columns: [15, 30, 10, 10, 12, 12, 14, 12].map((width) => ({ width })),
    stickyRowsCount: 1,
  };

  const marks = oldestFirst.map((c) => ({ present: new Set(c.present), absent: new Set(c.absent) }));
  const registerSheet = {
    sheet: "Register",
    data: [
      head(["NIAT ID", "Name", ...oldestFirst.map((c) => day(c.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" }))]),
      ...students.map((s) => [
        { value: s.niatId },
        { value: s.name },
        ...marks.map((m) => ({ value: m.present.has(s.niatId) ? "P" : m.absent.has(s.niatId) ? "A" : "", align: "center" as const })),
      ]),
    ],
    columns: [15, 30, ...oldestFirst.map(() => 8)].map((width) => ({ width })),
    stickyRowsCount: 1,
  };

  await writeXlsxFile([classSheet, studentSheet, registerSheet]).toFile(`Extra Classes - ${name} - ${stamp()}.xlsx`);
}
