/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

/*
 * The request lifecycle in one place: which action may move a request from which state to which.
 * ../data.ts checks every change against ACTIONS before it writes; the database enforces the same
 * list (core.interaction_transition_allowed, migration 20261201000001), and a test checks the two agree.
 * Safe for the browser (no server code).
 */

import type { RequestStatus } from "./types";

/** The names in the product spec for each stored state. RAISED covers waiting and checked-in. */
export const SPEC_STATUS = {
  requested: "RAISED",
  ready: "RAISED",
  in_progress: "IN_PROGRESS",
  pending_approval: "PENDING_REFUSAL_APPROVAL",
  completed: "COMPLETED",
  not_taken: "NOT_TAKEN",
  no_show: "MISSED",
  postponed: "POSTPONED",
  cancelled: "CANCELLED",
} as const satisfies Record<RequestStatus, string>;

const WAITING: RequestStatus[] = ["requested", "ready", "postponed"];

/** Every action that changes a request's state: the states it may start from, and where it may go. */
export const ACTIONS = {
  /** Student checks in. */
  ready: { from: ["requested", "postponed"], to: ["ready"] },
  /** Student cancels before anyone starts. */
  cancel: { from: WAITING, to: ["cancelled"] },
  /** POC or their Senior SDI starts the interaction. */
  start: { from: WAITING, to: ["in_progress"] },
  /** The interaction log is saved: completed straight away (no approval). */
  taken: { from: [...WAITING, "in_progress"], to: ["completed"] },
  /** The POC refuses: waits for the Senior SDI's approval. */
  refuse: { from: [...WAITING, "in_progress"], to: ["pending_approval"] },
  /** The approver (Senior SDI or admin) refuses: approved at once. */
  refuseApproved: { from: [...WAITING, "in_progress"], to: ["not_taken", "no_show"] },
  /** Staff move it to a later time (also mid-interaction). */
  postpone: { from: ["requested", "ready", "in_progress"], to: ["postponed"] },
  /** The student moves it to a later time, before it starts. */
  postponeByStudent: { from: ["requested", "ready"], to: ["postponed"] },
  /** The postponed time has come: back to RAISED. */
  resume: { from: ["postponed"], to: ["requested"] },
  /** Senior SDI approves a refusal (closes it), or approves and hands it to someone else (back to Ready). */
  approveRefusal: { from: ["pending_approval"], to: ["not_taken", "no_show", "ready"] },
  /** Senior SDI rejects a refusal: back in the POC's queue. */
  rejectRefusal: { from: ["pending_approval"], to: ["ready"] },
  /** Requests that waited for a Taken approval before 1 Dec 2026 can still be decided. */
  approveTakenLegacy: { from: ["pending_approval"], to: ["completed"] },
  rejectTakenLegacy: { from: ["pending_approval"], to: ["in_progress"] },
  /** Hand a waiting request to another SDI (the state doesn't change). */
  reassign: { from: WAITING, to: [] },
} as const satisfies Record<string, { from: readonly RequestStatus[]; to: readonly RequestStatus[] }>;
export type Action = keyof typeof ACTIONS;

/** May this action start from this state? */
export function can(action: Action, status: RequestStatus): boolean {
  return (ACTIONS[action].from as readonly RequestStatus[]).includes(status);
}

/** May this action move the request from `from` to `to`? */
export function canMove(action: Action, from: RequestStatus, to: RequestStatus): boolean {
  return can(action, from) && (ACTIONS[action].to as readonly RequestStatus[]).includes(to);
}

/** Every allowed state change (from → to), the union of all actions. The database allows exactly these. */
export const TRANSITIONS: ReadonlySet<string> = new Set(
  Object.values(ACTIONS).flatMap((a) => a.from.flatMap((f) => (a.to as readonly RequestStatus[]).filter((t) => t !== f).map((t) => `${f}>${t}`))),
);

/** Days a student waits after a completed interaction before raising the next request. */
export const COOLDOWN_DAYS = 5;
/** How far ahead a request may be postponed. */
export const MAX_POSTPONE_DAYS = 30;
