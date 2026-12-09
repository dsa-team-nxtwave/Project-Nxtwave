/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser, viewOnly } from "@/common/auth/session";
import { getOptionalStudent } from "@/common/auth/student/session";
import * as data from "./data";
import type { Done, Fail, RequestDetail } from "./lib/types";

/*
 * Server actions for interaction requests. Input is checked here; who may do what, on which request,
 * is checked again in ./data.ts inside the same transaction that makes the change.
 */

const id = z.string().regex(/^\d{1,18}$/);
const bad = (error = "Check the form and try again."): Fail => ({ ok: false, code: "INVALID", error });

function refresh() {
  revalidatePath("/interaction-requests");
  revalidatePath("/me/requests");
}

async function staff() {
  const blocked = await viewOnly(); // read-only while viewing as someone
  if (blocked) return { blocked: { ok: false as const, code: "FORBIDDEN" as const, error: blocked.error } };
  return { user: await getSessionUser() };
}

async function after<T extends Done | Done<object>>(result: Promise<T>): Promise<T> {
  const r = await result;
  if (r.ok) refresh();
  return r;
}

// ---------------------------------------------------------------- staff

export async function openRequestAction(requestId: string): Promise<{ ok: true; detail: RequestDetail } | Fail> {
  const user = await getSessionUser();
  if (!id.safeParse(requestId).success) return bad();
  const detail = await data.getRequest(user, requestId);
  return detail ? { ok: true, detail } : { ok: false, code: "NOT_FOUND", error: "That request doesn't exist (or isn't yours to see)." };
}

export async function deleteRequestAction(requestId: string): Promise<Done> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  if (!id.safeParse(requestId).success) return bad();
  return after(data.deleteRequest(s.user, requestId));
}

export async function startRequestAction(requestId: string): Promise<Done> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  if (!id.safeParse(requestId).success) return bad();
  return after(data.startRequest(s.user, requestId));
}

export async function notTakenAction(requestId: string, kind: string, reason: string): Promise<Done> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  const parsed = z.object({ id, kind: z.enum(["no_show", "unable", "other"]), reason: z.string().max(1000) }).safeParse({ id: requestId, kind, reason });
  if (!parsed.success) return bad("Pick why it wasn't taken and give a reason.");
  return after(data.markNotTaken(s.user, parsed.data.id, parsed.data.kind, parsed.data.reason));
}

export async function decideAction(requestId: string, decision: string, reason: string, reassignTo: string | null): Promise<Done> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  const parsed = z
    .object({ id, decision: z.enum(["approve", "reject"]), reason: z.string().max(1000), to: id.nullable() })
    .safeParse({ id: requestId, decision, reason, to: reassignTo || null });
  if (!parsed.success) return bad();
  return after(data.decide(s.user, parsed.data.id, parsed.data.decision, parsed.data.reason, parsed.data.to));
}

export async function reassignAction(requestId: string, to: string, reason = ""): Promise<Done> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  if (!id.safeParse(requestId).success || !id.safeParse(to).success) return bad("Pick who takes it.");
  return after(data.reassign(s.user, requestId, to, typeof reason === "string" ? reason.slice(0, 500) : ""));
}

export async function remindAction(requestId: string): Promise<Done> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  if (!id.safeParse(requestId).success) return bad();
  return after(data.remindSdi(s.user, requestId));
}

/** Senior SDI / admin: a single-use cooldown exception for one student. */
export async function grantCooldownAction(niatId: string, reason: string, validDays: number): Promise<Done> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  const parsed = z
    .object({ niat: z.string().trim().regex(/^[A-Za-z0-9]{6,20}$/), reason: z.string().max(1000), days: z.number().int().min(1).max(30) })
    .safeParse({ niat: niatId, reason, days: validDays });
  if (!parsed.success) return bad("Check the NIAT ID, the reason and the number of days.");
  return after(data.grantCooldownException(s.user, parsed.data.niat, parsed.data.reason, parsed.data.days));
}

export async function noteAction(requestId: string, message: string): Promise<Done> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  const parsed = z.object({ id, message: z.string().max(2000) }).safeParse({ id: requestId, message });
  if (!parsed.success) return bad("Keep the note under 2,000 characters.");
  return after(data.addNote(s.user, parsed.data.id, parsed.data.message));
}

