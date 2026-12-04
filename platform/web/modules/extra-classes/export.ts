/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

import type { Tally, XcAnalytics } from "@/modules/extra-classes/analytics";
import { CLASS_TIME, percent, XC_BATCHES, xcBatchName } from "@/modules/extra-classes/batches";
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

/** DSA Attendance Analytics › Extra classes to Excel: By batch, By day and Students (lowest attendance first). */
export async function downloadAnalytics(a: XcAnalytics, period: string) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const num = (n: number) => ({ value: n, type: Number, align: "center" as const });

  const batchSheet = {
    sheet: "By batch",
    data: [
      head(["Batch", "Students", "Classes", "Present", "Absent", "Attendance (%)", "Today"]),
      ...a.batches.map((b) => [
        { value: xcBatchName(b.batch) },
        num(b.students),
        num(b.classes),
        num(b.present),
        num(b.absent),
        pct(b.percent),
        { value: b.today ? `${b.today.present} present · ${b.today.absent} absent` : "Not marked" },
      ]),
      [{ value: "All", fontWeight: "bold" as const }, num(a.overall.students), num(a.overall.classes), num(a.overall.present), num(a.overall.absent), pct(a.overall.percent), { value: "" }],
    ],
    columns: [14, 10, 10, 10, 10, 14, 26].map((width) => ({ width })),
    stickyRowsCount: 1,
  };

  const cell = (t: Tally | null) => (t ? { value: `${t.present} / ${t.present + t.absent} (${t.percent ?? 0}%)`, align: "center" as const } : { value: "Not marked", align: "center" as const });
  const daySheet = {
    sheet: "By day",
    data: [
      head(["Date", ...XC_BATCHES.map((b) => `${b.name} (present / marked)`), "All (%)"]),
      ...a.days.map((d) => [{ value: day(d.date), type: Date, format: "dd mmm yyyy" }, ...XC_BATCHES.map((b) => cell(d.cells[b.n])), pct(d.all.percent)]),
    ],
    columns: [14, 24, 24, 24, 10].map((width) => ({ width })),
    stickyRowsCount: 1,
  };

  const studentSheet = {
    sheet: "Students",
    data: [
      head(["NIAT ID", "Name", "Batch", "College", "Section", "Classes attended", "Classes held", "Attendance (%)"]),
      ...a.students.map((s) => [
        { value: s.niatId },
        { value: s.name },
        { value: xcBatchName(s.batch) },
        { value: s.college },
        { value: s.section },
        num(s.attended),
        num(s.held),
        pct(s.percent),
      ]),
    ],
    columns: [15, 30, 12, 10, 10, 12, 12, 14].map((width) => ({ width })),
    stickyRowsCount: 1,
  };

  await writeXlsxFile([batchSheet, daySheet, studentSheet]).toFile(`Extra Classes Analytics - ${period} - ${stamp()}.xlsx`);
}
