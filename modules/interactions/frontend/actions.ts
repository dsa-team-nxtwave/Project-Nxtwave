/*

Author : Rajveer Sharma
Date : 16 Nov 2026
@ Nxtwave

*/

"use server";

import { getSessionUser, viewOnly } from "@/common/auth/session";
import { isAdminRole } from "@/common/auth/roles";
import { createInteraction, getInteractionEdits, getInteractionLog, updateInteractionLog, type InteractionEdit, type InteractionEditRecord } from "@nxtone/interactions-ui/data";
import { getStructure } from "@nxtone/interactions-ui/curriculum/structure";
import { reachedSteps } from "@nxtone/interactions-ui/curriculum/lib/structure";
import { interactionInput, samePerson, type Interaction } from "@nxtone/interactions-ui/lib/types";
import { attachRoom } from "@nxtone/interactions-ui/room/data";
import { markTaken } from "@nxtone/interactions-ui/requests/data";
import { notifyPocOfSupport } from "@nxtone/interactions-ui/support-notice";
import { completeSession, logSaved, ongoingForSave } from "@nxtone/interactions-ui/sessions/data";

export type LogResult =
  | { ok: true; round: number; offRoadmap: number; studentName: string; request?: { ok: boolean; message: string }; durationSeconds?: number | null }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Saves one interaction. Validation and permission checks run here, whatever the form did. A code
 * room used during it (roomId) is attached to the saved interaction and ended.
 */
/**
 * `past`: "Log a past interaction" (taken on paper or in a sheet): saved on the date it happened, up to
 * PAST_DAYS back, instead of today. Never with a session (a timed interaction is always today).
 */
export async function logInteraction(payload: unknown, roomId?: string | null, requestId?: string | null, sessionId?: string | null, past = false): Promise<LogResult> {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return blocked;
  const user = await getSessionUser();
  // Started with Start Interaction: the log is saved under the id its session reserved, and the session is
  // completed only once the log is saved (if the save fails, the instructor stays Busy). A repeated save
  // (double click, another tab) finds the log already there and makes no second one.
  const session = sessionId && /^\d{1,18}$/.test(sessionId) ? await ongoingForSave(user, sessionId) : null;
  if (sessionId && !session) return { ok: false, error: "This interaction isn't in progress any more: it was saved or cancelled (maybe in another tab). Refresh the page." };
  if (session) {
    const niatId = (payload as { niatId?: unknown } | null)?.niatId;
    if (typeof niatId !== "string" || niatId.toUpperCase() !== session.niatId)
      return { ok: false, error: `Your interaction in progress is with ${session.studentName} (${session.niatId}). Save or cancel that one first.` };
    const already = await logSaved(session.interactionId);
    if (already) {
      const seconds = await completeSession(session.id);
      return { ok: true, round: already.round, offRoadmap: 0, studentName: already.studentName, durationSeconds: seconds };
    }
  }
  const result = await createInteraction(payload, user, session?.interactionId, !session && past === true);
  if (!result.ok) {
    const saved = session ? await logSaved(session.interactionId) : null;
    if (!session || !saved) return result;
    const seconds = await completeSession(session.id);
    return { ok: true, round: saved.round, offRoadmap: 0, studentName: saved.studentName, durationSeconds: seconds };
  }
  const durationSeconds = session ? await completeSession(session.id).catch(() => null) : null;
  await attachRoom(user, roomId ?? null, result.interaction.niatId, result.interaction.id).catch(() => false);
  // Taken by someone other than the student's POC: the POC is told (Messages).
  await notifyPocOfSupport(user, result.interaction);
  // Logged from an interaction request (Log interaction ?request=…): that request is now Taken. The log
  // itself is saved either way; if the request can't be marked, the person is told why.
  let request: { ok: boolean; message: string } | undefined;
  if (requestId && /^\d{1,18}$/.test(requestId)) {
    const marked = await markTaken(user, requestId, result.interaction.id, result.interaction.niatId).catch(() => null);
    request = marked?.ok ? { ok: true, message: marked.message } : { ok: false, message: marked ? marked.error : "The interaction request couldn't be updated." };
  }
  return {
    ok: true,
    request,
    round: result.interaction.round,
    offRoadmap: result.interaction.questions.filter((q) => q.offRoadmap).length,
    studentName: result.interaction.studentName,
    durationSeconds,
  };
}

