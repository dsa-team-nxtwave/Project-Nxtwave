/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

/*
 * Halls and their session half (the hall sheet): CDU halls run in the 1st half (9:30–12:30), BITS halls
 * in the 2nd half (13:30–16:30). Safe for the browser.
 */

export type StaffHall = { college: string; hall: string; kind: "instructor" | "support" };

const HALVES: Record<string, { half: "1st half" | "2nd half"; time: string }> = {
  CDU: { half: "1st half", time: "9:30–12:30" },
  BITS: { half: "2nd half", time: "13:30–16:30" },
};

/** "1st half" (CDU) or "2nd half" (BITS), with its hours; null for a college not on the sheet. */
export const hallHalf = (college: string) => HALVES[college.toUpperCase()] ?? null;

/** The hall's role for the person: their POC hall (instructor) or a hall they support. */
export const HALL_KIND_LABEL: Record<StaffHall["kind"], string> = { instructor: "POC", support: "Support" };
