/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, CheckCircle2, Clock, Inbox, MessageSquareQuote, Star } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { StatusPill } from "@/common/components/chips";
import { useConfirm } from "@/common/components/confirm";
import { EmptyState } from "@/common/components/empty-state";
import { selectClass } from "@/common/components/search-field";
import { Button } from "@/common/ui/button";
import { Skeleton } from "@/common/ui/skeleton";
import { Textarea } from "@/common/ui/textarea";
import { cn } from "@/common/lib/utils";
import { cancelRequestAction, markReadyAction, postponeOwnAction, raiseRequestAction, rateAction } from "../actions";
import { COOLDOWN_DAYS, MAX_POSTPONE_DAYS } from "../lib/lifecycle";
import { MAX_TOPICS, STUDENT_STATUS, TAG_LABEL, TAGS, topicLabel, type Done, type StudentRequest, type StudentView } from "../lib/types";
import { at, slotLabel } from "./format";

/*
 * The student's interaction requests: raise one (any student with a POC), follow the open one live, see every
 * request's status (Raised / In progress / Completed …) and the feedback mentors sent. Polls every 10 s.
 * Everything here comes from /api/requests/me, which never carries staff-only fields.
 */

function StudentStatus({ status }: { status: StudentRequest["status"] }) {
  const s = STUDENT_STATUS[status];
  return <StatusPill tone={s.tone}>{s.label}</StatusPill>;
}

function Topics({ r }: { r: Pick<StudentRequest, "topics"> }) {
  return (
    <span className="flex flex-wrap gap-1">
      {r.topics.map((t, i) => (
        <span key={i} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-sidebar-foreground">
          {topicLabel(t)}
        </span>
      ))}
    </span>
  );
}

