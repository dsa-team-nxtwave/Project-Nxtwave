/*

Author : soumya ranjan sahoo
Date : 05 Dec 2026
@ Nxtwave

*/

import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/common/components/empty-state";
import { PageHeader } from "@/common/components/page-header";
import { Skeleton } from "@/common/ui/skeleton";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/common/auth/session";
import { canSeeInstructorStatus } from "@/common/auth/page-access";
import type { SearchParamsRecord } from "@/common/lib/url";
import { loadStatus } from "@/modules/instructor-status/data";
import { StatusBoard } from "@/modules/instructor-status/components/status-board";

export const metadata = { title: "Instructor Availability Status" };

/**
 * Instructor Status (Super Admins, admins, Senior Instructors and staff given it in core.page_access: the nav entry, this
 * guard and the refresh action all check):
 * who is Available or Busy in each hall of a college, laid out as in the building.
 */
async function Content({ searchParams }: { searchParams: Promise<SearchParamsRecord> }) {
  await connection();
  const user = await getSessionUser();
  if (user.mustSetPassword) redirect("/set-password");
  if (!(await canSeeInstructorStatus(user))) redirect("/forbidden");
  const params = await searchParams;
  const college = typeof params.college === "string" ? params.college : "BITS";
  const date = typeof params.date === "string" ? params.date : undefined;
  const data = await loadStatus(college, date);
  if (!data) return <EmptyState title="Instructor Availability Status needs the database" description="Sign-in and data come from the database; it isn't connected here." />;
  if (!data.colleges.length) return <EmptyState title="No halls yet" description="Halls and their POCs come from the hall sheet (core.hall_staff), which is empty here." />;
  return <StatusBoard initial={data} />;
}

export default function InstructorStatusPage({ searchParams }: PageProps<"/instructor-status">) {
  return (
    <>
      <PageHeader title="Instructor Availability Status" />
      <Suspense fallback={<Skeleton className="h-[560px] rounded-xl" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
