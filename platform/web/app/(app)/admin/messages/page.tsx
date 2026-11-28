/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

import { Suspense } from "react";
import { EmptyState } from "@/common/components/empty-state";
import { PageHeader } from "@/common/components/page-header";
import { Skeleton } from "@/common/ui/skeleton";
import { requireAccess } from "@/common/auth/guard";
import { visibleRoles } from "@/common/auth/roles";
import { Compose } from "@/modules/messages/components/compose";
import { SentList } from "@/modules/messages/components/sent-list";
import { directory } from "@/modules/messages/data";

export const metadata = { title: "Messages" };

/** Owners and admins message roles, teams or people; Senior SDIs message their own team. */
async function Content() {
  const user = await requireAccess("/admin/messages");
  const senior = user.role === "senior_instructor";
  // Admins never see super admins (nor can they message them by name).
  const allowed = new Set(visibleRoles(user.role));
  const dir = (await directory()).filter((s) => allowed.has(s.role));
  const sender = dir.find((s) => s.id === user.id) ?? dir.find((s) => s.name === user.name);
  const colleges = [...new Set(dir.flatMap((s) => s.colleges))].sort();
  const hallNo = (hall: string) => Number(hall.match(/\d+/)?.[0] ?? 999);
  const halls = [...new Set(dir.flatMap((s) => s.halls))].sort((a, b) => hallNo(a) - hallNo(b) || a.localeCompare(b));
  // Senior SDIs who lead at least one active SDI.
  const teams = dir.filter((s) => s.role === "senior_instructor" && dir.some((m) => m.active && m.seniorId === s.id)).map((s) => ({ id: s.id, name: s.name }));
  const header = (
    <PageHeader
      title="Messages"
    />
  );
  if (senior && !teams.some((t) => t.id === (sender?.id ?? user.id))) {
    return (
      <>
        {header}
        <section className="rounded-xl border border-border bg-card p-5">
          <EmptyState title="You don't have a team yet" description="Once an admin puts SDIs on your team (Staff & roles), you can message them here." />
        </section>
      </>
    );
  }
  return (
    <>
      {header}
      <div className="flex flex-wrap items-start gap-5">
        <Compose directory={dir} senderId={sender?.id ?? user.id} colleges={colleges} halls={halls} teams={senior ? [] : teams} teamOnly={senior} />
        <SentList />
      </div>
    </>
  );
}

export default function AdminMessagesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[560px] rounded-xl" />}>
      <Content />
    </Suspense>
  );
}
