/*

Author : Rajveer Sharma
Date : 28 Nov 2026
@ Nxtwave

*/

"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Pencil, TriangleAlert, UserMinus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { EmptyState } from "@/common/components/empty-state";
import { Button, buttonVariants } from "@/common/ui/button";
import { Skeleton } from "@/common/ui/skeleton";
import { cn } from "@/common/lib/utils";
import { attendanceApi } from "@nxtone/attendance-ui/api";
import { InlineError } from "@nxtone/attendance-ui/components/states";
import { InternshipAdminCard } from "@nxtone/attendance-ui/components/students/internship-admin";
import { RemoveStudentCard, StudentFormCard } from "@nxtone/attendance-ui/components/students/student-form";
import { adminFields, StudentProfile } from "@nxtone/attendance-ui/components/students/student-profile";
import { fmtDate, NOTICE, TermPicker, useTermParam } from "@nxtone/attendance-ui/components/students/ui";

/** DSA attendance › one student: exactly what the student sees, plus admin-only fields and tools. */
export function StudentDetail({ niatId, isOwner }: { niatId: string; isOwner: boolean }) {
  const router = useRouter();
  const qc = useQueryClient();
  const term = useTermParam();
  const profile = useQuery({ queryKey: ["attendance", "student", niatId, term], queryFn: () => attendanceApi.student(niatId, term), retry: false });
  const [panel, setPanel] = useState<"none" | "edit" | "remove">("none");
  const editButton = useRef<HTMLButtonElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const p = profile.data;

  // Closing the Edit or Remove panel (Cancel or done) puts focus back on the button that opened it.
  const closePanel = () => {
    const opener = panel === "edit" ? editButton : panel === "remove" ? removeButton : null;
    setPanel("none");
    requestAnimationFrame(() => opener?.current?.focus());
  };

  const saveRemark = async (ym: string, remark: string) => {
    await attendanceApi.setRemark(niatId, ym, remark);
    await qc.invalidateQueries({ queryKey: ["attendance", "student", niatId] });
  };
  // Back keeps the list's filters (they live in its URL); a page opened in a new tab has no history.
  const back = () => (window.history.length > 1 ? router.back() : router.push("/attendance/students"));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <Button variant="outline" size="lg" onClick={back}>
            <ArrowLeft /> Back
          </Button>
          <p className="min-w-0 text-[13px] text-muted-foreground">
            Students <span aria-hidden="true">›</span> {p ? <span className="font-semibold text-foreground">{p.student.name}</span> : null}
            {p ? " · " : null}
            <span className="font-mono">{p?.student.niat_id ?? niatId}</span> · what this student sees, plus admin details
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          <TermPicker />
          {p ? (
            <div className="flex gap-2">
              <Button ref={editButton} variant="outline" size="lg" aria-expanded={panel === "edit"} onClick={() => setPanel(panel === "edit" ? "none" : "edit")}>
                <Pencil /> Edit
              </Button>
              <Button
                ref={removeButton}
                variant="outline"
                size="lg"
                className="text-red-700 hover:text-red-800 dark:text-red-400"
                aria-expanded={panel === "remove"}
                onClick={() => setPanel(panel === "remove" ? "none" : "remove")}
              >
                <UserMinus /> Remove
              </Button>
            </div>
          ) : null}
          <Link href="/attendance" className={cn(buttonVariants({ size: "lg" }), "max-sm:w-full")}>
            Mark attendance
          </Link>
        </div>
      </div>

      {profile.isLoading ? <ProfileSkeleton /> : null}
      {profile.error && !p ? (
        <div role="alert">
          <EmptyState
            icon={TriangleAlert}
            title="Couldn't open this student"
            description={profile.error.message}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => void profile.refetch()}>
                  Try again
                </Button>
                <Link href="/attendance/students" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  Back to students
                </Link>
              </div>
            }
          />
        </div>
      ) : null}
      {profile.error && p ? <InlineError message={profile.error.message} onRetry={() => void profile.refetch()} /> : null}
      {p && panel === "edit" ? <StudentFormCard key={p.student.niat_id} student={p.student} onDone={closePanel} /> : null}
      {p && panel === "remove" ? <RemoveStudentCard student={p.student} today={p.today} isOwner={isOwner} onDone={closePanel} /> : null}
      {p && p.student.status === "dropped" ? (
        <p className={NOTICE.warning}>
          This student is marked as dropped{p.student.dropped_on ? ` from ${fmtDate(p.student.dropped_on)}` : ""}. They don&apos;t appear in the student search or on the marking sheet.
          Use Edit to make them active again.
        </p>
      ) : null}
      {p ? (
        <StudentProfile
          key={`${p.student.niat_id}-${term}`}
          p={p}
          fetchMonth={(ym) => attendanceApi.studentMonth(p.student.niat_id, ym)}
          fetchRange={(from, to) => attendanceApi.studentRange(p.student.niat_id, from, to)}
          extraFields={adminFields(p.student)}
          onSaveRemark={saveRemark}
          periodsCard={<InternshipAdminCard p={p} />}
        />
      ) : null}
    </div>
  );
}

/** The student page's shape while it loads: profile card, the three tiles, then the calendar. */
function ProfileSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only">Loading student…</span>
      <Skeleton className="h-44 rounded-xl" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
