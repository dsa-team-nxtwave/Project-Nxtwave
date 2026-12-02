/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/common/components/empty-state";
import { PageHeader } from "@/common/components/page-header";
import { LiveRefresh, SeedQuery } from "@/common/components/live";
import { inbox } from "@/modules/messages/data";
import { inboxKey } from "@/modules/messages/api";
import { StatCard } from "@/common/components/stat-card";
import { requireAccess } from "@/common/auth/guard";
import { isAdminRole, type SessionUser } from "@/common/auth/roles";
import type { SearchParamsRecord } from "@/common/lib/url";
import { cn } from "@/common/lib/utils";
import { Skeleton } from "@/common/ui/skeleton";
import {
  allActive,
  doubtLoggers,
  doubtLogs,
  doubtsReady,
  hallQueue,
  hallStats,
  inProgressNow,
  listHallStaff,
  myHalls,
  myHistory,
  myOpenTickets,
  recentFinished,
  sdiChoices,
  seesAllHalls,
  studentHalls,
  ticketStats,
} from "@nxtone/interactions-ui/doubts/data";
import { HallStaffEditor, TicketActions, TicketSearch } from "@nxtone/interactions-ui/doubts/components/staff";
import { TicketBody, TicketCode, TicketHead, TicketStatusPill, TicketTimeline, whereOf } from "@nxtone/interactions-ui/doubts/components/ticket-parts";
import { at, waited } from "@nxtone/interactions-ui/requests/components/format";
import type { Ticket, TicketDetail } from "@nxtone/interactions-ui/doubts/lib/types";

export const metadata = { title: "Doubt tickets" };

type Tab = { key: string; label: string };

function tabsFor(user: SessionUser, open: number): Tab[] {
  const mine: Tab[] = [
    { key: "queue", label: `Hall queue${open ? ` (${open})` : ""}` },
    { key: "mine", label: "My tickets" },
    { key: "history", label: "History" },
    { key: "logs", label: "Doubt logs" },
  ];
  if (!seesAllHalls(user)) return mine;
  return [{ key: "halls", label: "All halls" }, { key: "progress", label: "In progress" }, { key: "logs", label: "Doubt logs" }, ...mine.filter((t) => t.key !== "logs"), ...(isAdminRole(user.role) ? [{ key: "sdis", label: "Hall SDIs" }] : [])];
}

const staffNum = (user: SessionUser) => (/^\d+$/.test(user.id) ? user.id : null);

/** One ticket as a card: head, the doubt, and what the viewer can do. */
function TicketCard({ t, user, history }: { t: Ticket | TicketDetail; user: SessionUser; history?: boolean }) {
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs transition-shadow hover:shadow-md">
      <TicketHead t={t} href={`/doubts/ticket/${t.id}`} />
      <TicketBody t={t} />
      <div className="mt-auto border-t border-border pt-3">
        <TicketActions t={t} me={staffNum(user)} seesAll={seesAllHalls(user)} />
      </div>
      {history && "events" in t && t.events.length ? (
        <details className="group">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-[13px] font-medium text-primary hover:underline [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-90" />
            History · {t.events.length}
          </summary>
          <div className="mt-3">
            <TicketTimeline events={t.events} />
          </div>
        </details>
      ) : null}
    </li>
  );
}