export function StudentRequests({ initial }: { initial: StudentView }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["requests", "me"],
    queryFn: async () => {
      const res = await fetch("/api/requests/me", { cache: "no-store" });
      if (!res.ok) throw new Error("Couldn't refresh.");
      return (await res.json()) as StudentView;
    },
    initialData: initial,
    meta: { live: true },
  });
  const v = q.data;
  const [pending, startTransition] = useTransition();
  const { ask, dialog } = useConfirm();
  /** Runs an action; `done` runs only when it worked (e.g. to close the form). */
  const run = (work: () => Promise<Done>, done?: () => void) =>
    startTransition(async () => {
      const r = await work();
      if (r.ok) {
        toast.success(r.message);
        done?.();
      } else toast.error(r.error);
      await qc.invalidateQueries({ queryKey: ["requests", "me"] });
    });


  const feedback = v.history.flatMap((r) => r.feedback.map((f) => ({ ...f, topics: r.topics })));

  return (
    <div className="flex flex-col gap-5">
      {v.readOnly ? <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">You&apos;re viewing this portal as an admin: read-only.</p> : null}
      {v.poc ? (
        <p className="text-sm text-muted-foreground">
          Your POC (SDI): <b className="text-foreground">{v.poc.name}</b>
        </p>
      ) : null}

      {v.open ? (
        <OpenRequest
          r={v.open}
          pending={pending}
          readOnly={v.readOnly}
          onReady={() => run(() => markReadyAction(v.open!.id))}
          onPostpone={(until, reason, done) => run(() => postponeOwnAction(v.open!.id, until, reason), done)}
          onCancel={() =>
            ask({
              title: "Cancel this request?",
              description: v.open!.slot ? "Your seat in the slot is given back. You can raise a new request any time." : "You can raise a new request any time.",
              confirmLabel: "Cancel request",
              danger: true,
              action: () => cancelRequestAction(v.open!.id).then((r) => (r.ok ? r : { ok: false as const, error: r.error })),
              onSuccess: () => void qc.invalidateQueries({ queryKey: ["requests", "me"] }),
            })
          }
        />
      ) : !v.poc ? (
        <p className="rounded-xl border border-border bg-card px-4 py-3.5 text-sm">You don&apos;t have a POC yet, so there&apos;s no one to send a request to. Please ask your admin.</p>
      ) : v.cooldownUntil ? (
        <section aria-labelledby="cooldown-h" className="flex gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
          <Clock aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <div className="flex flex-col gap-1 text-sm">
            <h2 id="cooldown-h" className="font-semibold">
              Next request from {at(v.cooldownUntil)}
            </h2>
            <p className="text-[13px] text-muted-foreground">
              After a completed interaction there&apos;s a {COOLDOWN_DAYS}-day gap before the next request. If you need one sooner, ask your Senior SDI.
            </p>
          </div>
        </section>
      ) : v.readOnly ? null : (
        <RaiseForm view={v} pending={pending} onRaise={(input) => run(() => raiseRequestAction(input))} />
      )}

      <section aria-labelledby="mine-h" className="flex flex-col gap-2.5">
        <h2 id="mine-h" className="text-lg font-semibold">
          My Requests
        </h2>
        {v.history.length ? (
          <ul className="flex flex-col gap-2">
            {v.history.map((r) => (
              <li key={r.id} className="flex flex-col gap-1.5 rounded-xl border border-border bg-card px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] text-muted-foreground">
                    {r.raisedBy ? `Requested by ${r.raisedBy}` : "Raised"} {at(r.requestedAt)} · POC <b className="text-foreground">{r.pocName}</b>
                  </span>
                  <StudentStatus status={r.status} />
                </div>
                <Topics r={r} />
                <span className="text-xs text-muted-foreground">
                  {r.slot ? slotLabel(r.slot) : "Open queue"}
                  {r.closedAt ? ` · ${STUDENT_STATUS[r.status].label} ${at(r.closedAt)}` : ""}
                </span>
                {r.feedback.length ? (
                  <span className="text-xs font-medium text-accent-strong">
                    {r.feedback.length} feedback message{r.feedback.length === 1 ? "" : "s"} below
                  </span>
                ) : null}
                {r.status === "completed" ? (
                  r.myRating ? (
                    <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      Your rating <Stars value={r.myRating.rating} />
                      {r.myRating.comment ? <span>“{r.myRating.comment}”</span> : null}
                    </span>
                  ) : v.readOnly ? null : (
                    <RateBox pending={pending} onRate={(rating, comment, done) => run(() => rateAction(r.id, rating, comment), done)} />
                  )
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-xl border border-border bg-card p-4">
            <EmptyState icon={Inbox} title="No requests yet" description={v.poc ? "Raise one above when you want an interaction with your POC." : undefined} />
          </div>
        )}
      </section>

      <section aria-labelledby="fb-h" className="flex flex-col gap-2.5">
        <h2 id="fb-h" className="text-lg font-semibold">
          Mentor Feedback
        </h2>
        {feedback.length ? (
          <ul className="flex flex-col gap-2">
            {feedback.map((f, i) => (
              <li key={i} className="flex gap-3 rounded-xl border border-border bg-card px-4 py-3">
                <MessageSquareQuote aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <StatusPill tone={TAGS.find((t) => t.value === f.tag)?.tone}>{TAG_LABEL[f.tag]}</StatusPill>
                    {f.author} · {at(f.at)}
                  </div>
                  <p className="text-sm">{f.message}</p>
                  <Topics r={f} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">Feedback from your mentors after an interaction shows here.</p>
        )}
      </section>
      {q.isError ? <p className="text-xs text-muted-foreground">Couldn&apos;t refresh just now; showing the last update.</p> : null}
      {dialog}
    </div>
  );
}

/** Read-only stars, e.g. the student's own rating. */
function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden="true" className={cn("size-3.5", n <= value ? "fill-primary text-primary" : "text-muted-foreground/50")} />
      ))}
    </span>
  );
}

/** Rate a completed interaction once: 1 to 5 stars and an optional comment. */
function RateBox({ pending, onRate }: { pending: boolean; onRate: (rating: number, comment: string, done: () => void) => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <div>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <Star /> Rate this interaction
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-[13px] font-medium">How useful was this interaction?</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={rating === n}
              aria-label={`${n} star${n === 1 ? "" : "s"}`}
              onClick={() => setRating(n)}
              className="rounded-md p-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Star aria-hidden="true" className={cn("size-6", n <= rating ? "fill-primary text-primary" : "text-muted-foreground")} />
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-[13px] font-medium">
        <span>
          Comment <span className="font-normal text-muted-foreground">(optional; your POC and their Senior SDI see it)</span>
        </span>
        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={2} className="font-normal" />
      </label>
      <p className="text-xs text-muted-foreground">You can rate each interaction once.</p>
      <div className="flex gap-2">
        <Button disabled={pending || rating === 0} onClick={() => onRate(rating, comment, () => setOpen(false))}>
          {pending ? "Sending…" : "Send rating"}
        </Button>
        <Button variant="outline" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** "YYYY-MM-DDTHH:MM" for a datetime-local input, in IST, `plusMinutes` from now. */
function istLocal(plusMinutes: number) {
  return new Date(Date.now() + plusMinutes * 60_000 + 5.5 * 3_600_000).toISOString().slice(0, 16);
}

/** Move the open request to a later time (before the POC starts it): IST date and time, and why. */
function PostponeForm({ pending, hasSlot, onSubmit, onCancel }: { pending: boolean; hasSlot: boolean; onSubmit: (untilIso: string, reason: string) => void; onCancel: () => void }) {
  // Limits fixed when the form opens: from 30 minutes ahead to 30 days ahead (the server checks too).
  const [limits] = useState(() => ({ min: istLocal(30), max: istLocal(MAX_POSTPONE_DAYS * 24 * 60) }));
  const [when, setWhen] = useState("");
  const [reason, setReason] = useState("");
  const ok = when && reason.trim().length >= 3;
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-primary/40 bg-primary/5 p-3">
      <h3 className="text-sm font-semibold">Postpone This Request</h3>
      <label className="flex flex-col gap-1 text-[13px] font-medium">
        New date and time (IST)
        <input
          type="datetime-local"
          value={when}
          min={limits.min}
          max={limits.max}
          onChange={(e) => setWhen(e.target.value)}
          className="h-10 w-fit rounded-lg border border-input bg-card px-3 text-sm font-normal focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        />
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-medium">
        Why
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2} placeholder="e.g. I have an exam that day" className="font-normal" />
      </label>
      <p className="text-xs text-muted-foreground">
        It goes back to your POC&apos;s queue at the new time.{hasSlot ? " Your seat in the slot is given back." : ""} Up to {MAX_POSTPONE_DAYS} days ahead.
      </p>
      <div className="flex gap-2">
        <Button disabled={pending || !ok} onClick={() => onSubmit(new Date(`${when}:00+05:30`).toISOString(), reason)}>
          {pending ? "Saving…" : "Postpone"}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function OpenRequest({
  r,
  pending,
  readOnly,
  onReady,
  onCancel,
  onPostpone,
}: {
  r: StudentRequest;
  pending: boolean;
  readOnly: boolean;
  onReady: () => void;
  onCancel: () => void;
  onPostpone: (untilIso: string, reason: string, done: () => void) => void;
}) {
  const [postponing, setPostponing] = useState(false);
  const postponed = r.status === "postponed";
  const waiting = r.status === "requested" || r.status === "ready";
  return (
    <section aria-labelledby="open-h" className="flex flex-col gap-3 rounded-xl border border-primary/40 bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="open-h" className="text-lg font-semibold">
            Your Open Request
          </h2>
          <p className="text-[13px] text-muted-foreground">
            {r.raisedBy ? (
              <>
                <b className="text-foreground">{r.raisedBy}</b> asked you for an interaction · {at(r.requestedAt)} · updates every 10 seconds
              </>
            ) : (
              <>
                With your POC <b className="text-foreground">{r.pocName}</b> · raised {at(r.requestedAt)} · updates every 10 seconds
              </>
            )}
          </p>
        </div>
        <StudentStatus status={r.status} />
      </div>
      <Topics r={r} />
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {postponed ? (
          // Only the new time: why it was postponed is staff-side.
          <span className="inline-flex items-center gap-1.5 font-medium">
            <CalendarClock aria-hidden="true" className="size-4 text-muted-foreground" />
            Postponed to {r.postponedUntil ? at(r.postponedUntil) : "a later time"}. It goes back to {r.pocName}&apos;s queue then.
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            {r.slot ? <CalendarClock aria-hidden="true" className="size-4 text-muted-foreground" /> : <Inbox aria-hidden="true" className="size-4 text-muted-foreground" />}
            {r.slot ? slotLabel(r.slot) : "Open queue (no fixed time)"}
          </span>
        )}
        {r.slotPassed ? (
          <span className="font-medium text-destructive">Your slot has passed. Your POC will update you, or you can cancel and raise a new request.</span>
        ) : waiting && r.position ? (
          <span aria-live="polite">
            You&apos;re <b>#{r.position}</b> in {r.pocName}&apos;s queue
          </span>
        ) : null}
        {r.status === "ready" ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-accent-strong">
            <CheckCircle2 aria-hidden="true" className="size-4" /> You&apos;re marked ready
          </span>
        ) : null}
        {!waiting && !postponed ? <span>Your POC has started this interaction.</span> : null}
      </div>
      {r.note ? <p className="text-[13px] text-muted-foreground">{r.raisedBy ? `Note from ${r.raisedBy}` : "Your note"}: {r.note}</p> : null}
      {(waiting || postponed) && !readOnly ? (
        <div className="flex flex-wrap gap-2">
          {r.status === "requested" ? (
            <Button disabled={pending} onClick={onReady}>
              I&apos;m ready
            </Button>
          ) : null}
          {waiting ? (
            <Button variant="outline" disabled={pending} aria-expanded={postponing} onClick={() => setPostponing((p) => !p)}>
              <CalendarClock /> Postpone
            </Button>
          ) : null}
          <Button variant="outline" disabled={pending} onClick={onCancel}>
            Cancel request
          </Button>
        </div>
      ) : null}
      {postponing && waiting && !readOnly ? (
        <PostponeForm pending={pending} hasSlot={!!r.slot} onSubmit={(until, reason) => onPostpone(until, reason, () => setPostponing(false))} onCancel={() => setPostponing(false)} />
      ) : null}
    </section>
  );
}

function RaiseForm({ view, pending, onRaise }: { view: StudentView; pending: boolean; onRaise: (input: { subtopicIds: string[]; slotId: string | null; note: string; level: number }) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [slot, setSlot] = useState<string>("");
  const [note, setNote] = useState("");
  // Their own level or any below it; their own is picked first.
  const [level, setLevel] = useState(view.level);
  const levels = Array.from({ length: view.level + 1 }, (_, i) => i);
  // One topic per request: pick it from the dropdown, then 1 or more of its subtopics. A topic with no
  // subtopics (Level 0's, String, Graphs …) is the whole pick on its own.
  const [topic, setTopic] = useState("");
  const shown = view.topics.filter((t) => t.level === level);
  const topicNames = [...new Set(shown.map((t) => t.topic))];
  const subs = shown.filter((t) => t.topic === topic && t.subtopic);
  const pickTopic = (name: string) => {
    setTopic(name);
    const whole = shown.find((t) => t.topic === name && !t.subtopic);
    setPicked(whole ? [whole.id] : []);
  };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_TOPICS ? p : [...p, id]));
  const bookable = view.slots.filter((s) => s.status === "open" && !s.past);

  return (
    <form
      aria-labelledby="raise-h"
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onRaise({ subtopicIds: picked, slotId: slot || null, note, level });
      }}
    >
      <div>
        <h2 id="raise-h" className="text-lg font-semibold">
          Raise an Interaction Request
        </h2>
        <p className="text-[13px] text-muted-foreground">
          Goes to your POC, <b className="text-foreground">{view.poc!.name}</b>. You&apos;re at Level {view.level}; you can ask about it or any level below.
        </p>
      </div>

      {levels.length > 1 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Level</legend>
          <div className="flex flex-wrap gap-1.5">
            {levels.map((l) => (
              <label
                key={l}
                className="flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-input bg-card px-3 text-[13px] font-medium text-sidebar-foreground hover:bg-muted has-checked:border-primary has-checked:bg-primary/10 has-checked:text-foreground"
              >
                <input
                  type="radio"
                  name="level"
                  className="size-4 accent-primary"
                  checked={level === l}
                  onChange={() => {
                    // Topics belong to one level, so switching clears the picks.
                    setLevel(l);
                    setTopic("");
                    setPicked([]);
                  }}
                />
                Level {l}
                {l === view.level ? <span className="font-normal text-muted-foreground">(yours)</span> : null}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {topicNames.length ? (
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Topic
          <select className={cn(selectClass, "w-full max-w-sm")} value={topic} onChange={(e) => pickTopic(e.target.value)} required>
            <option value="" disabled>
              Pick a topic
            </option>
            {topicNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-sm text-muted-foreground">No topics are set up for Level {level} yet. Pick another level or ask your POC.</p>
      )}

      {subs.length ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">
            Subtopics of {topic} <span className="font-normal text-muted-foreground">(at least 1 · {picked.length} picked)</span>
          </legend>
          <div className="flex flex-wrap gap-1.5">
            {subs.map((t) => {
              const on = picked.includes(t.id);
              const full = !on && picked.length >= MAX_TOPICS;
              return (
                <label
                  key={t.id}
                  className={cn(
                    "flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px] font-medium",
                    on ? "border-primary bg-primary/10 text-foreground" : "border-input bg-card text-sidebar-foreground hover:bg-muted",
                    full && "cursor-not-allowed opacity-50",
                  )}
                >
                  <input type="checkbox" className="size-4 accent-primary" checked={on} disabled={full} onChange={() => toggle(t.id)} />
                  {t.subtopic}
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-sm font-medium">When</legend>
        <label className="flex min-h-10 items-center gap-2.5 rounded-lg border border-border px-3 text-sm has-checked:border-primary has-checked:bg-primary/5">
          <input type="radio" name="slot" className="size-4 accent-primary" checked={slot === ""} onChange={() => setSlot("")} />
          <span>
            <b>Open queue</b> <span className="text-muted-foreground">· no fixed time; your POC picks it up in order</span>
          </span>
        </label>
        {bookable.map((s) => (
          <label key={s.id} className="flex min-h-10 items-center gap-2.5 rounded-lg border border-border px-3 text-sm has-checked:border-primary has-checked:bg-primary/5">
            <input type="radio" name="slot" className="size-4 accent-primary" checked={slot === s.id} onChange={() => setSlot(s.id)} />
            <span>
              <b>{slotLabel(s)}</b>{" "}
              <span className="text-muted-foreground">
                · {s.capacity - s.booked} of {s.capacity} seat{s.capacity === 1 ? "" : "s"} left
              </span>
            </span>
          </label>
        ))}
        {view.slots.some((s) => s.status === "full") ? <p className="text-xs text-muted-foreground">Full slots aren&apos;t shown.</p> : null}
      </fieldset>

      <label className="flex flex-col gap-1 text-sm font-medium">
        <span>
          Note for your POC <span className="font-normal text-muted-foreground">(optional)</span>
        </span>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} placeholder="What do you want to go over?" className="font-normal" />
      </label>
      <div>
        <Button type="submit" disabled={pending || picked.length === 0}>
          {pending ? "Raising…" : "Raise request"}
        </Button>
      </div>
    </form>
  );
}

export function StudentRequestsSkeleton() {
  return <Skeleton className="h-96 rounded-xl" />;
}
