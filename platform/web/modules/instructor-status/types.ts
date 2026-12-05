/*

Author : soumya ranjan sahoo
Date : 05 Dec 2026
@ Nxtwave

*/

/* Instructor Status: shared types and rules (safe for the browser). The data is in ./data.ts. */

export type Role = "instructor" | "support";
export const ROLE_LABEL: Record<Role, string> = { instructor: "POC", support: "Support POC" };

/** An instructor's ongoing interaction (in any college). */
export type BusyWith = { sessionId: string; niatId: string; studentName: string; /** The student's POC now. */ pocName: string | null; college: string; hall: string; startedAt: string };

/** One saved interaction (one green dot), oldest first. */
export type DoneInteraction = {
  id: string;
  niatId: string;
  studentName: string;
  /** The student's POC when it was saved. */
  pocName: string;
  /** When it was saved (ISO). */
  savedAt: string;
  /** "Arrays › Kadane's Algo". */
  covered: string;
  outcome: string;
  rating: number;
  /** Start to Save, for interactions started with Start Interaction; null when not timed. */
  durationSeconds: number | null;
  /** When Start Interaction was pressed (ISO); null when not timed. */
  startedAt: string | null;
  /** The level it was logged at. */
  level: number | null;
  /** It completed the student's level (a conversion: golden dot; see ../conversions.ts). `to` is null after the last level. */
  conversion: { from: number; to: number | null } | null;
};

export type StaffStatus = {
  id: string;
  name: string;
  /** Interactions saved on the day shown (IST) for students of the chosen college. */
  completed: number;
  done: DoneInteraction[];
  /** In an interaction now (any college), or null: Available. */
  busy: BusyWith | null;
};

export type HallStatus = { hall: string; pocs: StaffStatus[]; support: StaffStatus[] };

export type StatusData = {
  college: string;
  colleges: string[];
  halls: HallStatus[];
  /** Ongoing interactions with students of this college. */
  ongoing: number;
  /** Interaction timing is set up here (core.interaction_sessions exists). */
  timing: boolean;
  /** The day shown (YYYY-MM-DD, IST) and today. A past day shows completed interactions only (nobody is Busy then). */
  date: string;
  today: string;
  /** Server time of this snapshot (ISO). */
  at: string;
};

/**
 * Within one section of a hall card: Available first, fewest completed first; then everyone Busy.
 * Name A–Z breaks ties.
 */
export function sortStaff(list: StaffStatus[]): StaffStatus[] {
  return [...list].sort((a, b) => Number(!!a.busy) - Number(!!b.busy) || (a.busy ? 0 : a.completed - b.completed) || a.name.localeCompare(b.name));
}
