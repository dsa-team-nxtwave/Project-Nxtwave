/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, ChevronRight, ClipboardCheck, Hand, Mail, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { StatusPill } from "@/common/components/chips";
import { EmptyState } from "@/common/components/empty-state";
import { SearchField } from "@/common/components/search-field";
import { searchMatcher } from "@/common/lib/search";
import { Button } from "@/common/ui/button";
import { Skeleton } from "@/common/ui/skeleton";
import { cn } from "@/common/lib/utils";
import { markAllReadAction, markReadAction } from "../actions";
import { inboxKey, messagesApi, timeAgo } from "../api";
import { PRIORITY_INFO } from "../audience";
import type { InboxItem } from "../data";

/** What a message is about: written by a person, or sent automatically by a part of NxtOne. */
type Kind = "people" | "interactions" | "requests" | "other";
const KINDS: Record<Kind, { label: string; icon: LucideIcon }> = {
  people: { label: "Messages", icon: Mail },
  interactions: { label: "Interactions", icon: ClipboardCheck },
  requests: { label: "Requests", icon: Hand },
  other: { label: "Updates", icon: Bell },
};
const kindOf = (m: InboxItem): Kind =>
  m.fromId ? "people" : m.fromName === "Interactions" ? "interactions" : m.fromName === "Interaction requests" ? "requests" : "other";

type Filter = "all" | "unread" | Kind;

/** Today, Yesterday, Earlier this week, Older: by the day it arrived, on this device's calendar. */
function groupOf(iso: string) {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(new Date()) - day(new Date(iso))) / 86_400_000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "Earlier this week" : "Older";
}

/**
 * Messages sent to the signed-in person, newest first and grouped by day: one compact row each,
 * unread ones tinted and bold. Opening one marks it read (the bell's count drops at once). An
 * automatic message with a link (a new interaction request, …) opens what it is about; others
 * expand in place.
 */
