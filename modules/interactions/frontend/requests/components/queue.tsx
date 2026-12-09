/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, CalendarClock, Clock, Inbox, Lock, NotebookPen, Play, UserRoundCog } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { StatusPill } from "@/common/components/chips";
import { EmptyState } from "@/common/components/empty-state";
import { Button, buttonVariants } from "@/common/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/common/ui/sheet";
import { Skeleton } from "@/common/ui/skeleton";
import { Textarea } from "@/common/ui/textarea";
import { cn } from "@/common/lib/utils";
import { INBOX_KEY as inboxKey, shareInbox } from "@/common/lib/live";
import { decideAction, deleteRequestAction, feedbackAction, notTakenAction, noteAction, reassignAction, remindAction, startRequestAction } from "../actions";
import { useConfirm } from "@/common/components/confirm";
import {
  MIN_REASON,
  NOT_TAKEN_KINDS,
  NOT_TAKEN_LABEL,
  STATUS_LABEL,
  TAG_LABEL,
  TAGS,
  topicLabel,
  type Done,
  type QueueItem,
  type RequestDetail,
  type RequestStatus,
} from "../lib/types";
import { at, slotLabel, waited } from "./format";

/*
 * Staff side of interaction requests: one tab of a queue (refreshed every minute by the shared timer,
 * common/lib/live.ts), the request cards, and the
 * details drawer with every action the person may take on that request (the server decides which).
 */


const STATUS_TONE: Record<RequestStatus, "accent" | "warning" | "danger" | "neutral"> = {
  requested: "neutral",
  ready: "warning",
  in_progress: "accent",
  pending_approval: "warning",
  completed: "accent",
  not_taken: "neutral",
  no_show: "danger",
  postponed: "warning",
  cancelled: "neutral",
};

export function RequestStatusPill({ status }: { status: RequestStatus }) {
  return <StatusPill tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</StatusPill>;
}

/** The outcome waiting for (or after) approval, e.g. "Not taken · pending approval". */
function OutcomeBadge({ item }: { item: QueueItem }) {
  if (!item.outcome && item.approval !== "rejected") return null;
  const what = item.outcome === "taken" ? "Taken" : item.outcome === "not_taken" ? (item.notTakenKind === "no_show" ? "No-show" : "Not taken") : "Outcome";
  // No approval at all: a Taken interaction completes without one (since 1 Dec 2026).
  if (!item.approval) return <StatusPill tone="accent">{what}</StatusPill>;
  const tone = item.approval === "approved" ? "accent" : item.approval === "rejected" ? "danger" : "warning";
  const label = item.approval === "rejected" ? "Rejected · back with the POC" : `${what} · ${item.approval === "approved" ? "approved" : "pending approval"}`;
  return <StatusPill tone={tone}>{label}</StatusPill>;
}

