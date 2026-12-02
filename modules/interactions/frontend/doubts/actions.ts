/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser, viewOnly } from "@/common/auth/session";
import { getOptionalStudent } from "@/common/auth/student/session";
import { getStructure } from "@nxtone/interactions-ui/curriculum/structure";
import { subtopicNames, topicNames } from "@nxtone/interactions-ui/curriculum/lib/structure";
import * as data from "./data";
import { parseTicketCode } from "./lib/lifecycle";
import type { TicketDone, TicketFail } from "./lib/types";

/*
 * Server actions for doubt tickets. Input is checked here; who may do what, on which ticket, is checked
 * again in ./data.ts inside the transaction that makes the change.
 */

const id = z.string().regex(/^\d{1,12}$/);
const bad = (error = "Check the form and try again."): TicketFail => ({ ok: false, code: "INVALID", error });

function refresh() {
  revalidatePath("/doubts", "layout");
  revalidatePath("/me/doubts");
}

async function after(result: Promise<TicketDone>): Promise<TicketDone> {
  const r = await result;
  if (r.ok) refresh();
  return r;
}

async function staff() {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return { blocked: { ok: false as const, code: "FORBIDDEN" as const, error: blocked.error } };
  return { user: await getSessionUser() };
}

async function student() {
  const s = await getOptionalStudent();
  if (!s) return { blocked: { ok: false as const, code: "FORBIDDEN" as const, error: "Sign in again." } };
  if (s.viewedBy) return { blocked: { ok: false as const, code: "FORBIDDEN" as const, error: "You're viewing as this student, so nothing can be saved." } };
  return { student: s };
}

// ---------------------------------------------------------------- staff

/** The ticket number someone typed in the search box → its id, if that ticket exists. */
export async function findTicketAction(text: string): Promise<{ ok: true; id: string } | TicketFail> {
  const user = await getSessionUser();
  const ticketId = parseTicketCode(text);
  if (!ticketId) return bad("Type a ticket number, like #DSA10023.");
  const t = await data.getTicket(user, ticketId);
  return t ? { ok: true, id: t.id } : { ok: false, code: "NOT_FOUND", error: `There's no ticket #DSA${ticketId}.` };
}

export async function acceptTicketAction(ticketId: string): Promise<TicketDone> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  if (!id.safeParse(ticketId).success) return bad();
  return after(data.acceptTicket(s.user, ticketId));
}

export async function startTicketAction(ticketId: string): Promise<TicketDone> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  if (!id.safeParse(ticketId).success) return bad();
  return after(data.startTicket(s.user, ticketId));
}

export async function rejectTicketAction(ticketId: string, reason: string): Promise<TicketDone> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  const parsed = z.object({ id, reason: z.string().trim().min(5).max(1000) }).safeParse({ id: ticketId, reason });
  if (!parsed.success) return bad("Say why you're giving it back (a few words), so the next SDI knows.");
  return after(data.rejectTicket(s.user, parsed.data.id, parsed.data.reason));
}

/** Log the doubt: the pasted transcript closes the ticket. */
export async function logDoubtAction(ticketId: string, transcript: string): Promise<TicketDone> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  const parsed = z.object({ id, transcript: z.string().trim().min(data.TRANSCRIPT_MIN).max(data.TRANSCRIPT_MAX) }).safeParse({ id: ticketId, transcript });
  if (!parsed.success) return bad("Paste the transcript of the doubt (100,000 characters at most).");
  return after(data.logDoubt(s.user, parsed.data.id, parsed.data.transcript));
}

export async function deleteTicketAction(ticketId: string): Promise<TicketDone> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  if (!id.safeParse(ticketId).success) return bad();
  return after(data.deleteTicket(s.user, ticketId));
}

export async function addHallStaffAction(college: string, hall: string, staffId: string, kind: string): Promise<TicketDone> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  const parsed = z
    .object({ college: z.string().min(1).max(20), hall: z.string().min(1).max(60), staffId: id, kind: z.enum(["instructor", "support"]) })
    .safeParse({ college, hall, staffId, kind });
  if (!parsed.success) return bad("Pick a hall and a person.");
  return after(data.addHallStaff(s.user, parsed.data.college, parsed.data.hall, parsed.data.staffId, parsed.data.kind));
}

export async function removeHallStaffAction(college: string, hall: string, staffId: string): Promise<TicketDone> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  if (!id.safeParse(staffId).success) return bad();
  return after(data.removeHallStaff(s.user, college, hall, staffId));
}

// ---------------------------------------------------------------- the student

export async function raiseTicketAction(input: { level: number; topic: string; subtopic: string | null; question: string; link: string }): Promise<TicketDone> {
  const s = await student();
  if (s.blocked) return s.blocked;
  const parsed = z
    .object({
      level: z.number().int().min(0).max(15),
      topic: z.string().trim().min(1).max(200),
      subtopic: z.string().trim().max(200).nullable(),
      question: z.string().trim().min(10, "Describe the doubt in a sentence or two (at least 10 characters).").max(2000),
      link: z.union([z.literal(""), z.string().trim().url("The link should start with https://").max(500)]),
    })
    .safeParse(input);
  if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? undefined);
  const structure = await getStructure();
  const allowed = (level: number, topic: string, subtopic: string | null) => {
    if (!topicNames(structure, level).includes(topic)) return false;
    const subs = subtopicNames(structure, level, topic);
    return subtopic ? subs.includes(subtopic) : true;
  };
  const { link, ...rest } = parsed.data;
  return after(data.raiseTicket(s.student, { ...rest, subtopic: rest.subtopic || null, link: link || null }, allowed));
}

export async function confirmTicketAction(ticketId: string): Promise<TicketDone> {
  const s = await student();
  if (s.blocked) return s.blocked;
  if (!id.safeParse(ticketId).success) return bad();
  return after(data.confirmTicket(s.student, ticketId, ""));
}

export async function stillStuckAction(ticketId: string, note: string): Promise<TicketDone> {
  const s = await student();
  if (s.blocked) return s.blocked;
  const parsed = z.object({ id, note: z.string().trim().min(5).max(1000) }).safeParse({ id: ticketId, note });
  if (!parsed.success) return bad("Say what is still unclear (a few words), so the SDI knows where to pick up.");
  return after(data.stillStuckTicket(s.student, parsed.data.id, parsed.data.note));
}

export async function cancelTicketAction(ticketId: string): Promise<TicketDone> {
  const s = await student();
  if (s.blocked) return s.blocked;
  if (!id.safeParse(ticketId).success) return bad();
  return after(data.cancelTicket(s.student, ticketId, ""));
}
