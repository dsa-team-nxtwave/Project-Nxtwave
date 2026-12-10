/*

Author : Rajveer Sharma
Date : 16 Nov 2026
@ Nxtwave

*/

"use client";

import { ChevronDown, ChevronRight, CircleCheck, CircleDot, ClipboardPaste, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { logInteractions } from "@nxtone/interactions-ui/actions";
import { RoomPanel } from "@nxtone/interactions-ui/room/components/room-panel";
import { SessionBar } from "@nxtone/interactions-ui/components/session-bar";
import type { OngoingSession } from "@nxtone/interactions-ui/sessions/types";
import { Button } from "@/common/ui/button";
import { Dropdown } from "@/common/components/dropdown";
import { QuestionTitle } from "@nxtone/interactions-ui/curriculum/components/question-title";
import { liveTopics, reachedSteps, subtopicNames, topicNames, type Structure } from "@nxtone/interactions-ui/curriculum/lib/structure";
import { clearInteractionDraft, interactionDraftKey, loadInteractionDraft, saveInteractionDraft } from "@nxtone/interactions-ui/lib/draft";
import { blockKeyboardSubmit } from "@nxtone/interactions-ui/lib/forms";
import type { Block } from "@nxtone/interactions-ui/curriculum/blocks";
import { questionsFor, type BankQuestion, type CoveredItem } from "@nxtone/interactions-ui/lib/question-bank";
import { parseSheetRow } from "@nxtone/interactions-ui/lib/sheet-row-parser";
import { interactionInput, STATUSES, STATUS_LABEL, type InteractionStatus } from "@nxtone/interactions-ui/lib/types";
import { cn } from "@/common/lib/utils";
import { addDays } from "@/common/lib/dates";
import { PAST_DAYS } from "@nxtone/interactions-ui/sessions/types";
import { COMPLETED_RATING, clearedDate, clearedOn, nextItem, progressOf, type ClearedMap, type ItemProgress, type ProgressMap } from "@nxtone/interactions-ui/lib/cleared";

export type FormStudent = {
  niatId: string;
  name: string;
  group: string;
  level: number;
  topic: string;
  subtopic: string | null;
  attendance30d: number | null;
  lastInteractionDays: number | null;
  lastInteractionLabel: string | null;
  contestAbsentStreak: number;
  latestTest: number | null;
  /** What they have already cleared (lib/cleared.ts): marked on the chips. */
  cleared?: ClearedMap;
  /** The latest interaction on each item, cleared or not: worked-on items are marked too. */
  progress?: ProgressMap;
  /** Where the form opens: the furthest item reached, or the one after it when that was cleared (startItem). */
  start?: { level: number; topic: string; subtopic: string | null } | null;
};

/**
 * What is recorded for each subtopic covered (or the topic, when it has no subtopics): its questions, outcome and
 * rating. Several subtopics taken in one sitting share the transcript, the remarks, performed well, improvement
 * areas and action items; each subtopic is still saved as its own interaction, so one sitting of 4 subtopics counts
 * as 4 interactions (user, 10 Dec 2026).
 */
type ItemFields = {
  status: InteractionStatus;
  rating: number;
  offRoadmap: string[];
  tweakedQuestions: string;
};

const blankItem = (): ItemFields => ({
  status: "In Progress",
  rating: 3,
  offRoadmap: [],
  tweakedQuestions: "",
});

/** The feedback written once for the whole sitting (every subtopic's interaction gets the same). */
const FEEDBACK = ["remarks", "performedWell", "improvementAreas", "actionItems"] as const;
type Feedback = Record<(typeof FEEDBACK)[number], string>;

/** Fields checked per subtopic: their errors are keyed "<subtopic>:<field>". */
const ITEM_ERRORS = new Set(["subtopics", "stepsReached", "status", "rating", "questions", "tweakedQuestions"]);

type Fields = {
  date: string;
  takenBy: string;
  level: number;
  topics: string[];
  subtopics: string[];
  picked: string[];
  /** Per subtopic (or topic without subtopics), by its name. */
  items: Record<string, ItemFields>;
  meetRecording: string;
  transcriptUrl: string;
  transcriptText: string;
  /** Code room used during this interaction (attached when saved), "" for none. */
  roomId: string;
} & Feedback;

const levelName = (n: number) => `Level ${n}`;

/** A draft as stored in this browser by any version of the form. */
type StoredDraft = Partial<Omit<Fields, "items">> & Partial<ItemFields> & { items?: Record<string, Partial<ItemFields> & Partial<Feedback>> };

/**
 * Drafts from older versions of the form: one set of outcome/rating goes to the first item picked, and feedback
 * written per subtopic (9–10 Dec 2026) becomes the shared feedback (the first one filled in).
 */
function fromDraft(d: StoredDraft): Partial<Fields> {
  const { status, rating, offRoadmap, tweakedQuestions, items: storedItems, ...rest } = d;
  const stored = Object.values(storedItems ?? {});
  const feedback = Object.fromEntries(FEEDBACK.map((k) => [k, rest[k] || stored.map((it) => it[k]).find((v) => v?.trim()) || ""])) as Feedback;
  if (storedItems) {
    const items = Object.fromEntries(
      Object.entries(storedItems).map(([name, it]) => [name, { ...blankItem(), status: it.status ?? "In Progress", rating: it.rating ?? 3, offRoadmap: it.offRoadmap ?? [], tweakedQuestions: it.tweakedQuestions ?? "" }]),
    );
    return { ...rest, ...feedback, items };
  }
  const legacy = Object.fromEntries(Object.entries({ status, rating, offRoadmap, tweakedQuestions }).filter(([, v]) => v !== undefined));
  const first = rest.subtopics?.[0] ?? rest.topics?.[0];
  return { ...rest, ...feedback, items: first && Object.keys(legacy).length ? { [first]: { ...blankItem(), ...legacy } } : {} };
}

function blankFields(student: FormStudent | undefined, today: string, takenBy: string): Fields {
  return {
    date: today,
    takenBy,
    level: student?.level ?? 0,
    topics: student ? [student.topic] : [],
    subtopics: student?.subtopic ? [student.subtopic] : [],
    picked: [],
    items: {},
    remarks: "",
    performedWell: "",
    improvementAreas: "",
    actionItems: "",
    meetRecording: "",
    transcriptUrl: "",
    transcriptText: "",
    roomId: "",
  };
}

const input =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-invalid:border-warning-strong";
const area =
  "w-full rounded-lg border border-input bg-card px-3 py-2.5 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-invalid:border-warning-strong";
const label = "flex flex-col gap-1.5 text-[13px] font-medium";
const dropdown = "h-11 w-full font-normal aria-invalid:border-warning-strong";

/** Marks a field the instructor must fill. */
function Req() {
  return (
    <span aria-hidden="true" className="ml-0.5 text-[#E5484D]">
      *
    </span>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <span id={id} className="text-xs font-semibold text-warning">
      {message}
    </span>
  ) : null;
}

function Chip({
  on,
  onClick,
  children,
  tone = "dark",
  cleared = null,
  worked = null,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  tone?: "dark" | "accent";
  /** The date the student cleared it (YYYY-MM-DD): a check mark, explained in the tooltip. */
  cleared?: string | null;
  /** Not cleared, but already worked on: a dot, with the last interaction's status, step and date in the tooltip. */
  worked?: ItemProgress | null;
}) {
  const workedText = worked
    ? `Last interaction: ${STATUS_LABEL[worked.status]}${worked.step ? ` · step ${worked.step}` : ""} · ${clearedDate(worked.date)}`
    : undefined;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      title={cleared ? `Completed on ${clearedDate(cleared)} (cleared, or rated ${COMPLETED_RATING}/5 or more)` : workedText}
      className={cn(
        "min-h-10 rounded-full border px-3.5 text-[13px] font-semibold",
        on
          ? tone === "dark"
            ? "border-foreground bg-foreground text-background"
            : "border-accent-border bg-accent text-accent-foreground"
          : "border-input bg-card text-sidebar-foreground hover:bg-muted",
      )}
    >
      <span className="inline-flex items-center gap-1.5">
        {cleared ? <CircleCheck aria-hidden="true" className="size-3.5 shrink-0 opacity-80" /> : null}
        {children}
        {!cleared && worked ? <CircleDot aria-hidden="true" className="size-3.5 shrink-0 opacity-70" /> : null}
        {cleared ? <span className="sr-only"> (completed)</span> : workedText ? <span className="sr-only"> ({workedText})</span> : null}
      </span>
    </button>
  );
}