/** Re-renders every 30 s so wait times stay current between polls. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function QueueCard({ item, onOpen, showPoc, now }: { item: QueueItem; onOpen: (id: string) => void; showPoc: boolean; now: number }) {
  const waiting = item.status === "requested" || item.status === "ready";
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(item.id)}
        className="flex w-full flex-col gap-2 rounded-xl border border-border bg-card p-3.5 text-left transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="flex flex-wrap items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="block font-semibold">
              {item.position && waiting ? <span className="mr-1.5 text-muted-foreground tabular">#{item.position}</span> : null}
              {item.studentName}
            </span>
            <span className="text-xs text-muted-foreground tabular">{item.niatId}</span>
          </span>
          <span className="flex flex-wrap items-center gap-1.5">
            {item.slotPassed ? <StatusPill tone="danger">Slot passed</StatusPill> : null}
            {item.level !== null ? <StatusPill>Level {item.level}</StatusPill> : null}
            <RequestStatusPill status={item.status} />
          </span>
        </span>
        <span className="flex flex-wrap gap-1">
          {item.topics.map((t, i) => (
            <span key={i} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-sidebar-foreground">
              {topicLabel(t)}
            </span>
          ))}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {showPoc ? (
            <span>
              POC <b className="font-semibold text-foreground">{item.sdiName}</b>
            </span>
          ) : null}
          {item.slot ? (
            <span className="inline-flex items-center gap-1">
              <CalendarClock aria-hidden="true" className="size-3.5" /> {slotLabel(item.slot)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              <Inbox aria-hidden="true" className="size-3.5" /> Open queue
            </span>
          )}
          {item.status === "postponed" && item.postponedUntil ? (
            <span className="inline-flex items-center gap-1 font-semibold text-foreground">
              <CalendarClock aria-hidden="true" className="size-3.5" /> Postponed to {at(item.postponedUntil)}
            </span>
          ) : null}
          {item.inactiveSince ? (
            <span className="inline-flex items-center gap-1 font-semibold text-destructive">
              <Clock aria-hidden="true" className="size-3.5" /> No action since {at(item.inactiveSince)}
            </span>
          ) : null}
          <span>Raised {at(item.requestedAt)}</span>
          {item.raisedBy ? <StatusPill tone="accent">Requested by {item.raisedBy}</StatusPill> : null}
          {waiting ? (
            <span className="inline-flex items-center gap-1">
              <Clock aria-hidden="true" className="size-3.5" />
              {item.status === "ready" ? `Ready for ${waited(item.readyAt ?? item.requestedAt, now)}` : `Waiting ${waited(item.requestedAt, now)}`}
            </span>
          ) : null}
          <OutcomeBadge item={item} />
          {item.hasFeedback ? <StatusPill tone="accent">Feedback sent</StatusPill> : null}
        </span>
        {item.note ? (
          <span className="line-clamp-2 text-xs text-muted-foreground">
            {item.raisedBy ? `Note from ${item.raisedBy}` : "Student's note"}: {item.note}
          </span>
        ) : null}
      </button>
    </li>
  );
}

/** One tab of a queue, polled every 10 s. Clicking a card opens its details. */
/** Team queue filters (applied in the browser to the polled list, which is already scoped on the server). */
type Filters = { sdi: string; student: string; from: string; status: string };
const NO_FILTERS: Filters = { sdi: "", student: "", from: "", status: "" };

function applyFilters(items: QueueItem[], f: Filters): QueueItem[] {
  const text = f.student.trim().toLowerCase();
  // "from" is an IST date: raised on or after its start.
  const since = f.from ? new Date(`${f.from}T00:00:00+05:30`).getTime() : null;
  return items.filter(
    (i) =>
      (!f.sdi || i.sdiId === f.sdi) &&
      (!text || i.studentName.toLowerCase().includes(text) || i.niatId.toLowerCase().includes(text)) &&
      (since === null || new Date(i.requestedAt).getTime() >= since) &&
      (!f.status || i.status === f.status),
  );
}