export async function feedbackAction(requestId: string, tag: string, studentMessage: string, internalNote: string): Promise<Done> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  const parsed = z
    .object({ id, tag: z.enum(["needs_support", "on_track", "strong"]), message: z.string().max(2000), note: z.string().max(2000) })
    .safeParse({ id: requestId, tag, message: studentMessage, note: internalNote });
  if (!parsed.success) return bad("Pick a tag and keep each box under 2,000 characters.");
  return after(data.sendFeedback(s.user, parsed.data.id, parsed.data.tag, parsed.data.message, parsed.data.note));
}

export async function createSlotAction(input: { hostId: string; date: string; start: string; end: string; capacity: number }): Promise<Done> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  const parsed = z
    .object({ hostId: id, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), start: z.string().regex(/^\d{2}:\d{2}$/), end: z.string().regex(/^\d{2}:\d{2}$/), capacity: z.coerce.number().int() })
    .safeParse(input);
  if (!parsed.success) return bad("Pick who, the date, a start and an end time, and the seats.");
  return after(data.createSlot(s.user, parsed.data));
}

export async function endSlotAction(slotId: string, how: string): Promise<Done> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  const parsed = z.object({ id, how: z.enum(["cancel", "close"]) }).safeParse({ id: slotId, how });
  if (!parsed.success) return bad();
  return after(data.endSlot(s.user, parsed.data.id, parsed.data.how));
}

/** An instructor or Senior SDI requests an interaction with one of their students (Request a student tab). */
export async function raiseForStudentAction(input: { niatId: string; subtopicIds: string[]; slotId: string | null; note: string; level: number }): Promise<Done<{ id?: string }>> {
  const s = await staff();
  if (s.blocked) return s.blocked;
  const parsed = z
    .object({
      niatId: z.string().trim().min(1).max(40),
      subtopicIds: z.array(z.string().max(40)).min(1).max(20),
      slotId: id.nullable(),
      note: z.string().max(1000),
      level: z.number().int().min(0).max(20),
    })
    .safeParse(input);
  if (!parsed.success) return bad();
  return after(data.raiseForStudent(s.user, parsed.data));
}

// ---------------------------------------------------------------- student (their own session only; no NIAT ID is ever taken from the browser)

async function student() {
  const me = await getOptionalStudent();
  return me ?? null;
}

export async function raiseRequestAction(input: { subtopicIds: string[]; slotId: string | null; note: string; level?: number }): Promise<Done<{ id?: string }>> {
  const me = await student();
  if (!me) return { ok: false, code: "FORBIDDEN", error: "Sign in again." };
  const parsed = z
    .object({ subtopicIds: z.array(z.string().max(40)).max(10), slotId: id.nullable(), note: z.string().max(1000), level: z.number().int().min(0).max(99).optional() })
    .safeParse({ ...input, slotId: input.slotId || null });
  if (!parsed.success) return bad();
  return after(data.raiseRequest(me, parsed.data));
}

export async function markReadyAction(requestId: string): Promise<Done> {
  const me = await student();
  if (!me) return { ok: false, code: "FORBIDDEN", error: "Sign in again." };
  if (!id.safeParse(requestId).success) return bad();
  return after(data.markReady(me, requestId));
}

export async function cancelRequestAction(requestId: string): Promise<Done> {
  const me = await student();
  if (!me) return { ok: false, code: "FORBIDDEN", error: "Sign in again." };
  if (!id.safeParse(requestId).success) return bad();
  return after(data.cancelRequest(me, requestId));
}

/** The student moves their own waiting request to a later time (ISO), with a reason. */
export async function postponeOwnAction(requestId: string, untilIso: string, reason: string): Promise<Done> {
  const me = await student();
  if (!me) return { ok: false, code: "FORBIDDEN", error: "Sign in again." };
  const parsed = z.object({ id, until: z.string().min(10).max(40), reason: z.string().max(500) }).safeParse({ id: requestId, until: untilIso, reason });
  if (!parsed.success) return bad("Pick the new date and time, and say why.");
  return after(data.postponeOwnRequest(me, parsed.data.id, parsed.data.until, parsed.data.reason));
}

/** The student rates their own completed interaction, once (1 to 5, optional comment). */
export async function rateAction(requestId: string, rating: number, comment: string): Promise<Done> {
  const me = await student();
  if (!me) return { ok: false, code: "FORBIDDEN", error: "Sign in again." };
  const parsed = z.object({ id, rating: z.number().int().min(1).max(5), comment: z.string().max(1000) }).safeParse({ id: requestId, rating, comment });
  if (!parsed.success) return bad("Pick 1 to 5 stars.");
  return after(data.rateInteraction(me, parsed.data.id, parsed.data.rating, parsed.data.comment));
}
