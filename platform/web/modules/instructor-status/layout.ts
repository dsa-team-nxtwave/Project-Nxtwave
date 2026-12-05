/*

Author : soumya ranjan sahoo
Date : 05 Dec 2026
@ Nxtwave

*/

/*
 * Where each hall is in the building, per college ("batch"), for Instructor Status. The only place hall
 * names are written down: who works in each hall always comes from core.hall_staff. A hall in the
 * database that isn't placed here shows under "Other Halls"; a hall placed here that has no staff keeps
 * its place as an empty card, so nothing moves into the wrong spot.
 */

export type Floor =
  /** Two wings with the Reception between them. Each wing is rows of halls, top to bottom; a row is shown left to right, centred. */
  | { name: string; kind: "wings"; left: string[][]; right: string[][] }
  /** One row of halls, side by side. */
  | { name: string; kind: "row"; halls: string[] };

export const LAYOUTS: Record<string, Floor[]> = {
  BITS: [
    { name: "5th Floor", kind: "wings", left: [["Hall 1"], ["Hall 2"]], right: [["Hall 7", "Hall 8"], ["Hall 9"]] },
    { name: "1st Floor", kind: "row", halls: ["Hall 13", "Hall 14", "Hall 15"] },
  ],
  CDU: [{ name: "5th Floor", kind: "wings", left: [["Hall 3", "Hall 4"], ["Hall 5"]], right: [["Hall 6"], ["Hall 10"]] }],
};

/** Every hall placed for this college. */
export function placedHalls(college: string): Set<string> {
  const halls = new Set<string>();
  for (const floor of LAYOUTS[college] ?? []) {
    const rows = floor.kind === "wings" ? [...floor.left, ...floor.right] : [floor.halls];
    for (const row of rows) for (const hall of row) halls.add(hall);
  }
  return halls;
}

/** "Hall 3" before "Hall 10". */
export const hallOrder = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });
