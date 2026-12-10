/*

Author : soumya ranjan sahoo
Date : 06 Dec 2026
@ Nxtwave

*/

import "server-only";
import { getDb } from "@/common/db/pool";

/*
 * Level conversions, worked out from the interactions themselves (nothing is stored).
 *
 * A level's required items come from the Question Bank: each required, live topic of the level
 * (core.curriculum_topics.required), or each live subtopic of one that has subtopics. A conversion is the
 * FIRST Cleared interaction after which every required item of its level has a Cleared interaction logged
 * at that level, for that student. In the usual order that is the last topic (or last subtopic) with
 * everything before it cleared; out of order it is whichever interaction finished the level; and it happens
 * once per student and level, so clearing the last topic again later is not a second conversion.
 * "After" means by when the interaction ended: its date (the day it happened, as on the student page), then
 * on that day its end time: when Save completed its session for a timed one, else when it was saved. So an
 * interaction entered days late still counts on the day it happened.
 * Level 0's Introduction and Data Types are compulsory only from LEVEL0_ALL_FROM: a student who had cleared the
 * rest of Level 0 before that day converted then, without them.
 * Topic and subtopic names are compared the loose way Analytics does (modules/analytics/evaluation.ts).
 */

const LEVEL0_ALL_FROM = "2026-12-11";

const key = (expr: string) => `regexp_replace(regexp_replace(lower(${expr}), '[^a-z0-9&]', '', 'g'), 's$', '')`;

const sql = (timing: boolean) => `
WITH students AS (
  SELECT DISTINCT upper(student_id) AS sid FROM logs.interactions WHERE id = ANY($1::text[])
), required AS (
  SELECT t.level AS lvl, ${key("t.name")} AS topic, ${key("st.name")} AS sub,
         COALESCE(t.level = 0 AND st.name IN ('Introduction', 'Data Types'), false) AS newly_required
  FROM core.curriculum_topics t
  LEFT JOIN core.curriculum_subtopics st ON st.topic_id = t.id AND NOT st.archived
  WHERE t.required AND NOT t.archived
), hist AS (
  -- every Cleared interaction of these students, one row per topic (and per subtopic it lists)
  SELECT upper(it.student_id) AS sid, COALESCE(it.level, 0) AS lvl, it.id, it.date,
         ${timing ? "COALESCE((SELECT se.ended_at FROM core.interaction_sessions se WHERE se.interaction_id = it.id AND se.status = 'COMPLETED'), it.created_at)" : "it.created_at"} AS ended_at, ${key("t")} AS topic, ${key("s")} AS sub
  FROM logs.interactions it
  CROSS JOIN LATERAL unnest(string_to_array(it.topics, ',')) AS t
  LEFT JOIN LATERAL unnest(string_to_array(NULLIF(it.subtopics, ''), ',')) AS s ON true
  WHERE it.status_post_interaction = 'Cleared' AND upper(it.student_id) IN (SELECT sid FROM students)
), first_all AS (
  -- when each required item was first Cleared, and by which interaction
  SELECT DISTINCT ON (h.sid, r.lvl, r.topic, r.sub) h.sid, r.lvl, h.id, h.date, h.ended_at, r.newly_required
  FROM required r JOIN hist h ON h.lvl = r.lvl AND h.topic = r.topic AND (r.sub IS NULL OR h.sub = r.sub)
  ORDER BY h.sid, r.lvl, r.topic, r.sub, h.date, h.ended_at, h.id
), exempt AS (
  -- students who finished Level 0 before Introduction and Data Types became compulsory
  SELECT sid FROM first_all WHERE lvl = 0 AND NOT newly_required AND date < '${LEVEL0_ALL_FROM}'
  GROUP BY sid HAVING count(*) = (SELECT count(*) FROM required WHERE lvl = 0 AND NOT newly_required)
), first_item AS (
  SELECT * FROM first_all WHERE NOT (newly_required AND sid IN (SELECT sid FROM exempt))
), finished AS (
  -- per student and level: the item cleared last, and how many items are cleared
  SELECT DISTINCT ON (f.sid, f.lvl) f.sid, f.lvl, f.id, count(*) OVER (PARTITION BY f.sid, f.lvl) AS got
  FROM first_item f
  ORDER BY f.sid, f.lvl, f.date DESC, f.ended_at DESC, f.id DESC
)
SELECT f.id, f.lvl AS from_level,
       CASE WHEN EXISTS (SELECT 1 FROM core.curriculum_topics x WHERE x.level = f.lvl + 1 AND NOT x.archived) THEN f.lvl + 1 END AS to_level
FROM finished f
WHERE f.got = (SELECT count(*) FROM required r WHERE r.lvl = f.lvl AND NOT (r.newly_required AND f.sid IN (SELECT sid FROM exempt)))
  AND f.id = ANY($1::text[])`;

/** Which of these interactions were conversions: interaction id → the level it completed and the next one. */
export async function conversionsAmong(interactionIds: string[], timing: boolean): Promise<Map<string, { from: number; to: number | null }>> {
  const out = new Map<string, { from: number; to: number | null }>();
  if (!interactionIds.length) return out;
  const { rows } = await getDb().query<{ id: string; from_level: number; to_level: number | null }>(sql(timing), [interactionIds]);
  for (const r of rows) out.set(r.id, { from: r.from_level, to: r.to_level });
  return out;
}