function FilterBar({ items, f, set }: { items: QueueItem[]; f: Filters; set: (f: Filters) => void }) {
  const sdis = [...new Map(items.map((i) => [i.sdiId, i.sdiName])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const statuses = [...new Set(items.map((i) => i.status))];
  const box = "h-10 rounded-lg border border-input bg-card px-3 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
  const label = "flex flex-col gap-1 text-xs font-medium text-muted-foreground";
  const on = f.sdi || f.student || f.from || f.status;
  return (
    <div role="search" aria-label="Filter the team queue" className="flex flex-wrap items-end gap-3">
      <label className={label}>
        SDI
        <select value={f.sdi} onChange={(e) => set({ ...f, sdi: e.target.value })} className={cn(box, "w-44")}>
          <option value="">Everyone</option>
          {sdis.map(([sid, name]) => (
            <option key={sid} value={sid}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        Student
        <input value={f.student} onChange={(e) => set({ ...f, student: e.target.value })} placeholder="Name or NIAT ID" className={cn(box, "w-48")} />
      </label>
      <label className={label}>
        Raised from
        <input type="date" value={f.from} onChange={(e) => set({ ...f, from: e.target.value })} className={box} />
      </label>
      <label className={label}>
        Status
        <select value={f.status} onChange={(e) => set({ ...f, status: e.target.value })} className={cn(box, "w-40")}>
          <option value="">Any</option>
          {statuses.map((st) => (
            <option key={st} value={st}>
              {STATUS_LABEL[st]}
            </option>
          ))}
        </select>
      </label>
      {on ? (
        <Button variant="ghost" className="h-10" onClick={() => set(NO_FILTERS)}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}

export function QueueTab({
  tab,
  empty,
  showPoc,
  allClosed,
  filters,
  everyone,
}: {
  tab: string;
  empty: string;
  showPoc: boolean;
  allClosed?: boolean;
  filters?: boolean;
  /** A manager looking at every team instead of their own Senior SDIs'. */
  everyone?: boolean;
}) {
  const now = useNow();
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const [f, setF] = useState<Filters>(NO_FILTERS);
  // Raised between these dates (IST, both included); empty = any date.
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const q = useQuery({
    queryKey: ["requests", "queue", tab, !!allClosed, !!everyone],
    queryFn: async () => {
      const res = await fetch(`/api/requests/queue?tab=${tab}${allClosed ? "&all=1" : ""}${everyone ? "&scope=all" : ""}&inbox=1`, { cache: "no-store" });
      if (!res.ok) throw new Error(res.status === 401 ? "Sign in again." : "Couldn't load the queue.");
      const body = (await res.json()) as { items: QueueItem[]; approvals: number; inbox?: unknown };
      if (body.inbox) qc.setQueryData(inboxKey, body.inbox); // the bell, from the same call
      return body;
    },
    meta: { live: true },
  });
  // While the queue is on screen it brings the bell's data, so the bell skips its own call.
  useEffect(() => shareInbox(), []);
  if (q.isPending) return <QueueSkeleton />;
  if (q.isError && !q.data) {
    return (
      <p role="alert" className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-destructive">
        {q.error.message}{" "}
        <button type="button" className="font-semibold underline" onClick={() => void q.refetch()}>
          Try again
        </button>
      </p>
    );
  }
  const all = q.data?.items ?? [];
  const raisedDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const inDates = (i: QueueItem) => (!from || raisedDay(i.requestedAt) >= from) && (!to || raisedDay(i.requestedAt) <= to);
  const items = (filters ? applyFilters(all, f) : all).filter(inDates);
  const dateField = "h-8 rounded-lg border border-input bg-background px-2 text-[13px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
  return (
    <>
      {filters && all.length ? <FilterBar items={all} f={f} set={setF} /> : null}
      {all.length ? (
        <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
          <span className="font-medium text-muted-foreground">Raised</span>
          <label className="sr-only" htmlFor={`raised-from-${tab}`}>
            Raised from
          </label>
          <input id={`raised-from-${tab}`} type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={dateField} />
          <span aria-hidden="true" className="text-muted-foreground">
            –
          </span>
          <label className="sr-only" htmlFor={`raised-to-${tab}`}>
            Raised to
          </label>
          <input id={`raised-to-${tab}`} type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={dateField} />
          {from || to ? (
            <button
              type="button"
              onClick={() => {
                setFrom("");
                setTo("");
              }}
              className="rounded-md px-2 py-1 text-primary hover:bg-muted"
            >
              Clear dates
            </button>
          ) : null}
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {items.length !== all.length ? `${items.length} of ${all.length} requests` : `${items.length} request${items.length === 1 ? "" : "s"}`} · updates every minute
        {q.isError ? " · couldn't refresh just now" : ""}
      </p>
      {!items.length && all.length ? (
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">No request matches these filters.</p>
      ) : items.length ? (
        <ul className="grid gap-2.5 md:grid-cols-2 2xl:grid-cols-3">
          {items.map((item) => (
            <QueueCard key={item.id} item={item} onOpen={setOpen} showPoc={showPoc} now={now} />
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border border-border bg-card p-5">
          <EmptyState icon={Inbox} title={empty} />
        </div>
      )}
      <RequestSheet id={open} onClose={() => setOpen(null)} />
    </>
  );
}

function QueueSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-2.5 md:grid-cols-2">
      <span className="sr-only">Loading requests…</span>
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-28 rounded-xl" />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- details drawer

/** Opens one request's drawer as the page loads (Interaction requests ?request=…, from a notification). */
export function OpenRequestOnLoad({ id }: { id: string }) {
  const [open, setOpen] = useState<string | null>(id);
  return <RequestSheet id={open} onClose={() => setOpen(null)} />;
}

/** The details drawer for one request (also opened from the admin table). */
export function RequestSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const q = useQuery({
    queryKey: ["requests", "one", id],
    enabled: !!id,
    queryFn: async () => {
      const res = await fetch(`/api/requests/${id}`, { cache: "no-store" });
      if (!res.ok) throw new Error(res.status === 404 ? "This request isn't available to you." : "Couldn't load the request.");
      return (await res.json()) as RequestDetail;
    },
  });
  return (
    <Sheet open={!!id} onOpenChange={(o) => (!o ? onClose() : null)}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        {q.data ? (
          <Detail key={q.data.item.id + q.data.item.status} detail={q.data} onClose={onClose} />
        ) : (
          <>
            <SheetHeader>
              <SheetTitle>Interaction request</SheetTitle>
              <SheetDescription>{q.isError ? q.error.message : "Loading…"}</SheetDescription>
            </SheetHeader>
            {q.isPending ? <Skeleton className="mx-4 h-64 rounded-xl" /> : null}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-2 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-medium break-words">{children}</dd>
    </div>
  );
}

const field = "w-full rounded-lg border border-input bg-card px-3 py-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function Detail({ detail, onClose }: { detail: RequestDetail; onClose: () => void }) {
  const { item, allowed } = detail;
  const qc = useQueryClient();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [panel, setPanel] = useState<"" | "not_taken" | "decide" | "feedback" | "note" | "reassign">("");
  const { ask, dialog } = useConfirm();
  const run = (work: () => Promise<Done>, after?: () => void) =>
    startTransition(async () => {
      const r = await work();
      if (r.ok) {
        toast.success(r.message);
        setPanel("");
        after?.();
        await qc.invalidateQueries({ queryKey: ["requests"] });
        router.refresh();
      } else toast.error(r.error);
    });

  return (
    <>
      {dialog}
      <SheetHeader>
        <SheetTitle className="flex flex-wrap items-center gap-2">
          {item.studentName}
          <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground tabular">{item.niatId}</span>
        </SheetTitle>
        <SheetDescription className="flex flex-wrap items-center gap-1.5">
          <RequestStatusPill status={item.status} />
          <OutcomeBadge item={item} />
          <span>Request #{item.id}</span>
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-4 px-4 pb-6 text-[13px]">
        <dl className="rounded-lg border border-border bg-card px-3 py-2">
          <Row label="Level">{item.level ?? "—"}</Row>
          <Row label="Topics">{item.topics.map(topicLabel).join(", ") || "—"}</Row>
          <Row label="Slot">{item.slot ? slotLabel(item.slot) : "Open queue"}</Row>
          {item.position ? <Row label="Queue position">#{item.position} with {item.sdiName}</Row> : null}
          {item.slotPassed ? (
            <Row label="Slot passed">
              <span className="font-semibold text-destructive">The slot ended and nobody started it.</span> Start it now, or mark it not taken with the reason.
            </Row>
          ) : null}
          {item.inactiveSince ? (
            <Row label="Inactive">
              <span className="font-semibold text-destructive">No action since {at(item.inactiveSince)}.</span> Remind the SDI or hand it to someone else.
            </Row>
          ) : null}
          <Row label="POC (SDI)">{item.sdiName}</Row>
          <Row label="Senior SDI">{item.seniorName ?? "None (an admin approves)"}</Row>
          <Row label="Raised">
            {at(item.requestedAt)}
            {item.raisedBy ? ` · by ${item.raisedBy}, for the student` : " · by the student"}
          </Row>
          {item.readyAt ? <Row label="Ready">{at(item.readyAt)}</Row> : null}
          {item.startedAt ? <Row label="Started">{at(item.startedAt)}</Row> : null}
          {item.note ? <Row label={item.raisedBy ? `Note from ${item.raisedBy}` : "Student's note"}>{item.note}</Row> : null}
          {item.outcome ? (
            <Row label="POC's outcome">
              {item.outcome === "taken" ? "Taken" : `Not taken · ${item.notTakenKind ? NOT_TAKEN_LABEL[item.notTakenKind] : ""}`}
              {item.reason ? <span className="block font-normal text-sidebar-foreground">“{item.reason}”</span> : null}
            </Row>
          ) : null}
          {item.approval ? (
            <Row label="Approval">
              {item.approval === "pending" ? "Waiting for the Senior SDI" : item.approval === "approved" ? "Approved" : "Rejected"}
              {item.approvalReason ? <span className="block font-normal text-sidebar-foreground">“{item.approvalReason}”</span> : null}
            </Row>
          ) : null}
          {detail.studentRating ? (
            <Row label="Student's rating">
              <span aria-hidden="true">
                {"★".repeat(detail.studentRating.rating)}
                <span className="text-muted-foreground">{"★".repeat(5 - detail.studentRating.rating)}</span>
              </span>{" "}
              {detail.studentRating.rating}/5
              {detail.studentRating.comment ? <span className="block font-normal text-sidebar-foreground">“{detail.studentRating.comment}”</span> : null}
            </Row>
          ) : null}
          {item.interactionId ? (
            <Row label="Interaction log">
              <Link href={`/students/${item.niatId}#interactions`} className="font-semibold text-primary hover:text-accent-strong" onClick={onClose}>
                View it on {item.studentName}&apos;s page →
              </Link>
            </Row>
          ) : null}
        </dl>

        {/* Actions: only the ones the server allows for this person and this state. */}
        <div className="flex flex-wrap gap-2">
          {allowed.start ? (
            <Button
              disabled={pending}
              onClick={() =>
                // Started: go straight to logging it for this student (saving marks the request Taken).
                run(
                  () => startRequestAction(item.id),
                  () => {
                    onClose();
                    router.push(`/log-interaction?niat=${item.niatId}&request=${item.id}`);
                  },
                )
              }
            >
              <Play /> Start interaction
            </Button>
          ) : null}
          {allowed.delete ? (
            <Button
              variant="outline"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() =>
                ask({
                  title: `Delete ${item.studentName}'s interaction request?`,
                  description:
                    "The request and everything kept with it go for good: its topics, history, feedback and the student's rating. A booked slot gets its seat back. An interaction log saved for it stays on the student's page. This can't be undone; the change log keeps a record of the deletion.",
                  changes: [
                    { label: "Student", after: `${item.studentName} · ${item.niatId}` },
                    { label: "Status", before: STATUS_LABEL[item.status], after: "Deleted" },
                    { label: "POC", after: item.sdiName },
                  ],
                  confirmLabel: "Delete request",
                  danger: true,
                  action: () => deleteRequestAction(item.id),
                  onSuccess: () => {
                    onClose();
                    void qc.invalidateQueries({ queryKey: ["requests"] });
                  },
                })
              }
            >
              Delete request
            </Button>
          ) : null}
          {allowed.markTaken ? (
            <Link href={`/log-interaction?niat=${item.niatId}&request=${item.id}`} className={buttonVariants({ variant: item.status === "in_progress" ? "default" : "outline" })} onClick={onClose}>
              <NotebookPen /> Mark taken (log it)
            </Link>
          ) : null}
          {allowed.markNotTaken ? (
            <Button variant="outline" aria-expanded={panel === "not_taken"} onClick={() => setPanel(panel === "not_taken" ? "" : "not_taken")}>
              Mark not taken
            </Button>
          ) : null}
          {allowed.decide ? (
            <Button aria-expanded={panel === "decide"} onClick={() => setPanel(panel === "decide" ? "" : "decide")}>
              Approve or reject
            </Button>
          ) : null}
          {allowed.remind ? (
            <Button variant="outline" disabled={pending} onClick={() => run(() => remindAction(item.id))}>
              <BellRing /> Remind {item.sdiName}
            </Button>
          ) : null}
          {(allowed.reassignTo.length || allowed.reassignHint) && (item.status === "requested" || item.status === "ready" || item.status === "postponed") ? (
            <Button variant="outline" aria-expanded={panel === "reassign"} onClick={() => setPanel(panel === "reassign" ? "" : "reassign")}>
              <UserRoundCog /> Hand to someone else
            </Button>
          ) : null}
          {allowed.feedback ? (
            <Button variant="outline" aria-expanded={panel === "feedback"} onClick={() => setPanel(panel === "feedback" ? "" : "feedback")}>
              Send feedback
            </Button>
          ) : null}
          {allowed.note ? (
            <Button variant="outline" aria-expanded={panel === "note"} onClick={() => setPanel(panel === "note" ? "" : "note")}>
              Add note
            </Button>
          ) : null}
          {!allowed.note && !allowed.start ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lock aria-hidden="true" className="size-3.5" /> Read-only for you
            </span>
          ) : null}
        </div>

        {panel === "not_taken" ? <NotTakenForm pending={pending} onSubmit={(kind, reason) => run(() => notTakenAction(item.id, kind, reason))} onCancel={() => setPanel("")} /> : null}
        {panel === "decide" ? (
          <DecideForm item={item} targets={allowed.reassignTo} pending={pending} onSubmit={(d, reason, to) => run(() => decideAction(item.id, d, reason, to))} onCancel={() => setPanel("")} />
        ) : null}
        {panel === "reassign" ? (
          <ReassignForm targets={allowed.reassignTo} needsReason={allowed.reassignReason} hint={allowed.reassignHint} pending={pending} onSubmit={(to, why) => run(() => reassignAction(item.id, to, why))} onCancel={() => setPanel("")} />
        ) : null}
        {panel === "feedback" ? <FeedbackForm pending={pending} onSubmit={(tag, msg, note) => run(() => feedbackAction(item.id, tag, msg, note))} onCancel={() => setPanel("")} /> : null}
        {panel === "note" ? <NoteForm pending={pending} onSubmit={(msg) => run(() => noteAction(item.id, msg))} onCancel={() => setPanel("")} /> : null}

        {detail.feedback.length ? (
          <section aria-labelledby="req-fb-h" className="flex flex-col gap-2">
            <h3 id="req-fb-h" className="text-sm font-semibold">
              Performance Feedback
            </h3>
            {detail.feedback.map((f) => (
              <div key={f.id} className="rounded-lg border border-border bg-card px-3 py-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <StatusPill tone={TAGS.find((t) => t.value === f.tag)?.tone}>{TAG_LABEL[f.tag]}</StatusPill>
                  {f.author} · {at(f.at)}
                </div>
                <p className="mt-1">
                  <span className="text-xs font-semibold text-muted-foreground">To the student: </span>
                  {f.studentMessage}
                </p>
                {f.internalNote ? (
                  <p className="mt-1 rounded bg-warning-soft/60 px-2 py-1 text-xs">
                    <b>Internal (never shown to the student):</b> {f.internalNote}
                  </p>
                ) : null}
              </div>
            ))}
          </section>
        ) : null}

        {detail.refusals.length ? (
          <section aria-labelledby="req-refusals-h" className="flex flex-col gap-2">
            <h3 id="req-refusals-h" className="text-sm font-semibold">
              Refusals and Decisions
            </h3>
            {detail.refusals.map((x, i) => (
              <div key={i} className="rounded-lg border border-border bg-card px-3 py-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <StatusPill tone={x.decision === "approved" ? "neutral" : x.decision === "rejected" ? "danger" : "warning"}>
                    {x.decision === "pending" ? "Waiting" : x.decision === "approved" ? "Approved" : "Rejected"}
                  </StatusPill>
                  {NOT_TAKEN_LABEL[x.kind]} · {at(x.requestedAt)}
                </div>
                <p className="mt-1">“{x.reason}”</p>
                {x.decidedBy ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {x.decidedBy} · {at(x.decidedAt)}
                    {x.remark ? ` · “${x.remark}”` : ""}
                    {x.handedTo ? ` · handed to ${x.handedTo}` : ""}
                  </p>
                ) : null}
              </div>
            ))}
          </section>
        ) : null}

        {detail.assignments.length > 1 ? (
          <section aria-labelledby="req-assign-h" className="flex flex-col gap-1.5">
            <h3 id="req-assign-h" className="text-sm font-semibold">
              Who Had It
            </h3>
            <ol className="flex flex-col gap-1">
              {detail.assignments.map((a, i) => (
                <li key={i} className="text-xs">
                  <b className="font-semibold">{a.sdiName}</b>
                  {a.seniorName ? <span className="text-muted-foreground"> (Senior SDI {a.seniorName})</span> : null}
                  <span className="text-muted-foreground">
                    {" "}
                    · {at(a.assignedAt)}
                    {a.endedAt ? ` to ${at(a.endedAt)}` : " · now"}
                    {a.reason ? ` · ${a.reason}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <section aria-labelledby="req-history-h" className="flex flex-col gap-2">
          <h3 id="req-history-h" className="text-sm font-semibold">
            History
          </h3>
          <ol className="flex flex-col">
            {detail.events.map((e) => (
              <li key={e.id} className="flex gap-2.5 border-l-2 border-border py-1.5 pl-3">
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">
                    {at(e.at)} · <b className="font-semibold text-foreground">{e.author}</b> {e.internal ? <StatusPill>Staff only</StatusPill> : null}
                  </div>
                  <p className="break-words">{e.message}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

function FormBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-primary/40 bg-primary/5 p-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </div>
  );
}

function NotTakenForm({ pending, onSubmit, onCancel }: { pending: boolean; onSubmit: (kind: string, reason: string) => void; onCancel: () => void }) {
  const [kind, setKind] = useState("");
  const [reason, setReason] = useState("");
  const short = reason.trim().length < MIN_REASON;
  return (
    <FormBox title="Mark not taken">
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-xs font-medium text-muted-foreground">Why</legend>
        {NOT_TAKEN_KINDS.map((k) => (
          <label key={k.value} className="flex items-center gap-2">
            <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} className="size-4 accent-primary" />
            {k.label}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Reason (required, at least {MIN_REASON} characters; staff only)
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={3} className={field} />
      </label>
      <p className="text-xs text-muted-foreground">It then waits for the Senior SDI&apos;s approval.</p>
      <div className="flex gap-2">
        <Button disabled={pending || !kind || short} onClick={() => onSubmit(kind, reason)}>
          {pending ? "Saving…" : "Mark not taken"}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </FormBox>
  );
}

function DecideForm({
  item,
  targets,
  pending,
  onSubmit,
  onCancel,
}: {
  item: QueueItem;
  targets: { id: string; name: string }[];
  pending: boolean;
  onSubmit: (decision: "approve" | "reject", reason: string, to: string | null) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const [to, setTo] = useState("");
  const notTaken = item.outcome === "not_taken";
  return (
    <FormBox title={`Decide on "${item.outcome === "taken" ? "Taken" : "Not taken"}"`}>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Remark ({notTaken ? "required" : "required to reject, optional to approve"}; staff only)
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={3} className={field} />
      </label>
      {notTaken && targets.length ? (
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Hand it to (optional; any active SDI)
          <select value={to} onChange={(e) => setTo(e.target.value)} className={cn(field, "h-10 py-0")}>
            <option value="">No one: approve closes it as {item.notTakenKind === "no_show" ? "missed" : "not taken"}; reject returns it to {item.sdiName}</option>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending || (notTaken && reason.trim().length < 3)} onClick={() => onSubmit("approve", reason, to || null)}>
          {to ? "Approve and hand over" : "Approve"}
        </Button>
        <Button variant="outline" className="text-destructive" disabled={pending || reason.trim().length < 3} onClick={() => onSubmit("reject", reason, notTaken ? to || null : null)}>
          {to ? "Reject and hand over" : "Reject"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Rejecting needs a reason and sends it back to Raised:{" "}
        {item.outcome === "taken" ? "to In progress with the POC" : to ? "in the chosen SDI's queue, who gets a message" : `in ${item.sdiName}'s queue as Ready`}. Earlier SDIs and
        refusals stay in the history.
      </p>
    </FormBox>
  );
}

/**
 * Hand a waiting request to someone else. The Senior SDI or an admin: any POC, reason optional. The request's
 * own SDI (`needsReason`): only a support instructor of the student's hall, with a reason (5+ characters).
 */
function ReassignForm({
  targets,
  needsReason,
  hint,
  pending,
  onSubmit,
  onCancel,
}: {
  targets: { id: string; name: string }[];
  needsReason: boolean;
  /** Nobody to hand it to, and why (no Support POC for the student's hall). */
  hint: string | null;
  pending: boolean;
  onSubmit: (to: string, reason: string) => void;
  onCancel: () => void;
}) {
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const short = needsReason && reason.trim().length < 5;
  if (!targets.length && hint) {
    return (
      <FormBox title="Hand to the hall's support instructor">
        <p role="status" className="rounded-lg border border-warning-border bg-warning-soft px-3 py-2 text-[13px] text-warning">
          {hint}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancel}>
            Close
          </Button>
        </div>
      </FormBox>
    );
  }
  return (
    <FormBox title={needsReason ? "Hand to the hall's support instructor" : "Hand to someone else"}>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Who takes it
        <select value={to} onChange={(e) => setTo(e.target.value)} className={cn(field, "h-10 py-0")}>
          <option value="">Pick a person</option>
          {targets.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        <span>
          Reason{needsReason ? <span aria-hidden="true" className="ml-0.5 text-[#E5484D]">*</span> : <span className="font-normal"> (optional)</span>}
        </span>
        <textarea
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. I'm in another hall today; Keshav is covering Hall 2"
          className={cn(field, "py-2")}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        It joins their open queue (its slot seat is given back). The student&apos;s POC doesn&apos;t change.
        {needsReason ? " The reason is kept in the request's history and sent to them and your Senior SDI." : ""}
      </p>
      <div className="flex gap-2">
        <Button disabled={pending || !to || short} onClick={() => onSubmit(to, reason)}>
          Hand over
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </FormBox>
  );
}

function FeedbackForm({ pending, onSubmit, onCancel }: { pending: boolean; onSubmit: (tag: string, message: string, note: string) => void; onCancel: () => void }) {
  const [tag, setTag] = useState("");
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  return (
    <FormBox title="Performance feedback">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1 w-full text-xs font-medium text-muted-foreground">How is the student doing?</legend>
        {TAGS.map((t) => (
          <label key={t.value} className={cn("flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px] font-semibold", tag === t.value ? "border-primary bg-primary/10" : "border-input bg-card")}>
            <input type="radio" name="tag" value={t.value} checked={tag === t.value} onChange={() => setTag(t.value)} className="size-4 accent-primary" />
            {t.label}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Message to the student (they see this)
        <Textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} rows={3} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Internal note (optional; staff only, never shown to the student)
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={2} className={field} />
      </label>
      <div className="flex gap-2">
        <Button disabled={pending || !tag || !message.trim()} onClick={() => onSubmit(tag, message, note)}>
          Send feedback
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </FormBox>
  );
}

function NoteForm({ pending, onSubmit, onCancel }: { pending: boolean; onSubmit: (message: string) => void; onCancel: () => void }) {
  const [message, setMessage] = useState("");
  return (
    <FormBox title="Add a note (staff only)">
      <Textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} rows={3} className={field} aria-label="Note" />
      <div className="flex gap-2">
        <Button disabled={pending || !message.trim()} onClick={() => onSubmit(message)}>
          Add note
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </FormBox>
  );
}

/** Opens the drawer for a row of a server-rendered table (the admin view). */
export function OpenRequestButton({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(id)} aria-label={label}>
        Open
      </Button>
      <RequestSheet id={open} onClose={() => setOpen(null)} />
    </>
  );
}
