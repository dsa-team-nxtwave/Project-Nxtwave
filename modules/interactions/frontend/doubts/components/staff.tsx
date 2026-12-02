/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/common/components/confirm";
import { Dropdown } from "@/common/components/dropdown";
import { Button } from "@/common/ui/button";
import { cn } from "@/common/lib/utils";
import {
  acceptTicketAction,
  addHallStaffAction,
  findTicketAction,
  logDoubtAction,
  rejectTicketAction,
  removeHallStaffAction,
  startTicketAction,
} from "../actions";
import type { HallStaffRow, Ticket, TicketDone } from "../lib/types";
import { whereOf } from "./ticket-parts";

/** Runs an action, says how it went, and refreshes the page on success. */
function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (work: () => Promise<TicketDone>, then?: () => void) =>
    start(async () => {
      const r = await work();
      if (r.ok) {
        toast.success(r.message);
        then?.();
        router.refresh();
      } else toast.error(r.error);
    });
  return { pending, run };
}

/**
 * What the viewer can do with a ticket. Open: Accept (every ticket is accepted first). Theirs, accepted: Start or Reject.
 * Theirs, in progress: Log doubt (paste the transcript; that closes it) or Reject. A Senior SDI or admin can
 * also send anyone's picked-up ticket back to the hall.
 */
