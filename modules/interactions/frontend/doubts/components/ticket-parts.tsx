/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import { CircleCheck, Clock, ExternalLink, FileText, MapPin, UserRound, UserRoundCheck } from "lucide-react";
import { cn } from "@/common/lib/utils";
import { at, waited } from "@nxtone/interactions-ui/requests/components/format";
import { STATUS_LABEL, STUDENT_STATUS_LABEL, type TicketStatus } from "../lib/lifecycle";
import type { Ticket, TicketEvent } from "../lib/types";

/* Pieces both the staff and the student pages use. No hooks: safe in server and client components. */

/** Blue for live tickets (darker as work moves on), amber while the student must confirm, grey when finished. */
const PILL: Record<TicketStatus, string> = {
  open: "bg-primary/10 text-primary ring-1 ring-inset ring-primary/25",
  accepted: "bg-primary/10 text-primary",
  in_progress: "bg-primary text-primary-foreground",
  resolved: "bg-warning-soft text-warning",
  closed: "bg-muted text-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

/**
 * The status in words. Students see who has their doubt ("Accepted by Jai Kishan", "Jai Kishan is
 * solving it", "Closed by Jai Kishan · please confirm", "Cleared by Jai Kishan"); staff see "Accepted
 * by …" when it's accepted and the plain status otherwise (the SDI has its own column and line).
 */
export function statusText(t: Pick<Ticket, "status" | "sdiName">, student?: boolean): string {
  const sdi = t.sdiName ?? "an SDI";
  if (t.status === "accepted") return `Accepted by ${sdi}`;
  if (!student) return STATUS_LABEL[t.status];
  switch (t.status) {
    case "in_progress":
      return `${sdi} is solving it`;
    case "resolved":
      return `Closed by ${sdi} · please confirm`;
    case "closed":
      return t.sdiName ? `Cleared by ${t.sdiName}` : STUDENT_STATUS_LABEL.closed;
    default:
      return STUDENT_STATUS_LABEL[t.status];
  }
}

export function TicketStatusPill({ t, student }: { t: Pick<Ticket, "status" | "sdiName">; student?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", PILL[t.status])}>
      {t.status === "closed" ? <CircleCheck aria-hidden="true" className="size-3.5" /> : null}
      {statusText(t, student)}
    </span>
  );
}

/** "Level 1 · Maths › Prime Numbers". */
export const whereOf = (t: Pick<Ticket, "level" | "topic" | "subtopic">) =>
  `${t.level != null ? `Level ${t.level} · ` : ""}${t.topic}${t.subtopic ? ` › ${t.subtopic}` : ""}`;

/** The ticket number as a small blue tag. */
export function TicketCode({ code, href }: { code: string; href?: string }) {
  const cls = "rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold tracking-tight text-primary";
  return href ? (
    <a href={href} className={cn(cls, "hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none")}>
      {code}
    </a>
  ) : (
    <span className={cls}>{code}</span>
  );
}

const meta = "inline-flex items-center gap-1.5";

/** The ticket's head: number, status, when, the topic, and (for staff) who and where. */
export function TicketHead({ t, student, href }: { t: Ticket; student?: boolean; href?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <TicketCode code={t.code} href={href} />
        <TicketStatusPill t={t} student={student} />
        <span className={cn(meta, "ml-auto text-xs text-muted-foreground")}>
          <Clock aria-hidden="true" className="size-3.5" />
          Raised {waited(t.raisedAt)} ago
        </span>
      </div>
      <h3 className="text-[15px] leading-snug font-semibold">
        {t.level != null ? <span className="mr-1.5 text-xs font-medium text-primary">Level {t.level}</span> : null}
        {t.topic}
        {t.subtopic ? <span className="font-normal text-muted-foreground"> › {t.subtopic}</span> : null}
      </h3>
      {!student ? (
        <div className="flex flex-wrap gap-x-3.5 gap-y-0.5 text-xs text-muted-foreground">
          <span className={meta}>
            <UserRound aria-hidden="true" className="size-3.5" />
            <span className="text-foreground">{t.studentName}</span>
            <span className="font-mono text-xs">{t.niatId}</span>
          </span>
          <span className={meta}>
            <MapPin aria-hidden="true" className="size-3.5" />
            {t.college} · {t.hall}
          </span>
          {t.sdiName && t.status !== "accepted" && t.status !== "open" ? (
            <span className={meta}>
              <UserRoundCheck aria-hidden="true" className="size-3.5" />
              SDI: <span className="text-foreground">{t.sdiName}</span>
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The doubt itself, the link, and how it was solved (the transcript the SDI logged). */
export function TicketBody({ t, className, full }: { t: Ticket; className?: string; /** The whole doubt (the ticket page); lists show 3 lines. */ full?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-2 text-[13px]", className)}>
      <p title={full ? undefined : t.question} className={cn("rounded-r-lg border-l-[3px] border-primary/60 bg-primary/5 px-3 py-2 leading-relaxed whitespace-pre-wrap", !full && "line-clamp-3")}>
        {t.question}
      </p>
      {t.link ? (
        <a href={t.link} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-1.5 text-[13px] text-primary hover:underline">
          <ExternalLink aria-hidden="true" className="size-3.5" />
          {t.link.replace(/^https?:\/\//, "").slice(0, 70)}
        </a>
      ) : null}
      {t.transcript ? (
        <details className="group rounded-lg border border-border bg-card">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-primary [&::-webkit-details-marker]:hidden">
            <FileText aria-hidden="true" className="size-3.5" />
            Transcript
            <span className="ml-auto text-xs font-normal text-muted-foreground group-open:hidden">Show</span>
            <span className="ml-auto hidden text-xs font-normal text-muted-foreground group-open:inline">Hide</span>
          </summary>
          <p className="max-h-96 overflow-y-auto border-t border-border px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap">{t.transcript}</p>
        </details>
      ) : null}
      {t.resolution ? (
        <p className="text-[13px] leading-relaxed">
          <span className="font-medium text-muted-foreground">Solved: </span>
          {t.resolution}
        </p>
      ) : null}
    </div>
  );
}

const EVENT_WORD: Record<TicketEvent["kind"], string> = {
  raised: "raised the doubt",
  accepted: "accepted it",
  started: "started it",
  rejected: "gave it back to the hall",
  resolved: "logged the doubt",
  cleared: "confirmed it's cleared",
  still_stuck: "said they're still stuck",
  cancelled: "cancelled it",
};

/** The ticket's history, oldest first. */
export function TicketTimeline({ events }: { events: TicketEvent[] }) {
  if (!events.length) return null;
  return (
    <ol className="flex flex-col gap-2.5 border-l-2 border-primary/20 pl-4">
      {events.map((e, i) => (
        <li key={i} className="relative text-[13px]">
          <span aria-hidden="true" className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-primary/60 ring-2 ring-card" />
          <span className="font-medium">{e.by}</span> {EVENT_WORD[e.kind]}
          <span className="text-muted-foreground"> · {at(e.at)}</span>
          {e.message ? <p className="mt-0.5 text-muted-foreground">“{e.message}”</p> : null}
        </li>
      ))}
    </ol>
  );
}
