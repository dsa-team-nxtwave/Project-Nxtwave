/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

import "server-only";
import { authMode } from "@/common/auth/config";
import { getDb } from "@/common/db/pool";

export type UpcomingContest = {
  slug: string;
  title: string;
  type: "weekly" | "biweekly" | string;
  /** Unix seconds. */
  start: number;
  /** Seconds. */
  duration: number;
};

/**
 * The next LeetCode contests (and one running now), from contest.contests: the contest worker finds
 * upcoming contests every few hours. Empty without the database or if the contest schema isn't there.
 */
export async function upcomingContests(limit = 3): Promise<UpcomingContest[]> {
  if (authMode() !== "database") return [];
  try {
    const { rows } = await getDb().query<{ slug: string; title: string; contest_type: string; start_time: string; duration: number }>(
      `SELECT slug, title, contest_type, start_time, duration FROM contest.contests
       WHERE start_time + duration > extract(epoch FROM now())
       ORDER BY start_time LIMIT $1`,
      [limit],
    );
    return rows.map((r) => ({ slug: r.slug, title: r.title, type: r.contest_type, start: Number(r.start_time), duration: r.duration }));
  } catch (err) {
    console.error("upcoming contests: not loaded", err);
    return [];
  }
}
