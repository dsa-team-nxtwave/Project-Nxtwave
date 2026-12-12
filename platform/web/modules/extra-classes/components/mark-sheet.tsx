/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { SearchField } from "@/common/components/search-field";
import { isStaleDeploy, readDraft, STALE_DEPLOY_TEXT, writeDraft } from "@/common/lib/stale-deploy";
import { cn } from "@/common/lib/utils";
import { Button } from "@/common/ui/button";
import { saveClassAction } from "@/modules/extra-classes/actions";
import type { XcClass, XcStudent } from "@/modules/extra-classes/history";

type Mark = "P" | "A";
type Show = "all" | "none" | "P" | "A";

const CHOICES: { value: Mark; label: string; on: string }[] = [
  { value: "P", label: "Present", on: "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950" },
  { value: "A", label: "Absent", on: "bg-red-600 text-white dark:bg-red-400 dark:text-red-950" },
];
/** Unsaved marks kept in this tab, so a reload (say, after NxtOne is updated) brings them back. */
const DRAFT_KEY = "nxtone:extra-class-draft";
type Draft = { batch: number; date: string; marks: Record<string, Mark> };

const CHIP_NONE = "inline-flex h-6 shrink-0 items-center rounded-md border border-border bg-muted px-2 text-xs font-semibold text-muted-foreground";
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

function initial(students: XcStudent[], saved: XcClass | null): Record<string, Mark> {
  const marks: Record<string, Mark> = {};
  if (!saved) return marks;
  const present = new Set(saved.present);
  const absent = new Set(saved.absent);
  for (const s of students) {
    if (present.has(s.niatId)) marks[s.niatId] = "P";
    else if (absent.has(s.niatId)) marks[s.niatId] = "A";
  }
  return marks;
}

/**
 * One batch's class on one day: tap who is present, then "Mark rest absent", then Save. Every student must be
 * marked before saving. Opening a saved day shows its marks; changing them saves over it (refused if someone
 * else saved in between). `canEdit` false: read only (a past day, for anyone but admins).
 */
