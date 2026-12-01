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
  const cleared = v.cleared.feePaid && v.cleared.approved;
  const line = open
    ? `${open.topics.map((t) => t.subtopic).join(", ")} · with ${open.pocName}${
        open.status === "postponed" && open.postponedUntil
          ? ` · postponed to ${at(open.postponedUntil)}`
          : open.slotPassed
            ? " · your slot has passed, open to update"
            : open.position && (open.status === "requested" || open.status === "ready")
              ? ` · #${open.position} in the queue`
              : ""
      }`
    : cleared
      ? v.poc
        ? v.cooldownUntil
          ? `Next request from ${at(v.cooldownUntil)} · POC ${v.poc.name}`
          : `Book a slot with ${v.poc.name} or join the open queue.`
        : "You don't have a POC yet."
      : "Locked until your fee is marked paid and an admin approves you.";
  return (
    <Link
      href="/me/interactions"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 hover:border-primary/50 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span className="flex items-center gap-3">
        <Ticket aria-hidden="true" className="size-5 text-muted-foreground" />
        <span className="flex flex-col">
          <span className="font-semibold">Interaction requests</span>
          <span className="text-[13px] text-muted-foreground">{line}</span>
        </span>
      </span>
      <span className="flex items-center gap-2 text-[13px] font-semibold text-primary">
        {open ? <StatusPill tone={STUDENT_STATUS[open.status].tone}>{STUDENT_STATUS[open.status].label}</StatusPill> : null}
        {open ? "Track it →" : `${v.history.length ? "See my requests" : "Open"} →`}
      </span>
    </Link>
  );
}
