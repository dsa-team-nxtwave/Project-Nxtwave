/*

Author : Rajveer Sharma
Date : 08 Dec 2026
@ Nxtwave

*/

import "server-only";
import { cacheLife } from "next/cache";
import { getDb } from "@/common/db/pool";

/**
 * What the DSA attendance calendar (DSA Attendance Marking › Calendar, kept by admins) says about each day,
 * as short lines for a chart's hover: "Holiday · Diwali", "BITS: Exam · Mid-sem". A day for every college
 * reads without a prefix; one for a single college starts with its code. A plain working day with no label
 * says nothing (the chart shows it as it always has), and a Sunday with no entry says "Sunday · no DSA class"
 * (Sundays don't count unless the calendar says so). Read only: the attendance service owns the calendar.
 */

const TYPE: Record<string, string> = { holiday: "Holiday", exam: "Exam", exam_prep: "Exam prep", event: "Event", working: "Working day" };

export async function calendarNotes(from: string, to: string): Promise<Record<string, string[]>> {
  "use cache: remote";
  // Calendar changes are made in the attendance service, which can't expire this: keep it short-lived.
  cacheLife({ stale: 60, revalidate: 300, expire: 900 });
  const notes: Record<string, string[]> = {};
  let rows: { date: string; applies_to: string; day_type: string; label: string }[] = [];
  try {
    ({ rows } = await getDb().query<{ date: string; applies_to: string; day_type: string; label: string }>(
      `SELECT date::text AS date, applies_to, day_type, label FROM attendance.calendar_days
       WHERE date BETWEEN $1::date AND $2::date ORDER BY date, (applies_to <> 'ALL'), applies_to`,
      [from, to],
    ));
  } catch {
    // No calendar in this database (or it can't be read): the chart just shows the counts.
    return notes;
  }
  for (const r of rows) {
    const label = r.label.trim();
    // A working day without a name is an ordinary day: nothing to say.
    if (r.day_type === "working" && !label) continue;
    const text = `${r.applies_to === "ALL" ? "" : `${r.applies_to}: `}${TYPE[r.day_type] ?? r.day_type}${label ? ` · ${label}` : ""}`;
    (notes[r.date] ??= []).push(text);
  }
  // Sundays with no entry for every college: no DSA class by default.
  const covered = new Set(rows.filter((r) => r.applies_to === "ALL").map((r) => r.date));
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10);
    if (d.getUTCDay() === 0 && !covered.has(day)) (notes[day] ??= []).unshift("Sunday · no DSA class");
  }
  return notes;
}
