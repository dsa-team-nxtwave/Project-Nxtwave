/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/common/components/confirm";
import { Dropdown } from "@/common/components/dropdown";
import { Button } from "@/common/ui/button";
import { cn } from "@/common/lib/utils";
import {
  acceptTicketAction,
  addHallStaffAction,
  deleteTicketAction,
  findTicketAction,
  logDoubtAction,
  rejectTicketAction,
  removeHallStaffAction,
  startTicketAction,
} from "../actions";
import type { HallStaffRow, Ticket } from "../lib/types";
import { whereOf } from "./ticket-parts";

/**
 * What the viewer can do with a ticket. Open: Accept (every ticket is accepted first). Theirs, accepted: Start or Reject.
 * Theirs, in progress: Log doubt (paste the transcript; that closes it) or Reject. A Senior SDI or admin can
 * also send anyone's picked-up ticket back to the hall.
 */
export function TicketActions({
  t,
  me,
  seesAll,
  canDelete = false,
}: {
  t: Ticket;
  me: string | null;
  seesAll: boolean;
  /** Admins and super admins: a Delete ticket button (any status). */
  canDelete?: boolean;
}) {
  const { ask, dialog } = useConfirm();
  const router = useRouter();
  const pathname = usePathname();
  const [mode, setMode] = useState<null | "log" | "reject">(null);
  const [text, setText] = useState("");
  const fieldId = useId();
  const mine = !!me && t.sdiId === me;
  const canReject =
    (t.status === "accepted" || t.status === "in_progress") &&
    (mine || seesAll);

  const remove = canDelete ? (
    <Button
      size="sm"
      variant="ghost"
      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      onClick={() =>
        ask({
          title: `Delete ${t.code}?`,
          description:
            "The ticket and its history go for good, for the student and the SDIs alike. This can't be undone; the change log keeps a record of the deletion.",
          changes: [
            { label: "Student", after: `${t.studentName} · ${t.niatId} · ${t.hall}` },
            { label: "Topic", after: whereOf(t) },
            { label: "Ticket", before: t.code, after: "Deleted" },
          ],
          confirmLabel: "Delete ticket",
          danger: true,
          action: () => deleteTicketAction(t.id),
          // On the ticket's own page there's nothing left to show: back to the list.
          onSuccess: () => {
            if (pathname.startsWith("/doubts/ticket/")) router.push("/doubts");
          },
        })
      }
    >
      Delete ticket
    </Button>
  ) : null;

  if (t.status === "resolved" || t.status === "closed" || t.status === "cancelled")
    return (
      <div className="flex flex-wrap items-center gap-2">
        {t.status === "resolved" ? <p className="text-[13px] text-muted-foreground">Waiting for the student to confirm.</p> : null}
        {remove}
        {dialog}
      </div>
    );

  const buttons = (
    <div className="flex flex-wrap items-center gap-2">
      {t.status === "open" ? (
        <>
          <Button
            size="sm"
            onClick={() =>
              ask({
                title: `Accept ${t.code}?`,
                description:
                  "It moves to your tickets and leaves the hall's queue, so the other SDIs no longer see it. Start it when you're with the student, or reject it to send it back.",
                changes: [
                  {
                    label: "Student",
                    after: `${t.studentName} · ${t.niatId} · ${t.hall}`,
                  },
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
        <Button
          size="sm"
          onClick={() =>
            ask({
              title: `Start ${t.code}?`,
              description:
                "You're with the student now. It counts as your one ticket in progress until you log it or reject it.",
              changes: [
                {
                  label: "Student",
                  after: `${t.studentName} · ${t.niatId} · ${t.hall}`,
                },
                { label: "Status", before: "Accepted", after: "In progress" },
              ],
              confirmLabel: "Start ticket",
              action: () => startTicketAction(t.id),
            })
          }
        >
          Start
        </Button>
      ) : null}
      {t.status === "in_progress" && mine ? (
        <>
          <Button
            size="sm"
            onClick={() => setMode(mode === "log" ? null : "log")}
            aria-expanded={mode === "log"}
          >
            Log doubt
          </Button>
        </>
      ) : null}
      {canReject ? (
        <Button
          size="sm"
          variant="outline"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setMode(mode === "reject" ? null : "reject")}
          aria-expanded={mode === "reject"}
        >
          {mine ? "Reject" : "Send back to hall"}
        </Button>
      ) : null}
      {t.status === "accepted" && !mine && !seesAll ? (
        <span className="text-[13px] text-muted-foreground">
          Accepted by {t.sdiName}
        </span>
      ) : null}
      {t.status === "in_progress" && !mine && !seesAll ? (
        <span className="text-[13px] text-muted-foreground">
          {t.sdiName} is on it
        </span>
      ) : null}
      {remove}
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
            const words = text.trim().split(/\s+/).filter(Boolean).length;
            if (mode === "log")
              ask({
                title: `Log ${t.code} and close it?`,
                description:
                  "The transcript is saved with the ticket and the student is asked to confirm the doubt is cleared. It can't be edited afterwards.",
                changes: [
                  { label: "Student", after: `${t.studentName} · ${t.niatId}` },
                  {
                    label: "Transcript",
                    after: `${words} word${words === 1 ? "" : "s"}`,
                  },
                  {
                    label: "Status",
                    before: "In progress",
                    after: "Waiting for student",
                  },
                ],
                confirmLabel: "Log doubt",
                action: () => logDoubtAction(t.id, text),
                onSuccess: done,
              });
            else
              ask({
                title: `Give ${t.code} back to the hall?`,
                description: `It goes back to ${t.hall}'s open tickets, where any SDI of the hall can accept it.`,
                changes: [
                  { label: "Student", after: `${t.studentName} · ${t.niatId}` },
                  {
                    label: "SDI",
                    before: t.sdiName ?? "—",
                    after: "Nobody (open)",
                  },
                  { label: "Reason", after: text.trim() },
                ],
                confirmLabel: mine ? "Reject ticket" : "Send back to hall",
                danger: true,
                action: () => rejectTicketAction(t.id, text),
                onSuccess: done,
              });
          }}
        >
          <label htmlFor={fieldId} className="text-[13px] font-medium">
            {mode === "log"
              ? "Paste the transcript of this doubt"
              : "Why are you giving it back?"}
          </label>
          <textarea
            id={fieldId}
            required
            minLength={mode === "log" ? 20 : 5}
            maxLength={mode === "log" ? 100_000 : 1000}
            rows={mode === "log" ? 10 : 3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              mode === "log"
                ? "Paste the whole transcript here."
                : "Couldn't reach the student; needs someone who knows DP."
            }
            className="rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          />
          <div className="flex gap-2">
            <Button size="sm" type="submit">
              {mode === "log" ? "Log doubt & close" : "Give it back"}
            </Button>
            <Button
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => setMode(null)}
            >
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
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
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
export function HallStaffEditor({
  rows,
  halls,
  people,
}: {
  rows: HallStaffRow[];
  halls: { college: string; hall: string }[];
  people: { id: string; name: string }[];
}) {
  const hallOptions = halls.map((h) => ({
    value: `${h.college}|${h.hall}`,
    label: `${h.college} · ${h.hall}`,
  }));
  const { ask, dialog } = useConfirm();
  const [hall, setHall] = useState(hallOptions[0]?.value ?? "");
  const [person, setPerson] = useState("");
  const [kind, setKind] = useState("instructor");
  const groups = new Map<string, HallStaffRow[]>();
  for (const h of halls) groups.set(`${h.college}|${h.hall}`, []);
  for (const r of rows)
    groups.set(`${r.college}|${r.hall}`, [
      ...(groups.get(`${r.college}|${r.hall}`) ?? []),
      r,
    ]);

  return (
    <div className="flex flex-col gap-4">
      {dialog}
      <form
        className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const [college, h] = hall.split("|");
          const name =
            people.find((p) => p.id === person)?.name ?? "This person";
          const already = rows.find(
            (r) =>
              r.college === college && r.hall === h && r.staffId === person,
          );
          ask({
            title: already
              ? `Change ${name} in ${college} · ${h}?`
              : `Add ${name} to ${college} · ${h}?`,
            description:
              "They see this hall's open doubt tickets in their queue and its count in the sidebar.",
            changes: [
              { label: "Hall", after: `${college} · ${h}` },
              { label: "SDI", after: name },
              {
                label: "As",
                before: already
                  ? already.kind === "support"
                    ? "Support instructor"
                    : "Instructor"
                  : null,
                after: kind === "support" ? "Support instructor" : "Instructor",
              },
            ],
            confirmLabel: already ? "Save change" : "Add to hall",
            action: () => addHallStaffAction(college, h, person, kind),
            onSuccess: () => setPerson(""),
          });
        }}
      >
        <label className="flex flex-col gap-1 text-[13px] font-medium">
          Hall
          <Dropdown
            options={hallOptions}
            value={hall}
            onValueChange={setHall}
            className="w-48"
          />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-medium">
          SDI
          <Dropdown
            options={people.map((p) => ({ value: p.id, label: p.name }))}
            value={person}
            onValueChange={setPerson}
            placeholder="Pick a person"
            searchable
            className="w-60"
          />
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
        <Button type="submit" disabled={!person || !hall}>
          Add to hall
        </Button>
      </form>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[...groups.entries()].map(([key, list]) => {
          const [college, h] = key.split("|");
          return (
            <section
              key={key}
              aria-label={`${college} ${h}`}
              className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4"
            >
              <h3 className="text-sm font-semibold">
                {college} · {h}{" "}
                <span className="font-normal text-muted-foreground">
                  · {list.length} SDI{list.length === 1 ? "" : "s"}
                </span>
              </h3>
              {list.length ? (
                <ul className="flex flex-wrap gap-1.5">
                  {list.map((r) => (
                    <li
                      key={r.staffId}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[13px]",
                        r.kind === "support"
                          ? "border-dashed border-border"
                          : "border-border bg-muted/40",
                      )}
                    >
                      {r.name}
                      {r.kind === "support" ? (
                        <span className="text-xs text-muted-foreground">
                          support
                        </span>
                      ) : null}
                      <button
                        type="button"
                        aria-label={`Remove ${r.name} from ${h}`}
                        onClick={() =>
                          ask({
                            title: `Remove ${r.name} from ${r.college} · ${h}?`,
                            description:
                              "They stop seeing this hall's open doubt tickets. Tickets they already hold stay with them.",
                            changes: [
                              { label: "Hall", after: `${r.college} · ${h}` },
                              {
                                label: "SDI",
                                before: `${r.name} (${r.kind === "support" ? "support" : "instructor"})`,
                                after: "Removed",
                              },
                            ],
                            confirmLabel: "Remove",
                            danger: true,
                            action: () =>
                              removeHallStaffAction(
                                r.college,
                                r.hall,
                                r.staffId,
                              ),
                          })
                        }
                        className="ml-0.5 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <X aria-hidden="true" className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-muted-foreground">
                  Nobody yet: tickets from this hall reach only Senior SDIs and
                  admins.
                </p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
