/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

import { addDays } from "@/common/lib/dates";
import { percent, XC_BATCHES, type XcBatchNo } from "@/modules/extra-classes/batches";
import type { XcStudent } from "@/modules/extra-classes/history";

/**
 * DSA Attendance Analytics › Extra classes: Titan / Platinum / Diamond attendance over a period, worked out from
 * the saved classes (one row per batch per day) and the current batch lists. Pure, so it is tested directly.
 */

export const XC_RANGES = [
  { key: "today", label: "Today" },
  { key: "7", label: "Last 7 days" },
  { key: "30", label: "Last 30 days" },
  { key: "all", label: "All time" },
] as const;
export type XcRange = (typeof XC_RANGES)[number]["key"];

export const isXcRange = (v: unknown): v is XcRange => XC_RANGES.some((r) => r.key === v);

/** First day of the period (null = from the first class). */
export function rangeStart(range: XcRange, today: string): string | null {
  if (range === "today") return today;
  if (range === "all") return null;
  return addDays(today, -(Number(range) - 1));
}

/** One saved class, as the analytics needs it. */
export type XcDayClass = { batch: XcBatchNo; date: string; present: string[]; absent: string[] };
export type XcMember = XcStudent & { batch: XcBatchNo };

export type Tally = { present: number; absent: number; percent: number | null };
const tally = (present: number, absent: number): Tally => ({ present, absent, percent: percent(present, present + absent) });

export type XcAnalytics = {
  overall: Tally & { classes: number; students: number };
  batches: (Tally & { batch: XcBatchNo; students: number; classes: number; today: Tally | null })[];
  /** Newest first; a batch with no class saved that day is null. */
  days: { date: string; cells: Record<XcBatchNo, Tally | null>; all: Tally }[];
  /** Students in a batch now. attended / held count every extra class they were marked in during the period. */
  students: (XcMember & { attended: number; held: number; percent: number | null })[];
  /** Batches with students whose class for today isn't saved yet. */
  notMarkedToday: XcBatchNo[];
};

/**
 * `classes` should already be limited to the period (see rangeStart). `todayClasses`: today's saved classes, for the
 * Today column and card, when the period doesn't include today (custom dates); by default they come from `classes`.
 */
export function buildAnalytics(classes: XcDayClass[], members: XcMember[], today: string, todayClasses: XcDayClass[] = classes): XcAnalytics {
  const inBatch = (n: XcBatchNo) => members.filter((m) => m.batch === n).length;

  const batches = XC_BATCHES.map((b) => {
    const mine = classes.filter((c) => c.batch === b.n);
    const p = mine.reduce((s, c) => s + c.present.length, 0);
    const a = mine.reduce((s, c) => s + c.absent.length, 0);
    const t = todayClasses.find((c) => c.batch === b.n && c.date === today);
    return { batch: b.n, students: inBatch(b.n), classes: mine.length, ...tally(p, a), today: t ? tally(t.present.length, t.absent.length) : null };
  });

  const dates = [...new Set(classes.map((c) => c.date))].sort().reverse();
  const days = dates.map((date) => {
    const cells = {} as Record<XcBatchNo, Tally | null>;
    let p = 0;
    let a = 0;
    for (const b of XC_BATCHES) {
      const c = classes.find((x) => x.batch === b.n && x.date === date);
      cells[b.n] = c ? tally(c.present.length, c.absent.length) : null;
      if (c) {
        p += c.present.length;
        a += c.absent.length;
      }
    }
    return { date, cells, all: tally(p, a) };
  });

  const attended = new Map<string, number>();
  const held = new Map<string, number>();
  for (const c of classes) {
    for (const id of c.present) {
      attended.set(id, (attended.get(id) ?? 0) + 1);
      held.set(id, (held.get(id) ?? 0) + 1);
    }
    for (const id of c.absent) held.set(id, (held.get(id) ?? 0) + 1);
  }
  const students = members
    .map((m) => {
      const at = attended.get(m.niatId) ?? 0;
      const h = held.get(m.niatId) ?? 0;
      return { ...m, attended: at, held: h, percent: percent(at, h) };
    })
    // Lowest attendance first; students with no class in the period last.
    .sort((x, y) => (x.percent ?? 101) - (y.percent ?? 101) || x.name.localeCompare(y.name) || x.niatId.localeCompare(y.niatId));

  const p = batches.reduce((s, b) => s + b.present, 0);
  const a = batches.reduce((s, b) => s + b.absent, 0);
  return {
    overall: { ...tally(p, a), classes: classes.length, students: members.length },
    batches,
    days,
    students,
    notMarkedToday: batches.filter((b) => b.students > 0 && !b.today).map((b) => b.batch),
  };
}
