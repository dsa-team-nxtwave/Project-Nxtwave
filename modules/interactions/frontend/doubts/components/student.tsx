/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

"use client";

import { CircleHelp } from "lucide-react";
import { useId, useState } from "react";
import { useConfirm } from "@/common/components/confirm";
import { Dropdown } from "@/common/components/dropdown";
import { Button } from "@/common/ui/button";
import {
  cancelTicketAction,
  confirmTicketAction,
  raiseTicketAction,
  stillStuckAction,
} from "../actions";
import { MAX_ACTIVE_PER_STUDENT } from "../lib/lifecycle";
import type { DoubtTopic, TicketDetail } from "../lib/types";
import { TicketBody, TicketHead } from "./ticket-parts";

const field =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/**
 * Raise a doubt: a topic from the roadmap (their level or below), what they're stuck on, and a link
 * (the problem, their code) if they have one. It goes to every SDI of their hall.
 */
export function RaiseDoubt({
  topics,
  level,
  hall,
  active,
  sdis,
}: {
  topics: DoubtTopic[];
  level: number;
  hall: string | null;
  active: number;
  sdis: number;
}) {
  const levels = [...new Set(topics.map((t) => t.level))].sort((a, b) => b - a);
  const [lv, setLv] = useState(
    String(levels.includes(level) ? level : (levels[0] ?? 0)),
  );
  const atLevel = topics.filter((t) => t.level === Number(lv));
  const [topic, setTopic] = useState(atLevel[0]?.topic ?? "");
  const subs = atLevel.find((t) => t.topic === topic)?.subtopics ?? [];
  const [sub, setSub] = useState("");
  const [question, setQuestion] = useState("");
  const [link, setLink] = useState("");
  const qId = useId();
  const linkId = useId();
  const { ask, dialog } = useConfirm();

  if (!hall)
    return (
      <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
        Your hall isn&apos;t set yet, so there&apos;s nobody to send a doubt to.
        Tell your instructor.
      </p>
    );
  const full = active >= MAX_ACTIVE_PER_STUDENT;

  return (
    <>
      {dialog}
      <form
        className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          ask({
            title: "Raise this doubt?",
            description: `It goes to the SDIs of ${hall}. You can cancel it until an SDI starts it.`,
            changes: [
              {
                label: "Topic",
                after: `Level ${lv} · ${topic}${sub ? ` › ${sub}` : ""}`,
              },
              {
                label: "Doubt",
                after:
                  question.trim().length > 120
                    ? `${question.trim().slice(0, 120)}…`
                    : question.trim(),
              },
              ...(link.trim() ? [{ label: "Link", after: link.trim() }] : []),
            ],
            confirmLabel: "Raise ticket",
            action: () =>
              raiseTicketAction({
                level: Number(lv),
                topic,
                subtopic: sub || null,
                question,
                link,
              }),
            onSuccess: () => {
              setQuestion("");
              setLink("");
            },
          });
        }}
      >
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <CircleHelp aria-hidden="true" className="size-5" />
          </span>
          <div className="flex flex-col">
            <h2 className="text-base font-semibold">Ask a Doubt</h2>
            <p className="text-[13px] text-muted-foreground">
              It goes to the{" "}
              {sdis ? `${sdis} SDI${sdis === 1 ? "" : "s"}` : "SDIs"} of {hall}.
              The first one free picks it up.
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-[13px] font-medium">
            Level
            <Dropdown
              options={levels.map((l) => ({
                value: String(l),
                label: `Level ${l}`,
              }))}
              value={lv}
              onValueChange={(v) => {
                setLv(v);
                setTopic(
                  topics.find((t) => t.level === Number(v))?.topic ?? "",
                );
                setSub("");
              }}
            />
          </label>
          <label className="flex flex-col gap-1 text-[13px] font-medium">
            Topic
            <Dropdown
              options={atLevel.map((t) => ({ value: t.topic, label: t.topic }))}
              value={topic}
              onValueChange={(v) => {
                setTopic(v);
                setSub("");
              }}
            />
          </label>
          <label className="flex flex-col gap-1 text-[13px] font-medium">
            Subtopic <span className="sr-only">(optional)</span>
            <Dropdown
              options={[
                { value: "", label: subs.length ? "Any / not sure" : "—" },
                ...subs.map((s) => ({ value: s, label: s })),
              ]}
              value={sub}
              onValueChange={setSub}
              disabled={!subs.length}
            />
          </label>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={qId} className="text-[13px] font-medium">
            What are you stuck on?
          </label>
          <textarea
            id={qId}
            required
            minLength={10}
            maxLength={2000}
            rows={4}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="My solution to Count Primes times out for n = 10^6. I loop up to n for every number…"
            className={field}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={linkId} className="text-[13px] font-medium">
            Link{" "}
            <span className="font-normal text-muted-foreground">
              · optional: the problem, or your code
            </span>
          </label>
          <input
            id={linkId}
            type="url"
            inputMode="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://leetcode.com/problems/count-primes/"
            className={field}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            disabled={full || !topic || question.trim().length < 10}
          >
            Raise ticket
          </Button>
          <span className="text-[13px] text-muted-foreground">
            {full
              ? `You have ${MAX_ACTIVE_PER_STUDENT} open doubts: wait for one to be cleared, or cancel one.`
              : `Up to ${MAX_ACTIVE_PER_STUDENT} open at a time.`}
          </span>
        </div>
      </form>
    </>
  );
}

