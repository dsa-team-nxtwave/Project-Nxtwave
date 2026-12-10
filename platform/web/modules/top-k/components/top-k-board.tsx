/*

Author : Rajveer Sharma
Date : 27 Nov 2026
@ Nxtwave

*/

"use client";

import { Download, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/common/components/confirm";
import { EmptyState } from "@/common/components/empty-state";
import { Pager, usePages } from "@/common/components/pager";
import { searchMatcher } from "@/common/lib/search";
import { cn } from "@/common/lib/utils";
import { setBatchAction } from "@/modules/top-k/actions";
import { BATCHES, batchName, type BatchNo } from "@/modules/top-k/batches";
import { downloadAllBatches, downloadBatchList } from "@/modules/top-k/export";

/** One DSA batch student (or a student who could be added), only what the page shows. */
export type TopKRow = {
  niatId: string;
  name: string;
  college: string;
  section: string;
  /** The student's hall ("" when none is on record), for the Hall filter. */
  hall: string;
  instructor: string;
  level: number;
  topic: string;
  /** The current subtopic, or null when the topic has none. */
  subtopic: string | null;
  attendance30d: number | null;
  lastInteractionDays: number | null;
  contestsAttended: number;
  /** The days (YYYY-MM-DD) an interaction was logged with them, for the "no interaction" filter. */
  interactionDays: string[];
  /** Set for students already in a batch. */
  batch?: BatchNo;
  markedBy?: string;
  markedAt?: string;
  source?: "nxtone" | "nxtrank" | "sheet";
};

const field = "h-10 rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
const ago = (d: number | null) => (d === null ? "never" : d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`);
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : "");
const ymdLabel = (ymd: string) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const todayIst = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** Add students who are in no batch yet to the batch on screen. */
function AddPanel({ candidates, mine, batch }: { candidates: TopKRow[]; mine: boolean; batch: BatchNo }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const name = batchName(batch);
  const add = (s: TopKRow) =>
    start(async () => {
      const r = await setBatchAction([s.niatId], batch);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`${s.name} added to the ${name} batch.`);
      router.refresh();
    });
  const match = searchMatcher(q);
  const found = q.trim() ? candidates.filter((s) => match(s.name, s.niatId, s.instructor, s.section, s.college)).slice(0, 8) : [];
  return (
    <section aria-label={`Add to the ${name} batch`} className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4">
      <div>
        <h2 className="text-[15px] font-semibold">Add to the {name} Batch</h2>
        <p className="text-xs text-muted-foreground">
          {mine ? `Your students who aren't in any batch yet (${candidates.length}).` : `Students who aren't in any batch yet (${candidates.length}).`} To move a student between batches, use the
          Batch column below.
        </p>
      </div>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name or NIAT ID" aria-label="Find a student to add" className={cn(field, "w-full sm:w-96")} />
      {q.trim() ? (
        found.length ? (
          <ul className="flex flex-col divide-y divide-muted rounded-lg border border-border">
            {found.map((s) => (
              <li key={s.niatId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[13px]">
                <span>
                  <b>{s.name}</b> <span className="text-muted-foreground tabular">{s.niatId}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · Level {s.level} · {s.section}
                    {!mine ? ` · ${s.instructor}` : ""}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => add(s)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                  Add to {name}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-muted-foreground">No match{mine ? " among your students" : ""} outside the batches.</p>
        )
      ) : null}
    </section>
  );
}

/** Moving to another batch, or taking a student out, asks first: a pop-up names the student and the change. */
function BatchControls({ s }: { s: TopKRow }) {
  const { ask, dialog, pending } = useConfirm();
  const from = batchName(s.batch ?? 1);
  const who = [
    { label: "Student", after: `${s.name} · ${s.niatId}` },
    { label: "POC", after: s.instructor || "—" },
  ];
  const move = (to: BatchNo) =>
    ask({
      title: `Move ${s.name} to the ${batchName(to)} batch?`,
      description: `They leave the ${from} batch.`,
      changes: [...who, { label: "Batch", before: from, after: batchName(to) }],
      confirmLabel: "Move",
      action: async () => {
        const r = await setBatchAction([s.niatId], to);
        return r.ok ? { ok: true as const, message: `${s.name} moved to the ${batchName(to)} batch.` } : { ok: false as const, error: r.error };
      },
    });
  const remove = () =>
    ask({
      title: `Remove ${s.name} from the ${from} batch?`,
      description: `They won't be in any batch${s.batch === 1 ? " (and leave the Titan batch's contest results)" : ""}. You can add them back any time.`,
      changes: [...who, ...(s.markedBy ? [{ label: "Added by", after: `${s.markedBy}${s.markedAt ? ` · ${day(s.markedAt)}` : ""}` }] : [])],
      confirmLabel: "Remove",
      danger: true,
      action: async () => {
        const r = await setBatchAction([s.niatId], null);
        return r.ok ? { ok: true as const, message: `${s.name} removed from the ${from} batch.` } : { ok: false as const, error: r.error };
      },
    });
  return (
    <div className="flex items-center justify-end gap-1.5">
      <select
        value={String(s.batch ?? 1)}
        disabled={pending}
        onChange={(e) => move(Number(e.target.value) as BatchNo)}
        aria-label={`Batch for ${s.name}`}
        title="Move to another batch"
        className="h-8 rounded-lg border border-input bg-card px-2 text-xs text-foreground disabled:opacity-50"
      >
        {BATCHES.map((b) => (
          <option key={b.n} value={String(b.n)}>
            {b.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={pending}
        onClick={remove}
        aria-label={`Remove ${s.name} from the ${from} batch`}
        title={`Remove from the ${from} batch`}
        className="inline-flex size-8 items-center justify-center rounded-lg border border-input text-muted-foreground hover:border-warning-border hover:text-warning disabled:opacity-50"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
      {dialog}
    </div>
  );
}

type SortKey = "name" | "poc" | "level" | "attendance" | "last" | "contests" | "added";
type Sort = { key: SortKey; dir: "asc" | "desc" };

/** Never-interacted counts as the longest gap; no attendance record sorts below 0%. */
const SORTS: Record<SortKey, (a: TopKRow, b: TopKRow) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  poc: (a, b) => a.instructor.localeCompare(b.instructor) || a.name.localeCompare(b.name),
  level: (a, b) => a.level - b.level || a.topic.localeCompare(b.topic),
  attendance: (a, b) => (a.attendance30d ?? -1) - (b.attendance30d ?? -1),
  last: (a, b) => (a.lastInteractionDays ?? 99999) - (b.lastInteractionDays ?? 99999),
  contests: (a, b) => a.contestsAttended - b.contestsAttended,
  added: (a, b) => (a.markedAt ?? "").localeCompare(b.markedAt ?? ""),
};

function sortRows(rows: TopKRow[], { key, dir }: Sort) {
  const by = SORTS[key];
  return [...rows].sort((a, b) => (dir === "asc" ? by(a, b) : by(b, a)) || a.name.localeCompare(b.name));
}

/** A column heading that sorts the table: click once for ascending, again for descending. */
function SortHead({ label, k, sort, onSort, first }: { label: string; k: SortKey; sort: Sort; onSort: (s: Sort) => void; first?: boolean }) {
  const on = sort.key === k;
  return (
    <th scope="col" aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={cn("border-b border-border px-3 py-2.5 font-semibold", first && "pl-5")}>
      <button
        type="button"
        onClick={() => onSort({ key: k, dir: on && sort.dir === "asc" ? "desc" : "asc" })}
        className={cn("inline-flex items-center gap-1 text-left hover:text-foreground", on && "text-foreground")}
        title={`Sort by ${label.toLowerCase()}`}
      >
        {label}
        <span aria-hidden="true" className={cn("text-[10px]", on ? "opacity-100" : "opacity-30")}>
          {on && sort.dir === "desc" ? "▼" : "▲"}
        </span>
      </button>
    </th>
  );
}

const addedText = (s: TopKRow) => (s.source === "sheet" ? `Batch division sheet · ${day(s.markedAt)}` : s.source === "nxtrank" ? "From NxtRank" : `${day(s.markedAt)} · ${s.markedBy}`);

function StudentTable({
  rows,
  batch,
  showPoc,
  canEdit,
  sort,
  onSort,
}: {
  rows: TopKRow[];
  batch: BatchNo;
  showPoc: boolean;
  canEdit: (s: TopKRow) => boolean;
  sort: Sort;
  onSort: (s: Sort) => void;
}) {
  const pg = usePages(rows, 15);
  const anyEdit = rows.some(canEdit);
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] border-collapse text-[13px]">
          <caption className="sr-only">{batchName(batch)} batch students</caption>
          <thead>
            <tr className="bg-surface-subtle text-left text-xs text-muted-foreground">
              {(
                [
                  ["Student", "name"],
                  ...(showPoc ? ([["POC (instructor)", "poc"]] as const) : []),
                  ["Level · topic", "level"],
                  ["DSA attendance · 30 days", "attendance"],
                  ["Last interaction", "last"],
                  ["Contests", "contests"],
                  ["Added", "added"],
                ] as const
              ).map(([label, k], i) => (
                <SortHead key={k} label={label} k={k} sort={sort} onSort={onSort} first={i === 0} />
              ))}
              {anyEdit ? (
                <th scope="col" className="border-b border-border py-2.5 pr-5 pl-3 text-right font-semibold">
                  Batch
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {pg.items.map((s) => (
              <tr key={s.niatId} className="hover:bg-surface-subtle">
                <td className="border-b border-muted py-2.5 pr-3 pl-5">
                  <Link href={`/students/${s.niatId}`} className="font-semibold hover:text-primary hover:underline">
                    {s.name}
                  </Link>
                  <div className="text-xs text-muted-foreground tabular">
                    {s.niatId} · {s.college} · {s.section}
                  </div>
                </td>
                {showPoc ? <td className="border-b border-muted px-3 py-2.5">{s.instructor}</td> : null}
                <td className="border-b border-muted px-3 py-2.5 text-sidebar-foreground">
                  Level {s.level} · {s.topic}
                  {s.subtopic ? <div className="text-xs text-muted-foreground">{s.subtopic}</div> : null}
                </td>
                <td className={cn("border-b border-muted px-3 py-2.5 tabular", s.attendance30d !== null && s.attendance30d < 75 && "font-semibold text-warning")}>
                  {s.attendance30d === null ? "—" : `${s.attendance30d}%`}
                </td>
                <td className={cn("border-b border-muted px-3 py-2.5", (s.lastInteractionDays === null || s.lastInteractionDays >= 14) && "text-warning")}>{ago(s.lastInteractionDays)}</td>
                <td className="border-b border-muted px-3 py-2.5 tabular">
                  <Link href={`/contests/students/${s.niatId}`} className="hover:text-primary hover:underline">
                    {s.contestsAttended} taken part
                  </Link>
                </td>
                <td className="border-b border-muted px-3 py-2.5 text-xs text-muted-foreground">{addedText(s)}</td>
                {anyEdit ? <td className="border-b border-muted py-2.5 pr-5 pl-3 text-right">{canEdit(s) ? <BatchControls s={s} /> : null}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager {...pg} label={`${batchName(batch)} batch pages`} className="px-5 py-3" />
    </>
  );
}

/** Instructor-wise: each instructor's students in the batch together. */
function ByInstructor({ rows, batch, onPick }: { rows: TopKRow[]; batch: BatchNo; onPick: (instructor: string) => void }) {
  const groups = [...rows.reduce((m, s) => m.set(s.instructor, [...(m.get(s.instructor) ?? []), s]), new Map<string, TopKRow[]>())].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  return (
    <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-3">
      {groups.map(([instructor, list]) => (
        <section key={instructor} aria-label={`${instructor}'s ${batchName(batch)} batch`} className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <div className="flex items-baseline justify-between gap-2">
            <button type="button" onClick={() => onPick(instructor)} className="truncate text-left font-semibold hover:text-primary hover:underline" title="Show only this instructor's students">
              {instructor}
            </button>
            <span className="shrink-0 rounded-md bg-muted px-1.5 text-xs font-semibold tabular">{list.length}</span>
          </div>
          <ul className="flex flex-wrap gap-1.5">
            {list.map((s) => (
              <li key={s.niatId}>
                <Link href={`/students/${s.niatId}`} className="inline-block rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-strong hover:underline" title={`${s.niatId} · Level ${s.level}`}>
                  {s.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function TopKBoard({
  rows: all,
  candidates,
  editsAll,
  canAdd,
  me,
  initialBatch = 1,
  topicOrder = [],
}: {
  rows: TopKRow[];
  candidates: TopKRow[];
  editsAll: boolean;
  canAdd: boolean;
  me: string;
  initialBatch?: BatchNo;
  /** "level|topic" keys in roadmap order: the topic filter lists L0's topics first, each level in roadmap order. */
  topicOrder?: string[];
}) {
  // Everyone sees every batch; what they may change is scoped (editsAll: senior instructors and admins).
  const [batch, setBatchTab] = useState<BatchNo>(initialBatch);
  const [q, setQ] = useState("");
  const [instructor, setInstructor] = useState("");
  const [view, setView] = useState<"students" | "instructors">("students");
  // Level filter: "" = every level; the choices are the levels the batch's students are on.
  const [level, setLevel] = useState("");
  // No interaction logged from … to … (both days included); empty = no date filter.
  const [quietFrom, setQuietFrom] = useState("");
  const [quietTo, setQuietTo] = useState("");
  const [topic, setTopic] = useState("");
  // Subtopic filter, within the chosen topic: "" = every subtopic.
  const [subtopic, setSubtopic] = useState("");
  // DSA attendance, last 30 days: "" any, "below" under 75%, "above" 75% and over, "none" no record.
  const [att, setAtt] = useState("");
  // Hall filter: "" = every hall; otherwise "college|hall" (halls are named per college).
  const [hall, setHall] = useState("");
  const [sort, setSort] = useState<Sort>({ key: "poc", dir: "asc" });
  const today = todayIst();

  const rows = all.filter((s) => s.batch === batch);
  const name = batchName(batch);
  const levels = [...new Set(rows.map((s) => s.level))].sort((a, b) => a - b);
  const instructors = [...new Set(rows.map((s) => s.instructor))].sort();
  const hallKey = (s: TopKRow) => `${s.college}|${s.hall}`;
  const halls = [...new Set(rows.map(hallKey))].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const hallLabel = (k: string) => {
    const [college, h] = [k.slice(0, k.indexOf("|")), k.slice(k.indexOf("|") + 1)];
    return h ? `${college} · ${h}` : `${college} · no hall`;
  };
  const quietOn = !!(quietFrom || quietTo);
  const quiet = (s: TopKRow) => !quietOn || !s.interactionDays.some((d) => (!quietFrom || d >= quietFrom) && (!quietTo || d <= quietTo));
  // Topic filter: one choice per level and topic ("level|topic"), by level, then roadmap order (topics not on the roadmap last, A–Z).
  const topicKey = (s: TopKRow) => `${s.level}|${s.topic}`;
  const keyLevel = (k: string) => Number(k.slice(0, k.indexOf("|")));
  const keyTopic = (k: string) => k.slice(k.indexOf("|") + 1);
  const roadmap = (k: string) => topicOrder.indexOf(k) + 1 || Infinity;
  // With a level picked, only that level's topics (and counts); with "All levels", every level's.
  const atLevel = rows.filter((s) => level === "" || s.level === Number(level));
  const topics = [...new Set(atLevel.filter((s) => s.topic).map(topicKey))].sort(
    (a, b) => keyLevel(a) - keyLevel(b) || roadmap(a) - roadmap(b) || keyTopic(a).localeCompare(keyTopic(b)),
  );
  // Subtopic filter: the chosen topic's subtopics ("" = all); none when no topic is picked or the topic has none.
  const inTopic = topic ? atLevel.filter((s) => topicKey(s) === topic) : [];
  const subtopics = [...new Set(inTopic.flatMap((s) => (s.subtopic ? [s.subtopic] : [])))].sort();
  const pickLevel = (v: string) => {
    setLevel(v);
    setTopic("");
    setSubtopic("");
  };
  const pickTopic = (v: string) => {
    setTopic(v);
    setSubtopic("");
  };
  const attOk = (s: TopKRow) =>
    att === "" || (att === "none" ? s.attendance30d === null : s.attendance30d !== null && (att === "below" ? s.attendance30d < 75 : s.attendance30d >= 75));
  const match = searchMatcher(q);
  const shown = rows.filter(
    (s) =>
      (!instructor || s.instructor === instructor) &&
      (!hall || hallKey(s) === hall) &&
      (level === "" || s.level === Number(level)) &&
      (!topic || topicKey(s) === topic) &&
      (!subtopic || s.subtopic === subtopic) &&
      attOk(s) &&
      quiet(s) &&
      match(s.name, s.niatId, s.instructor, s.section, s.college, s.topic, s.subtopic ?? ""),
  );
  const sorted = sortRows(shown, sort);
  const canEdit = (s: TopKRow) => canAdd && (editsAll || s.instructor === me);
  const quietLabel = quietFrom && quietTo ? `${ymdLabel(quietFrom)} – ${ymdLabel(quietTo)}` : quietFrom ? `since ${ymdLabel(quietFrom)}` : quietTo ? `up to ${ymdLabel(quietTo)}` : "";
  const [downloading, setDownloading] = useState(false);
  const download = async (every: boolean) => {
    setDownloading(true);
    try {
      if (every) await downloadAllBatches(all);
      else await downloadBatchList(sorted, batch, shown.length !== rows.length);
    } catch {
      toast.error("Couldn't make the Excel file. Try again.");
    } finally {
      setDownloading(false);
    }
  };

  const pickBatch = (n: BatchNo) => {
    setBatchTab(n);
    setLevel("");
    setInstructor("");
    setHall("");
    setTopic("");
    setSubtopic("");
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("batch", BATCHES.find((b) => b.n === n)!.key);
      window.history.replaceState(null, "", url);
    } catch {
      // The tab still switches; only the shareable address stays as it was.
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="DSA batches" className="grid gap-2 sm:grid-cols-3">
        {BATCHES.map((b) => {
          const n = all.filter((s) => s.batch === b.n).length;
          const on = b.n === batch;
          return (
            <button
              key={b.n}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => pickBatch(b.n)}
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                on ? "border-primary bg-accent text-accent-strong shadow-sm" : "border-border bg-card hover:border-primary/50 hover:bg-surface-subtle",
              )}
            >
              <span>
                <span className="block text-[15px] font-semibold">{b.name}</span>
                <span className={cn("block text-xs", on ? "text-accent-strong/80" : "text-muted-foreground")}>Batch {b.n}</span>
              </span>
              <span className="text-xl font-semibold tabular">{n}</span>
            </button>
          );
        })}
      </div>

      {canAdd ? <AddPanel candidates={candidates} mine={!editsAll} batch={batch} /> : null}

      <section aria-label={`${name} batch students`} className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold">{name} Batch Students</h2>
              <p className="text-xs text-muted-foreground">
                {shown.length === rows.length ? `${rows.length} students` : `${shown.length} of ${rows.length} students`} · {instructors.length} instructors
                {quietOn ? ` · no interaction ${quietLabel}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, NIAT ID, topic" aria-label={`Search the ${name} batch`} className={cn(field, "w-full sm:w-60")} />
              <select value={level} onChange={(e) => pickLevel(e.target.value)} aria-label="Level" className={cn(field, "w-full sm:w-40")}>
                <option value="">All levels</option>
                {levels.map((l) => (
                  <option key={l} value={String(l)}>
                    Level {l} ({rows.filter((s) => s.level === l).length})
                  </option>
                ))}
              </select>
              <select value={topic} onChange={(e) => pickTopic(e.target.value)} aria-label="Current topic" className={cn(field, "w-full sm:w-52")}>
                <option value="">All topics</option>
                {topics.map((t) => (
                  <option key={t} value={t}>
                    L{keyLevel(t)} - {keyTopic(t)} ({rows.filter((s) => topicKey(s) === t).length})
                  </option>
                ))}
              </select>
              <select
                value={subtopic}
                onChange={(e) => setSubtopic(e.target.value)}
                disabled={!!topic && !subtopics.length}
                aria-label="Current subtopic"
                className={cn(field, "w-full disabled:opacity-60 sm:w-52")}
              >
                {topic && !subtopics.length ? (
                  <option value="">No subtopics</option>
                ) : (
                  <>
                    <option value="">All subtopics</option>
                    {subtopics.map((t) => (
                      <option key={t} value={t}>
                        {t} ({inTopic.filter((s) => s.subtopic === t).length})
                      </option>
                    ))}
                  </>
                )}
              </select>
              <select value={att} onChange={(e) => setAtt(e.target.value)} aria-label="DSA attendance, last 30 days" className={cn(field, "w-full sm:w-48")}>
                <option value="">Any attendance</option>
                <option value="below">Below 75%</option>
                <option value="above">75% and above</option>
                <option value="none">No attendance record</option>
              </select>
              <select value={hall} onChange={(e) => setHall(e.target.value)} aria-label="Hall" className={cn(field, "w-full sm:w-44")}>
                <option value="">All halls</option>
                {halls.map((h) => (
                  <option key={h} value={h}>
                    {hallLabel(h)} ({rows.filter((s) => hallKey(s) === h).length})
                  </option>
                ))}
              </select>
              <select value={instructor} onChange={(e) => setInstructor(e.target.value)} aria-label="Instructor (POC)" className={cn(field, "w-full sm:w-56")}>
                <option value="">All instructors</option>
                {instructors.map((n) => (
                  <option key={n} value={n}>
                    {n} ({rows.filter((s) => s.instructor === n).length})
                  </option>
                ))}
              </select>
              <div role="group" aria-label="View" className="flex gap-1 rounded-lg bg-muted p-1">
                {(
                  [
                    ["students", "By student"],
                    ["instructors", "By instructor"],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={cn("h-8 rounded-md px-3 text-xs font-semibold", view === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div role="group" aria-label="No interaction between dates" className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="font-medium text-muted-foreground">No interaction from</span>
            <input
              type="date"
              aria-label="No interaction from"
              value={quietFrom}
              max={quietTo || today}
              onChange={(e) => setQuietFrom(e.target.value)}
              className={cn(field, "h-9 w-40")}
            />
            <span className="font-medium text-muted-foreground">to</span>
            <input type="date" aria-label="No interaction to" value={quietTo} min={quietFrom || undefined} max={today} onChange={(e) => setQuietTo(e.target.value)} className={cn(field, "h-9 w-40")} />
            {quietOn ? (
              <button
                type="button"
                onClick={() => {
                  setQuietFrom("");
                  setQuietTo("");
                }}
                className="rounded-md px-2 py-1 font-medium text-primary hover:bg-muted"
              >
                Clear
              </button>
            ) : (
              <span className="text-xs text-muted-foreground">Pick dates to list the students with no interaction logged in that period.</span>
            )}
            <div className="ml-auto flex flex-wrap gap-2">
              <button
                type="button"
                disabled={downloading || !shown.length}
                onClick={() => download(false)}
                title="The list below, with its filters and sort order"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                <Download aria-hidden="true" className="size-3.5" />
                Download Excel{shown.length !== rows.length ? ` (${shown.length})` : ""}
              </button>
              <button
                type="button"
                disabled={downloading || !all.length}
                onClick={() => download(true)}
                title="Titan, Platinum and Diamond, a sheet each"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
              >
                <Download aria-hidden="true" className="size-3.5" />
                All Batches
              </button>
            </div>
          </div>
        </div>
        {!rows.length ? (
          <div className="p-5">
            <EmptyState title={`No ${name} batch students yet`} description="Add students using the search above." />
          </div>
        ) : !shown.length ? (
          <p className="px-5 py-6 text-center text-[13px] text-muted-foreground">{quietOn ? `Every matching ${name} batch student had an interaction ${quietLabel}.` : `No ${name} batch student matches.`}</p>
        ) : view === "instructors" ? (
          <ByInstructor
            rows={shown}
            batch={batch}
            onPick={(n) => {
              setInstructor(n);
              setView("students");
            }}
          />
        ) : (
          <StudentTable
            key={`${batch}|${instructor}|${level}|${topic}|${subtopic}|${att}|${q}|${quietFrom}|${quietTo}|${sort.key}|${sort.dir}`}
            rows={sorted}
            batch={batch}
            showPoc
            canEdit={canEdit}
            sort={sort}
            onSort={setSort}
          />
        )}
      </section>
    </div>
  );
}
