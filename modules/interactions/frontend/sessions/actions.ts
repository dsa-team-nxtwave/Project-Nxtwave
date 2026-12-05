/*

Author : soumya ranjan sahoo
Date : 05 Dec 2026
@ Nxtwave

*/

"use server";

import { z } from "zod";
import { getSessionUser, viewOnly } from "@/common/auth/session";
import { startRequest } from "@nxtone/interactions-ui/requests/data";
import * as data from "./data";
import type { SessionDone, SessionResult } from "./types";

/*
 * Start and Cancel Interaction (the Log Interaction page; Cancel also from Instructor Status for a Super
 * Admin). Input is checked here; who may do what is checked again in ./data.ts.
 */

const niat = z.string().regex(/^N\d{2}H\d{2}[AB]\d{4}$/);
const id = z.string().regex(/^\d{1,18}$/);

export async function startInteraction(niatId: string, requestId: string | null): Promise<SessionResult> {
  const blocked = await viewOnly();
  if (blocked) return { ok: false, error: blocked.error };
  if (!niat.safeParse(niatId).success || (requestId !== null && !id.safeParse(requestId).success)) return { ok: false, error: "Check the student and try again." };
  const user = await getSessionUser();
  const result = await data.startSession(user, niatId, requestId);
  // Opened from an interaction request: starting the interaction starts the request too (once; a request
  // that is already in progress, or can't be started, is left as it is).
  if (result.ok && requestId) await startRequest(user, requestId).catch(() => null);
  return result;
}

export async function cancelInteraction(sessionId: string, reason = ""): Promise<SessionDone> {
  const blocked = await viewOnly();
  if (blocked) return { ok: false, error: blocked.error };
  if (!id.safeParse(sessionId).success) return { ok: false, error: "Check the interaction and try again." };
  return data.cancelSession(await getSessionUser(), sessionId, reason);
}
