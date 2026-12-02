/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import type { TicketStatus } from "./lifecycle";

/* Doubt tickets: what the pages get from ../data.ts. Safe for the browser. */

export type TicketErrorCode = "NOT_FOUND" | "BAD_STATE" | "FORBIDDEN" | "INVALID" | "BUSY" | "LIMIT" | "NO_HALL" | "NO_DATABASE";
export type TicketFail = { ok: false; code: TicketErrorCode; error: string };
export type TicketDone = { ok: true; message: string } | TicketFail;

export type TicketEvent = {
  kind: "raised" | "accepted" | "started" | "rejected" | "resolved" | "cleared" | "still_stuck" | "cancelled";
  by: string;
  /** A student did it (otherwise staff). */
  byStudent: boolean;
  message: string;
  at: string;
};

export type Ticket = {
  id: string;
  /** "#DSA10023". */
  code: string;
  niatId: string;
  studentName: string;
  college: string;
  hall: string;
  level: number | null;
  topic: string;
  subtopic: string | null;
  question: string;
  link: string | null;
  status: TicketStatus;
  sdiId: string | null;
  sdiName: string | null;
  /** A short note (tickets closed before transcripts). */
  resolution: string | null;
  /** What the SDI pasted when logging the doubt. */
  transcript: string | null;
  studentAck: "cleared" | "still_stuck" | null;
  raisedAt: string;
  acceptedAt: string | null;
  startedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
};

export type TicketDetail = Ticket & { events: TicketEvent[] };

/** One hall's tickets at a glance (Senior SDI and admin). */
export type HallStats = {
  college: string;
  hall: string;
  sdis: number;
  open: number;
  accepted: number;
  inProgress: number;
  waiting: number;
  /** In the chosen period. */
  cleared: number;
  raised: number;
};

/** Totals for a period (Senior SDI and admin). */
export type TicketStats = {
  raised: number;
  cleared: number;
  cancelled: number;
  /** Minutes from raised to first picked up (accepted or started), median. */
  pickupMinutes: number | null;
  /** Minutes from raised to closed by the SDI, median. */
  solveMinutes: number | null;
  stillStuck: number;
};

/** In progress now, with who has it. */
export type InProgressRow = Ticket & { minutes: number };

export type HallStaffRow = { college: string; hall: string; staffId: string; name: string; kind: "instructor" | "support" };

/** A roadmap topic a student may raise a doubt on. */
export type DoubtTopic = { level: number; topic: string; subtopics: string[] };
