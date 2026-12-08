/*

Author : soumya ranjan sahoo
Date : 05 Dec 2026
@ Nxtwave

*/

/*
 * Interaction sessions: shared types and labels (safe for the browser). The data and every rule live in
 * ./data.ts (server only); see platform/db/core/migrations/20261209000001_interaction_sessions.sql.
 */

/** An instructor's ongoing interaction (Start Interaction pressed, not yet saved or cancelled). */
export type OngoingSession = {
  id: string;
  niatId: string;
  studentName: string;
  college: string;
  hall: string;
  requestId: string | null;
  /** Server time it started (ISO). */
  startedAt: string;
};

export type SessionResult = { ok: true; session: OngoingSession } | { ok: false; error: string; ongoing?: OngoingSession };
export type SessionDone = { ok: true; message: string } | { ok: false; error: string };

/** "12 min", "1 h 05 min", from milliseconds. */
export function elapsedLabel(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}

/** "10:30 AM" (IST). */
export function clockIst(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toUpperCase();
}

/** A session running this long is probably forgotten: Instructor Status flags it. */
export const LONG_SESSION_MS = 2 * 60 * 60_000;

/** A past interaction (Log a past interaction) can be dated this many days back at most. */
export const PAST_DAYS = 90;
