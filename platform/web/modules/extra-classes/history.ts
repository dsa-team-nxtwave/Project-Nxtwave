/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

import { percent } from "@/modules/extra-classes/batches";

/** One saved class (one row of extra_classes.classes). */
export type XcClass = {
  date: string;
  present: string[];
  absent: string[];
  markedBy: string;
  markedAt: string;
  editedBy: string | null;
  editedAt: string | null;
};

export type XcStudent = { niatId: string; name: string; college: string; section: string };

export type XcStudentStat = XcStudent & { attended: number; held: number; percent: number | null; current: boolean };

/**
 * Each student's extra-class attendance: classes they were present at out of the classes they were marked in
 * (a student added later isn't counted absent for classes before they joined). `current`: still in the batch.
 * Students who were marked in a class but have since left the batch are listed too, after the current ones.
 */
export function studentStats(classes: XcClass[], current: XcStudent[], others: XcStudent[]): XcStudentStat[] {
  const attended = new Map<string, number>();
  const held = new Map<string, number>();
  for (const c of classes) {
    for (const id of c.present) {
      attended.set(id, (attended.get(id) ?? 0) + 1);
      held.set(id, (held.get(id) ?? 0) + 1);
    }
    for (const id of c.absent) held.set(id, (held.get(id) ?? 0) + 1);
  }
  const stat = (s: XcStudent, isCurrent: boolean): XcStudentStat => {
    const a = attended.get(s.niatId) ?? 0;
    const h = held.get(s.niatId) ?? 0;
    return { ...s, attended: a, held: h, percent: percent(a, h), current: isCurrent };
  };
  const inBatch = new Set(current.map((s) => s.niatId));
  return [...current.map((s) => stat(s, true)), ...others.filter((s) => !inBatch.has(s.niatId) && held.has(s.niatId)).map((s) => stat(s, false))];
}
