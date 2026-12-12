/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { SectionCard } from "@/common/components/section-card";
import { Button } from "@/common/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/common/ui/dialog";
import { Skeleton } from "@/common/ui/skeleton";
import { ApiError } from "@/common/lib/api-client";
import { attendanceApi } from "@nxtone/attendance-ui/api";
import { saveAttendanceAction } from "@nxtone/attendance-ui/actions";
import { LoadError, STICKY_ACTION_BAR } from "@nxtone/attendance-ui/components/states";
import type { Mark, SheetRow } from "@nxtone/attendance-ui/types";
import { searchMatcher } from "@/common/lib/search";
import { isStaleDeploy, readDraft, STALE_DEPLOY_TEXT, writeDraft } from "@/common/lib/stale-deploy";
import { cn } from "@/common/lib/utils";

const control =
  "h-10 rounded-lg border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/** The two choices on every row. A saved mark can be switched between them, not cleared, here. */
const CHOICES: { value: "P" | "A"; label: string; on: string }[] = [
  { value: "P", label: "Present", on: "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950" },
  { value: "A", label: "Absent", on: "bg-red-600 text-white dark:bg-red-400 dark:text-red-950" },
];

/** The "Not marked" chip on a row with no saved or pending mark. */
const CHIP_NONE = "inline-flex h-6 shrink-0 items-center rounded-md border border-border bg-muted px-2 text-xs font-semibold text-muted-foreground";

const NOTICE = {
  ok: "rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
  error: "rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-[13px] text-destructive",
  amber: "rounded-lg border border-warning-border bg-warning-soft px-4 py-3 text-[13px] text-warning",
};

/** The day before or after a YYYY-MM-DD date (UTC, so no time-zone drift). */
function addDays(ymd: string, days: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const hallLabel = (hall: string) => hall || "No hall";

/** "Fri 28 Nov" */
const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const fmtDay = (ymd: string) => dayFmt.format(new Date(`${ymd}T00:00:00Z`));
/** "10:42 am", in IST. */
const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
const fmtTime = (iso: string) => (iso ? timeFmt.format(new Date(iso)).toLowerCase() : "");
const saverLabel = (name: string) => name || "an unknown admin";

/** Filters go by the saved mark, so a row stays in view while it is changed, until it is saved. */
type Tab = "all" | "present" | "absent" | "unmarked";
const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "present", label: "Present" },
  { key: "absent", label: "Absent" },
  { key: "unmarked", label: "Not marked" },
];
function inTab(r: SheetRow, tab: Tab) {
  if (tab === "all") return true;
  if (!r.counted) return false;
  return tab === "present" ? r.status === "P" : tab === "absent" ? r.status === "A" : r.status === null;
}

type Notice = { kind: "ok" | "error"; text: string; rows?: string[]; reload?: boolean } | null;

/** Unsaved marks kept in this tab, so a reload (say, after NxtOne is updated) brings them back. */
const DRAFT_KEY = "nxtone:hall-sheet-draft";
type Draft = { hall: string; date: string; edits: Record<string, "P" | "A"> };

/** Per-row refusals from a failed save, whichever way it was saved. */
function refusedRows(details: unknown): string[] {
  if (!Array.isArray(details)) return [];
  return details.filter((d) => d && typeof d === "object").map((d) => `${(d as { niat_id?: string }).niat_id ?? "?"}: ${(d as { message?: string }).message ?? ""}`);
}

class SaveError extends Error {
  constructor(message: string, readonly rows: string[]) {
    super(message);
  }
}

/**
 * Hall attendance sheet. Pick a hall (kept in the URL as ?hall=), pick a date, mark each student
 * Present or Absent, then save. Only changed rows are sent; all of them are saved or none.
 * Keyboard: ↑/↓ (or J/K) move between students, P / A mark and move down.
 * savesInHub: NxtOne saves the marks to the database itself (saveAttendanceAction); otherwise they go
 * to the attendance service (or the development sample).
 * mine: an instructor's own students and their hall. The sheet opens on that hall showing only them;
 * "Everyone in this hall" shows (and lets them mark) the rest.
 * The Owner also sees who saved each mark (the service sends saved_by to the Owner only).
 */
