/*

Author : Rajveer Sharma
Date : 27 Nov 2026
@ Nxtwave

*/

"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "@/common/lib/utils";
import { Button } from "@/common/ui/button";
import { saveInteractionLog, type InteractionLogView } from "@nxtone/interactions-ui/actions";
import { STATUSES, STATUS_LABEL, type InteractionStatus } from "@nxtone/interactions-ui/lib/types";

/**
 * The edit form inside an interaction's Inspect pop-up: every instructor, senior instructor, admin and super
 * admin. The topic and subtopics can be changed (topics of the interaction's level); the student, level and who
 * took it stay as logged. An SDI editing one that isn't theirs or their student's gives a reason. Saving goes
 * through the interactions service, which checks again (and requires questions and remarks) and keeps the edit
 * in the interaction's history.
 */

const input =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
/** Marks a field that must be filled. */
const req = <span aria-hidden="true" className="ml-0.5 text-[#E5484D]">*</span>;
const area =
  "w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

export function InteractionEditForm({ v, onDone, onCancel }: { v: InteractionLogView; onDone: () => void; onCancel: () => void }) {
  const it = v.interaction;
  const [f, setF] = useState({
    topics: [...it.topics],
    subtopics: [...it.subtopics],
    reason: "",
    date: it.date,
    status: it.status as InteractionStatus,
    rating: it.rating,
    questionsText: v.questionsText,
    stepsReached: { ...it.stepsReached } as Record<string, string>,
    performedWell: it.performedWell,
    improvementAreas: it.improvementAreas,
    actionItems: it.actionItems,
    remarks: it.remarks,
    meetRecording: it.meetRecording,
  });
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, val: (typeof f)[K]) => setF((x) => ({ ...x, [k]: val }));
  // As the service requires: questions and remarks always; other feedback if it had any before.
  const required = (k: "performedWell" | "improvementAreas" | "actionItems") => !!it[k].trim();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  // One topic (older logs may list several: those stay as logged, their subtopics can still change).
  const severalTopics = it.topics.length > 1;
  const topicChanged = f.topics.join("|") !== it.topics.join("|");
  const subtopicChoices = [...new Set(v.topicOptions.filter((o) => f.topics.includes(o.topic)).flatMap((o) => o.subtopics))];
  // Steps are recorded per subtopic covered, or per topic when it has none picked.
  const stepItems = v.steps.length ? (f.subtopics.length ? f.subtopics : f.topics) : [];
  const pickTopic = (topic: string) =>
    setF((x) => ({ ...x, topics: topic ? [topic] : [], subtopics: [], stepsReached: {} }));
  const toggleSubtopic = (sub: string, on: boolean) =>
    setF((x) => {
      const subtopics = on ? [...x.subtopics, sub] : x.subtopics.filter((s) => s !== sub);
      const keep = new Set(subtopics.length ? subtopics : x.topics);
      return { ...x, subtopics, stepsReached: Object.fromEntries(Object.entries(x.stepsReached).filter(([k]) => keep.has(k))) };
    });

  const save = () =>
    start(async () => {
      setError(null);
      // The same checks the service makes, said here before a round trip.
      if (!f.topics.length) return setError("Choose a topic.");
      if (topicChanged && subtopicChoices.length && !f.subtopics.length) return setError(`Choose a subtopic for ${f.topics[0]}.`);
      if (v.reasonRequired && f.reason.trim().length < 5) return setError("Give a reason for editing this interaction (at least 5 characters).");
      const result = await saveInteractionLog(it.id, f);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Interaction updated.");
      onDone();
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="flex flex-col gap-3.5"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          <span>Date{req}</span>
          <input type="date" required max={today} value={f.date} onChange={(e) => set("date", e.target.value)} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          <span>Outcome{req}</span>
          <select value={f.status} onChange={(e) => set("status", e.target.value as InteractionStatus)} className={input}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-xs font-semibold text-muted-foreground">Rating{req}</legend>
          <div className="flex gap-1">
            {[0, 1, 2, 3, 4, 5].map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={f.rating === r}
                onClick={() => set("rating", r)}
                className={cn("h-10 flex-1 rounded-lg border text-sm font-semibold", f.rating === r ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-muted")}
              >
                {r}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          <span>
            Topic (Level {it.level}){req}
          </span>
          {severalTopics ? (
            <span className="flex min-h-10 items-center rounded-lg border border-input bg-muted/40 px-3 text-sm font-normal text-foreground" title="An older log with several topics: they stay as logged">
              {it.topics.join(", ")}
            </span>
          ) : (
            <select required value={f.topics[0] ?? ""} onChange={(e) => pickTopic(e.target.value)} className={input}>
              <option value="">Choose a topic</option>
              {v.topicOptions.map((o) => (
                <option key={o.topic} value={o.topic}>
                  {o.topic}
                </option>
              ))}
            </select>
          )}
        </label>
        {subtopicChoices.length ? (
          <fieldset className="flex min-w-0 flex-col gap-1">
            <legend className="mb-1 text-xs font-semibold text-muted-foreground">Subtopics{topicChanged ? req : null}</legend>
            <div className="flex flex-wrap gap-1.5">
              {subtopicChoices.map((sub) => {
                const on = f.subtopics.includes(sub);
                return (
                  <label
                    key={sub}
                    className={cn(
                      "inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px]",
                      on ? "border-primary bg-primary/10 font-semibold text-primary" : "border-input bg-card hover:bg-muted",
                    )}
                  >
                    <input type="checkbox" className="sr-only" checked={on} onChange={(e) => toggleSubtopic(sub, e.target.checked)} />
                    {sub}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ) : null}
      </div>

      {stepItems.length ? (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-xs font-semibold text-muted-foreground">Steps reached</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {stepItems.map((item) => (
              <label key={item} className="flex items-center gap-2 text-[13px]">
                <span className="min-w-0 flex-1 truncate font-medium" title={item}>
                  {item}
                </span>
                <select
                  value={f.stepsReached[item] ?? ""}
                  onChange={(e) => set("stepsReached", { ...f.stepsReached, [item]: e.target.value })}
                  className={cn(input, "w-40")}
                >
                  <option value="">Not recorded</option>
                  {v.steps.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} {s.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
        <span>Questions asked (one per line){req}</span>
        <textarea required rows={6} maxLength={4000} value={f.questionsText} onChange={(e) => set("questionsText", e.target.value)} className={area} />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ["performedWell", "Performed well"],
            ["improvementAreas", "Improvement areas"],
            ["actionItems", "Action items"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
            <span>
              {label}
              {required(k) ? req : null}
            </span>
            <textarea rows={3} maxLength={4000} required={required(k)} value={f[k]} onChange={(e) => set(k, e.target.value)} className={area} />
          </label>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
        <span>Remarks{req}</span>
        <textarea required rows={2} maxLength={4000} value={f.remarks} onChange={(e) => set("remarks", e.target.value)} className={area} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
        Transcript link
        <input type="url" maxLength={2000} value={f.meetRecording} onChange={(e) => set("meetRecording", e.target.value)} placeholder="https://…" className={input} />
      </label>
      {/* Kept with the edit in the interaction's history. Required when it isn't the editor's own interaction or student. */}
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
        <span>
          Reason for this edit
          {v.reasonRequired ? req : <span className="font-normal"> (optional)</span>}
        </span>
        {v.reasonRequired ? (
          <span className="font-normal">You didn&apos;t take this interaction and the student isn&apos;t yours, so say why you&apos;re changing it.</span>
        ) : null}
        <textarea
          rows={2}
          maxLength={500}
          required={v.reasonRequired}
          minLength={v.reasonRequired ? 5 : undefined}
          value={f.reason}
          onChange={(e) => set("reason", e.target.value)}
          placeholder="e.g. Wrong topic picked when logging"
          className={area}
        />
      </label>

      {error ? (
        <p role="alert" className="rounded-lg border border-warning-border bg-warning-soft px-3 py-2 text-[13px] text-warning">
          {error}
        </p>
      ) : null}
      {/* Stays at the bottom of the pop-up while the form scrolls, so Save is always in view. */}
      <div className="sticky -bottom-4 z-10 -mx-6 -mb-4 flex flex-col-reverse gap-2 border-t border-border bg-card px-6 py-3 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