export type LogManyResult =
  | (Extract<LogResult, { ok: true }> & { count: number })
  | { ok: false; error: string; fieldErrors?: Record<string, string>; saved?: number };

/**
 * Several subtopics covered in one sitting: each is saved as its own interaction, with its own questions, outcome
 * and rating, and the sitting's shared remarks, feedback and transcript (so N subtopics count as N interactions).
 * Every one is checked before any is saved. The first carries the interaction timing, the code room and the
 * interaction request; the rest are saved on the same day.
 */
export async function logInteractions(payloads: unknown[], roomId?: string | null, requestId?: string | null, sessionId?: string | null, past = false): Promise<LogManyResult> {
  if (!Array.isArray(payloads) || payloads.length === 0) return { ok: false, error: "Nothing to save." };
  if (payloads.length > 10) return { ok: false, error: "Save at most 10 subtopics at once." };
  for (const p of payloads) {
    const parsed = interactionInput.safeParse(p);
    if (!parsed.success) return { ok: false, error: "Some fields need attention.", fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  const first = await logInteraction(payloads[0], roomId, requestId, sessionId, past);
  if (!first.ok) return first;
  let offRoadmap = first.offRoadmap;
  for (let i = 1; i < payloads.length; i++) {
    const next = await logInteraction(payloads[i], null, null, null, past);
    if (!next.ok) return { ok: false, saved: i, error: `${i} of ${payloads.length} saved; the next one wasn't: ${next.error}` };
    offRoadmap += next.offRoadmap;
  }
  return { ...first, offRoadmap, count: payloads.length };
}

// ---------------------------------------------------------------- one interaction (Interactions page)

export type InteractionLogView = {
  interaction: Interaction;
  questionsText: string;
  /** The viewer may edit it: every instructor (SDI), senior instructor, admin and super admin (the service checks again). */
  canEdit: boolean;
  /** An SDI editing one they didn't take and whose student isn't theirs: a reason is asked for (the service checks again). */
  reasonRequired: boolean;
  /** The topics of the interaction's level, each with its subtopics (for changing the topic). */
  topicOptions: { topic: string; subtopics: string[] }[];
  /** The steps that can be recorded per topic / subtopic covered (none at Level 0). */
  steps: { code: string; label: string }[];
  /** Every saved edit, oldest first (who, when, why, what changed). */
  edits: InteractionEditRecord[];
};

/** The full log of one interaction, for the row a viewer clicked. */
export async function openInteractionLog(id: string): Promise<{ ok: true; view: InteractionLogView } | { ok: false; error: string }> {
  const user = await getSessionUser();
  const [detail, edits, structure] = await Promise.all([getInteractionLog(id), getInteractionEdits(id), getStructure()]);
  if (!detail) return { ok: false, error: "This interaction couldn't be found. It may have been deleted." };
  const it = detail.interaction;
  const level = structure.levels.find((l) => l.level === it.level);
  const topicOptions = (level?.topics ?? [])
    .filter((t) => !t.archived || it.topics.includes(t.name))
    .map((t) => ({ topic: t.name, subtopics: t.subtopics.filter((s) => !s.archived || it.subtopics.includes(s.name)).map((s) => s.name) }));
  // Its own topic stays choosable even if the roadmap no longer has it (older logs).
  for (const topic of it.topics) if (!topicOptions.some((o) => o.topic === topic)) topicOptions.push({ topic, subtopics: it.subtopics });
  const instructor = user.role === "instructor";
  return {
    ok: true,
    view: {
      ...detail,
      // Every instructor, senior instructor, admin and super admin (not while viewing as someone, not coaches).
      canEdit: !user.viewedBy && (isAdminRole(user.role) || user.role === "senior_instructor" || instructor),
      reasonRequired: instructor && !samePerson(it.takenBy, user.name) && !samePerson(it.assignedInstructor, user.name),
      topicOptions,
      steps: reachedSteps(structure, it.level),
      edits,
    },
  };
}

/** Saves corrections to an interaction (topic, subtopics, date, outcome, rating, steps, questions, feedback, recording), with a reason when one is needed. */
export async function saveInteractionLog(id: string, edit: InteractionEdit): Promise<{ ok: true } | { ok: false; error: string }> {
  const blocked = await viewOnly();
  if (blocked) return blocked;
  const user = await getSessionUser();
  return updateInteractionLog(id, edit, user);
}