export function HallSheet({
  canMark,
  savesInHub = false,
  today,
  mine,
}: {
  canMark: boolean;
  savesInHub?: boolean;
  today: string;
  mine?: { ids: string[]; hall: string | null };
}) {
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const myIds = new Set(mine?.ids ?? []);
  const [onlyMine, setOnlyMine] = useState(!!mine && mine.ids.length > 0);
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [edits, setEdits] = useState<Record<string, "P" | "A">>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [active, setActive] = useState(0);
  // A hall or date switch waiting on "Discard N unsaved marks?". The count has its own state, which closing doesn't
  // clear, so the title doesn't change while the dialog fades out.
  const [pendingSwitch, setPendingSwitch] = useState<{ next: { hall?: string; date?: string } } | null>(null);
  const [discardCount, setDiscardCount] = useState(0);
  const rowRefs = useRef<(HTMLLIElement | null)[]>([]);
  const dateId = useId();

  const halls = useQuery({ queryKey: ["attendance", "halls"], queryFn: attendanceApi.halls });
  // The hall lives in the URL (?hall=, "" = no hall). Instructors open on their own hall; everyone else picks one.
  const urlHall = params.has("hall") ? (params.get("hall") ?? "") : undefined;
  const myHall = mine?.hall !== null && mine?.hall !== undefined && halls.data?.halls.some((h) => h.hall === mine.hall) ? mine.hall : undefined;
  const selectedHall = urlHall ?? myHall;
  const hallName = selectedHall === undefined ? "" : hallLabel(selectedHall);
  const sheet = useQuery({
    queryKey: ["attendance", "sheet", date, selectedHall],
    queryFn: () => attendanceApi.sheet(date, selectedHall ?? ""),
    enabled: selectedHall !== undefined,
  });

  // The students in view: an instructor's own (by default) or everyone in the hall.
  const all = sheet.data?.students ?? [];
  const minesHere = all.filter((r) => myIds.has(r.niat_id)).length;
  const base = onlyMine ? all.filter((r) => myIds.has(r.niat_id)) : all;
  const match = searchMatcher(search);
  const term = search.trim();
  // Search and tabs only narrow the list; edits to students not shown are kept and saved.
  const searched = base.filter((r) => match(r.name, r.niat_id));
  const rows = searched.filter((r) => inTab(r, tab));
  const narrowed = term !== "" || tab !== "all";
  const markable = rows.filter((r) => r.counted);
  const current = (r: SheetRow): Mark => edits[r.niat_id] ?? r.status;
  const rest = markable.filter((r) => current(r) === null);
  const changed = all.filter((r) => r.counted && r.niat_id in edits && edits[r.niat_id] !== r.status);
  const dirty = changed.length > 0;
  // Whole day not markable: decided on every row of the hall, never on a filtered view.
  const allNotCounted = all.length > 0 && all.every((r) => !r.counted);

  // Owner only: who saved the hall's marks, latest first (the whole hall, ignoring search and tabs).
  const savers = (() => {
    const by = new Map<string, { marks: number; last: string }>();
    for (const r of all) {
      if (!r.saved_by || r.status === null) continue;
      const cur = by.get(r.saved_by.name) ?? { marks: 0, last: "" };
      by.set(r.saved_by.name, { marks: cur.marks + 1, last: r.saved_by.at > cur.last ? r.saved_by.at : cur.last });
    }
    return [...by.entries()].sort((a, b) => b[1].last.localeCompare(a[1].last));
  })();

  // Warn before leaving with unsaved marks (not when reloading on purpose: the marks are kept for the reload).
  const reloading = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!reloading.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  // A draft from before a reload: its date is opened, and its marks come back once that day's sheet loads for its
  // hall. Until then (null = nothing to restore) the stored draft is left alone.
  const pendingDraft = useRef<Draft | null>(null);
  useEffect(() => {
    const draft = readDraft<Draft>(DRAFT_KEY);
    if (!draft || (urlHall !== undefined && urlHall !== draft.hall)) return;
    pendingDraft.current = draft;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once, after hydration (tab storage is browser-only)
    setDate(draft.date);
    // Only on opening the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const draft = pendingDraft.current;
    if (!draft || !sheet.data || date !== draft.date || selectedHall !== draft.hall) return;
    pendingDraft.current = null;
    const countedIds = new Set(sheet.data.students.filter((r) => r.counted).map((r) => r.niat_id));
    const kept = Object.fromEntries(Object.entries(draft.edits).filter(([id, m]) => countedIds.has(id) && (m === "P" || m === "A")));
    const n = Object.keys(kept).length;
    if (!n) return;
    setEdits(kept);
    setNotice({ kind: "ok", text: `Brought back your ${n} unsaved mark${n === 1 ? "" : "s"} from before the page reloaded. Check them, then Save.` });
  }, [sheet.data, date, selectedHall]);
  // Keep the unsaved marks in this tab; saving, undoing or switching clears them.
  useEffect(() => {
    if (pendingDraft.current || selectedHall === undefined) return;
    writeDraft<Draft>(DRAFT_KEY, Object.keys(edits).length ? { hall: selectedHall, date, edits } : null);
  }, [edits, date, selectedHall]);

  function reloadKeepingMarks() {
    reloading.current = true;
    window.location.reload();
  }

  const save = useMutation({
    mutationFn: async () => {
      // Only rows that changed: re-sending unchanged rows would overwrite who saved them.
      const marks = changed.map((r) => ({ niat_id: r.niat_id, date, status: edits[r.niat_id] }));
      if (!savesInHub) {
        try {
          return await attendanceApi.saveMarks(marks);
        } catch (error) {
          if (error instanceof ApiError) throw new SaveError(error.message, refusedRows(error.details));
          throw error;
        }
      }
      const result = await saveAttendanceAction(marks);
      if (!result.ok) throw new SaveError(result.error, refusedRows(result.details));
      return { saved: result.saved, cleared: result.cleared };
    },
    onSuccess: async (result) => {
      const n = result.saved + result.cleared;
      setNotice({ kind: "ok", text: `Saved attendance for ${n} student${n === 1 ? "" : "s"} in ${hallName} on ${fmtDay(date)}.` });
      setEdits({});
      // Every view that shows marks: sheets, halls, student lists, profiles and months, internships.
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    },
    onError: (error) =>
      setNotice(
        isStaleDeploy(error)
          ? {
              kind: "error",
              text: `${STALE_DEPLOY_TEXT} Reload the page: your ${changed.length} unsaved mark${changed.length === 1 ? " stays" : "s stay"}, then Save again.`,
              reload: true,
            }
          : {
              kind: "error",
              text: error instanceof Error ? error.message : "Couldn't save. Your marks are still here; try again.",
              rows: error instanceof SaveError ? error.rows : [],
            },
      ),
  });

  function setHallInUrl(hall: string) {
    const next = new URLSearchParams(params.toString());
    next.set("hall", hall);
    router.replace(`${pathname}?${next}`, { scroll: false });
  }

  /** Switch hall or date; with unsaved marks, ask first (the switch waits in pendingSwitch). */
  function switchTo(next: { hall?: string; date?: string }) {
    if (next.hall !== undefined && next.hall === selectedHall) return;
    if (dirty) {
      setDiscardCount(changed.length);
      setPendingSwitch({ next });
      return;
    }
    doSwitch(next);
  }

  function doSwitch(next: { hall?: string; date?: string }) {
    pendingDraft.current = null;
    setEdits({});
    setNotice(null);
    setActive(0);
    if (next.hall !== undefined) {
      setHallInUrl(next.hall);
      setSearch("");
    }
    if (next.date !== undefined) setDate(next.date);
  }

  function setMark(row: SheetRow, mark: "P" | "A") {
    if (!canMark || !row.counted) return;
    setEdits((prev) => ({ ...prev, [row.niat_id]: mark }));
    clearSavedNotice();
  }

  function markEach(list: SheetRow[], mark: "P" | "A") {
    setEdits((prev) => ({ ...prev, ...Object.fromEntries(list.map((r) => [r.niat_id, mark])) }));
    clearSavedNotice();
  }

  /** New edits make the "Saved …" notice stale; errors stay until the next save or switch. */
  function clearSavedNotice() {
    setNotice((n) => (n?.kind === "ok" ? null : n));
  }

  function focusRow(index: number) {
    const clamped = Math.max(0, Math.min(rows.length - 1, index));
    setActive(clamped);
    rowRefs.current[clamped]?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLUListElement>) {
    const row = rows[active];
    if (!row) return;
    const key = event.key.toLowerCase();
    if (key === "arrowdown" || key === "j") {
      event.preventDefault();
      focusRow(active + 1);
    } else if (key === "arrowup" || key === "k") {
      event.preventDefault();
      focusRow(active - 1);
    } else if (key === "p" || key === "a") {
      event.preventDefault();
      setMark(row, key === "p" ? "P" : "A");
      focusRow(active + 1);
    }
  }

  const tabLabel = TABS.find((t) => t.key === tab)?.label ?? "";
  // Save, Mark rest absent and Undo live in a bar stuck to the bottom of the card, reachable from any row.
  const showBar = canMark && sheet.isSuccess && all.length > 0;

  // In the sticky bar a long list of refused rows scrolls inside a short box, so the bar never covers the list.
  const noticeBlock = (inBar: boolean) =>
    notice ? (
      <div role={notice.kind === "error" ? "alert" : "status"} className={notice.kind === "ok" ? NOTICE.ok : NOTICE.error}>
        <p>{notice.text}</p>
        {notice.reload ? (
          <Button type="button" size="sm" className="mt-2" onClick={reloadKeepingMarks}>
            Reload page
          </Button>
        ) : null}
        {notice.rows?.length ? (
          <ul
            className={cn("mt-1 list-disc pl-5 text-xs", inBar && "max-h-28 overflow-y-auto pr-1")}
            tabIndex={inBar ? 0 : undefined}
            aria-label={inBar ? "Rows that were not saved" : undefined}
          >
            {notice.rows.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ) : null}
      </div>
    ) : null;

  return (
    <SectionCard title="Mark Attendance" description="Pick a hall, then mark each student Present or Absent for the day." bodyClassName="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Hall">
        {halls.isLoading
          ? Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-10 w-24 rounded-lg" />)
          : (halls.data?.halls ?? []).map((h) => {
              const on = selectedHall === h.hall;
              return (
                <button
                  key={h.hall || "__none"}
                  type="button"
                  aria-pressed={on}
                  onClick={() => switchTo({ hall: h.hall })}
                  className={cn(
                    "inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    on ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-input bg-card text-foreground hover:border-accent-border hover:bg-accent",
                  )}
                >
                  {hallLabel(h.hall)}
                  <span className={cn("text-xs font-medium tabular", on ? "text-primary-foreground/75" : "text-muted-foreground")}>{h.students}</span>
                </button>
              );
            })}
        {halls.isSuccess && halls.data.halls.length === 0 ? <p className="text-sm text-muted-foreground">No active students yet.</p> : null}
      </div>
      {halls.isError ? <LoadError title="Couldn't load the halls" error={halls.error} onRetry={() => void halls.refetch()} /> : null}

      {selectedHall === undefined ? (
        halls.isError ? null : (
          <p className="rounded-xl border border-dashed border-border bg-surface-subtle px-4 py-8 text-center text-sm text-muted-foreground">
            Pick a hall above to list its students.
          </p>
        )
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={dateId} className="text-sm font-semibold">
                Date
              </label>
              <div className="flex items-center gap-1">
                <Button type="button" variant="outline" size="icon" className="size-10" aria-label="Previous day" onClick={() => switchTo({ date: addDays(date, -1) })}>
                  <ChevronLeft aria-hidden />
                </Button>
                <input
                  id={dateId}
                  type="date"
                  value={date}
                  max={today}
                  onChange={(e) => e.target.value && switchTo({ date: e.target.value })}
                  className={control}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-10"
                  aria-label="Next day"
                  disabled={date >= today}
                  onClick={() => switchTo({ date: addDays(date, 1) })}
                >
                  <ChevronRight aria-hidden />
                </Button>
              </div>
              {date !== today ? (
                <Button type="button" variant="ghost" className="h-10" onClick={() => switchTo({ date: today })}>
                  Today
                </Button>
              ) : null}
              <span className="text-[13px] text-muted-foreground">{date === today ? `Today, ${fmtDay(date)}` : fmtDay(date)}</span>
            </div>
            {mine ? (
              <span role="group" aria-label="Students shown" className="inline-flex h-10 items-center gap-0.5 rounded-lg bg-muted p-0.5">
                {[
                  [true, `My students · ${minesHere}`],
                  [false, "Everyone in this hall"],
                ].map(([value, text]) => (
                  <button
                    key={String(value)}
                    type="button"
                    aria-pressed={onlyMine === value}
                    onClick={() => {
                      setOnlyMine(value as boolean);
                      setActive(0);
                    }}
                    className={cn(
                      "h-9 rounded-md px-3 text-[13px] font-semibold",
                      onlyMine === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {text as string}
                  </button>
                ))}
              </span>
            ) : null}
            {canMark ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" className="h-10" disabled={!markable.length} onClick={() => markEach(markable, "P")}>
                  {narrowed ? `Mark ${markable.length} shown present` : "Mark all present"}
                </Button>
                <Button type="button" variant="outline" className="h-10" disabled={!markable.length} onClick={() => markEach(markable, "A")}>
                  {narrowed ? `Mark ${markable.length} shown absent` : "Mark all absent"}
                </Button>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative lg:flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setActive(0);
                }}
                placeholder={`Search ${hallName} by name or NIAT ID`}
                aria-label={`Search students in ${hallName}`}
                className={cn(control, "w-full pl-9")}
              />
            </div>

            <div
              role="group"
              aria-label="Show students by saved mark"
              // Phone: a 2×2 grid so all four filters (Not marked included) are visible; sm+: one segmented strip.
              className="grid w-full shrink-0 grid-cols-2 gap-0.5 rounded-lg bg-muted p-0.5 sm:inline-flex sm:h-10 sm:w-auto sm:max-w-full sm:items-center sm:self-start sm:overflow-x-auto lg:self-auto"
            >
              {TABS.map((t) => {
                const on = tab === t.key;
                const count = searched.filter((r) => inTab(r, t.key)).length;
                return (
                  <button
                    key={t.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setTab(t.key);
                      setActive(0);
                    }}
                    className={cn(
                      "flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold whitespace-nowrap sm:justify-start sm:px-3",
                      on ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t.label}
                    <span className={cn("rounded-full px-1.5 py-px text-[11px] tabular", on ? "bg-primary/15 text-primary" : "bg-card/70 text-muted-foreground")}>{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <p className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">{hallName}</span> ·{" "}
              {narrowed ? `${rows.length} of ${base.length} students shown` : `${base.length} student${base.length === 1 ? "" : "s"}`}
              {onlyMine ? " of yours" : ""}
            </p>
            <p className="text-xs text-muted-foreground">
              Filters use the saved mark, so a student you change stays listed until you save. Names open in a new tab.
              {canMark ? <span className="hidden md:inline"> Keys: ↑ ↓ or J K move · P / A mark.</span> : null}
            </p>
            {savers.length ? (
              <p className="text-xs text-muted-foreground">
                Saved by (for {fmtDay(date)}, all of {hallName}):{" "}
                {savers.map(([name, s], i) => (
                  <span key={name || "__unknown"}>
                    {i ? " · " : ""}
                    <span className="font-semibold text-foreground">{saverLabel(name)}</span> – {s.marks} mark{s.marks === 1 ? "" : "s"}, last at {fmtTime(s.last)}
                  </span>
                ))}
              </p>
            ) : null}
          </div>

          {showBar ? null : noticeBlock(false)}

          {!canMark ? (
            <p className="rounded-lg border border-border bg-surface-subtle px-4 py-3 text-[13px] text-sidebar-foreground">
              Read only: you can see the hall&apos;s marks here. Instructors and admins mark attendance.
            </p>
          ) : null}
          {onlyMine && sheet.data && minesHere === 0 ? (
            <p className="rounded-lg border border-border bg-surface-subtle px-4 py-3 text-[13px] text-sidebar-foreground">
              None of your students are in {hallName}. Switch to &quot;Everyone in this hall&quot; to mark this hall
              {myHall !== undefined && myHall !== selectedHall ? `, or pick ${hallLabel(myHall)}` : ""}.
            </p>
          ) : null}
          {allNotCounted ? <p className={NOTICE.amber}>{all[0]?.reason} Attendance cannot be marked for this date.</p> : null}

          {sheet.isLoading ? (
            <div className="flex flex-col gap-2" aria-busy="true">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-16 rounded-lg" />
              ))}
            </div>
          ) : sheet.isError ? (
            <LoadError title="Couldn't load the sheet" error={sheet.error} onRetry={() => void sheet.refetch()} />
          ) : (
            <>
              {rows.length ? (
                <ul
                  aria-label={`DSA attendance for ${hallName}. Use the arrow keys to move between students and P or A to mark.`}
                  onKeyDown={onKeyDown}
                  className="divide-y divide-border overflow-hidden rounded-xl border border-border"
                >
                  {rows.map((row, i) => {
                    const mark = current(row);
                    const edited = row.niat_id in edits && edits[row.niat_id] !== row.status;
                    const savedBy = row.counted && row.saved_by && row.status !== null ? row.saved_by : null;
                    return (
                      <li
                        key={row.niat_id}
                        ref={(el) => {
                          rowRefs.current[i] = el;
                        }}
                        tabIndex={i === active ? 0 : -1}
                        onFocus={() => setActive(i)}
                        aria-label={`${row.name}, ${mark === "P" ? "present" : mark === "A" ? "absent" : "not marked"}${row.counted ? "" : `, can't be marked: ${row.reason}`}`}
                        className={cn(
                          // scroll-mb keeps a row moved to with the keys clear of the sticky save bar.
                          "flex items-center gap-3 px-3 py-2.5 outline-none transition-colors focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-4 sm:py-3",
                          showBar && "scroll-mb-36",
                          edited ? "bg-warning-soft/60" : "hover:bg-surface-subtle",
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/students/${row.niat_id}`}
                              target="_blank"
                              tabIndex={-1}
                              className="line-clamp-2 min-w-0 text-[15px] font-semibold break-words text-foreground hover:text-primary hover:underline sm:block sm:truncate"
                            >
                              {row.name}
                            </Link>
                            {edited ? <span className="shrink-0 rounded-full border border-warning-border px-2 py-px text-[11px] font-semibold text-warning">Unsaved</span> : null}
                          </div>
                          <div className="truncate font-mono text-xs text-muted-foreground">
                            {row.niat_id} · {row.degree} · {row.section}
                          </div>
                          {row.counted && mark === null ? <span className={cn(CHIP_NONE, "mt-1 sm:hidden")}>Not marked</span> : null}
                        </div>
                        {row.counted ? (
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <div className="flex items-center gap-2">
                              {mark === null ? <span className={cn(CHIP_NONE, "hidden sm:inline-flex")}>Not marked</span> : null}
                              <div role="group" aria-label={`DSA attendance for ${row.name}`} className="inline-flex shrink-0 overflow-hidden rounded-lg border border-input">
                                {CHOICES.map((c) => {
                                  const on = mark === c.value;
                                  return (
                                    <button
                                      key={c.label}
                                      type="button"
                                      tabIndex={-1}
                                      aria-pressed={on}
                                      disabled={!canMark}
                                      onClick={() => setMark(row, c.value)}
                                      className={cn(
                                        "min-h-11 border-l border-input px-3 text-[13px] font-semibold transition-colors first:border-l-0 disabled:cursor-not-allowed sm:min-h-10 sm:px-4",
                                        on ? c.on : "bg-card text-sidebar-foreground hover:bg-muted disabled:hover:bg-card",
                                      )}
                                    >
                                      {c.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                            {/* Who saved this mark, just under its Present / Absent buttons. */}
                            {savedBy ? (
                              <div
                                title={`Saved by ${saverLabel(savedBy.name)}, ${fmtTime(savedBy.at)}`}
                                className="max-w-56 truncate text-right text-[11px] text-muted-foreground sm:max-w-72"
                              >
                                Saved by {saverLabel(savedBy.name)}, {fmtTime(savedBy.at)}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <span className="max-w-[45%] shrink-0 text-right text-xs text-muted-foreground italic">{row.reason}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {!rows.length && sheet.isSuccess && (narrowed || base.length === 0) && !(onlyMine && minesHere === 0) ? (
                <p className="text-sm text-muted-foreground">
                  No student in {hallName}
                  {tab !== "all" ? ` is saved as ${tabLabel}` : ""}
                  {term ? ` matching “${term}”` : ""}.
                </p>
              ) : null}
            </>
          )}

          {showBar ? (
            <div className={STICKY_ACTION_BAR}>
              {noticeBlock(true)}
              <div className="flex flex-wrap items-center gap-2">
                <span aria-live="polite" className="mr-1 text-[13px] text-muted-foreground tabular max-sm:basis-full">
                  {dirty ? `${changed.length} unsaved change${changed.length === 1 ? "" : "s"}` : "No unsaved changes"}
                </span>
                <Button type="button" variant="outline" className="h-10 max-sm:flex-1" disabled={!rest.length} onClick={() => markEach(rest, "A")}>
                  {rest.length ? `Mark rest absent (${rest.length})` : "Mark rest absent"}
                </Button>
                <Button type="button" variant="ghost" className="h-10 max-sm:flex-1" disabled={!dirty} onClick={() => setEdits({})}>
                  Undo changes
                </Button>
                <Button type="button" className="h-11 w-full px-5 sm:ml-auto sm:h-10 sm:w-auto" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
                  {save.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                      Saving…
                    </>
                  ) : changed.length ? (
                    `Save ${changed.length} change${changed.length === 1 ? "" : "s"}`
                  ) : (
                    "Save"
                  )}
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <Dialog open={pendingSwitch !== null} onOpenChange={(open) => !open && setPendingSwitch(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Discard {discardCount} unsaved mark{discardCount === 1 ? "" : "s"}?
            </DialogTitle>
            <DialogDescription>Switching hall or date clears the marks you haven&apos;t saved.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingSwitch(null)}>
              Keep editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const next = pendingSwitch?.next;
                setPendingSwitch(null);
                if (next) doSwitch(next);
              }}
            >
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}
