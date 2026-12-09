/*

Author : Rajveer Sharma
Date : 09 Dec 2026
@ Nxtwave

*/

/*
 * Editing a logged interaction (Inspect → Edit). Who may edit and whether a reason is needed, and the list of
 * fields an edit changed (kept in logs.interaction_edits). No database code here, so it can be tested alone.
 *
 * Who: every instructor (SDI), Senior SDI, admin and super admin may edit any interaction. Deleting is not
 * changed (the student's POC or whoever logged it). A reason is required when an SDI (not a Senior SDI or an
 * admin) edits an interaction they didn't take or log and whose student isn't theirs.
 */

export type EditActor = { id: string; role: string; instructorId: string | null; isSenior?: boolean; webRole?: string };
export type EditTarget = { createdBy?: string | null; takenByInstructorId?: string | null };
export type EditStudent = { instructorId?: string | null };

/** null when the actor may not edit at all; otherwise whether a reason must be given. */
export function editAccess(actor: EditActor, log: EditTarget, student: EditStudent): { reasonRequired: boolean } | null {
  const senior = !!actor.isSenior || actor.webRole === 'senior_instructor';
  if (actor.role === 'admin' || senior) return { reasonRequired: false };
  if (actor.role !== 'instructor') return null;
  const mine = log.createdBy === actor.id || (!!actor.instructorId && log.takenByInstructorId === actor.instructorId);
  const myStudent = !!actor.instructorId && student.instructorId === actor.instructorId;
  return { reasonRequired: !mine && !myStudent };
}

export const MAX_REASON = 500;

/** The reason given with an edit, checked: required (at least 5 characters) when `required`, never too long. */
export function checkReason(reason: unknown, required: boolean): { ok: true; reason: string } | { ok: false; error: string } {
  const text = typeof reason === 'string' ? reason.trim() : '';
  if (text.length > MAX_REASON) return { ok: false, error: `The reason is too long (max ${MAX_REASON} characters).` };
  if (required && text.length < 5) {
    return { ok: false, error: "Give a reason for editing this interaction (at least 5 characters): it isn't yours or your student's." };
  }
  return { ok: true, reason: text };
}

/** The stored fields an edit can change, with the name people see. */
export const EDIT_FIELDS: [key: string, label: string][] = [
  ['date', 'Date'],
  ['topics', 'Topic'],
  ['subtopics', 'Subtopics'],
  ['statusPostInteraction', 'Outcome'],
  ['rating', 'Rating'],
  ['stepsReached', 'Steps reached'],
  ['questionsAsked', 'Questions asked'],
  ['performedWell', 'Performed well'],
  ['improvementAreas', 'Improvement areas'],
  ['actionItems', 'Action items'],
  ['remarks', 'Remarks'],
  ['meetRecording', 'Transcript link'],
];

export type EditChange = { field: string; label: string; from: string; to: string };

/** Values as text, so a change reads the same everywhere ("3.1 Brute force" lists as "Arrays: 3.1"). */
function asText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== '' && v !== null && v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join('; ');
  }
  return String(value).replace(/\r\n/g, '\n').trim();
}

/** Every field whose value differs before and after the edit (nothing when the edit changed nothing). */
export function editChanges(before: Record<string, unknown>, after: Record<string, unknown>): EditChange[] {
  const changes: EditChange[] = [];
  for (const [field, label] of EDIT_FIELDS) {
    const from = asText(before[field]);
    const to = asText(after[field]);
    if (from !== to) changes.push({ field, label, from, to });
  }
  return changes;
}