export function MarkSheet({
  batch,
  batchName,
  date,
  students,
  saved,
  canEdit,
}: {
  batch: number;
  batchName: string;
  date: string;
  students: XcStudent[];
  saved: (XcClass & { version: string }) | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const start = useMemo(() => initial(students, saved), [students, saved]);
  const [marks, setMarks] = useState<Record<string, Mark>>(start);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [pending, startTransition] = useTransition();

  const present = students.filter((s) => marks[s.niatId] === "P").length;
  const absent = students.filter((s) => marks[s.niatId] === "A").length;
  const unmarked = students.length - present - absent;
  const dirty = students.some((s) => marks[s.niatId] !== start[s.niatId]);

  const q = query.trim().toLowerCase();
  const shown = students.filter(
    (s) =>
      (!q || s.name.toLowerCase().includes(q) || s.niatId.toLowerCase().includes(q)) &&
      (show === "all" || (show === "none" ? !marks[s.niatId] : marks[s.niatId] === show)),
  );

  // Tapping the chosen mark again clears it.
  const set = (id: string, mark: Mark) =>
    setMarks((m) => {
      const next = { ...m };
      if (next[id] === mark) delete next[id];
      else next[id] = mark;
      return next;
    });
  // After a reload: bring back this batch and day's unsaved marks.
  useEffect(() => {
    const draft = readDraft<Draft>(DRAFT_KEY);
    if (!draft || draft.batch !== batch || draft.date !== date || !canEdit) return;
    const ids = new Set(students.map((s) => s.niatId));
    const kept = Object.fromEntries(Object.entries(draft.marks).filter(([id, m]) => ids.has(id) && (m === "P" || m === "A")));
    if (!students.some((s) => kept[s.niatId] !== start[s.niatId])) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once, after hydration (tab storage is browser-only)
    setMarks(kept);
    toast.info("Brought back your unsaved marks from before the page reloaded. Check them, then Save.");
    // Only on opening this batch and day (the sheet is remounted for each).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Keep unsaved marks in this tab; saving or undoing them clears it.
  useEffect(() => {
    if (canEdit) writeDraft<Draft>(DRAFT_KEY, dirty ? { batch, date, marks } : null);
  }, [canEdit, dirty, batch, date, marks]);

  const restAbsent = () => setMarks((m) => Object.fromEntries(students.map((s) => [s.niatId, m[s.niatId] ?? "A"])));

  function save() {
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof saveClassAction>>;
      try {
        result = await saveClassAction({
          batch,
          date,
          present: students.filter((s) => marks[s.niatId] === "P").map((s) => s.niatId),
          absent: students.filter((s) => marks[s.niatId] === "A").map((s) => s.niatId),
          version: saved?.version ?? null,
        });
      } catch (error) {
        if (isStaleDeploy(error)) {
          toast.error(`${STALE_DEPLOY_TEXT} Reload the page: your marks stay, then Save again.`, {
            duration: Infinity,
            action: { label: "Reload page", onClick: () => window.location.reload() },
          });
        } else toast.error("Couldn't save. Your marks are still here; try again.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      writeDraft(DRAFT_KEY, null);
      toast.success(result.message ?? "Saved.");
      router.refresh();
    });
  }

  const SHOWS: { value: Show; label: string }[] = [
    { value: "all", label: `All ${students.length}` },
    { value: "none", label: `Not marked ${unmarked}` },
    { value: "P", label: `Present ${present}` },
    { value: "A", label: `Absent ${absent}` },
  ];

  return (
    <div className="flex flex-col gap-3">
      {saved ? (
        <p className="text-[13px] text-muted-foreground">
          Saved by <b className="text-foreground">{saved.markedBy}</b>, {when(saved.markedAt)}
          {saved.editedBy && saved.editedAt ? (
            <>
              {" "}
              · last changed by <b className="text-foreground">{saved.editedBy}</b>, {when(saved.editedAt)}
            </>
          ) : null}
        </p>
      ) : null}
      {!canEdit ? (
        <p className="rounded-lg border border-warning-border bg-warning-soft px-4 py-3 text-[13px] text-warning">
          Only admins change a past day&apos;s class. {saved ? "These are the saved marks." : "This day wasn't marked."}
        </p>
      ) : null}

      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="font-semibold">{batchName}</span>
          <span className="text-emerald-700 dark:text-emerald-400">
            <b className="tabular">{present}</b> present
          </span>
          <span className="text-red-700 dark:text-red-400">
            <b className="tabular">{absent}</b> absent
          </span>
          <span className="text-muted-foreground">
            <b className="tabular">{unmarked}</b> not marked
          </span>
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={restAbsent} disabled={pending || unmarked === 0}>
              Mark rest absent{unmarked ? ` (${unmarked})` : ""}
            </Button>
            <Button onClick={save} disabled={pending || unmarked > 0 || (!dirty && !!saved)} title={unmarked > 0 ? "Mark everyone first: tap Mark rest absent" : undefined}>
              {pending ? "Saving…" : saved ? "Save changes" : "Save attendance"}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField label="Search name or NIAT ID" value={query} onChange={setQuery} className="w-full sm:w-72" />
        <div role="group" aria-label="Show" className="inline-flex overflow-hidden rounded-lg border border-input">
          {SHOWS.map((s) => (
            <button
              key={s.value}
              type="button"
              aria-pressed={show === s.value}
              onClick={() => setShow(s.value)}
              className={cn(
                "h-9 border-l border-input px-3 text-[13px] font-semibold first:border-l-0",
                show === s.value ? "bg-accent text-accent-foreground" : "bg-card text-sidebar-foreground hover:bg-muted",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <ul className="divide-y divide-muted rounded-xl border border-border bg-card">
        {shown.map((s) => {
          const mark = marks[s.niatId];
          return (
            <li key={s.niatId} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{s.name}</div>
                <div className="truncate font-mono text-xs text-muted-foreground">
                  {s.niatId} · {s.college} · {s.section}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!mark ? <span className={cn(CHIP_NONE, "hidden sm:inline-flex")}>Not marked</span> : null}
                <div role="group" aria-label={`Extra class attendance for ${s.name}`} className="inline-flex shrink-0 overflow-hidden rounded-lg border border-input">
                  {CHOICES.map((c) => {
                    const on = mark === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        aria-pressed={on}
                        disabled={!canEdit || pending}
                        onClick={() => set(s.niatId, c.value)}
                        className={cn(
                          "min-h-10 border-l border-input px-3 text-[13px] font-semibold transition-colors first:border-l-0 disabled:cursor-not-allowed sm:px-4",
                          on ? c.on : "bg-card text-sidebar-foreground hover:bg-muted disabled:hover:bg-card",
                        )}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </li>
          );
        })}
        {!shown.length ? <li className="px-4 py-6 text-center text-[13px] text-muted-foreground">No students match.</li> : null}
      </ul>
    </div>
  );
}
