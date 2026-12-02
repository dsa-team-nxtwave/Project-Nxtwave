/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

/*
 * Doubt tickets in one place: the states, which action moves a ticket from which state to which, and
 * the ticket number (#DSA10001). ../data.ts checks every change against ACTIONS before it writes.
 * Safe for the browser (no server code).
 */

export const TICKET_STATUSES = ["open", "accepted", "in_progress", "resolved", "closed", "cancelled"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** Staff wording. */
export const STATUS_LABEL: Record<TicketStatus, string> = {
  open: "Open",
  accepted: "Accepted",
  in_progress: "In progress",
  resolved: "Waiting for student",
  closed: "Cleared",
  cancelled: "Cancelled",
};
/** The student's wording. */
export const STUDENT_STATUS_LABEL: Record<TicketStatus, string> = {
  open: "Waiting for an SDI",
  accepted: "Picked up",
  in_progress: "Being solved",
  resolved: "Please confirm",
  closed: "Cleared",
  cancelled: "Cancelled",
};

/** Not finished yet: counts towards a student's limit and shows in the queues. */
export const ACTIVE: readonly TicketStatus[] = ["open", "accepted", "in_progress", "resolved"];
/** How many unfinished tickets one student may have at once. */
export const MAX_ACTIVE_PER_STUDENT = 3;

export const ACTIONS = {
  /** An SDI takes it from the hall's bucket (they may hold any number). */
  accept: { from: ["open"], to: "accepted", by: "staff" },
  /** The SDI who accepted it starts solving it (one in progress at a time). Every ticket is accepted first. */
  start: { from: ["accepted"], to: "in_progress", by: "staff" },
  /** The SDI holding it gives it up: back to the hall's bucket. */
  reject: { from: ["accepted", "in_progress"], to: "open", by: "staff" },
  /** The SDI logs the doubt (pastes the transcript), which closes it: the student confirms next. */
  resolve: { from: ["in_progress"], to: "resolved", by: "staff" },
  /** The student confirms the doubt is cleared. */
  confirm: { from: ["resolved"], to: "closed", by: "student" },
  /** The student is still stuck: back to the same SDI, accepted. */
  stillStuck: { from: ["resolved"], to: "accepted", by: "student" },
  /** The student withdraws it before anyone starts. */
  cancel: { from: ["open", "accepted"], to: "cancelled", by: "student" },
} as const satisfies Record<string, { from: readonly TicketStatus[]; to: TicketStatus; by: "staff" | "student" }>;
export type TicketAction = keyof typeof ACTIONS;

/** May this action start from this state? */
export function can(action: TicketAction, status: TicketStatus): boolean {
  return (ACTIONS[action].from as readonly TicketStatus[]).includes(status);
}

/** "#DSA10023" for ticket 10023. */
export const ticketCode = (id: string | number) => `#DSA${id}`;

/** The ticket id in what someone typed: "#DSA10023", "dsa10023", "10023". Null when it isn't one. */
export function parseTicketCode(text: string): string | null {
  const m = /^\s*#?\s*(?:dsa)?\s*-?\s*(\d{1,12})\s*$/i.exec(text);
  return m ? String(Number(m[1])) : null;
}
