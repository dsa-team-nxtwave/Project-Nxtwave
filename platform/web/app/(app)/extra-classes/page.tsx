/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

import { redirect } from "next/navigation";

type Params = Record<string, string | string[] | undefined>;

/** Extra Classes moved inside DSA Attendance; old links and bookmarks land there with the same batch, view and date. */
export default async function OldExtraClassesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ["batch", "view", "date"]) {
    const v = params[key];
    if (typeof v === "string") query.set(key, v);
  }
  const q = query.toString();
  redirect(`/attendance/extra-classes${q ? `?${q}` : ""}`);
}
