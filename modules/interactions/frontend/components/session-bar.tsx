/*

Author : soumya ranjan sahoo
Date : 05 Dec 2026
@ Nxtwave

*/

"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/common/ui/button";
import { useConfirm } from "@/common/components/confirm";
import { cancelInteraction, startInteraction } from "@nxtone/interactions-ui/sessions/actions";
import { clockIst, elapsedLabel, type OngoingSession } from "@nxtone/interactions-ui/sessions/types";

/**
 * Under Open Code Room on the Log Interaction page: Start Interaction (unlocks the form and makes the
 * instructor Busy), then "Interaction in progress" with a timer and Cancel. The timer counts from the
 * server's start time, so a refresh or another device shows the same minutes. With an interaction in
 * progress for another student it offers Resume (open that student) or Cancel instead of Start.
 */
export function SessionBar({
  niatId,
  requestId,
  mine,
  past,
  onStart,
  onEnd,
  onPast,
}: {
  niatId: string;
  requestId: string | null;
  mine: OngoingSession | null;
  past: boolean;
  onStart: (session: OngoingSession) => void;
  onEnd: () => void;
  onPast: (past: boolean) => void;
}) {
  const [pending, startTransition] = useTransition();
  const { ask, dialog } = useConfirm();
  // Set after the first render (not on the server), then every 15 s while an interaction is in progress.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = mine ? setInterval(() => setNow(Date.now()), 15_000) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [mine]);

  const elapsed = mine && now !== null ? elapsedLabel(now - new Date(mine.startedAt).getTime()) : "…";

  function start() {
    startTransition(async () => {
      const r = await startInteraction(niatId, requestId);
      if (r.ok) {
        onStart(r.session);
        toast.success(`Interaction started at ${clockIst(r.session.startedAt)}.`);
        return;
      }
      if (r.ongoing) onStart(r.ongoing);
      toast.error(r.error);
    });
  }

  function cancel(session: OngoingSession) {
    ask({
      title: "Cancel this interaction?",
      description: `The interaction with ${session.studentName} (${session.niatId}), started at ${clockIst(session.startedAt)}, ends without a log. It isn't counted, and you become Available. What you typed stays as a draft in this browser.`,
      confirmLabel: "Cancel interaction",
      danger: true,
      action: () => cancelInteraction(session.id, "Cancelled by the instructor"),
      onSuccess: onEnd,
    });
  }

  // In progress with someone else: finish that one first.
  if (mine && mine.niatId !== niatId) {
    const href = `/log-interaction?niat=${mine.niatId}${mine.requestId ? `&request=${mine.requestId}` : ""}`;
    return (
      <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-red-300 bg-red-50 px-3.5 py-3 text-[13px] dark:border-red-900 dark:bg-red-950/40">
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-red-600 dark:bg-red-500" />
        <span className="min-w-0 flex-1">
          You have an interaction in progress with <b>{mine.studentName}</b> ({mine.niatId}) since {clockIst(mine.startedAt)} · {elapsed}. Save or cancel it before starting another.
        </span>
        <Link href={href} className={buttonVariants({ size: "sm" })}>
          Resume
        </Link>
        <Button type="button" size="sm" variant="outline" onClick={() => cancel(mine)}>
          Cancel it
        </Button>
        {dialog}
      </div>
    );
  }

  // In progress with this student.
  if (mine) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-background px-3.5 py-3">
        <span
          role="status"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3.5 text-sm font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
        >
          <span aria-hidden="true" className="size-2.5 rounded-full bg-red-600 dark:bg-red-500" />
          Interaction in progress · {elapsed}
        </span>
        <span className="text-[13px] text-muted-foreground">Started at {clockIst(mine.startedAt)}. It ends when you save it.</span>
        <button
          type="button"
          onClick={() => cancel(mine)}
          className="ml-auto min-h-9 rounded-md px-2 text-[13px] font-semibold text-red-700 underline-offset-2 hover:underline dark:text-red-300"
        >
          Cancel interaction
        </button>
        {dialog}
      </div>
    );
  }

  if (past) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-dashed border-input bg-background px-3.5 py-3 text-[13px]">
        <span className="min-w-0 flex-1">
          <b>Logging a past interaction</b>: one that already happened (taken on paper or in a sheet). Pick the <b>date it happened</b> above,
          then fill in the form as usual. It isn&apos;t timed, and you stay Available.
        </span>
        <button type="button" onClick={() => onPast(false)} className="min-h-9 rounded-md px-2 font-semibold text-primary underline-offset-2 hover:underline">
          Use Start Interaction instead
        </button>
      </div>
    );
  }

  // Start Interaction (now, timed), and under it Log a past interaction (one that already happened).
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-background px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button type="button" size="lg" className="h-10 w-48 px-4 text-sm font-semibold" onClick={start} disabled={pending}>
          {pending ? "Starting…" : "Start Interaction"}
        </Button>
        <span className="min-w-0 flex-1 text-[13px] text-muted-foreground">The form unlocks when you start. The time runs until you save or cancel.</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button type="button" size="lg" variant="outline" className="h-10 w-48 px-4 text-sm font-semibold" onClick={() => onPast(true)}>
          Log a past interaction
        </Button>
        <span className="min-w-0 flex-1 text-[13px] text-muted-foreground">
          For an interaction that already happened (taken on paper or in a sheet): pick the day it happened, then fill the same form.
        </span>
      </div>
    </div>
  );
}
