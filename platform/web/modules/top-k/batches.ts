/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

/**
 * DSA batches (the "DSA For placements" batch division, 2 Dec 2026): Titan = Batch 1, Platinum = Batch 2,
 * Diamond = Batch 3. Stored as core.top_k.batch; a student is in at most one.
 */
export const BATCHES = [
  { n: 1, key: "titan", name: "Titan" },
  { n: 2, key: "platinum", name: "Platinum" },
  { n: 3, key: "diamond", name: "Diamond" },
] as const;

export type BatchNo = (typeof BATCHES)[number]["n"];
export type BatchKey = (typeof BATCHES)[number]["key"];

export const batchName = (n: number) => BATCHES.find((b) => b.n === n)?.name ?? `Batch ${n}`;
export const batchByKey = (key: string | undefined) => BATCHES.find((b) => b.key === key);
export const isBatchNo = (n: unknown): n is BatchNo => BATCHES.some((b) => b.n === n);