function TicketTable({ rows, caption, extra }: { rows: Ticket[]; caption: string; extra?: { label: string; cell: (t: Ticket) => React.ReactNode } }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-left text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <th className="px-4 py-2.5 font-medium">Ticket</th>
            <th className="px-4 py-2.5 font-medium">Student</th>
            <th className="px-4 py-2.5 font-medium">Hall</th>
            <th className="px-4 py-2.5 font-medium">Topic</th>
            <th className="px-4 py-2.5 font-medium">Status</th>
            <th className="px-4 py-2.5 font-medium">SDI</th>
            <th className="px-4 py-2.5 font-medium">{extra?.label ?? "Raised"}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id} className="border-b border-border/60 last:border-0 hover:bg-muted/40">
              <td className="px-4 py-2.5">
                <TicketCode code={t.code} href={`/doubts/ticket/${t.id}`} />
              </td>
              <td className="px-4 py-2.5">
                {t.studentName}
                <span className="block font-mono text-xs text-muted-foreground">{t.niatId}</span>
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap">
                {t.college} · {t.hall}
              </td>
              <td className="px-4 py-2.5">{whereOf(t)}</td>
              <td className="px-4 py-2.5">
                <TicketStatusPill t={t} />
              </td>
              <td className="px-4 py-2.5">{t.sdiName ?? "—"}</td>
              <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{extra ? extra.cell(t) : at(t.raisedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The All halls table's columns, each sortable. */
type HallSortKey = "hall" | "sdis" | "open" | "accepted" | "inProgress" | "waiting" | "raisedToday" | "clearedToday";
const HALL_SORTS: { key: HallSortKey; label: string }[] = [
  { key: "hall", label: "Hall" },
  { key: "sdis", label: "SDIs" },
  { key: "open", label: "Open" },
  { key: "accepted", label: "Accepted" },
  { key: "inProgress", label: "In progress" },
  { key: "waiting", label: "Waiting for student" },
  { key: "raisedToday", label: "Raised today" },
  { key: "clearedToday", label: "Cleared today" },
];

const minutes = (m: number | null) => (m == null ? "—" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

async function Content({ searchParams }: { searchParams: Promise<SearchParamsRecord> }) {
  await connection();
  const user = await requireAccess("/doubts");
  if (!(await doubtsReady()))
    return <EmptyState title="Doubt tickets aren't set up on this database yet" description="Run migration 20261205000001_doubt_tickets and the hall sheet (platform/db/content/20261205_hall_staff.sql)." />;

  const params = await searchParams;
  const [halls, queue] = await Promise.all([myHalls(user), hallQueue(user)]);
  const tabs = tabsFor(user, queue.length);
  const tab = tabs.find((t) => t.key === params.tab)?.key ?? tabs[0].key;

  let body: React.ReactNode;
  if (tab === "queue") {
    body = (
      <>
        <p className="text-[13px] text-muted-foreground">
          {halls.length
            ? `Open tickets in ${halls.map((h) => `${h.college} · ${h.hall}${h.kind === "support" ? " (support)" : ""}`).join(", ")}, oldest first. Accept any number; start one at a time.`
            : "You aren't in any hall yet (an admin adds you under Hall SDIs). You can still find any ticket by its number."}
        </p>
        {queue.length ? (
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {queue.map((t) => (
              <TicketCard key={t.id} t={t} user={user} />
            ))}
          </ul>
        ) : (
          <EmptyState title="No open tickets in your halls" description="New doubts appear here as students raise them." />
        )}
      </>
    );
  } else if (tab === "mine") {
    const mine = await myOpenTickets(user);
    body = mine.length ? (
      <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {mine.map((t) => (
          <TicketCard key={t.id} t={t} user={user} history />
        ))}
      </ul>
    ) : (
      <EmptyState title="You have no tickets right now" description="Accept or start one from the hall queue." />
    );
  } else if (tab === "history") {
    const rows = await myHistory(user);
    body = rows.length ? <TicketTable rows={rows} caption="Tickets you worked on" /> : <EmptyState title="No tickets yet" description="Tickets you accept, start or close show here." />;
  } else if (tab === "logs") {
    const all = seesAllHalls(user);
    const hall = typeof params.hall === "string" ? params.hall : "";
    const sdi = typeof params.sdi === "string" ? params.sdi : "";
    const [rows, hallsList, loggers] = await Promise.all([doubtLogs(user, { hall, sdi }), all ? hallStats() : Promise.resolve([]), all ? doubtLoggers() : Promise.resolve([])]);
    const select = "h-9 rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
    body = (
      <>
        <p className="text-[13px] text-muted-foreground">
          {all
            ? "Every logged doubt with its transcript, newest first."
            : "Doubts you logged, and doubts of your students whoever logged them, newest first."}{" "}
          Open a ticket to read the transcript.
        </p>
        {all ? (
          <form method="get" className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="tab" value="logs" />
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              Hall
              <select name="hall" defaultValue={hall} className={select}>
                <option value="">All halls</option>
                {hallsList.map((h) => (
                  <option key={`${h.college}|${h.hall}`} value={`${h.college}|${h.hall}`}>
                    {h.college} · {h.hall}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              Logged by
              <select name="sdi" defaultValue={sdi} className={select}>
                <option value="">Everyone</option>
                {loggers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="h-9 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary/85">
              Apply
            </button>
            {hall || sdi ? (
              <Link href="/doubts?tab=logs" className="h-9 px-2 text-sm leading-9 text-primary hover:underline">
                Clear
              </Link>
            ) : null}
          </form>
        ) : null}
        {rows.length ? (
          <TicketTable rows={rows} caption="Logged doubts" extra={{ label: "Logged", cell: (t) => at(t.resolvedAt) }} />
        ) : (
          <EmptyState title="No logged doubts yet" description="A doubt shows here once an SDI logs it with the transcript." />
        )}
      </>
    );
  } else if (tab === "halls") {
    const [byHall, today, week, active] = await Promise.all([hallStats(), ticketStats(1), ticketStats(7), allActive()]);
    const f = typeof params.hall === "string" ? params.hall : "";
    const shown = f ? active.filter((t) => `${t.college}|${t.hall}` === f) : active;
    // Sorting: a column header sorts by it (numbers biggest first, the hall A–Z); again flips it.
    const sortKey = HALL_SORTS.some((c) => c.key === params.sort) ? (params.sort as HallSortKey) : "hall";
    const dir: "asc" | "desc" = params.dir === "asc" || params.dir === "desc" ? params.dir : sortKey === "hall" ? "asc" : "desc";
    const halls = [...byHall].sort((a, b) => {
      const d = sortKey === "hall" ? 0 : (a[sortKey] as number) - (b[sortKey] as number);
      const tie = byHall.indexOf(a) - byHall.indexOf(b); // the usual hall order
      return (dir === "asc" ? 1 : -1) * (d || tie);
    });
    const sortHref = (key: HallSortKey) => {
      const next = key === sortKey ? (dir === "asc" ? "desc" : "asc") : key === "hall" ? "asc" : "desc";
      return `/doubts?tab=halls&sort=${key}&dir=${next}${f ? `&hall=${encodeURIComponent(f)}` : ""}`;
    };
    body = (
      <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Raised today" value={String(today.raised)} sub={`${week.raised} in 7 days`} />
          <StatCard label="Cleared today" value={String(today.cleared)} sub={`${week.cleared} in 7 days`} />
          <StatCard label="Time to pick up" value={minutes(week.pickupMinutes)} sub="median, 7 days" />
          <StatCard label="Time to solve" value={minutes(week.solveMinutes)} sub={`median, 7 days · ${week.stillStuck} still stuck`} />
        </div>
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <caption className="sr-only">Tickets by hall</caption>
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-border">
                {HALL_SORTS.map((c) => {
                  const on = c.key === sortKey;
                  const Icon = !on ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={on ? (dir === "asc" ? "ascending" : "descending") : "none"}
                      className={cn("px-2 py-1.5 font-medium", c.key !== "hall" && "text-right")}
                    >
                      <Link
                        href={sortHref(c.key)}
                        scroll={false}
                        title={`Sort by ${c.label.toLowerCase()}`}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-muted hover:text-foreground",
                          on && "text-primary",
                          c.key !== "hall" && "flex-row-reverse",
                        )}
                      >
                        {c.label}
                        <Icon aria-hidden="true" className={cn("size-3.5", !on && "opacity-40")} />
                      </Link>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {halls.map((h) => {
                const key = `${h.college}|${h.hall}`;
                return (
                  <tr key={key} className={cn("border-b border-border/60 last:border-0", f === key && "bg-accent/40")}>
                    <td className="px-4 py-2.5">
                      <Link href={`/doubts?tab=halls&sort=${sortKey}&dir=${dir}${f === key ? "" : `&hall=${encodeURIComponent(key)}`}`} scroll={false} className="font-medium hover:underline">
                        {h.college} · {h.hall}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{h.sdis}</td>
                    <td className={cn("px-4 py-2.5 text-right tabular-nums", h.open && "font-semibold")}>{h.open}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{h.accepted}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{h.inProgress}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{h.waiting}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{h.raisedToday}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{h.clearedToday}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <h2 className="text-base font-semibold">
          Unfinished tickets{f ? ` · ${f.replace("|", " · ")}` : ""} <span className="font-normal text-muted-foreground">· {shown.length}</span>
        </h2>
        {shown.length ? <TicketTable rows={shown} caption="Unfinished tickets" extra={{ label: "Waiting", cell: (t) => waited(t.raisedAt) }} /> : <EmptyState title="Nothing unfinished" />}
      </>
    );
  } else if (tab === "progress") {
    const [rows, finished] = await Promise.all([inProgressNow(), recentFinished(50)]);
    body = (
      <>
        <h2 className="text-base font-semibold">
          In progress now <span className="font-normal text-muted-foreground">· {rows.length}</span>
        </h2>
        {rows.length ? (
          <TicketTable rows={rows} caption="Tickets in progress" extra={{ label: "Started", cell: (t) => `${waited(t.startedAt ?? t.raisedAt)} ago` }} />
        ) : (
          <EmptyState title="Nobody is solving a ticket right now" />
        )}
        <h2 className="text-base font-semibold">Recently finished</h2>
        {finished.length ? (
          <TicketTable rows={finished} caption="Recently finished tickets" extra={{ label: "Finished", cell: (t) => at(t.closedAt) }} />
        ) : (
          <EmptyState title="Nothing finished yet" />
        )}
      </>
    );
  } else {
    const [rows, hallsList, people] = await Promise.all([listHallStaff(), studentHalls(), sdiChoices()]);
    body = (
      <>
        <p className="text-[13px] text-muted-foreground">Who gets each hall&apos;s doubt tickets. Instructors and support instructors both see the hall&apos;s queue.</p>
        <HallStaffEditor rows={rows} halls={hallsList} people={people} />
      </>
    );
  }

  // Updates by itself every minute (common/lib/live.ts); the bell's messages come in the same refresh.
  const messages = await inbox(user);

  return (
    <>
      <LiveRefresh seedsInbox />
      <SeedQuery queryKey={inboxKey} data={{ messages, unread: messages.filter((m) => !m.readAt).length }} />
      <nav aria-label="Doubt tickets" className="flex flex-wrap gap-1 border-b border-border">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/doubts?tab=${t.key}`}
            aria-current={t.key === tab ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground",
              t.key === tab ? "border-primary text-foreground" : "border-transparent",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <div className="flex flex-col gap-4">{body}</div>
    </>
  );
}

export default function DoubtsPage({ searchParams }: PageProps<"/doubts">) {
  return (
    <>
      <PageHeader title="Doubt tickets" description="Students' DSA doubts, hall by hall." actions={<TicketSearch />} />
      <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
