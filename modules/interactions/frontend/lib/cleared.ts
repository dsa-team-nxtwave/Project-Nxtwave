/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import { subtopicNames, topicNames, type Structure } from "@nxtone/interactions-ui/curriculum/lib/structure";
import type { Interaction } from "@nxtone/interactions-ui/lib/types";

/**
 * What a student has already cleared, from their interactions marked Cleared: each subtopic (or topic
 * without subtopics) with the latest date it was cleared. The Log interaction form opens on the first
 * item after these and marks them, so an instructor sees when they are about to log a cleared topic.
 */
export type ClearedMap = Record<string, string>;

const subKey = (level: number, sub: string) => `${level}|s|${sub}`;
const topicKey = (level: number, topic: string) => `${level}|t|${topic}`;

export function clearedItems(interactions: Pick<Interaction, "level" | "topics" | "subtopics" | "status" | "date">[]): ClearedMap {
  const out: ClearedMap = {};
  const put = (key: string, date: string) => {
    if (!out[key] || out[key] < date) out[key] = date;
  };
  for (const it of interactions) {
    if (it.status !== "Cleared") continue;
    if (it.subtopics.length) for (const s of it.subtopics) put(subKey(it.level, s), it.date);
    else for (const t of it.topics) put(topicKey(it.level, t), it.date);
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
export function nextItem(structure: Structure, level: number, map: ClearedMap): { level: number; topic: string; subtopic: string | null } | null {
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

/** "27 Nov 2026" for a YYYY-MM-DD date. */
export const clearedDate = (ymd: string) =>
  new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
