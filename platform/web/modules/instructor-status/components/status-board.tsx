/*

Author : soumya ranjan sahoo
Date : 05 Dec 2026
@ Nxtwave

*/

"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDays } from "@/common/lib/dates";
import { useConfirm } from "@/common/components/confirm";
import { SearchField, selectClass } from "@/common/components/search-field";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/common/ui/tooltip";
import { InteractionInspect } from "@/modules/students/components/interaction-inspect";
import { cn } from "@/common/lib/utils";
import { cancelInteraction } from "@nxtone/interactions-ui/sessions/actions";
import { clockIst, elapsedLabel, LONG_SESSION_MS } from "@nxtone/interactions-ui/sessions/types";
import { refreshStatus } from "../actions";
import { LAYOUTS, placedHalls } from "../layout";
import { ROLE_LABEL, sortStaff, type BusyWith, type HallStatus, type Role, type StaffStatus, type StatusData } from "../types";

/*
 * Instructor Status: every hall of the chosen college laid out as in the building (../layout.ts), each
 * with its POCs above the line and Support POCs below. One green dot per interaction completed today,
 * a red dot while in an interaction. Refreshes itself every 10 seconds while the tab is visible.
 */

const REFRESH_MS = 10_000;
type Availability = "all" | "available" | "busy";
type Filters = { q: string; availability: Availability; role: "all" | Role; hall: string };

const GREEN = "bg-green-600 dark:bg-green-500";
const RED = "bg-red-600 dark:bg-red-500";
const stepBtn =
  "inline-flex size-9 items-center justify-center rounded-lg border border-input bg-card hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40";
// A conversion (the interaction completed the student's level): golden, glowing slowly; still with reduced motion.
const GOLD = "bg-yellow-400 shadow-[0_0_5px_2px_rgb(234_179_8_/_0.6)] motion-safe:animate-[conversion-glow_2.4s_ease-in-out_infinite] dark:bg-yellow-300";

