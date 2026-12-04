/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

/**
 * Extra Classes batches. Their own lists (uploaded sheet, extra_classes.members), not the DSA Batches page:
 * the same three names, kept separate on purpose so either can change or go without touching the other.
 */
export const XC_BATCHES = [
  { n: 1, key: "titan", name: "Titan" },
  { n: 2, key: "platinum", name: "Platinum" },
  { n: 3, key: "diamond", name: "Diamond" },
] as const;

export type XcBatchNo = (typeof XC_BATCHES)[number]["n"];

/** Every extra class runs at this time; one class per batch per day. */
export const CLASS_TIME = "5:00–6:30 PM";

export const xcBatchName = (n: number) => XC_BATCHES.find((b) => b.n === n)?.name ?? `Batch ${n}`;
export const xcBatchByKey = (key: string | undefined) => XC_BATCHES.find((b) => b.key === key);
export const isXcBatchNo = (n: unknown): n is XcBatchNo => XC_BATCHES.some((b) => b.n === n);

/** A sheet's Batch cell: "Batch 1", "B1", "b1", "1", "Titan" (any case and spacing) → 1; anything else → null. */
export function parseBatchCell(value: string): XcBatchNo | null {
  const v = value.trim().toLowerCase().replace(/\s+/g, "");
  const byName = XC_BATCHES.find((b) => b.key === v);
  if (byName) return byName.n;
  const m = /^(?:batch|b)?([123])$/.exec(v);
  return m ? (Number(m[1]) as XcBatchNo) : null;
}

/** Share of classes attended, whole percent; null when none were held. */
export const percent = (attended: number, held: number) => (held ? Math.round((attended / held) * 100) : null);
