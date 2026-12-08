/*

Author : Rajveer Sharma
Date : 16 Nov 2026
@ Nxtwave

*/

"use server";

import { getSessionUser, viewOnly } from "@/common/auth/session";
import { isAdminRole } from "@/common/auth/roles";
import { createInteraction, getInteractionLog, updateInteractionLog, type InteractionEdit } from "@nxtone/interactions-ui/data";
import { getStructure } from "@nxtone/interactions-ui/curriculum/structure";
import { reachedSteps } from "@nxtone/interactions-ui/curriculum/lib/structure";
import { samePerson, type Interaction } from "@nxtone/interactions-ui/lib/types";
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

// ---------------------------------------------------------------- one interaction (Interactions page)

export type InteractionLogView = {
  interaction: Interaction;
  questionsText: string;
  /** The viewer may edit it: a super admin, admin or senior instructor, who took it, or the student's assigned POC (the service checks again). */
  canEdit: boolean;
  /** Steps that can be recorded per topic / subtopic covered (none at Level 0). */
  stepOptions: { item: string; steps: { code: string; label: string }[] }[];
};

/** The full log of one interaction, for the row a viewer clicked. */
export async function openInteractionLog(id: string): Promise<{ ok: true; view: InteractionLogView } | { ok: false; error: string }> {
  const user = await getSessionUser();
  const detail = await getInteractionLog(id);
  if (!detail) return { ok: false, error: "This interaction couldn't be found. It may have been deleted." };
  const it = detail.interaction;
  const steps = reachedSteps(await getStructure(), it.level);
  const items = it.subtopics.length ? it.subtopics : it.topics;
  return {
    ok: true,
    view: {
      ...detail,
      // Super admins, admins and every senior instructor; otherwise who took it or the student's assigned POC.
      canEdit: !user.viewedBy && (isAdminRole(user.role) || user.role === "senior_instructor" || samePerson(it.takenBy, user.name) || samePerson(it.assignedInstructor, user.name)),
      stepOptions: steps.length ? items.map((item) => ({ item, steps })) : [],
    },
  };
}

/** Saves corrections to an interaction (date, outcome, rating, steps, questions, feedback, recording). */
export async function saveInteractionLog(id: string, edit: InteractionEdit): Promise<{ ok: true } | { ok: false; error: string }> {
  const blocked = await viewOnly();
  if (blocked) return blocked;
  const user = await getSessionUser();
  return updateInteractionLog(id, edit, user);
}
