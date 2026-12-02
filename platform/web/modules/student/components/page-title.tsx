/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

import { Skeleton } from "@/common/ui/skeleton";

/** A student portal page's heading. */
export function PageTitle({ title, sub }: { title: string; sub?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      {/* The same heading as the staff app's PageHeader. */}
      <h1 className="text-[30px] leading-tight font-semibold">{title}</h1>
      {sub ? <p className="text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

/** When the student's record can't be read right now. */
export function RecordUnavailable() {
  return (
    <p className="rounded-xl border border-border bg-card px-4 py-3.5 text-sm text-muted-foreground">
      Your record isn&apos;t available right now. Please try again later.
    </p>
  );
}

/** Loading state for a portal page. */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}
