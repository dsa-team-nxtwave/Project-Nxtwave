/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

/*
 * Interaction requests: shared types and labels (safe for the browser). The data and every rule live
 * in ../data.ts (server only); see platform/db/core/migrations/20261130000001_interaction_requests.sql.
 */

export const REQUEST_STATUSES = ["requested", "ready", "in_progress", "pending_approval", "completed", "not_taken", "no_show", "postponed", "cancelled"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const OPEN_STATUSES: readonly RequestStatus[] = ["requested", "ready", "in_progress", "pending_approval", "postponed"];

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
  postponed: "Postponed",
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
  postponed: { label: "Postponed", tone: "warning" },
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

/** subtopic is "" when the student picked a whole topic (one with no subtopics, e.g. Level 0 "Loops"). */
export type RequestTopic = { subtopicId: string | null; level: number; topic: string; subtopic: string };

/** "Arrays › Kadane's Algo", or just "Loops" for a whole topic. */
export const topicLabel = (t: { topic: string; subtopic: string }) => (t.subtopic ? `${t.topic} › ${t.subtopic}` : t.topic);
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
  /** Still waiting although its booked slot has ended (nobody started it). */
  slotPassed: boolean;
  /** POSTPONED: the new time (ISO) and why. */
  postponedUntil: string | null;
  postponeReason: string | null;
  /** The staff member who raised it for the student (null: the student raised it). */
  raisedBy: string | null;
  /** Inactive (no action for 48 hours): since when. Filled on the Inactive list and in the details. */
  inactiveSince: string | null;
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
  postpone: boolean;
  /** Senior SDI / admin: send the SDI a reminder. */
  remind: boolean;
  /** Admins and super admins: delete the request (and its history). */
  delete: boolean;
  /** Who it can be handed to: for the Senior SDI or an admin, any active POC; for the request's own SDI, the support instructors of the student's hall. */
  reassignTo: { id: string; name: string }[];
  /** Handing over needs a reason (the request's own SDI handing it to their hall's support instructor). */
  reassignReason: boolean;
  /** The request's own SDI, waiting request, but nobody to hand it to (no Support POC for the hall): why, shown in place of the list. */
  reassignHint: string | null;
};

/** One row of a Senior SDI's team overview. */
/** One SDI's (or the whole team's) results over a period. Durations in minutes; null = nothing to measure. */
export type PerfRow = {
  sdiId: string | null; // null = team total
  sdiName: string;
  self: boolean;
  completed: number;
  notTaken: number;
  missed: number;
  /** completed / (completed + not taken + missed), 0–1; null when none closed. */
  completionRate: number | null;
  /** Median wait from raised (or the booked slot's time) to Start. */
  medianWaitMin: number | null;
  /** Median from Start to completed (the log saved). */
  medianTakeMin: number | null;
  refusals: number;
  refusalsApproved: number;
  refusalsRejected: number;
  escalations: number;
  ratingAvg: number | null;
  ratings: number;
};

export type Performance = {
  days: number;
  rows: PerfRow[];
  team: PerfRow;
  /** How long refusals waited for the Senior SDI's (or an admin's) decision, median. */
  medianDecisionMin: number | null;
  /** Completed per IST day, oldest first. */
  daily: { day: string; value: number }[];
};

/** A student in their cooldown (after a completed interaction), with any unused exception. */
export type CooldownRow = {
  niatId: string;
  name: string;
  pocName: string | null;
  completedAt: string;
  until: string;
  exception: { grantedBy: string; validUntil: string } | null;
};

/** A cooldown exception: unused, used (by a request) or expired. */
export type ExceptionRow = {
  id: string;
  niatId: string;
  name: string;
  grantedBy: string;
  reason: string;
  grantedAt: string;
  validUntil: string;
  usedAt: string | null;
  state: "unused" | "used" | "expired";
};

export type TeamRow = {
  sdiId: string;
  sdiName: string;
  self: boolean;
  waiting: number;
  inProgress: number;
  pendingApproval: number;
  inactive: number;
  completed7d: number;
  notTaken7d: number;
};

/** The student's own rating of a completed interaction. */
export type StudentRating = { rating: number; comment: string; at: string };

/** Every responsible SDI, oldest first (current = ended null). */
export type AssignmentRecord = { sdiId: string; sdiName: string; seniorName: string | null; assignedAt: string; endedAt: string | null; by: string | null; reason: string };
/** Every status change, oldest first. */
export type StatusChange = { from: RequestStatus | null; to: RequestStatus; at: string; by: string | null; reason: string };
/** Every Not taken and its decision. */
export type RefusalRecord = {
  kind: NotTakenKind;
  reason: string;
  requestedAt: string;
  decision: ApprovalStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  remark: string | null;
  handedTo: string | null;
};

export type RequestDetail = {
  item: QueueItem;
  events: RequestEvent[];
  feedback: Feedback[];
  allowed: Allowed;
  assignments: AssignmentRecord[];
  statusHistory: StatusChange[];
  refusals: RefusalRecord[];
  studentRating: StudentRating | null;
};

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
  /** Still waiting although the booked slot has ended. */
  slotPassed: boolean;
  postponedUntil: string | null;
  /** Raised for the student by this staff member (their POC asked for the interaction); null when they raised it. */
  raisedBy: string | null;
  myRating: StudentRating | null;
  feedback: { at: string; author: string; tag: PerformanceTag; message: string }[];
};

/** A subtopic (id "s-…"), or a whole topic that has no subtopics (id "t-…", subtopic ""). */
export type TopicChoice = { id: string; level: number; topic: string; subtopic: string };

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
  /** After a completed interaction: when the next request may be raised (ISO), unless an exception was granted. */
  cooldownUntil: string | null;
};

export type ErrorCode = "CLEARANCE_REQUIRED" | "COOLDOWN" | "NO_POC" | "BAD_TOPICS" | "BAD_SLOT" | "SLOT_FULL" | "ALREADY_OPEN" | "NOT_FOUND" | "BAD_STATE" | "FORBIDDEN" | "INVALID" | "NO_DATABASE";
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
  COOLDOWN: 409,
  BAD_STATE: 409,
  NOT_FOUND: 404,
  NO_DATABASE: 503,
};

/** Staff tabs per role. */
export type Tab = "upcoming" | "ongoing" | "fulfilled" | "approvals" | "team" | "all" | "slots";

/** A student an instructor may raise a request for (Interaction Requests › Request a student). */
export type RaiseStudent = { niatId: string; name: string; level: number; poc: string; hasOpen: boolean };

/** Everything the "Request a student" form needs. */
export type StaffRaiseOptions = { students: RaiseStudent[]; topics: TopicChoice[]; slots: Slot[] };
