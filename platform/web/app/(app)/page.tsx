/*

Author : Rajveer Sharma
Date : 14 Nov 2026
@ Nxtwave

*/

import { connection } from "next/server";
import { Suspense } from "react";
import { getSessionUser } from "@/common/auth/session";
import { teamScope } from "@/common/auth/team";
import { usingSampleData } from "@/common/data/roster";
import { formatDate, greetingIst, todayIst } from "@/common/lib/dates";
import { parseRange } from "@/common/lib/range";
import type { SearchParamsRecord } from "@/common/lib/url";
import { EvaluationDashboard } from "@/modules/analytics/components/evaluation-dashboard";
import { DashboardSkeleton } from "@/modules/analytics/components/dashboard-skeleton";
import { InstructorHome } from "@/modules/home/instructor-home";

export const metadata = { title: "Home" };

/**
 * Home: instructors get their own page (their students and what to act on, modules/home/instructor-home.tsx).
 * Everyone else gets the Instructor Evaluation dashboard (with attendance): the cohort for admins, a Senior
 * SDI's team, a coach's own students.
 */
async function Content({ searchParams }: { searchParams: Promise<SearchParamsRecord> }) {
  await connection();
  const user = await getSessionUser();
  if (usingSampleData()) {
    return <p className="rounded-xl border border-border bg-card px-4 py-3.5 text-sm text-muted-foreground">The dashboard needs the database.</p>;
  }
  const today = todayIst();
  if (user.role === "instructor") return <InstructorHome user={user} today={today} />;
  return (
    <EvaluationDashboard
      range={parseRange(await searchParams, today, 1)}
      today={today}
      scope={await teamScope(user)}
      eyebrow={`${greetingIst()}, ${user.name.split(" ")[0]} · ${formatDate(today)}`}
    />
  );
}

export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<DashboardSkeleton label="Loading home" />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
