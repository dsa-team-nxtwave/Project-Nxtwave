/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireStudent } from "@/common/auth/student/session";
import { QueryProvider } from "@/modules/shell/query-provider";
import { requestsAvailable, requestsSetup, studentView } from "@nxtone/interactions-ui/requests/data";
import { SetupNotice } from "@nxtone/interactions-ui/requests/components/setup-notice";
import { StudentRequests, StudentRequestsSkeleton } from "@nxtone/interactions-ui/requests/components/student";
import { PageTitle } from "@/modules/student/components/page-title";

export const metadata = { title: "Interaction Requests" };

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
      <PageTitle title="Interaction Requests" sub="Ask your POC for an interaction and follow it here." />
      <Suspense fallback={<StudentRequestsSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