export function TicketActions({ t, me, seesAll }: { t: Ticket; me: string | null; seesAll: boolean }) {
  const { pending, run } = useRun();
  const { ask, dialog } = useConfirm();
  const [mode, setMode] = useState<null | "log" | "reject">(null);
  const [text, setText] = useState("");
  const fieldId = useId();
  const mine = !!me && t.sdiId === me;
  const canReject = (t.status === "accepted" || t.status === "in_progress") && (mine || seesAll);

  if (t.status === "resolved") return <p className="text-[13px] text-muted-foreground">Waiting for the student to confirm.</p>;
  if (t.status === "closed" || t.status === "cancelled") return null;

  const buttons = (
    <div className="flex flex-wrap items-center gap-2">
      {t.status === "open" ? (
        <>
          <Button
            size="sm"
            disabled={pending}
            onClick={() =>
              ask({
                title: `Accept ${t.code}?`,
                description: "It moves to your tickets and leaves the hall's queue, so the other SDIs no longer see it. Start it when you're with the student, or reject it to send it back.",
                changes: [
                  { label: "Student", after: `${t.studentName} · ${t.niatId} · ${t.hall}` },
                  { label: "Topic", after: whereOf(t) },
                ],
                confirmLabel: "Accept ticket",
                action: () => acceptTicketAction(t.id),
              })
            }
          >
            Accept
          </Button>
        </>
      ) : null}
      {t.status === "accepted" && mine ? (
        <Button size="sm" disabled={pending} onClick={() => run(() => startTicketAction(t.id))}>
          Start
        </Button>
      ) : null}
      {t.status === "in_progress" && mine ? (
        <>
          <Button size="sm" disabled={pending} onClick={() => setMode(mode === "log" ? null : "log")} aria-expanded={mode === "log"}>
            Log doubt
          </Button>
        </>
      ) : null}
      {canReject ? (
        <Button
          size="sm"
          variant="outline"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          disabled={pending}
          onClick={() => setMode(mode === "reject" ? null : "reject")}
          aria-expanded={mode === "reject"}
        >
          {mine ? "Reject" : "Send back to hall"}
        </Button>
      ) : null}
      {t.status === "accepted" && !mine && !seesAll ? <span className="text-[13px] text-muted-foreground">Accepted by {t.sdiName}</span> : null}
      {t.status === "in_progress" && !mine && !seesAll ? <span className="text-[13px] text-muted-foreground">{t.sdiName} is on it</span> : null}
    </div>
  );

  return (
    <div className="flex flex-col gap-2">
      {buttons}
      {dialog}
      {mode ? (
        <form
          className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3"
          onSubmit={(e) => {
            e.preventDefault();
            const done = () => {
              setMode(null);
              setText("");
            };
            run(() => (mode === "log" ? logDoubtAction(t.id, text) : rejectTicketAction(t.id, text)), done);
          }}
        >
          <label htmlFor={fieldId} className="text-[13px] font-medium">
            {mode === "log" ? "Paste the transcript of this doubt" : "Why are you giving it back?"}
          </label>
          <textarea
            id={fieldId}
            required
            minLength={mode === "log" ? 20 : 5}
            maxLength={mode === "log" ? 100_000 : 1000}
            rows={mode === "log" ? 10 : 3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={mode === "log" ? "Paste the whole transcript here." : "Couldn't reach the student; needs someone who knows DP."}
            className="rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          />
          <div className="flex gap-2">
            <Button size="sm" type="submit" disabled={pending}>
              {mode === "log" ? "Log doubt & close" : "Give it back"}
            </Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setMode(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

/** Find a ticket by its number (an SDI sent to another hall). */
export function TicketSearch() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [q, setQ] = useState("");
  return (
    <form
      role="search"
      className="flex w-full max-w-sm items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await findTicketAction(q);
          if (r.ok) router.push(`/doubts/ticket/${r.id}`);
          else toast.error(r.error);
        });
      }}
    >
      <label className="relative flex-1">
        <span className="sr-only">Ticket number</span>
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a ticket: #DSA10023"
          className="h-10 w-full rounded-lg border border-input bg-background pr-3 pl-9 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        />
      </label>
      <Button type="submit" variant="outline" disabled={pending || !q.trim()}>
        Find
      </Button>
    </form>
  );
}

/** Admins: who gets each hall's tickets. */
export function HallStaffEditor({ rows, halls, people }: { rows: HallStaffRow[]; halls: { college: string; hall: string }[]; people: { id: string; name: string }[] }) {
  const { pending, run } = useRun();
  const hallOptions = halls.map((h) => ({ value: `${h.college}|${h.hall}`, label: `${h.college} · ${h.hall}` }));
  const [hall, setHall] = useState(hallOptions[0]?.value ?? "");
  const [person, setPerson] = useState("");
  const [kind, setKind] = useState("instructor");
  const groups = new Map<string, HallStaffRow[]>();
  for (const h of halls) groups.set(`${h.college}|${h.hall}`, []);
  for (const r of rows) groups.set(`${r.college}|${r.hall}`, [...(groups.get(`${r.college}|${r.hall}`) ?? []), r]);

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const [college, h] = hall.split("|");
          run(() => addHallStaffAction(college, h, person, kind), () => setPerson(""));
        }}
      >
        <label className="flex flex-col gap-1 text-[13px] font-medium">
          Hall
          <Dropdown options={hallOptions} value={hall} onValueChange={setHall} className="w-48" />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-medium">
          SDI
          <Dropdown options={people.map((p) => ({ value: p.id, label: p.name }))} value={person} onValueChange={setPerson} placeholder="Pick a person" searchable className="w-60" />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-medium">
          As
          <Dropdown
            options={[
              { value: "instructor", label: "Instructor" },
              { value: "support", label: "Support instructor" },
            ]}
            value={kind}
            onValueChange={setKind}
            className="w-44"
          />
        </label>
        <Button type="submit" disabled={pending || !person || !hall}>
          Add to hall
        </Button>
      </form>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[...groups.entries()].map(([key, list]) => {
          const [college, h] = key.split("|");
          return (
            <section key={key} aria-label={`${college} ${h}`} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
              <h3 className="text-sm font-semibold">
                {college} · {h} <span className="font-normal text-muted-foreground">· {list.length} SDI{list.length === 1 ? "" : "s"}</span>
              </h3>
              {list.length ? (
                <ul className="flex flex-wrap gap-1.5">
                  {list.map((r) => (
                    <li key={r.staffId} className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[13px]", r.kind === "support" ? "border-dashed border-border" : "border-border bg-muted/40")}>
                      {r.name}
                      {r.kind === "support" ? <span className="text-xs text-muted-foreground">support</span> : null}
                      <button
                        type="button"
                        disabled={pending}
                        aria-label={`Remove ${r.name} from ${h}`}
                        onClick={() => run(() => removeHallStaffAction(r.college, r.hall, r.staffId))}
                        className="ml-0.5 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <X aria-hidden="true" className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-muted-foreground">Nobody yet: tickets from this hall reach only Senior SDIs and admins.</p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