const stepKey = (item: string, code: string) => `${item}|${code}`;

/**
 * A block's rules from the interaction sheet (Question Bank), above its questions in an open step:
 * how many to ask, hints, revisit, time, and what we expect. Click the heading to hide or show them.
 */
function StepRules({ block: b }: { block: Block }) {
  const [shown, setShown] = useState(true);
  const facts = (
    [
      ["How many to ask", b.ask],
      ["Hints", b.hints],
      ["If the student can't answer", b.revisit],
      ["Time", b.minutes],
    ] as const
  ).filter(([, v]) => v.trim());
  if (!facts.length && !b.expectation.trim() && !b.poolNote.trim()) return null;
  return (
    <div className="mx-3.5 my-2 rounded-lg border border-border bg-surface-subtle">
      <button
        type="button"
        aria-expanded={shown}
        onClick={() => setShown(!shown)}
        className="flex min-h-9 w-full items-center gap-2 px-3 text-left text-xs font-semibold text-muted-foreground hover:text-foreground"
      >
        <ChevronDown aria-hidden="true" className={cn("size-3.5 shrink-0 transition-transform", !shown && "-rotate-90")} />
        Rules{b.ratingStep ? ` · ${b.ratingStep}` : ""}
      </button>
      {shown ? (
        <div className="flex flex-col gap-2 px-3 pb-3">
          {b.poolNote ? <p className="text-[13px] whitespace-pre-line text-sidebar-foreground">{b.poolNote}</p> : null}
          {facts.length ? (
            <dl className="grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-2">
              {facts.map(([name, value]) => (
                <div key={name} className="bg-card px-3 py-2">
                  <dt className="text-[11px] font-semibold text-muted-foreground">{name}</dt>
                  <dd className="mt-0.5 text-[13px] font-semibold whitespace-pre-line">{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {b.expectation ? (
            <div className="rounded-md border-l-4 border-l-primary bg-primary/5 px-3 py-2">
              <div className="text-[11px] font-semibold text-muted-foreground">What we expect & when to stop</div>
              <p className="mt-0.5 text-[13px] leading-relaxed whitespace-pre-line">{b.expectation}</p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Splits a step's questions into runs by block (sheet order), so each run shows under its rules. */
function byBlock<Q extends { blockId?: string }>(questions: Q[]): { blockId: string | undefined; questions: Q[] }[] {
  const runs: { blockId: string | undefined; questions: Q[] }[] = [];
  for (const q of questions) {
    const run = runs.find((r) => r.blockId === q.blockId);
    if (run) run.questions.push(q);
    else runs.push({ blockId: q.blockId, questions: [q] });
  }
  return runs;
}
/** A question name or link outside the roadmap (the service takes up to 300 characters). */
const OFF_ROADMAP_MAX = 300;

/** Adds (on) or removes the keys from a set, returning a new set. */
function toggleKeys(prev: Set<string>, keys: string[], on: boolean): Set<string> {
  const next = new Set(prev);
  for (const k of keys) {
    if (on) next.add(k);
    else next.delete(k);
  }
  return next;
}

/**
 * One subtopic's (or topic's) roadmap questions, grouped into collapsible rows by step
 * ("2.1 · Easy standard question", ticked/total). Steps with no questions are left out.
 */
function StepGroups({
  title,
  heading = title,
  questions,
  steps,
  blocks,
  picked,
  open,
  onToggleOpen,
  onTogglePick,
}: {
  /** Interaction-sheet blocks by id: their rules show above their questions. */
  blocks: Map<string, Block>;
  /** The subtopic or topic name; keys the open step rows. */
  title: string;
  /** Shown above the rows; defaults to the title. */
  heading?: string;
  questions: (BankQuestion & { where: string })[];
  steps: { code: string; label: string }[];
  picked: string[];
  open: Set<string>;
  onToggleOpen: (keys: string[], on: boolean) => void;
  onTogglePick: (title: string) => void;
}) {
  // The whole block can be folded to its heading, so several subtopics don't crowd the form.
  const [folded, setFolded] = useState(false);
  // Curriculum step order first; a question at a step the curriculum doesn't list still shows, by its code.
  const known = new Set(steps.map((s) => s.code));
  const extra = [...new Set(questions.map((q) => q.step).filter((c) => !known.has(c)))].sort().map((code) => ({ code, label: "" }));
  // Level 0 has no steps: its questions sit in one "Questions" row (as on the Curriculum page).
  const groups = steps.length
    ? [...steps, ...extra].map((s) => ({ ...s, questions: questions.filter((q) => q.step === s.code) })).filter((g) => g.questions.length)
    : questions.length
      ? [{ code: "", label: "Questions", questions }]
      : [];
  if (!groups.length) {
    return (
      <section aria-label={`${heading} questions`} className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">{heading} — Questions</h3>
        <p className="text-[13px] text-muted-foreground">No roadmap questions here yet. Add what you asked below.</p>
      </section>
    );
  }

  const keys = groups.map((g) => stepKey(title, g.code));
  const allOpen = keys.every((k) => open.has(k));
  const tickedHere = questions.filter((q) => picked.includes(q.title)).length;

  return (
    <section aria-label={`${heading} questions`} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">
          <button
            type="button"
            aria-expanded={!folded}
            onClick={() => setFolded(!folded)}
            className="-ml-1.5 flex min-h-8 items-center gap-1.5 rounded-md px-1.5 text-left hover:bg-muted"
          >
            <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 transition-transform", folded && "-rotate-90")} />
            {heading} — Questions
            {/* When folded, still show how many were ticked here. */}
            {folded ? (
              <span className={cn("ml-1 text-xs font-normal tabular", tickedHere ? "text-primary" : "text-muted-foreground")}>
                {tickedHere}/{questions.length} selected
              </span>
            ) : null}
          </button>
        </h3>
        {!folded ? (
          <button type="button" onClick={() => onToggleOpen(keys, !allOpen)} className="min-h-8 rounded-full border border-input px-3 text-xs font-semibold hover:bg-muted">
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
        ) : null}
      </div>
      <ul hidden={folded} className="flex flex-col gap-2">
        {groups.map((g) => {
          const key = stepKey(title, g.code);
          const isOpen = open.has(key);
          const ticked = g.questions.filter((q) => picked.includes(q.title)).length;
          return (
            <li key={g.code} className="overflow-hidden rounded-xl border border-border">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => onToggleOpen([key], !isOpen)}
                className={cn("flex min-h-12 w-full items-center gap-2.5 px-3.5 text-left text-sm font-semibold hover:bg-muted", isOpen && "border-b border-border")}
              >
                <ChevronRight aria-hidden="true" className={cn("size-4 shrink-0 transition-transform", isOpen && "rotate-90")} />
                <span className="flex-1">
                  {/* "2.1 · Easy standard question"; Level 0's single row is just "Questions". */}
                  {[g.code, g.label].filter(Boolean).join(" · ")}
                </span>
                <span className={cn("text-xs tabular", ticked ? "text-primary" : "text-muted-foreground")}>
                  {ticked}/{g.questions.length}
                </span>
              </button>
              {isOpen ? (
                <div className="flex flex-col py-1.5">
                {byBlock(g.questions).map((run) => (
                <div key={run.blockId ?? "loose"}>
                {run.blockId && blocks.get(run.blockId) ? <StepRules block={blocks.get(run.blockId)!} /> : null}
                <ul className="flex flex-col">
                  {run.questions.map((q) => {
                    const on = picked.includes(q.title);
                    return (
                      <li key={q.title}>
                        <label className={cn("flex min-h-11 cursor-pointer items-center gap-3 px-3.5 text-sm hover:bg-muted", on && "bg-accent")}>
                          {/* Round tick-box, as in the design: an outlined circle, filled with a ring when ticked. */}
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => onTogglePick(q.title)}
                            className="size-5 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-muted-foreground checked:border-primary checked:bg-primary checked:shadow-[inset_0_0_0_3px_var(--card)] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                          />
                          <span className="flex-1">
                            <QuestionTitle title={q.title} url={q.url} className="font-normal" />
                          </span>
                          {q.source ? <span className="text-xs text-muted-foreground">{q.source}</span> : null}
                        </label>
                        {/* The whole question (its code, the Ops question and the answer), shown open; it can be folded away. */}
                        {q.body ? (
                          <details open className="pr-3.5 pb-2 pl-11 text-xs">
                            <summary className="cursor-pointer font-semibold text-primary">Full question</summary>
                            <pre className="mt-1.5 overflow-x-auto rounded-md border border-border bg-card px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap">{q.body}</pre>
                          </details>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                </div>
                ))}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function InteractionForm({
  students,
  instructors,
  userId,
  userName,
  initialStudent,
  today,
  questionBank,
  blocks = [],
  structure,
  fixedTakenBy,
  defaultTakenBy,
  request,
  timing,
}: {
  /**
   * Interaction timing (the Log Interaction page, once core.interaction_sessions exists): the form stays
   * locked until Start Interaction, and saving completes the session. `mine`: this person's ongoing
   * interaction, with any student. Left out: no lock and no Start button, exactly as before.
   */
  timing?: { mine: OngoingSession | null };
  /** Logging for an interaction request: saving also marks that request Taken (it is then completed). */
  request?: { id: string; topic: string | null; subtopics: string[]; label: string };
  /** Interaction-sheet blocks (Question Bank): each step shows its rules above its questions. */
  blocks?: Block[];
  /**
   * Logging for another instructor's student (the Log interaction page): "Taken by" is always the
   * person logging, the student is the one they looked up, and the context from other modules
   * (attendance, tests, contests, the student page) is not shown.
   */
  fixedTakenBy?: string;
  /** Who "Taken by" starts as (still changeable): the person logging, or the student's instructor. */
  defaultTakenBy?: string;
  /** Live question bank from the Curriculum module, keyed by bankKey(). */
  questionBank: Record<string, BankQuestion[]>;
  /** The roadmap's levels, topics, subtopics and steps (Curriculum module). */
  structure: Structure;
  students: FormStudent[];
  instructors: string[];
  userId: string;
  userName: string;
  initialStudent?: string;
  today: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [niatId, setNiatId] = useState(students.some((s) => s.niatId === initialStudent) ? initialStudent! : "");
  const student = students.find((s) => s.niatId === niatId);
  // "Taken by" is not filled in from the signed-in user (rule carried over from the Interactions app),
  // except on the Log interaction page, where it is always the person logging.
  const takenByStart = fixedTakenBy ?? (defaultTakenBy && instructors.includes(defaultTakenBy) ? defaultTakenBy : "");
  // Empty fields for this student. From an interaction request they start on the first topic the
  // student asked about (and its subtopics); otherwise exactly blankFields().
  const requestTopic = request?.topic ?? null;
  const requestSubs = request?.subtopics.join("\n") ?? "";
  // Without a request they start where the student is: the furthest item reached (or the one after it
  // when that was cleared), not back on the first topic they haven't cleared.
  const freshFields = useCallback(() => {
    const blank = blankFields(student, today, takenByStart);
    if (requestTopic) return { ...blank, topics: [requestTopic], subtopics: requestSubs ? requestSubs.split("\n") : [] };
    const next = student ? (student.start !== undefined ? student.start : nextItem(structure, student.level, student.cleared ?? {})) : null;
    return next ? { ...blank, level: next.level, topics: [next.topic], subtopics: next.subtopic ? [next.subtopic] : [] } : blank;
  }, [student, today, takenByStart, requestTopic, requestSubs, structure]);
  const [f, setF] = useState<Fields>(freshFields);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  // The "question that isn't listed" being typed, per subtopic.
  const [draftOff, setDraftOff] = useState<Record<string, string>>({});
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteWarnings, setPasteWarnings] = useState<string[]>([]);
  // Which step rows are expanded in "Questions asked", keyed by stepKey(subtopic or topic, step code).
  const [openSteps, setOpenSteps] = useState<Set<string>>(() => new Set());
  const loadedKey = useRef<string | null>(null);
  // Interaction timing: the ongoing session (any student) and "Log a past interaction" (no timing).
  const [mine, setMine] = useState<OngoingSession | null>(timing?.mine ?? null);
  const [past, setPast] = useState(false);
  // A past interaction (taken on paper / in a sheet while the app was down): the day it happened, up to PAST_DAYS back.
  const [pastDate, setPastDate] = useState(today);
  const active = mine && mine.niatId === niatId ? mine : null;
  const locked = !!timing && !active && !past;

  const draftKey = niatId ? interactionDraftKey(userId, { studentId: niatId }) : null;
  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => setF((prev) => ({ ...prev, [key]: value }));

  // Restore a saved draft when a student is picked.
  useEffect(() => {
    if (!draftKey || loadedKey.current === draftKey) return;
    loadedKey.current = draftKey;
    const draft = loadInteractionDraft<StoredDraft>(draftKey);
    setF(draft ? { ...freshFields(), ...fromDraft(draft.fields), date: today, ...(fixedTakenBy ? { takenBy: fixedTakenBy } : {}) } : freshFields());
    setDraftNotice(draft ? new Date(draft.savedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : null);
    setErrors({});
  }, [draftKey, today, fixedTakenBy, freshFields]);

  // Keep the draft up to date (after the first load for this student).
  useEffect(() => {
    if (!draftKey || loadedKey.current !== draftKey) return;
    const untouched = JSON.stringify(f) === JSON.stringify(freshFields());
    const t = setTimeout(() => (untouched ? clearInteractionDraft(draftKey) : saveInteractionDraft(draftKey, f)), 400);
    return () => clearTimeout(t);
  }, [draftKey, f, freshFields]);

  const level = levelName(f.level);
  const levelOptions = structure.levels.filter((l) => l.level === f.level || liveTopics(structure, l.level).length);
  const topicOptions = topicNames(structure, f.level);
  // One topic per interaction. A topic with subtopics is covered through the subtopics picked for it;
  // a topic without subtopics is covered as itself. Steps and questions are per covered item.
  const subsOf = (topic: string) => subtopicNames(structure, f.level, topic);
  const topicsWithSubs = f.topics.filter((t) => subsOf(t).length > 0);
  const covered: CoveredItem[] = f.topics.flatMap<CoveredItem>((t) => {
    const subs = subsOf(t);
    return subs.length ? subs.filter((s) => f.subtopics.includes(s)).map((s) => ({ topic: t, subtopic: s })) : [{ topic: t, subtopic: null }];
  });
  const itemName = (c: CoveredItem) => c.subtopic ?? c.topic;
  const whereOf = (c: CoveredItem) => (c.subtopic ? `${c.topic} › ${c.subtopic}` : c.topic);
  // A subtopic's details; details filled for its topic (a pasted sheet row) are where it starts.
  const itemOf = (c: CoveredItem, items = f.items): ItemFields => items[itemName(c)] ?? items[c.topic] ?? blankItem();
  const setItem = <K extends keyof ItemFields>(c: CoveredItem, key: K, value: ItemFields[K]) =>
    setF((prev) => ({ ...prev, items: { ...prev.items, [itemName(c)]: { ...itemOf(c, prev.items), [key]: value } } }));
  const errorOf = (c: CoveredItem, field: string) => errors[`${itemName(c)}:${field}`];
  const missingSubs = topicsWithSubs.filter((t) => !subsOf(t).some((s) => f.subtopics.includes(s)));
  const stepOptions = reachedSteps(structure, f.level);
  // Already cleared: marked on its chip, and a notice when it is picked (logging it again is a revisit).
  const clearedMap = student?.cleared ?? {};
  const clearedAt = (topic: string, subtopic: string | null) => clearedOn(clearedMap, structure, f.level, topic, subtopic);
  const pickedCleared = [
    ...covered.flatMap((c) => {
      const at = clearedAt(c.topic, c.subtopic);
      return at ? [{ name: itemName(c), at, last: false }] : [];
    }),
    // A topic with subtopics, none ticked yet, but every one of them completed: say so as soon as the topic is picked.
    ...f.topics
      .filter((t) => subsOf(t).length > 0 && !subsOf(t).some((s) => f.subtopics.includes(s)))
      .flatMap((t) => {
        const at = clearedAt(t, null);
        return at ? [{ name: `all of ${t}`, at, last: true }] : [];
      }),
  ];
  const workedAt = (topic: string, subtopic: string | null) => (student?.progress ? progressOf(student.progress, f.level, topic, subtopic) : null);
  const nextDue = student ? (student.start !== undefined ? student.start : nextItem(structure, student.level, clearedMap)) : null;
  const bank = questionsFor(level, covered, questionBank);
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  // Step reached isn't asked any more (2026-11-19): it is the highest step among the questions ticked for each
  // subtopic (or topic without subtopics). Items with nothing ticked get no step. Level 0 has no steps.
  const stepRankOf = (code: string) => stepOptions.findIndex((s) => s.code === code);
  const stepsReached: Record<string, string> = {};
  if (stepOptions.length) {
    for (const c of covered) {
      const codes = bank.filter((q) => q.where === whereOf(c) && f.picked.includes(q.title) && stepRankOf(q.step) >= 0).map((q) => q.step);
      if (codes.length) stepsReached[itemName(c)] = codes.reduce((a, b) => (stepRankOf(b) > stepRankOf(a) ? b : a));
    }
  }
  const words = f.transcriptText.trim() ? f.transcriptText.trim().split(/\s+/).length : 0;

  function changeLevel(n: number) {
    const first = topicNames(structure, n)[0];
    setF((prev) => ({ ...prev, level: n, topics: first ? [first] : [], subtopics: [], picked: [] }));
  }
  // One topic per interaction (user, 2026-11-19): picking a topic replaces the current one and drops the old
  // topic's subtopics. Picking the selected topic again keeps it, since a topic is required.
  function selectTopic(topic: string) {
    setF((prev) => {
      if (prev.topics.length === 1 && prev.topics[0] === topic) return prev;
      const subs = subtopicNames(structure, prev.level, topic);
      return { ...prev, topics: [topic], subtopics: prev.subtopics.filter((s) => subs.includes(s)) };
    });
  }
  function toggleSubtopic(sub: string) {
    setF((prev) => ({ ...prev, subtopics: prev.subtopics.includes(sub) ? prev.subtopics.filter((s) => s !== sub) : [...prev.subtopics, sub] }));
  }
  function addOffRoadmap(c: CoveredItem) {
    const title = (draftOff[itemName(c)] ?? "").trim();
    const list = itemOf(c).offRoadmap;
    if (!title || list.includes(title)) return;
    setItem(c, "offRoadmap", [...list, title]);
    setDraftOff((prev) => ({ ...prev, [itemName(c)]: "" }));
  }

  function applyPaste() {
    const result = parseSheetRow(pasteText, topicOptions, today);
    const v = result.values;
    setF((prev) => {
      // The row's outcome, rating and questions go to every subtopic picked (or to the row's topic, when it names a
      // new one); its feedback is the sitting's.
      const targets: CoveredItem[] = v.topics?.length ? [{ topic: v.topics[0], subtopic: null }] : covered.length ? covered : prev.topics.map((t) => ({ topic: t, subtopic: null }));
      const items = { ...prev.items };
      for (const c of targets) {
        const it = itemOf(c, prev.items);
        items[itemName(c)] = {
          ...it,
          status: v.status ?? it.status,
          rating: v.rating ?? it.rating,
          tweakedQuestions: [it.tweakedQuestions, v.questionsAsked, v.tweakedQuestions].filter(Boolean).join("\n"),
        };
      }
      return {
        ...prev,
        date: today,
        takenBy: !fixedTakenBy && v.takenByName && instructors.includes(v.takenByName) ? v.takenByName : prev.takenBy,
        // One topic per interaction: a sheet row naming several keeps the first (warned below).
        topics: v.topics?.length ? [v.topics[0]] : prev.topics,
        subtopics: v.topics?.length ? [] : prev.subtopics,
        items,
        remarks: v.remarks ?? prev.remarks,
        performedWell: v.performedWell ?? prev.performedWell,
        improvementAreas: v.improvementAreas ?? prev.improvementAreas,
        actionItems: v.actionItems ?? prev.actionItems,
        meetRecording: v.meetRecording ?? prev.meetRecording,
      };
    });
    const warnings = [...result.warnings];
    if (v.topics && v.topics.length > 1) warnings.push(`The sheet lists ${v.topics.join(", ")}. An interaction covers one topic, so only ${v.topics[0]} was picked; log the others separately.`);
    if (!fixedTakenBy && v.takenByName && !instructors.includes(v.takenByName)) warnings.push(`"${v.takenByName}" isn't in the instructor list. Pick "Taken by" by hand.`);
    setPasteWarnings(warnings);
    if (result.filled) {
      toast.success(`Filled ${result.filled} field${result.filled === 1 ? "" : "s"} from the sheet. Check them before saving.`);
      if (!warnings.length) setPasteOpen(false);
    }
  }

  function submit() {
    if (!student) {
      setErrors({ niatId: "Pick a student" });
      return;
    }
    if (locked) {
      toast.error("Press Start Interaction first.");
      return;
    }
    // Shared by every subtopic covered: the student, day, who took it, the feedback and the transcript.
    const common = {
      niatId,
      date: past ? pastDate : today,
      takenBy: f.takenBy,
      level: f.level,
      topics: f.topics,
      remarks: f.remarks,
      performedWell: f.performedWell,
      improvementAreas: f.improvementAreas,
      actionItems: f.actionItems,
      // One transcript link (the old recording and transcript links were the same thing); older drafts may hold it as transcriptUrl.
      meetRecording: f.meetRecording.trim() || f.transcriptUrl.trim(),
      transcriptUrl: "",
      transcriptText: f.transcriptText,
    };
    // One interaction per subtopic covered (or the topic, when it has none). Nothing covered yet (a subtopic
    // still to pick): one, so the shared fields are checked too.
    const items: CoveredItem[] = covered.length ? covered : [{ topic: f.topics[0] ?? "", subtopic: null }];
    const payloads = items.map((c) => {
      const it = itemOf(c);
      const name = itemName(c);
      return {
        ...common,
        subtopics: c.subtopic ? [c.subtopic] : [],
        stepsReached: stepsReached[name] ? { [name]: stepsReached[name] } : {},
        status: it.status,
        rating: it.rating,
        questions: [
          ...bank.filter((q) => q.where === whereOf(c) && f.picked.includes(q.title)).map((q) => ({ title: q.title, step: q.step, offRoadmap: false })),
          ...it.offRoadmap.map((title) => ({ title, offRoadmap: true })),
        ],
        tweakedQuestions: it.tweakedQuestions,
      };
    });
    const errorKey = (c: CoveredItem, field: string) => (ITEM_ERRORS.has(field) ? `${itemName(c)}:${field}` : field);
    const next: Record<string, string> = {};
    payloads.forEach((payload, i) => {
      const parsed = interactionInput.safeParse(payload);
      if (!parsed.success) for (const issue of parsed.error.issues) next[errorKey(items[i], String(issue.path[0]))] ??= issue.message;
    });
    if (missingSubs.length) next.subtopics = `Pick the subtopic(s) covered for ${missingSubs.join(", ")}`;
    setErrors(next);
    if (Object.keys(next).length) {
      toast.error("Some fields need attention.");
      document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      return;
    }
    startTransition(async () => {
      const result = await logInteractions(payloads, f.roomId || null, request?.id ?? null, active?.id ?? null, past);
      if (!result.ok) {
        // Not saved: an interaction in progress stays in progress (still Busy).
        const fieldErrors = Object.fromEntries(Object.entries(result.fieldErrors ?? {}).map(([k, v]) => [errorKey(items[0], k), v]));
        setErrors(fieldErrors);
        toast.error(result.error);
        if (result.saved) router.refresh();
        return;
      }
      if (draftKey) clearInteractionDraft(draftKey);
      setDraftNotice(null);
      setF(blankFields(student, today, f.takenBy));
      // Saved: the session is complete, so the form locks again for the next interaction.
      if (active) setMine(null);
      setPast(false);
      setPastDate(today);
      const took = typeof result.durationSeconds === "number" ? ` · ${Math.max(1, Math.round(result.durationSeconds / 60))} min` : "";
      toast.success(
        (result.count > 1
          ? `Saved${took} · ${result.count} interactions logged for ${result.studentName} (${items.map(itemName).join(", ")})`
          : `Saved${took} · round ${result.round} logged for ${result.studentName}`) +
          (result.offRoadmap ? ` · ${result.offRoadmap} off-roadmap question${result.offRoadmap === 1 ? "" : "s"} sent for review` : ""),
      );
      if (request) {
        if (result.request?.ok) toast.success(`Interaction request: ${result.request.message}`);
        else if (result.request) toast.error(`The log is saved, but the interaction request wasn't updated: ${result.request.message}`);
        router.push("/interaction-requests?tab=completed");
        return;
      }
      router.refresh();
    });
  }

  /** One subtopic's (or topic's) questions, outcome and rating: saved as its own interaction (with the shared feedback). */
  function renderItem(c: CoveredItem, i: number, multi: boolean) {
    const it = itemOf(c);
    const name = itemName(c);
    const here = bank.filter((q) => q.where === whereOf(c));
    const err = (field: string) => errorOf(c, field);
    const id = (field: string) => `err-${field}-${i}`;
    const body = (
      <>
        <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-4">
          {/* Count only ticks on questions shown now; ticks under a subtopic that was unticked aren't saved. */}
          <legend className="px-1.5 text-[13px] font-semibold">Questions asked<Req /> · {here.filter((q) => f.picked.includes(q.title)).length + it.offRoadmap.length} selected</legend>
          {here.length ? (
            <StepGroups
              title={name}
              // "Maths › Digit Manipulation", so the heading names the topic too.
              heading={whereOf(c)}
              questions={here}
              steps={stepOptions}
              blocks={blockById}
              picked={f.picked}
              open={openSteps}
              onToggleOpen={(keys, on) => setOpenSteps((prev) => toggleKeys(prev, keys, on))}
              onTogglePick={(title) => set("picked", f.picked.includes(title) ? f.picked.filter((t) => t !== title) : [...f.picked, title])}
            />
          ) : (
            <p className="text-[13px] text-muted-foreground">No roadmap questions for {whereOf(c)} yet. Add what you asked below.</p>
          )}
          <div className="flex flex-col gap-2 border-t border-dashed border-input pt-3">
            <span className="text-xs font-bold text-muted-foreground">Outside the roadmap</span>
            {it.offRoadmap.map((title) => (
              <div key={title} className="flex min-h-10 items-center gap-2.5 rounded-lg border border-warning-border bg-warning-soft pr-1 pl-3 text-sm">
                <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{title}</span>
                <span className="text-xs font-semibold text-warning">Off-roadmap · goes to admin review</span>
                <button
                  type="button"
                  aria-label={`Remove ${title}`}
                  onClick={() => setItem(c, "offRoadmap", it.offRoadmap.filter((t) => t !== title))}
                  className="flex size-9 items-center justify-center rounded-md text-warning hover:bg-card"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </div>
            ))}
            <div className="flex flex-wrap items-end gap-2">
              <label className={cn(label, "flex-[1_1_260px]")}>
                Asked a question that isn&apos;t listed?
                <input
                  value={draftOff[name] ?? ""}
                  onChange={(e) => setDraftOff((prev) => ({ ...prev, [name]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addOffRoadmap(c);
                    }
                  }}
                  placeholder="e.g. Trapping Rain Water, or a link"
                  maxLength={OFF_ROADMAP_MAX}
                  className={input}
                />
              </label>
              <Button type="button" variant="outline" className="h-11" onClick={() => addOffRoadmap(c)} disabled={!(draftOff[name] ?? "").trim()}>
                + Add question
              </Button>
            </div>
          </div>
          <label className={label}>
            Tweaked questions asked (optional)
            <textarea rows={2} maxLength={4000} value={it.tweakedQuestions} onChange={(e) => setItem(c, "tweakedQuestions", e.target.value)} className={area} />
          </label>
          <FieldError id={id("questions")} message={err("questions")} />
        </fieldset>

        <div className="flex flex-col gap-3">
          <div role="group" aria-label={multi ? `Outcome for ${name}` : "Outcome"} className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold">Outcome<Req /></span>
            <div className="flex flex-wrap gap-2">
              {STATUSES.map((st) => (
                <Chip key={st} on={it.status === st} onClick={() => setItem(c, "status", st)}>
                  {STATUS_LABEL[st]}
                </Chip>
              ))}
            </div>
          </div>
          <div role="group" aria-label={multi ? `Rating for ${name}` : "Rating"} className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold">Rating<Req /> · {it.rating} / 5</span>
            <div className="flex flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4, 5].map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={it.rating === r}
                  onClick={() => setItem(c, "rating", r)}
                  className={cn(
                    "min-h-10 min-w-11 rounded-lg border text-[13px] font-semibold",
                    it.rating === r ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card text-sidebar-foreground hover:bg-muted",
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      </>
    );
    if (!multi) return <div key={name} className="flex flex-col gap-5">{body}</div>;
    return (
      <section key={name} aria-label={whereOf(c)} className="flex flex-col gap-5 rounded-xl border-2 border-primary/30 p-4">
        <h3 className="text-base font-semibold">
          {i + 1}. {whereOf(c)}
        </h3>
        {body}
      </section>
    );
  }

  return (
    <form
      aria-label="Log an interaction"
      onKeyDown={blockKeyboardSubmit}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex min-w-0 flex-[1_1_440px] flex-col gap-5 rounded-xl border border-border bg-card p-5"
      noValidate
    >
      {/* Locked (fieldset disabled: every input, dropdown, chip and button in it) until Start Interaction. */}
      <fieldset disabled={locked} className={cn("m-0 flex min-w-0 flex-wrap gap-3 border-0 p-0", locked && "opacity-60")}>
        {/* The student picked in the search above the form: shown, not a dropdown. */}
        {fixedTakenBy || students.length === 1 ? (
          <div className={cn(label, "flex-[2_1_240px]")}>
            <span>Student<Req /></span>
            <span className="flex h-11 items-center rounded-lg border border-input bg-background px-3 text-sm font-semibold">
              {student ? `${student.name} · ${student.niatId}` : "—"}
            </span>
          </div>
        ) : (
        <label className={cn(label, "flex-[2_1_240px]")}>
          <span>Student<Req /></span>
          <Dropdown
            value={niatId}
            onValueChange={setNiatId}
            aria-invalid={!!errors.niatId}
            aria-describedby="err-student"
            className={dropdown}
            placeholder="Pick one of your students…"
            searchPlaceholder="Search name or NIAT ID…"
            options={[{ value: "", label: "Pick one of your students…" }, ...students.map((s) => ({ value: s.niatId, label: `${s.name} · ${s.niatId}` }))]}
          />
          <FieldError id="err-student" message={errors.niatId} />
        </label>
        )}
        {/* Today: plain text, not a field (the server saves today's date too). A past interaction: the day it happened. */}
        {past ? (
          <label className={cn(label, "flex-[1_1_150px]")}>
            <span>Date it happened<Req /></span>
            <input
              type="date"
              value={pastDate}
              min={addDays(today, -PAST_DAYS)}
              max={today}
              onChange={(e) => setPastDate(e.target.value || today)}
              aria-describedby="err-date"
              className={input}
            />
            <FieldError id="err-date" message={errors.date} />
          </label>
        ) : (
        <div className={cn(label, "flex-[1_1_150px]")}>
          <span>Date<Req /></span>
          <span title="Interactions are logged on today's date" className="flex h-11 items-center rounded-lg border border-input bg-muted px-3 text-sm font-semibold">
            {new Date(`${today}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} (today)
          </span>
          <FieldError id="err-date" message={errors.date} />
        </div>
        )}
        {fixedTakenBy ? (
          <div className={cn(label, "flex-[1_1_170px]")}>
            <span>Taken by<Req /></span>
            <span className="flex h-11 items-center rounded-lg border border-input bg-background px-3 text-sm font-semibold">{fixedTakenBy} (you)</span>
          </div>
        ) : (
        <label className={cn(label, "flex-[1_1_170px]")}>
          <span>Taken by<Req /></span>
          <Dropdown
            value={f.takenBy}
            onValueChange={(v) => set("takenBy", v)}
            aria-invalid={!!errors.takenBy}
            aria-describedby="err-taken"
            className={dropdown}
            searchPlaceholder="Search instructors…"
            options={[{ value: "", label: "Pick…" }, ...instructors.map((name) => ({ value: name, label: name === userName ? `${name} (you)` : name }))]}
          />
          <FieldError id="err-taken" message={errors.takenBy} />
        </label>
        )}
      </fieldset>

      {student ? (
        <>
          {request ? (
            <p className="rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-[13px]">
              <b>Logging an interaction request</b> · {request.label}. Saving marks the request <b>Taken</b> and completes it (no approval needed).
            </p>
          ) : null}
          {draftNotice ? (
            <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-accent px-3 py-2 text-[13px] text-accent-foreground">
              <span>Restored your unsaved draft from {draftNotice}.</span>
              <button
                type="button"
                onClick={() => {
                  if (draftKey) clearInteractionDraft(draftKey);
                  setF(freshFields());
                  setDraftNotice(null);
                }}
                className="min-h-8 rounded-md px-2 font-semibold underline-offset-2 hover:underline"
              >
                Discard draft
              </button>
            </div>
          ) : null}

          {fixedTakenBy ? null : (
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 rounded-lg bg-background px-3.5 py-3 text-[13px] text-sidebar-foreground">
            <span className="w-full font-semibold text-foreground">From other modules · {student.group}</span>
            <span>
              Attendance 30d: <b className={cn(student.attendance30d !== null && student.attendance30d < 75 && "text-warning")}>{student.attendance30d === null ? "—" : `${student.attendance30d}%`}</b>
            </span>
            <span>Last interaction: {student.lastInteractionLabel ?? "none yet"}</span>
            <span>Latest weekly test: {student.latestTest !== null ? `${student.latestTest} / 50` : "—"}</span>
            <span>Contests: {student.contestAbsentStreak >= 3 ? <b className="text-warning">absent last {student.contestAbsentStreak}</b> : "attending"}</span>
            <a href={`/students/${student.niatId}`} className="font-semibold text-primary hover:text-accent-strong">
              Open student page →
            </a>
          </div>
          )}

          {/* Optional: opening the Code Room does not start the interaction. */}
          <RoomPanel niatId={student.niatId} studentName={student.name} roomId={f.roomId} onRoom={(id) => set("roomId", id)} />

          {timing ? (
            <SessionBar
              niatId={student.niatId}
              requestId={request?.id ?? null}
              mine={mine}
              past={past}
              onStart={(s) => {
                setMine(s);
                setPast(false);
              }}
              onEnd={() => setMine(null)}
              onPast={setPast}
            />
          ) : null}

          <fieldset disabled={locked} className={cn("m-0 flex min-w-0 flex-col gap-5 border-0 p-0", locked && "opacity-60")}>
          <div className="flex flex-col gap-2.5 rounded-lg border border-dashed border-input p-3">
            <button
              type="button"
              aria-expanded={pasteOpen}
              onClick={() => setPasteOpen((o) => !o)}
              className="flex min-h-9 items-center gap-2 self-start text-[13px] font-semibold text-sidebar-foreground hover:text-foreground"
            >
              <ClipboardPaste aria-hidden="true" className="size-4" /> Paste a row from the interaction sheet
            </button>
            {pasteOpen ? (
              <>
                <textarea
                  rows={3}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  aria-label="Row copied from the sheet"
                  placeholder="Copy the header row and one row from Google Sheets (or a Markdown table) and paste here"
                  className={cn(area, "font-mono text-xs")}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" onClick={applyPaste} disabled={!pasteText.trim()}>
                    Fill the form
                  </Button>
                  <span className="text-xs text-muted-foreground">Nothing is saved until you press Save interaction.</span>
                </div>
                {pasteWarnings.length ? (
                  <ul className="list-disc rounded-lg bg-warning-soft py-2 pr-3 pl-7 text-xs text-warning">
                    {pasteWarnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-[13px] font-semibold">What was covered</legend>
            <label className={cn(label, "max-w-48")}>
              <span>Level<Req /></span>
              <Dropdown
                value={String(f.level)}
                onValueChange={(v) => changeLevel(Number(v))}
                className={dropdown}
                options={levelOptions.map((l) => ({ value: String(l.level), label: `${levelName(l.level)}${l.title ? ` · ${l.title}` : ""}` }))}
              />
            </label>
            <div role="group" aria-label="Topic" className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium">Topic<Req /> <span className="font-normal text-muted-foreground">· one per interaction</span></span>
              <div className="flex flex-wrap gap-2">
                {topicOptions.map((topic) => (
                  <Chip key={topic} on={f.topics.includes(topic)} onClick={() => selectTopic(topic)} cleared={clearedAt(topic, null)} worked={workedAt(topic, null)}>
                    {topic}
                  </Chip>
                ))}
              </div>
              <FieldError id="err-topics" message={errors.topics} />
            </div>
            {topicsWithSubs.length ? (
              <div className="flex flex-col gap-3">
                {/* The picked topic's subtopic chips (an interaction covers one topic). */}
                {topicsWithSubs.map((topic) => (
                  <div key={topic} role="group" aria-label={`Subtopics of ${topic}`} className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium">Subtopics of {topic}<Req /></span>
                    <div className="flex flex-wrap gap-2">
                      {subsOf(topic).map((sub) => (
                        <Chip key={sub} tone="accent" on={f.subtopics.includes(sub)} onClick={() => toggleSubtopic(sub)} cleared={clearedAt(topic, sub)} worked={workedAt(topic, sub)}>
                          {sub}
                        </Chip>
                      ))}
                    </div>
                  </div>
                ))}
                <FieldError id="err-subtopics" message={errors.subtopics} />
              </div>
            ) : null}
            {pickedCleared.length ? (
              <p role="status" className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-soft px-3 py-2.5 text-[13px] text-warning">
                <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>
                  <b className="font-semibold">Already completed:</b> {pickedCleared.map((c) => `${c.name} (${c.last ? "last on " : ""}${clearedDate(c.at)})`).join(", ")}. Logging it again records a revisit.
                  {nextDue && !(nextDue.level === f.level && f.topics.includes(nextDue.topic) && (!nextDue.subtopic || f.subtopics.includes(nextDue.subtopic)))
                    ? ` Next due: ${nextDue.subtopic ? `${nextDue.topic} › ${nextDue.subtopic}` : nextDue.topic}${nextDue.level !== f.level ? ` (Level ${nextDue.level})` : ""}.`
                    : ""}
                </span>
              </p>
            ) : null}
          </fieldset>

          {covered.length > 1 ? (
            <p role="note" className="rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-[13px]">
              <b>{covered.length} subtopics:</b> fill each one&apos;s questions, outcome and rating below. The remarks, feedback and transcript are written once for the
              sitting. Each subtopic is saved as its own interaction ({covered.length} interactions).
            </p>
          ) : null}
          {covered.length ? (
            covered.map((c, i) => renderItem(c, i, covered.length > 1))
          ) : (
            <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-4">
              <legend className="px-1.5 text-[13px] font-semibold">Questions asked<Req /></legend>
              {missingSubs.length ? <p className="text-[13px] text-muted-foreground">Pick a subtopic of {missingSubs.join(" and ")} above to see its questions.</p> : null}
            </fieldset>
          )}

          {/* Written once for the sitting: every subtopic's interaction gets the same. */}
          <fieldset className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2">
            <legend className="px-1.5 text-[13px] font-semibold">
              Feedback{covered.length > 1 ? <span className="font-normal text-muted-foreground"> · for all {covered.length} subtopics</span> : null}
            </legend>
            <label className={cn(label, "sm:col-span-2")}>
              <span>Remarks<Req /></span>
              <textarea rows={3} maxLength={4000} value={f.remarks} onChange={(e) => set("remarks", e.target.value)} aria-invalid={!!errors.remarks} aria-describedby="err-remarks" className={area} />
              <FieldError id="err-remarks" message={errors.remarks} />
            </label>
            <label className={label}>
              <span>Performed well<Req /></span>
              <textarea rows={2} maxLength={4000} value={f.performedWell} onChange={(e) => set("performedWell", e.target.value)} aria-invalid={!!errors.performedWell} aria-describedby="err-well" className={area} />
              <FieldError id="err-well" message={errors.performedWell} />
            </label>
            <label className={label}>
              <span>Improvement areas<Req /></span>
              <textarea rows={2} maxLength={4000} value={f.improvementAreas} onChange={(e) => set("improvementAreas", e.target.value)} aria-invalid={!!errors.improvementAreas} aria-describedby="err-improve" className={area} />
              <FieldError id="err-improve" message={errors.improvementAreas} />
            </label>
            <label className={cn(label, "sm:col-span-2")}>
              <span>Action items<Req /></span>
              <textarea rows={2} maxLength={4000} value={f.actionItems} onChange={(e) => set("actionItems", e.target.value)} aria-invalid={!!errors.actionItems} aria-describedby="err-actions" className={area} />
              <FieldError id="err-actions" message={errors.actionItems} />
            </label>
          </fieldset>

          <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-4">
            <legend className="px-1.5 text-[13px] font-semibold">Transcript</legend>
            <label className={label}>
              <span>Transcript link<Req /></span>
              <input
                type="url"
                maxLength={2000}
                value={f.meetRecording}
                onChange={(e) => set("meetRecording", e.target.value)}
                placeholder="https://…"
                aria-invalid={!!errors.meetRecording}
                aria-describedby="err-rec"
                className={input}
              />
              <FieldError id="err-rec" message={errors.meetRecording} />
            </label>
            <label className={label}>
              <span className="flex flex-wrap justify-between gap-2">
                <span>Paste transcript<Req /></span>
                <span className="font-normal text-muted-foreground">{words ? `${words.toLocaleString("en-IN")} words` : "Nothing pasted yet"}</span>
              </span>
              <textarea
                rows={5}
                value={f.transcriptText}
                onChange={(e) => set("transcriptText", e.target.value)}
                maxLength={200000}
                aria-invalid={!!errors.transcriptText}
                aria-describedby="err-ttext"
                placeholder="Paste the full transcript."
                className={cn(area, "font-mono text-xs leading-relaxed")}
              />
              <FieldError id="err-ttext" message={errors.transcriptText} />
            </label>
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <span className="text-xs text-muted-foreground">Drafts save automatically in this browser.</span>
            <Button type="submit" size="lg" className="h-11 px-5 text-sm font-semibold" disabled={pending}>
              {pending ? "Saving…" : covered.length > 1 ? `Save ${covered.length} interactions` : "Save interaction"}
            </Button>
          </div>
          </fieldset>
        </>
      ) : (
        <p className="rounded-lg bg-background px-4 py-6 text-center text-sm text-muted-foreground">
          Pick a student to start. Their attendance, last interaction and test results show here so you have context.
        </p>
      )}
    </form>
  );
}
