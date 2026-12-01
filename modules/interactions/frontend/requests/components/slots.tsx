/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

"use client";

import { CalendarPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { StatusPill } from "@/common/components/chips";
import { useConfirm } from "@/common/components/confirm";
import { EmptyState } from "@/common/components/empty-state";
import { Button } from "@/common/ui/button";
import { createSlotAction, endSlotAction } from "../actions";
import type { Slot } from "../lib/types";
import { slotDay } from "./format";

const field = "h-10 rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/** The end of a one-hour slot starting at HH:MM, or null if it would run past midnight. */
function oneHourLater(start: string): string | null {
  const m = /^(\d{2}):(\d{2})$/.exec(start);
  if (!m || Number(m[1]) >= 23) return null;
  return `${String(Number(m[1]) + 1).padStart(2, "0")}:${m[2]}`;
}

/** Slots: open one (for yourself; Senior SDIs also for their team; admins for anyone), close or cancel it. */
export function SlotsPanel({ slots, hosts, today, me }: { slots: Slot[]; hosts: { id: string; name: string }[]; today: string; me: string }) {
  const router = useRouter();
  const { ask, dialog } = useConfirm();
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState({ hostId: hosts.find((h) => h.id === me)?.id ?? hosts[0]?.id ?? "", date: today, start: "16:00", end: "17:00", capacity: "3" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function add(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const r = await createSlotAction({ ...form, end: oneHourLater(form.start) ?? "", capacity: Number(form.capacity) });
      if (r.ok) {
        toast.success(r.message);
        router.refresh();
      } else toast.error(r.error);
    });
  }

  const end = (s: Slot, how: "cancel" | "close") =>
    ask({
      title: how === "cancel" ? `Cancel the slot on ${slotDay(s.date)}, ${s.start}–${s.end}?` : `Close the slot on ${slotDay(s.date)}, ${s.start}–${s.end}?`,
      description:
        how === "cancel"
          ? s.booked
            ? `${s.booked} student${s.booked === 1 ? " has" : "s have"} booked it. Their requests move to the open queue; nothing is lost.`
            : "Nobody has booked it yet."
          : "Students already booked keep their place; nobody new can book it.",
      confirmLabel: how === "cancel" ? "Cancel slot" : "Close slot",
      danger: how === "cancel",
      action: () => endSlotAction(s.id, how).then((r) => (r.ok ? r : { ok: false as const, error: r.error })),
    });

  const upcoming = slots.filter((s) => !s.past && s.status !== "cancelled");
  const earlier = slots.filter((s) => s.past || s.status === "cancelled");
  return (
    <div className="flex flex-col gap-4">
      {hosts.length ? (
        <form onSubmit={add} aria-label="Open a slot" className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4">
          {hosts.length > 1 ? (
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              For
              <select value={form.hostId} onChange={set("hostId")} className={`${field} w-52`}>
                {hosts.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                    {h.id === me ? " (you)" : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Date
            <input type="date" required min={today} value={form.date} onChange={set("date")} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            From
            <input type="time" required value={form.start} onChange={set("start")} className={field} />
          </label>
          <p className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            To
            <span className="flex h-10 items-center text-sm text-foreground tabular">{oneHourLater(form.start) ?? "—"} (1 hour)</span>
          </p>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Seats
            <input type="number" required min={1} max={50} value={form.capacity} onChange={set("capacity")} className={`${field} w-20`} />
          </label>
          <Button type="submit" disabled={pending} className="h-10">
            <CalendarPlus /> {pending ? "Adding…" : "Add slot"}
          </Button>
          <p className="w-full text-xs text-muted-foreground">Times are IST. A student books only their own POC&apos;s slots; anyone can also join the open queue without a slot.</p>
        </form>
      ) : null}
      <SlotList title="Upcoming slots" slots={upcoming} onEnd={hosts.length ? end : undefined} empty="No upcoming slots. Students can still join the open queue." />
      {earlier.length ? <SlotList title="Earlier and cancelled (last 7 days)" slots={earlier} empty="" /> : null}
      {dialog}
    </div>
  );
}

function SlotList({ title, slots, onEnd, empty }: { title: string; slots: Slot[]; onEnd?: (s: Slot, how: "cancel" | "close") => void; empty: string }) {
  return (
    <section aria-label={title} className="overflow-hidden rounded-xl border border-border bg-card">
      <h3 className="border-b border-border px-4 py-2.5 text-sm font-semibold">{title}</h3>
      {slots.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[13px]">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="bg-surface-subtle text-left text-xs text-muted-foreground">
                <th scope="col" className="px-4 py-2 font-semibold">Date</th>
                <th scope="col" className="px-3 py-2 font-semibold">Time</th>
                <th scope="col" className="px-3 py-2 font-semibold">POC</th>
                <th scope="col" className="px-3 py-2 font-semibold">Seats</th>
                <th scope="col" className="px-3 py-2 font-semibold">Status</th>
                <th scope="col" className="px-4 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {slots.map((s) => (
                <tr key={s.id} className="border-t border-muted">
                  <td className="px-4 py-2 font-semibold whitespace-nowrap">{slotDay(s.date)}</td>
                  <td className="px-3 py-2 tabular whitespace-nowrap">
                    {s.start}–{s.end}
                  </td>
                  <td className="px-3 py-2">{s.hostName}</td>
                  <td className="px-3 py-2 tabular">
                    {s.booked} of {s.capacity} booked
                  </td>
                  <td className="px-3 py-2">
                    <StatusPill tone={s.status === "open" && !s.past ? "accent" : s.status === "full" ? "warning" : "neutral"}>
                      {s.status === "cancelled" ? "Cancelled" : s.past ? "Started / over" : s.status === "full" ? "Full" : s.status === "closed" ? "Closed" : "Open"}
                    </StatusPill>
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    {onEnd && !s.past && s.status !== "cancelled" ? (
                      <span className="inline-flex gap-1.5">
                        {s.status !== "closed" ? (
                          <Button size="sm" variant="outline" onClick={() => onEnd(s, "close")}>
                            Close
                          </Button>
                        ) : null}
                        <Button size="sm" variant="outline" className="text-destructive" onClick={() => onEnd(s, "cancel")}>
                          Cancel
                        </Button>
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-4">
          <EmptyState title={empty} />
        </div>
      )}
    </section>
  );
}
