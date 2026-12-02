/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

import { redirect } from "next/navigation";
import { addDays, todayIst } from "@/common/lib/dates";

/**
 * Analytics was the Home dashboard over the last 30 days; Home has a "30 days" choice now
 * (2 Dec 2026). Old links and bookmarks land there, with their dates if they had any.
 */
export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const { from, to } = await searchParams;
  const ymd = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const today = todayIst();
  redirect(`/?from=${ymd(from) ?? addDays(today, -29)}&to=${ymd(to) ?? today}`);
}
