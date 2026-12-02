/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, X } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/common/lib/utils";
import { at, waited } from "@nxtone/interactions-ui/requests/components/format";
import { TICKET_STATUSES } from "../lib/lifecycle";
import type { Ticket } from "../lib/types";
import { TicketCode, TicketStatusPill, whereOf } from "./ticket-parts";

/*
 * A table of tickets with a date filter (on the table's own date: raised, started, finished or logged)
 * and a sort on every column. Both run in the browser on the rows the page already has, so they cost
 * no extra calls.
 */

/** Which date the last column shows, filters on and sorts by. */
export type TicketTime = "raised" | "waiting" | "started" | "finished" | "logged";

const TIME: Record<TicketTime, { label: string; of: (t: Ticket) => string | null; show: (t: Ticket) => string; filter: string }> = {
  raised: { label: "Raised", of: (t) => t.raisedAt, show: (t) => at(t.raisedAt), filter: "Raised" },
  waiting: { label: "Waiting", of: (t) => t.raisedAt, show: (t) => waited(t.raisedAt), filter: "Raised" },
  started: { label: "Started", of: (t) => t.startedAt ?? t.raisedAt, show: (t) => `${waited(t.startedAt ?? t.raisedAt)} ago`, filter: "Started" },
  finished: { label: "Finished", of: (t) => t.closedAt, show: (t) => at(t.closedAt), filter: "Finished" },
  logged: { label: "Logged", of: (t) => t.resolvedAt, show: (t) => at(t.resolvedAt), filter: "Logged" },
};

type SortKey = "code" | "student" | "hall" | "topic" | "status" | "sdi" | "time";
const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "code", label: "Ticket" },
  { key: "student", label: "Student" },
  { key: "hall", label: "Hall" },
  { key: "topic", label: "Topic" },
  { key: "status", label: "Status" },
  { key: "sdi", label: "SDI" },
  { key: "time", label: "" },
];

const ymdIst = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : null);
const text = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });

function compare(key: SortKey, time: TicketTime) {
  return (a: Ticket, b: Ticket): number => {
    switch (key) {
      case "code":
        return Number(a.id) - Number(b.id);
      case "student":
        return text(a.studentName, b.studentName);
      case "hall":
        return text(`${a.college} ${a.hall}`, `${b.college} ${b.hall}`);
      case "topic":
        return text(whereOf(a), whereOf(b));
      case "status":
        return TICKET_STATUSES.indexOf(a.status) - TICKET_STATUSES.indexOf(b.status);
      case "sdi":
        return text(a.sdiName ?? "~", b.sdiName ?? "~");
      case "time":
        return (TIME[time].of(a) ?? "").localeCompare(TIME[time].of(b) ?? "");
    }
  };
}

const field =
  "h-9 rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function TicketTable({
  rows,
  caption,
  time = "raised",
  defaultSort = "time",
  defaultDir,
}: {
  rows: Ticket[];
  caption: string;
  time?: TicketTime;
  defaultSort?: SortKey;
  /** Default: newest first; "waiting" lists the longest waiting first. */
  defaultDir?: "asc" | "desc";
}) {
  const [sort, setSort] = useState<SortKey>(defaultSort);
  const [dir, setDir] = useState<"asc" | "desc">(defaultDir ?? (time === "waiting" ? "asc" : "desc"));
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const shown = useMemo(() => {
    const inRange = rows.filter((t) => {
      if (!from && !to) return true;
      const d = ymdIst(TIME[time].of(t));
      return !!d && (!from || d >= from) && (!to || d <= to);
    });
    const c = compare(sort, time);
    return inRange.sort((a, b) => (dir === "asc" ? 1 : -1) * (c(a, b) || Number(a.id) - Number(b.id)));
  }, [rows, from, to, sort, dir, time]);

  const pick = (key: SortKey) => {
    if (key === sort) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setSort(key);
      setDir(key === "time" ? (time === "waiting" ? "asc" : "desc") : "asc");
    }
  };
  const filtering = !!from || !!to;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          {TIME[time].filter} from
          <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          to
          <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={field} />
        </label>
        {filtering ? (
          <button
            type="button"
            onClick={() => {
              setFrom("");
              setTo("");
            }}
            className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm text-primary hover:bg-muted"
          >
            <X aria-hidden="true" className="size-3.5" />
            Clear dates
          </button>
        ) : null}
        <span className="ml-auto text-[13px] text-muted-foreground">{filtering ? `${shown.length} of ${rows.length}` : `${rows.length} ticket${rows.length === 1 ? "" : "s"}`}</span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-border">
              {COLUMNS.map((col) => {
                const on = col.key === sort;
                const Icon = !on ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
                const label = col.key === "time" ? TIME[time].label : col.label;
                return (
                  <th key={col.key} scope="col" aria-sort={on ? (dir === "asc" ? "ascending" : "descending") : "none"} className="px-2 py-1.5 font-medium">
                    <button
                      type="button"
                      onClick={() => pick(col.key)}
                      title={`Sort by ${label.toLowerCase()}`}
                      className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 whitespace-nowrap hover:bg-muted hover:text-foreground", on && "text-primary")}
                    >
                      {label}
                      <Icon aria-hidden="true" className={cn("size-3.5", !on && "opacity-40")} />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((t) => (
              <tr key={t.id} className="border-b border-border/60 last:border-0 hover:bg-muted/40">
                <td className="px-4 py-2.5">
                  <TicketCode code={t.code} href={`/doubts/ticket/${t.id}`} />
                </td>
                <td className="px-4 py-2.5">
                  {t.studentName}
                  <span className="block font-mono text-xs text-muted-foreground">{t.niatId}</span>
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap">
                  {t.college} · {t.hall}
                </td>
                <td className="px-4 py-2.5">{whereOf(t)}</td>
                <td className="px-4 py-2.5">
                  <TicketStatusPill t={t} />
                </td>
                <td className="px-4 py-2.5">{t.sdiName ?? "—"}</td>
                <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{TIME[time].show(t)}</td>
              </tr>
            ))}
            {!shown.length ? (
              <tr>
                <td colSpan={COLUMNS.length} className="px-4 py-6 text-center text-muted-foreground">
                  No tickets between these dates.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
