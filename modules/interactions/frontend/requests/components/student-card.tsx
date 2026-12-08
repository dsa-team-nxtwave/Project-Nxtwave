/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

import { Ticket } from "lucide-react";
import Link from "next/link";
import { StatusPill } from "@/common/components/chips";
import type { StudentUser } from "@/common/auth/student/session";
import { studentView } from "../data";
import { STUDENT_STATUS } from "../lib/types";
import { at } from "./format";

/** On the student's own page: their open request's status (or how to raise one), linking to Interaction requests. */
export async function StudentRequestsCard({ student }: { student: StudentUser }) {
  const v = await studentView(student).catch(() => null);
  if (!v) return null;
  const open = v.open;
  const line = open
    ? `${open.raisedBy ? `${open.raisedBy} asked you for an interaction: ` : ""}${open.topics.map((t) => t.subtopic || t.topic).join(", ")} · with ${open.pocName}${
        open.status === "postponed" && open.postponedUntil
          ? ` · postponed to ${at(open.postponedUntil)}`
          : open.slotPassed
            ? " · your slot has passed, open to update"
            : open.position && (open.status === "requested" || open.status === "ready")
              ? ` · #${open.position} in the queue`
              : ""
      }`
    : v.poc
      ? v.cooldownUntil
        ? `Next request from ${at(v.cooldownUntil)} · POC ${v.poc.name}`
        : `Book a slot with ${v.poc.name} or join the open queue.`
      : "You don't have a POC yet.";
  return (
    <Link
      href="/me/requests"
      className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:px-6"
    >
      <span className="flex min-w-0 items-center gap-4">
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-strong">
          <Ticket className="size-5" />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{open ? "Your Interaction Request" : "Interaction Requests"}</span>
            {open ? <StatusPill tone={STUDENT_STATUS[open.status].tone}>{STUDENT_STATUS[open.status].label}</StatusPill> : null}
          </span>
          <span className="text-[13px] text-muted-foreground">{line}</span>
        </span>
      </span>
      <span className="flex min-h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors group-hover:bg-primary/85">
        {open ? "Track it" : v.poc && !v.cooldownUntil ? "Raise request" : "See my requests"}
      </span>
    </Link>
  );
}