export function StatusBoard({ initial }: { initial: StatusData }) {
  const [data, setData] = useState(initial);
  const [college, setCollege] = useState(initial.college);
  // The day shown: today (live, with Busy) or a past day (what was completed then; nothing to refresh).
  const [day, setDay] = useState(initial.date);
  const isToday = day === data.today;
  const dayText = isToday ? "today" : `on ${dayLabel(day)}`;
  const [lastOk, setLastOk] = useState(() => Date.parse(initial.at));
  const [failing, setFailing] = useState(false);
  // Deterministic on the server render; the real clock after that (every 5 s: "updated … ago", elapsed times).
  const [now, setNow] = useState(() => Date.parse(initial.at));
  const [filters, setFilters] = useState<Filters>({ q: "", availability: "all", role: "all", hall: "all" });
  const busyFetch = useRef(false);
  const { ask, dialog } = useConfirm();

  const load = useCallback(async (which: string, date: string) => {
    if (busyFetch.current) return;
    busyFetch.current = true;
    try {
      const r = await refreshStatus(which, date);
      if (r.ok) {
        setData(r.data);
        setLastOk(Date.now());
        setFailing(false);
      } else setFailing(true);
    } catch {
      setFailing(true);
    } finally {
      busyFetch.current = false;
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const tick = setInterval(() => setNow(Date.now()), 5_000);
    const poll = setInterval(() => {
      if (isToday && document.visibilityState === "visible") void load(college, day);
    }, REFRESH_MS);
    const onShow = () => {
      if (isToday && document.visibilityState === "visible") void load(college, day);
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearTimeout(first);
      clearInterval(tick);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [college, day, isToday, load]);

  function show(nextCollege: string, nextDay: string) {
    setCollege(nextCollege);
    setDay(nextDay);
    const past = nextDay !== data.today;
    window.history.replaceState(null, "", `?college=${encodeURIComponent(nextCollege)}${past ? `&date=${nextDay}` : ""}`);
    void load(nextCollege, nextDay);
  }

  function pickCollege(next: string) {
    setFilters((f) => ({ ...f, hall: "all" }));
    show(next, day);
  }

  function pickDay(next: string) {
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(next) && next <= data.today ? next : data.today;
    // Busy only exists now: a past day has no Available / Busy filter.
    if (valid !== data.today) setFilters((f) => ({ ...f, availability: "all" }));
    show(college, valid);
  }

  function cancelSession(name: string, busy: BusyWith) {
    ask({
      title: `Cancel ${name}'s interaction?`,
      description: `With ${busy.studentName} (${busy.niatId}), running since ${clockIst(busy.startedAt)}. Use this for an interaction that was forgotten: it ends without a log, isn't counted, and ${name} becomes Available.`,
      confirmLabel: "Cancel interaction",
      danger: true,
      action: () => cancelInteraction(busy.sessionId, "Cancelled by a Super Admin from Instructor Status"),
      onSuccess: () => void load(college, day),
    });
  }

  // Everyone on this college's board once (an instructor can be in two halls).
  const people = useMemo(() => {
    const byId = new Map<string, StaffStatus>();
    for (const h of data.halls) for (const s of [...h.pocs, ...h.support]) byId.set(s.id, s);
    return [...byId.values()];
  }, [data]);
  const busyCount = people.filter((p) => p.busy).length;
  const completedTotal = people.reduce((n, p) => n + p.completed, 0);
  const conversionTotal = people.reduce((n, p) => n + p.done.filter((d) => d.conversion).length, 0);
  const conversionRate = completedTotal ? `${Math.round((conversionTotal / completedTotal) * 100)}%` : "—";
  const metrics: { label: string; value: number; dot?: string; sub?: string }[] = isToday
    ? [
        { label: "Instructors", value: people.length },
        { label: "Available", value: people.length - busyCount, dot: GREEN },
        { label: "Busy", value: busyCount, dot: RED },
        { label: "Completed today", value: completedTotal },
        { label: "Conversions today", value: conversionTotal, dot: GOLD, sub: conversionRate },
        { label: "Ongoing interactions", value: data.ongoing },
      ]
    : [
        { label: "Instructors", value: people.length },
        { label: `Completed on ${dayLabel(day)}`, value: completedTotal, dot: GREEN },
        { label: "Conversions", value: conversionTotal, dot: GOLD, sub: conversionRate },
        { label: "With no interactions", value: people.filter((p) => p.completed === 0).length },
      ];

  const halls = new Map(data.halls.map((h) => [h.hall, h]));
  const floors = LAYOUTS[data.college] ?? [];
  const placed = placedHalls(data.college);
  const others = data.halls.filter((h) => !placed.has(h.hall));
  const ago = Math.max(0, Math.round((now - lastOk) / 1000));

  const card = (name: string) => (
    <HallCard key={name} name={name} hall={halls.get(name) ?? null} dayText={dayText} filters={filters} now={now} onCancel={cancelSession} />
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Controls, legend and the live indicator: one compact band. */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-[13px] font-medium">
            Batch
            <select value={college} onChange={(e) => pickCollege(e.target.value)} className={cn(selectClass, "font-semibold")}>
              {data.colleges.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1 text-[13px] font-medium">
            <label htmlFor="status-date" className="mr-1">
              Date
            </label>
            {/* ‹ › a day back or forward (not past today). */}
            <button type="button" onClick={() => pickDay(addDays(day, -1))} title="Previous day" aria-label="Previous day" className={stepBtn}>
              <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
            <input id="status-date" type="date" value={day} max={data.today} onChange={(e) => pickDay(e.target.value)} className={cn(selectClass, "font-semibold")} />
            <button type="button" onClick={() => pickDay(addDays(day, 1))} disabled={isToday} title={isToday ? "Already at today" : "Next day"} aria-label="Next day" className={stepBtn}>
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
          </div>
          {!isToday ? (
            <button type="button" onClick={() => pickDay(data.today)} className="h-9 rounded-lg px-2 text-[13px] font-semibold text-primary hover:underline">
              Today
            </button>
          ) : null}
          <SearchField label="Search instructor" value={filters.q} onChange={(q) => setFilters((f) => ({ ...f, q }))} placeholder="Search instructor…" className="w-52" />
          {isToday ? (
          <div role="group" aria-label="Availability" className="flex rounded-lg border border-input bg-card p-0.5 text-[13px]">
            {(["all", "available", "busy"] as const).map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={filters.availability === a}
                onClick={() => setFilters((f) => ({ ...f, availability: a }))}
                className={cn("h-8 rounded-md px-2.5 font-medium capitalize", filters.availability === a ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {a}
              </button>
            ))}
          </div>
          ) : null}
          <select aria-label="Role" value={filters.role} onChange={(e) => setFilters((f) => ({ ...f, role: e.target.value as Filters["role"] }))} className={selectClass}>
            <option value="all">All roles</option>
            <option value="instructor">POCs</option>
            <option value="support">Support POCs</option>
          </select>
          <select aria-label="Hall" value={filters.hall} onChange={(e) => setFilters((f) => ({ ...f, hall: e.target.value }))} className={selectClass}>
            <option value="all">All halls</option>
            {data.halls.map((h) => (
              <option key={h.hall} value={h.hall}>
                {h.hall}
              </option>
            ))}
          </select>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
            <span aria-hidden="true" className={cn("size-2 rounded-full", failing || !isToday ? "bg-muted-foreground/50" : GREEN)} />
            {!isToday ? `Showing ${dayLabel(day)} (a past day): completed interactions only` : failing ? `Reconnecting… (last update ${ago} s ago)` : `Live · updated ${ago} s ago`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <dl className="flex flex-wrap gap-2">
            {metrics.map((m) => (
              <div key={m.label} className="flex items-baseline gap-2 rounded-lg border border-border bg-background px-3 py-1.5">
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {m.dot ? <span aria-hidden="true" className={cn("size-2 rounded-full", m.dot)} /> : null}
                  {m.label}
                </dt>
                <dd className="text-lg font-semibold tabular-nums">{m.value}</dd>
                {m.sub ? <dd className="text-xs text-muted-foreground" title="Share of completed interactions that completed a level">{m.sub}</dd> : null}
              </div>
            ))}
          </dl>
          <span className="ml-auto flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("size-2.5 rounded-full", GREEN)} /> One interaction completed {dayText}
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("size-2.5 rounded-full", GOLD)} /> Completed a level (conversion)
            </span>
            {isToday ? (
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className={cn("size-2.5 rounded-full", RED)} /> In an interaction (Busy)
              </span>
            ) : null}
          </span>
        </div>
        {!data.timing && isToday ? (
          <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
            Interaction timing isn&apos;t set up on this database yet (migration 20261209000001), so nobody shows as Busy. Green dots still count today&apos;s saved interactions.
          </p>
        ) : null}
      </div>

      {floors.map((floor) => (
        <FloorSection key={floor.name} title={floor.name}>
          {floor.kind === "wings" ? (
            <div className="flex flex-col items-center gap-4 md:flex-row md:items-stretch md:justify-center">
              <Wing label="Left wing" rows={floor.left} card={card} />
              <div
                aria-hidden="true"
                className="flex h-8 w-full items-center justify-center rounded-md border border-dashed border-border bg-muted/50 text-[11px] font-semibold tracking-[0.3em] text-muted-foreground uppercase md:h-auto md:w-9 md:[writing-mode:vertical-rl]"
              >
                Reception
              </div>
              <Wing label="Right wing" rows={floor.right} card={card} />
            </div>
          ) : (
            <div className="flex flex-wrap justify-center gap-4">{floor.halls.map(card)}</div>
          )}
        </FloorSection>
      ))}

      {others.length ? (
        <FloorSection title="Other Halls">
          <div className="flex flex-wrap justify-center gap-4">{others.map((h) => card(h.hall))}</div>
        </FloorSection>
      ) : null}
      {dialog}
    </div>
  );
}

function FloorSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h2 className="flex items-center gap-3 text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">
        <span className="h-px flex-1 bg-border" />
        {title}
        <span className="h-px flex-1 bg-border" />
      </h2>
      {children}
    </section>
  );
}

function Wing({ label, rows, card }: { label: string; rows: string[][]; card: (hall: string) => React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
      {rows.map((row) => (
        <div key={row.join("|")} className="flex flex-wrap justify-center gap-4">
          {row.map(card)}
        </div>
      ))}
    </div>
  );
}

function matches(s: StaffStatus, f: Filters) {
  if (f.q.trim() && !s.name.toLowerCase().includes(f.q.trim().toLowerCase())) return false;
  if (f.availability === "available" && s.busy) return false;
  if (f.availability === "busy" && !s.busy) return false;
  return true;
}

function HallCard({
  name,
  hall,
  dayText,
  filters,
  now,
  onCancel,
}: {
  name: string;
  hall: HallStatus | null;
  dayText: string;
  filters: Filters;
  now: number;
  onCancel: (name: string, busy: BusyWith) => void;
}) {
  // A hall filter dims the other cards; nothing ever moves.
  const dim = filters.hall !== "all" && filters.hall !== name;
  const section = (role: Role, list: StaffStatus[]) => {
    if (filters.role !== "all" && filters.role !== role) return <p className="py-0.5 text-xs text-muted-foreground/70">{ROLE_LABEL[role]}s hidden</p>;
    if (!list.length) return <p className="py-0.5 text-xs text-muted-foreground/70">No {ROLE_LABEL[role]}</p>;
    const shown = sortStaff(list).filter((s) => matches(s, filters));
    if (!shown.length) return <p className="py-0.5 text-xs text-muted-foreground/70">None match the filters</p>;
    return (
      <ul aria-label={`${name} ${ROLE_LABEL[role]}s`} className="flex flex-col">
        {shown.map((s) => (
          <StaffRow key={s.id} s={s} dayText={dayText} now={now} onCancel={onCancel} />
        ))}
      </ul>
    );
  };
  return (
    <div className={cn("flex min-h-36 w-64 flex-col rounded-xl border bg-card p-3 shadow-xs", hall ? "border-border" : "border-dashed border-border/80", dim && "opacity-35")}>
      <h3 className="pb-2 text-center text-sm font-semibold">{name}</h3>
      {hall ? (
        <>
          {section("instructor", hall.pocs)}
          <hr className="my-2 border-border" />
          {section("support", hall.support)}
        </>
      ) : (
        <p className="m-auto text-xs text-muted-foreground">No staff assigned</p>
      )}
    </div>
  );
}

/** The instructor's name, then one dot per interaction: green = saved that day (click to inspect it), red = in progress now. */
function StaffRow({ s, dayText, now, onCancel }: { s: StaffStatus; dayText: string; now: number; onCancel: (name: string, busy: BusyWith) => void }) {
  const runningMs = s.busy ? now - Date.parse(s.busy.startedAt) : 0;
  const conversions = s.done.filter((d) => d.conversion).length;
  const long = !!s.busy && runningMs >= LONG_SESSION_MS;
  const dotButton = "flex size-4 shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
  return (
    <li className="flex items-start gap-1 px-1 py-0.5">
      <span className="min-w-0 flex-1 text-[13px] leading-snug break-words">{s.name}</span>
      <span className="flex max-w-[55%] flex-wrap justify-end gap-0.5 pt-px" aria-label={`${s.completed} completed ${dayText}${s.busy ? ", busy now" : ""}`}>
        {s.done.map((it, i) => (
          <InteractionInspect
            key={it.id}
            niatId={it.niatId}
            interactionId={it.id}
            studentName={it.studentName}
            trigger={(open) => (
              <Tooltip>
                <TooltipTrigger render={<button type="button" onClick={open} aria-label={`Inspect ${s.name}'s interaction ${i + 1} with ${it.studentName}`} className={dotButton} />}>
                  <span aria-hidden="true" className={cn("size-2.5 rounded-full", it.conversion ? GOLD : GREEN)} />
                </TooltipTrigger>
                <TooltipContent side="top" className="block max-w-72 px-3 py-2">
                  <DotFacts
                    title={`${it.conversion ? "Conversion · " : ""}Interaction ${i + 1} of ${s.done.length} · ${dayText}`}
                    facts={[
                      ["POC", it.pocName || "—"],
                      ["Student", it.studentName],
                      ["NIAT ID", it.niatId],
                      ["Covered", it.covered || "—"],
                      ...((it.conversion
                        ? [
                            ["Completed level", `Level ${it.conversion.from}`],
                            ["Next level", it.conversion.to === null ? "All levels done" : `Level ${it.conversion.to}`],
                          ]
                        : [["Level", it.level === null ? "—" : `Level ${it.level}`]]) as [string, string][]),
                      ["Started at", it.startedAt ? clockIst(it.startedAt) : "Not timed"],
                      ["Saved at", clockIst(it.savedAt)],
                      ["Duration", it.durationSeconds === null ? "Not timed" : elapsedLabel(Math.max(60_000, it.durationSeconds * 1000))],
                      ["Outcome", it.outcome],
                      ["Rating", `${it.rating} / 5`],
                    ]}
                    hint={`${s.name}: ${s.completed} completed · ${conversions} conversion${conversions === 1 ? "" : "s"} ${dayText}. Click to inspect.`}
                  />
                </TooltipContent>
              </Tooltip>
            )}
          />
        ))}
        {s.busy ? (
          <Tooltip>
            <TooltipTrigger render={<button type="button" onClick={() => onCancel(s.name, s.busy!)} aria-label={`${s.name} is in an interaction with ${s.busy.studentName}`} className={dotButton} />}>
              <span aria-hidden="true" className={cn("size-2.5 rounded-full ring-2 ring-red-600/25", RED)} />
            </TooltipTrigger>
            <TooltipContent side="top" className="block max-w-72 px-3 py-2">
              <DotFacts
                title="In progress now"
                facts={[
                  ["POC", s.busy.pocName || "—"],
                  ["Student", s.busy.studentName],
                  ["NIAT ID", s.busy.niatId],
                  ["Student's batch", [s.busy.college, s.busy.hall].filter(Boolean).join(" · ") || "—"],
                  ["Started at", clockIst(s.busy.startedAt)],
                  ["Elapsed", elapsedLabel(runningMs)],
                ]}
                hint={long ? "Running over 2 hours: it may have been forgotten. Click to cancel it." : "Click to cancel it (only if it was forgotten)"}
              />
            </TooltipContent>
          </Tooltip>
        ) : null}
      </span>
      {long && s.busy ? (
        <button
          type="button"
          onClick={() => onCancel(s.name, s.busy!)}
          title="Running over 2 hours. Cancel it?"
          className="mt-0.5 shrink-0 rounded px-1 text-[10px] font-bold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/50"
        >
          2 h+
        </button>
      ) : null}
    </li>
  );
}

function DotFacts({ title, facts, hint }: { title: string; facts: [string, string][]; hint: string }) {
  return (
    <>
      <p className="mb-1 font-semibold">{title}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {facts.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="opacity-70">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1.5 text-[11px] opacity-80">{hint}</p>
    </>
  );
}

/** "3 Dec 2026" for a YYYY-MM-DD day. */
function dayLabel(day: string) {
  return new Date(`${day}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
