/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import { subtopicNames, topicNames, type Structure } from "@nxtone/interactions-ui/curriculum/lib/structure";
import type { Interaction } from "@nxtone/interactions-ui/lib/types";

/**
 * What a student has completed: an interaction marked Cleared, or rated 3/5 or more (COMPLETED_RATING),
 * completes what it covered. Each subtopic (or topic
 * without subtopics) with the latest date it was cleared. The Log interaction form opens on the first
 * item after these and marks them, so an instructor sees when they are about to log a cleared topic.
 */
export type ClearedMap = Record<string, string>;

/** An interaction rated this or more (out of 5) completes its subtopics, whatever its status. */
export const COMPLETED_RATING = 3;
const completes = (it: { status: Interaction["status"]; rating?: number }) => it.status === "Cleared" || (it.rating ?? 0) >= COMPLETED_RATING;

// Names are compared loosely (case, spaces, punctuation and a plural "s" ignored, and the word "and" read as "&"),
// so an interaction logged as "Binary Search on Answers" or "Same Side and Opposite Ends" counts for the Question
// Bank's "Binary Search on answers" / "Same Side & Opposite Ends".
const loose = (name: string) =>
  name.toLowerCase().replace(/\band\b/g, "&").replace(/[^a-z0-9&]/g, "").replace(/s$/, "");
const subKey = (level: number, sub: string) => `${level}|s|${loose(sub)}`;
const topicKey = (level: number, topic: string) => `${level}|t|${loose(topic)}`;

export function clearedItems(interactions: Logged[]): ClearedMap {
  const out: ClearedMap = {};
  const put = (key: string, date: string) => {
    if (!out[key] || out[key] < date) out[key] = date;
  };
  for (const it of interactions) {
    if (!completes(it)) continue;
    for (const s of it.subtopics) put(subKey(it.level, s), it.date);
    // The topic too, so a topic without subtopics counts even when an older interaction listed subtopics under it.
    for (const t of it.topics) put(topicKey(it.level, t), it.date);
  }
  return out;
}

/** When this subtopic (or topic) was cleared, or null. A topic with subtopics counts as cleared once all of them are. */
export function clearedOn(map: ClearedMap, structure: Structure, level: number, topic: string, subtopic: string | null): string | null {
  if (subtopic) return map[subKey(level, subtopic)] ?? null;
  const subs = subtopicNames(structure, level, topic);
  if (!subs.length) return map[topicKey(level, topic)] ?? null;
  const dates = subs.map((s) => map[subKey(level, s)]);
  return dates.every(Boolean) ? (dates as string[]).sort().at(-1)! : null;
}

/**
 * The first item in roadmap order, from the student's level, that isn't cleared yet: where the next
 * interaction should be. When the whole level is cleared, the next level's first open item. Null when
 * nothing is left (or the level has no topics).
 */
export function nextItem(structure: Structure, level: number, map: ClearedMap): Item | null {
  for (const l of [level, level + 1]) {
    for (const topic of topicNames(structure, l)) {
      const subs = subtopicNames(structure, l, topic);
      if (subs.length) {
        const open = subs.find((s) => !map[subKey(l, s)]);
        if (open) return { level: l, topic, subtopic: open };
      } else if (!map[topicKey(l, topic)]) {
        return { level: l, topic, subtopic: null };
      }
    }
  }
  return null;
}

type Item = { level: number; topic: string; subtopic: string | null };
type Logged = Pick<Interaction, "level" | "topics" | "subtopics" | "status" | "date"> & Partial<Pick<Interaction, "stepsReached" | "rating">>;

/** The latest interaction on one subtopic (or topic without subtopics): its status, date and step reached. */
export type ItemProgress = { status: Interaction["status"]; date: string; step: string | null };
export type ProgressMap = Record<string, ItemProgress>;

/** Every roadmap item in teaching order (levels, topics, subtopics), with its key. */
function roadmap(structure: Structure): (Item & { key: string })[] {
  const out: (Item & { key: string })[] = [];
  for (const { level } of [...structure.levels].sort((a, b) => a.level - b.level)) {
    for (const topic of topicNames(structure, level)) {
      const subs = subtopicNames(structure, level, topic);
      if (subs.length) for (const s of subs) out.push({ level, topic, subtopic: s, key: subKey(level, s) });
      else out.push({ level, topic, subtopic: null, key: topicKey(level, topic) });
    }
  }
  return out;
}

/** The latest interaction on each item, whatever its status (date order; a later one replaces an earlier). */
export function itemProgress(interactions: Logged[]): ProgressMap {
  const out: ProgressMap = {};
  const put = (key: string, it: Logged, step: string | null) => {
    if (!out[key] || out[key].date <= it.date) out[key] = { status: it.status, date: it.date, step };
  };
  for (const it of [...interactions].sort((a, b) => a.date.localeCompare(b.date))) {
    if (it.subtopics.length) for (const s of it.subtopics) put(subKey(it.level, s), it, it.stepsReached?.[s] ?? null);
    else for (const t of it.topics) put(topicKey(it.level, t), it, null);
  }
  return out;
}

/** The latest interaction on this subtopic (or topic without subtopics), or null. */
export const progressOf = (map: ProgressMap, level: number, topic: string, subtopic: string | null): ItemProgress | null =>
  (subtopic ? map[subKey(level, subtopic)] : map[topicKey(level, topic)]) ?? null;

/**
 * Where the next interaction should start: the furthest item on the roadmap the student has had an
 * interaction on. If that one was completed, the next item after it that isn't; otherwise that item
 * again (still in progress, or to revisit). Items skipped on the way don't hold them back. With nothing
 * logged at their level yet (or a level beyond their last interaction), the first open item at their level.
 */
export function startItem(structure: Structure, level: number, interactions: Logged[]): Item | null {
  const order = roadmap(structure);
  const progress = itemProgress(interactions);
  const cleared = clearedItems(interactions);
  let far = -1;
  order.forEach((x, i) => {
    if (progress[x.key]) far = i;
  });
  if (far < 0 || order[far].level < level) return nextItem(structure, level, cleared);
  if (!cleared[order[far].key]) return strip(order[far]);
  const after = order.slice(far + 1).find((x) => !cleared[x.key]);
  return after ? strip(after) : null;
}

const strip = ({ level, topic, subtopic }: Item): Item => ({ level, topic, subtopic });

/** "27 Nov 2026" for a YYYY-MM-DD date. */
export const clearedDate = (ymd: string) =>
  new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
