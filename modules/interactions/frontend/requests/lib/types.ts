/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

/*
 * Interaction requests: shared types and labels (safe for the browser). The data and every rule live
 * in ../data.ts (server only); see platform/db/core/migrations/20261130000001_interaction_requests.sql.
 */

export const REQUEST_STATUSES = ["requested", "ready", "in_progress", "pending_approval", "completed", "not_taken", "no_show", "cancelled"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const OPEN_STATUSES: readonly RequestStatus[] = ["requested", "ready", "in_progress", "pending_approval"];

export type Outcome = "taken" | "not_taken";
export type ApprovalStatus = "pending" | "approved" | "rejected";
export type NotTakenKind = "no_show" | "unable" | "other";
export type PerformanceTag = "needs_support" | "on_track" | "strong";

/** Staff wording for each state. */
export const STATUS_LABEL: Record<RequestStatus, string> = {
  requested: "Requested",
  ready: "Ready",
  in_progress: "In progress",
  pending_approval: "Pending approval",
  completed: "Completed",
  not_taken: "Not taken",
  no_show: "No-show",
  cancelled: "Cancelled",
};

/** What a student sees: Raised / In progress / Completed (approval is staff-only, so it reads as In progress). */
export const STUDENT_STATUS: Record<RequestStatus, { label: string; tone: "accent" | "warning" | "neutral" | "danger" }> = {
  requested: { label: "Raised", tone: "warning" },
  ready: { label: "Raised", tone: "warning" },
  in_progress: { label: "In progress", tone: "accent" },
  pending_approval: { label: "In progress", tone: "accent" },
  completed: { label: "Completed", tone: "accent" },
  not_taken: { label: "Not taken", tone: "neutral" },
  no_show: { label: "Missed", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const NOT_TAKEN_KINDS: { value: NotTakenKind; label: string }[] = [
  { value: "no_show", label: "Student didn't show up" },
  { value: "unable", label: "I couldn't take it" },
  { value: "other", label: "Other reason" },
];
export const NOT_TAKEN_LABEL: Record<NotTakenKind, string> = { no_show: "Student didn't show up", unable: "Couldn't take it", other: "Other reason" };

export const TAGS: { value: PerformanceTag; label: string; tone: "danger" | "accent" | "neutral" }[] = [
  { value: "needs_support", label: "Needs support", tone: "danger" },
  { value: "on_track", label: "On track", tone: "neutral" },
  { value: "strong", label: "Strong", tone: "accent" },
];
export const TAG_LABEL: Record<PerformanceTag, string> = { needs_support: "Needs support", on_track: "On track", strong: "Strong" };

/** A not-taken reason has to say something. */
export const MIN_REASON = 10;
export const MAX_TOPICS = 5;

export type RequestTopic = { subtopicId: string | null; level: number; topic: string; subtopic: string };
export type Slot = {
  id: string;
  hostId: string;
  hostName: string;
  date: string; // YYYY-MM-DD (IST)
  start: string; // HH:MM
  end: string; // HH:MM
  capacity: number;
  booked: number;
  status: "open" | "full" | "closed" | "cancelled";
  /** The slot has started or ended (IST). */
  past: boolean;
};

/** One request on a staff queue. */
export type QueueItem = {
  id: string;
  niatId: string;
  studentName: string;
  level: number | null;
  topics: RequestTopic[];
  sdiId: string;
  sdiName: string;
  seniorId: string | null;
  seniorName: string | null;
  slot: Pick<Slot, "id" | "date" | "start" | "end"> | null;
  status: RequestStatus;
  outcome: Outcome | null;
  notTakenKind: NotTakenKind | null;
  reason: string | null;
  interactionId: string | null;
  approval: ApprovalStatus | null;
  approvalReason: string | null;
  note: string;
  requestedAt: string; // ISO
  readyAt: string | null;
  startedAt: string | null;
  outcomeAt: string | null;
  closedAt: string | null;
  /** Place among this POC's waiting requests (Requested / Ready), 1 = next. */
  position: number | null;
  hasFeedback: boolean;
  events: number;
};

export type RequestEvent = {
  id: string;
  at: string;
  author: string;
  role: string;
  kind: "note" | "status" | "sdi_outcome" | "approval" | "feedback" | "reassignment";
  message: string;
  internal: boolean;
};

export type Feedback = { id: string; at: string; author: string; tag: PerformanceTag; studentMessage: string; internalNote: string };

/** What the viewer may do with one request (computed on the server from role, scope and state). */
export type Allowed = {
  start: boolean;
  markTaken: boolean;
  markNotTaken: boolean;
  decide: boolean;
  feedback: boolean;
  note: boolean;
  reassignTo: { id: string; name: string }[];
};

export type RequestDetail = { item: QueueItem; events: RequestEvent[]; feedback: Feedback[]; allowed: Allowed };

// ---------------------------------------------------------------- the student's side (never any staff-only field)

export type StudentRequest = {
  id: string;
  status: RequestStatus;
  topics: RequestTopic[];
  pocName: string;
  slot: Pick<Slot, "date" | "start" | "end"> | null;
  note: string;
  requestedAt: string;
  readyAt: string | null;
  closedAt: string | null;
  position: number | null;
  feedback: { at: string; author: string; tag: PerformanceTag; message: string }[];
};

export type TopicChoice = { id: string; topic: string; subtopic: string };

export type StudentView = {
  name: string;
  cleared: { feePaid: boolean; approved: boolean };
  poc: { id: string; name: string } | null;
  level: number;
  open: StudentRequest | null;
  history: StudentRequest[];
  topics: TopicChoice[];
  slots: Slot[];
  readOnly: boolean;
};

export type ErrorCode = "CLEARANCE_REQUIRED" | "NO_POC" | "BAD_TOPICS" | "BAD_SLOT" | "SLOT_FULL" | "ALREADY_OPEN" | "NOT_FOUND" | "BAD_STATE" | "FORBIDDEN" | "INVALID" | "NO_DATABASE";
export type Fail = { ok: false; code: ErrorCode; error: string };
export type Done<T = object> = ({ ok: true; message: string } & T) | Fail;

/** HTTP status for an error code (polling routes and tests). */
export const ERROR_STATUS: Record<ErrorCode, number> = {
  CLEARANCE_REQUIRED: 403,
  FORBIDDEN: 403,
  NO_POC: 400,
  BAD_TOPICS: 400,
  BAD_SLOT: 400,
  INVALID: 400,
  SLOT_FULL: 409,
  ALREADY_OPEN: 409,
  BAD_STATE: 409,
  NOT_FOUND: 404,
  NO_DATABASE: 503,
};

/** Staff tabs per role. */
export type Tab = "upcoming" | "ongoing" | "fulfilled" | "approvals" | "team" | "all" | "slots";
