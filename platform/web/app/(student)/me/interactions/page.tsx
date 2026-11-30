/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireStudent } from "@/common/auth/student/session";
import { QueryProvider } from "@/modules/shell/query-provider";
import { requestsAvailable, requestsSetup, studentView } from "@nxtone/interactions-ui/requests/data";
import { SetupNotice } from "@nxtone/interactions-ui/requests/components/setup-notice";
import { StudentRequests, StudentRequestsSkeleton } from "@nxtone/interactions-ui/requests/components/student";

export const metadata = { title: "Interaction requests" };

async function Content() {
  const student = await requireStudent();
  if (student.mustChangePassword) redirect("/me/password");
  const setup = requestsAvailable() ? await requestsSetup() : null;
  if (setup && !setup.ready) return <SetupNotice setup={setup} details={false} />;
  const view = await studentView(student);
  if (!view) return <p className="rounded-xl border border-border bg-card px-4 py-3.5 text-sm text-muted-foreground">Interaction requests aren&apos;t available right now.</p>;
  return (
    <QueryProvider>
      <StudentRequests initial={view} />
    </QueryProvider>
  );
}

/** The student's interaction requests: raise one, follow it live, see every request's status and mentor feedback. */
export default function MyInteractionRequestsPage() {
  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href="/me" className="text-[13px] font-semibold text-primary hover:text-accent-strong">
          ← Back to my page
        </Link>
        <h1 className="text-[28px] font-semibold tracking-tight">Interaction requests</h1>
      </div>
      <Suspense fallback={<StudentRequestsSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
