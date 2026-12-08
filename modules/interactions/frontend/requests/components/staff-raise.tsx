/*

Author : Rajveer Sharma
Date : 08 Dec 2026
@ Nxtwave

*/

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Dropdown } from "@/common/components/dropdown";
import { EmptyState } from "@/common/components/empty-state";
import { selectClass } from "@/common/components/search-field";
import { Button } from "@/common/ui/button";
import { Textarea } from "@/common/ui/textarea";
import { cn } from "@/common/lib/utils";
import { raiseForStudentAction } from "../actions";
import { MAX_TOPICS, type StaffRaiseOptions } from "../lib/types";
import { slotLabel } from "./format";

/*
 * Interaction Requests › Request a student: an instructor (or Senior SDI) asks one of their students for an
 * interaction. The same choices a student has when raising one (one level up to the student's, one topic and
 * its subtopics, a slot or the open queue, a note); it becomes an ordinary request in the raiser's queue and
 * on the student's page ("Requested by …"). Checked again on the server (data.ts raiseForStudent).
 */
export function StaffRaise({ options }: { options: StaffRaiseOptions }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [niatId, setNiatId] = useState("");
  const student = options.students.find((s) => s.niatId === niatId) ?? null;
  const [level, setLevel] = useState(0);
  const [topic, setTopic] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [slot, setSlot] = useState("");
  const [note, setNote] = useState("");

  if (!options.students.length) {
    return <EmptyState title="No students to request" description="You can request an interaction with students you're the POC of (Senior SDIs: also your team's)." />;
  }

  const levels = student ? Array.from({ length: student.level + 1 }, (_, i) => i) : [];
  const shown = options.topics.filter((t) => t.level === level);
  const topicNames = [...new Set(shown.map((t) => t.topic))];
  const subs = shown.filter((t) => t.topic === topic && t.subtopic);
  const pickStudent = (id: string) => {
    const s = options.students.find((x) => x.niatId === id);
    setNiatId(id);
    // Their own level first; topics belong to one level, so the picks start again.
    setLevel(s?.level ?? 0);
    setTopic("");
    setPicked([]);
  };
  const pickTopic = (name: string) => {
    setTopic(name);
    const whole = shown.find((t) => t.topic === name && !t.subtopic);
    setPicked(whole ? [whole.id] : []);
  };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_TOPICS ? p : [...p, id]));
  const reset = () => {
    setNiatId("");
    setTopic("");
    setPicked([]);
    setSlot("");
    setNote("");
  };

  return (
    <form
      aria-labelledby="staff-raise-h"
      className="flex max-w-3xl flex-col gap-4 rounded-xl border border-border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!student) return;
        startTransition(async () => {
          const r = await raiseForStudentAction({ niatId: student.niatId, subtopicIds: picked, slotId: slot || null, note, level });
          if (r.ok) {
            toast.success(r.message);
            reset();
            router.refresh();
          } else toast.error(r.error);
        });
      }}
    >
      <div>
        <h2 id="staff-raise-h" className="text-lg font-semibold">
          Request an interaction with a student
        </h2>
        <p className="text-[13px] text-muted-foreground">It goes into your queue (you take it) and shows on the student&apos;s page as requested by you.</p>
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Student
        <Dropdown
          searchable
          value={niatId}
          onValueChange={pickStudent}
          placeholder="Pick a student"
          searchPlaceholder="Search name or NIAT ID…"
          options={[
            { value: "", label: "Pick a student" },
            ...options.students.map((s) => ({
              value: s.niatId,
              label: `${s.name} · ${s.niatId} · Level ${s.level}${s.hasOpen ? " · has an open request" : ""}`,
            })),
          ]}
          className="w-full max-w-xl"
        />
      </label>

      {student?.hasOpen ? (
        <p role="status" className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-[13px]">
          {student.name} already has an open request. Pick it up from your queue (or the student can cancel it) before raising another.
        </p>
      ) : null}

      {student && !student.hasOpen ? (
        <>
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
                        setLevel(l);
                        setTopic("");
                        setPicked([]);
                      }}
                    />
                    Level {l}
                    {l === student.level ? <span className="font-normal text-muted-foreground">(student&apos;s)</span> : null}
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
            <p className="text-sm text-muted-foreground">No topics are set up for Level {level} yet.</p>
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
                <b>Open queue</b> <span className="text-muted-foreground">· no fixed time; you pick it up when you&apos;re both free</span>
              </span>
            </label>
            {options.slots.map((s) => (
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
            {!options.slots.length ? <p className="text-xs text-muted-foreground">No open slots of yours ahead. Add one under My slots to give a fixed time.</p> : null}
          </fieldset>

          <label className="flex flex-col gap-1 text-sm font-medium">
            <span>
              Note for the student <span className="font-normal text-muted-foreground">(optional, they see it)</span>
            </span>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} placeholder="What you'd like to go over" className="font-normal" />
          </label>
          <div>
            <Button type="submit" disabled={pending || picked.length === 0}>
              {pending ? "Requesting…" : "Request interaction"}
            </Button>
          </div>
        </>
      ) : null}
    </form>
  );
}
