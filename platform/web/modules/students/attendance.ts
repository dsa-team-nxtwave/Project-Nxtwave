/*

Author : soumya ranjan sahoo
Date : 11 Dec 2026
@ Nxtwave

*/

import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { TAGS } from "@/common/data/cache";
import { getDb } from "@/common/db/pool";
import { SCOPED_MARKS } from "@/modules/analytics/data";

/** One counted DSA attendance mark. */
export type StudentMark = { niatId: string; date: string; present: boolean };

/**
 * Every counted mark of these students between two dates, oldest first. The attendance service's rules: class days
 * inside a term only, active students, after joining. Unmarked days aren't here, so they never count as absent.
 */
export async function studentMarks(from: string, to: string, ids: string[]): Promise<StudentMark[]> {
  "use cache: remote";
  cacheLife({ stale: 60, revalidate: 120, expire: 900 });
  cacheTag(TAGS.roster, TAGS.home);
  const { rows } = await getDb().query<{ niat_id: string; date: string; present: boolean }>(
    `SELECT niat_id, date::text AS date, status = 'P' AS present FROM (${SCOPED_MARKS}) x ORDER BY x.date, x.niat_id`,
    [from, to, ids],
  );
  return rows.map((r) => ({ niatId: r.niat_id, date: r.date, present: r.present }));
}
