/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { EmptyState } from "@/common/components/empty-state";
import { PageHeader } from "@/common/components/page-header";
import { LiveRefresh, SeedQuery } from "@/common/components/live";
import { bellData } from "@/modules/messages/bell";
import { inboxKey } from "@/modules/messages/api";
import { requireAccess } from "@/common/auth/guard";
import { isAdminRole } from "@/common/auth/roles";
import { Skeleton } from "@/common/ui/skeleton";
import { doubtsReady, getTicket, seesAllHalls, studentTickets } from "@nxtone/interactions-ui/doubts/data";
import { TicketActions, TicketSearch } from "@nxtone/interactions-ui/doubts/components/staff";
import { TicketBody, TicketCode, TicketHead, TicketStatusPill, TicketTimeline, whereOf } from "@nxtone/interactions-ui/doubts/components/ticket-parts";
import { at } from "@nxtone/interactions-ui/requests/components/format";

export const metadata = { title: "Student Doubt Request" };

/** One ticket: the doubt, what the viewer can do, its history, and the student's other doubts. Any SDI can open it by number. */
async function Content({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const user = await requireAccess("/doubts");
  const { id } = await params;
  if (!(await doubtsReady())) return <EmptyState title="Doubt tickets aren't set up on this database yet" />;
  const t = /^\d{1,12}$/.test(id) ? await getTicket(user, id) : null;
  if (!t) return <EmptyState title={`There's no ticket #DSA${id}`} description="Check the number and try again." />;
  const [others, bell] = await Promise.all([studentTickets(t.niatId, 20).then((l) => l.filter((x) => x.id !== t.id)), bellData(user)]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* Updates by itself every minute; the bell's messages come in the same refresh. */}
      <LiveRefresh seedsInbox />
      <SeedQuery queryKey={inboxKey} data={bell} />
      <section aria-label={`Ticket ${t.code}`} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-xs">
        <TicketHead t={t} />
        <TicketBody t={t} full />
        <div className="border-t border-border pt-4">
          <TicketActions t={t} me={/^\d+$/.test(user.id) ? user.id : null} seesAll={seesAllHalls(user)} canDelete={isAdminRole(user.role) && !user.viewedBy} />
        </div>
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <h2 className="text-sm font-semibold">History</h2>
          <TicketTimeline events={t.events} />
        </div>
      </section>
      <aside className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">
          {t.studentName}&apos;s other doubts <span className="font-normal text-muted-foreground">· {others.length}</span>
        </h2>
        {others.length ? (
          <ul className="flex flex-col gap-2">
            {others.map((o) => (
              <li key={o.id}>
                <Link href={`/doubts/ticket/${o.id}`} className="flex flex-col gap-1 rounded-xl border border-border bg-card p-3 hover:bg-muted/40">
                  <span className="flex items-center gap-2">
                    <TicketCode code={o.code} />
                    <TicketStatusPill t={o} />
                  </span>
                  <span className="text-[13px]">{whereOf(o)}</span>
                  <span className="text-xs text-muted-foreground">{at(o.raisedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-muted-foreground">None.</p>
        )}
      </aside>
    </div>
  );
}

export default function TicketPage({ params }: PageProps<"/doubts/ticket/[id]">) {
  return (
    <>
      <Link href="/doubts" className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft aria-hidden="true" className="size-4" />
        Doubt tickets
      </Link>
      <PageHeader title="Student Doubt Request" actions={<TicketSearch />} />
      <Suspense fallback={<Skeleton className="h-[420px] rounded-xl" />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}
