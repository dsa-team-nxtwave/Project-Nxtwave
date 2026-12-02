/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

import "server-only";
import { authMode } from "@/common/auth/config";
import type { SessionUser } from "@/common/auth/roles";
import { getDb } from "@/common/db/pool";
import { isSupport, type Interaction } from "./lib/types";

const longDay = (ymd: string) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * When someone other than a student's POC (a support instructor) logs an interaction for them, the POC
 * gets an in-app message (Messages inbox and bell) from "Interactions". Never to the person who logged
 * it, never to anyone inactive. Kept out of the Sent list (audience.source). A failure is only logged:
 * the interaction is saved either way.
 */
export async function notifyPocOfSupport(user: SessionUser, it: Interaction): Promise<void> {
  if (authMode() !== "database" || !isSupport(it)) return;
  try {
    const self = /^\d+$/.test(user.id) ? user.id : null;
    const status = it.status ? ` · ${it.status}` : "";
    const subject = `${it.takenBy} took an interaction with ${it.studentName} (${it.niatId})`;
    const body =
      `${it.takenBy} took round ${it.round} of ${it.studentName}'s (${it.niatId}) interactions on ${longDay(it.date)}` +
      ` (rated ${it.rating}/5${status}).` +
      (it.topics.length ? `\nTopics: ${it.topics.join(", ")}` : "") +
      `\n\nOpen the student in NxtOne to read the full log.`;
    await getDb().query(
      `WITH r AS (
         SELECT DISTINCT st.id FROM core.student_assignments a JOIN core.staff st ON st.id = a.staff_id
         WHERE a.niat_id = $1 AND a.kind = 'instructor' AND a.to_date IS NULL
           AND st.active AND st.left_on IS NULL AND st.deleted_at IS NULL
           AND ($2::bigint IS NULL OR st.id <> $2::bigint)
       ), m AS (
         INSERT INTO core.messages (sender_staff_id, sender_name, subject, body, priority, require_ack, also_email, audience, audience_label)
         SELECT NULL, 'Interactions', $3, $4, 'normal', false, false,
                jsonb_build_object('mode', 'people', 'ids', (SELECT jsonb_agg(id::text) FROM r), 'source', 'interactions', 'link', '/students/' || $1), 'Interactions (automatic)'
         WHERE EXISTS (SELECT 1 FROM r) RETURNING id
       )
       INSERT INTO core.message_recipients (message_id, staff_id) SELECT m.id, r.id FROM m CROSS JOIN r`,
      [it.niatId, self, subject.slice(0, 200), body.slice(0, 4000)],
    );
  } catch (err) {
    console.error("interactions: support notice not sent", err);
  }
}