export function Inbox() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const q = useQuery({ queryKey: inboxKey, queryFn: messagesApi.inbox, meta: { live: true, inbox: true } });
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [pending, startTransition] = useTransition();

  function act(id: string, ack: boolean) {
    startTransition(async () => {
      const result = await markReadAction(id, ack);
      if (!result.ok) toast.error(result.error);
      else if (ack) toast.success("Acknowledged.");
      await queryClient.invalidateQueries({ queryKey: inboxKey });
    });
  }

  /** Mark read without a toast (it fails quietly while viewing as someone), then go to the message's page. */
  function follow(id: string, unread: boolean, link: string) {
    startTransition(async () => {
      if (unread) {
        await markReadAction(id, false);
        await queryClient.invalidateQueries({ queryKey: inboxKey });
      }
      router.push(link);
    });
  }

  function readAll() {
    startTransition(async () => {
      const result = await markAllReadAction();
      if (!result.ok) toast.error(result.error);
      else toast.success(result.message ?? "Done.");
      await queryClient.invalidateQueries({ queryKey: inboxKey });
    });
  }

  if (q.isLoading) return <Skeleton className="h-64 rounded-xl" />;
  if (q.isError) return <EmptyState title="Couldn't load your messages" description={q.error.message} />;
  const messages = q.data?.messages ?? [];
  if (!messages.length) return <EmptyState title="No messages yet" description="Messages from admins and updates about your students show here and on the bell." />;

  const unread = messages.filter((m) => !m.readAt).length;
  const count = (k: Kind) => messages.filter((m) => kindOf(m) === k).length;
  const filters: { key: Filter; label: string; n: number }[] = [
    { key: "all", label: "All", n: messages.length },
    { key: "unread", label: "Unread", n: unread },
    ...(["people", "interactions", "requests", "other"] as const).map((k) => ({ key: k, label: KINDS[k].label, n: count(k) })).filter((f) => f.n > 0),
  ];
  const match = searchMatcher(query);
  const shown = messages
    .filter((m) => (filter === "all" ? true : filter === "unread" ? !m.readAt : kindOf(m) === filter))
    .filter((m) => match(m.subject, m.fromName, m.body));
  const groups: { label: string; items: InboxItem[] }[] = [];
  for (const m of shown) {
    const label = groupOf(m.createdAt);
    const last = groups.at(-1);
    if (last?.label === label) last.items.push(m);
    else groups.push({ label, items: [m] });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Show" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold",
                filter === f.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
              <span className={cn("tabular", f.key === "unread" && f.n ? "text-primary" : "text-muted-foreground")}>{f.n}</span>
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {messages.length > 5 ? <SearchField label="Search messages" placeholder="Subject, sender or text" value={query} onChange={setQuery} className="w-full sm:w-64" /> : null}
          <Button variant="outline" className="h-9 gap-1.5" disabled={!unread || pending} onClick={readAll}>
            <CheckCheck aria-hidden="true" className="size-4" />
            Mark all as read
          </Button>
        </div>
      </div>

      {!shown.length ? (
        <EmptyState
          title={query.trim() ? `No message matches “${query.trim()}”` : filter === "unread" ? "You're all caught up" : "Nothing here"}
          description={filter === "unread" && !query.trim() ? "Every message has been read." : undefined}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {groups.map((g) => (
            <section key={g.label} aria-label={g.label}>
              <h2 className="border-b border-muted bg-surface-subtle px-4 py-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{g.label}</h2>
              <ul className="divide-y divide-muted">
                {g.items.map((m) => {
                  const expanded = open === m.id;
                  const isUnread = !m.readAt;
                  const opens = !!m.link && !m.requireAck;
                  const Icon = KINDS[kindOf(m)].icon;
                  return (
                    <li key={m.id} className={cn(isUnread && "bg-accent/35")}>
                      <button
                        type="button"
                        aria-expanded={opens ? undefined : expanded}
                        onClick={() => {
                          if (opens) return follow(m.id, isUnread, m.link!);
                          setOpen(expanded ? null : m.id);
                          if (isUnread) act(m.id, false);
                        }}
                        className="group flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/60"
                      >
                        <span className="flex w-2 shrink-0 justify-center">
                          {isUnread ? <span className="size-2 rounded-full bg-primary" aria-label="Unread" /> : null}
                        </span>
                        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", isUnread ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
                          <Icon aria-hidden="true" className="size-4" />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className={cn("truncate text-sm", isUnread ? "font-semibold text-foreground" : "text-foreground/85")}>{m.subject}</span>
                          <span className="truncate text-xs text-muted-foreground">
                            {m.fromName}
                            {kindOf(m) === "people" && !expanded ? ` · ${m.body.replace(/\s+/g, " ")}` : ""}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          {m.priority !== "normal" ? <StatusPill tone={m.priority === "urgent" ? "warning" : "accent"}>{PRIORITY_INFO[m.priority].label}</StatusPill> : null}
                          {m.requireAck ? <StatusPill tone={m.ackAt ? "accent" : "warning"}>{m.ackAt ? "Acknowledged" : "Needs acknowledgement"}</StatusPill> : null}
                          <span className="w-16 text-right text-xs whitespace-nowrap text-muted-foreground tabular">{timeAgo(m.createdAt)}</span>
                          <ChevronRight
                            aria-hidden="true"
                            className={cn("size-4 text-muted-foreground transition-transform", opens ? "opacity-0 group-hover:opacity-100" : expanded ? "rotate-90" : "")}
                          />
                        </span>
                      </button>
                      {expanded ? (
                        <div className="flex flex-col gap-3 pr-4 pb-3 pl-[4.25rem]">
                          <p className="text-sm whitespace-pre-line">{m.body}</p>
                          {m.requireAck && !m.ackAt ? (
                            <Button className="h-9 self-start" disabled={pending} onClick={() => act(m.id, true)}>
                              Acknowledge
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