/** One of the student's tickets: the doubt, its history, and what they can do now. */
export function StudentTicket({ t }: { t: TicketDetail }) {
  const { ask, dialog } = useConfirm();
  const [stuck, setStuck] = useState(false);
  const [note, setNote] = useState("");
  const noteId = useId();
  const waiting = t.status === "resolved";

  return (
    <li
      className={`flex flex-col gap-3 rounded-xl border p-4 shadow-xs ${waiting ? "border-primary/40 bg-primary/5" : "border-border bg-card"}`}
    >
      <TicketHead t={t} student />
      <TicketBody t={t} />
      {waiting ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3">
          <p className="text-sm font-medium">
            {t.sdiName} closed this doubt. Is it cleared?
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() =>
                ask({
                  title: `Is ${t.code} cleared?`,
                  description:
                    "The doubt is closed as cleared. If you're still stuck, choose \"I'm still stuck\" instead.",
                  changes: [
                    {
                      label: "Status",
                      before: "Waiting for you",
                      after: `Cleared by ${t.sdiName ?? "the SDI"}`,
                    },
                  ],
                  confirmLabel: "Yes, it's cleared",
                  action: () => confirmTicketAction(t.id),
                })
              }
            >
              Yes, it&apos;s cleared
            </Button>
            <Button
              size="sm"
              variant="outline"
              aria-expanded={stuck}
              onClick={() => setStuck((v) => !v)}
            >
              I&apos;m still stuck
            </Button>
          </div>
          {stuck ? (
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                ask({
                  title: `Send ${t.code} back to ${t.sdiName ?? "your SDI"}?`,
                  description:
                    "The doubt reopens with the same SDI, who sees what is still unclear.",
                  changes: [
                    { label: "Still unclear", after: note.trim() },
                    {
                      label: "Status",
                      before: "Waiting for you",
                      after: `Accepted by ${t.sdiName ?? "your SDI"}`,
                    },
                  ],
                  confirmLabel: "Send back",
                  action: () => stillStuckAction(t.id, note),
                  onSuccess: () => setStuck(false),
                });
              }}
            >
              <label htmlFor={noteId} className="text-[13px] font-medium">
                What is still unclear?
              </label>
              <textarea
                id={noteId}
                required
                minLength={5}
                maxLength={1000}
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className={field}
              />
              <Button size="sm" type="submit" className="w-fit">
                Send back to {t.sdiName}
              </Button>
            </form>
          ) : null}
        </div>
      ) : null}
      {t.status === "open" || t.status === "accepted" ? (
        <Button
          size="sm"
          variant="ghost"
          className="w-fit"
          onClick={() =>
            ask({
              title: `Cancel ${t.code}?`,
              description:
                "The SDIs won't see this doubt any more. You can't reopen it, but you can raise a new one any time.",
              changes: [
                {
                  label: "Doubt",
                  after:
                    t.question.length > 90
                      ? `${t.question.slice(0, 90)}…`
                      : t.question,
                },
              ],
              confirmLabel: "Cancel doubt",
              danger: true,
              action: () => cancelTicketAction(t.id),
            })
          }
        >
          Cancel this doubt
        </Button>
      ) : null}
      {dialog}
    </li>
  );
}
