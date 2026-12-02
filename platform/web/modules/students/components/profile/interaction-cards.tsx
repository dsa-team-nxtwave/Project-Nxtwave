/*

Author : soumya ranjan sahoo
Date : 30 Nov 2026
@ Nxtwave

*/

"use client";

import { CheckCircle2, ChevronDown, Code2, Layers, ListChecks, MessageSquareText, RotateCw, Sparkles, Star, Target, User, UserCheck } from "lucide-react";
import { useState } from "react";
import { StatusPill } from "@/common/components/chips";
import { EditedTag } from "@/common/components/edited-tag";
import { QuestionText } from "@/common/components/question-text";
import { cleanNote } from "@/common/lib/question-text";
import { cn } from "@/common/lib/utils";
import { InteractionInspect } from "@/modules/students/components/interaction-inspect";

/** One interaction as a card on the staff Student page (built on the server: no transcripts). */
export type InteractionCard = {
  id: string;
  /** Position in the student's history, oldest = 1. */
  number: number;
  /** YYYY-MM-DD, for sorting. */
  ymd: string;
  /** "Wed, 11 Nov 2026". */
  dateLabel: string;
  covered: string;
  statusKey: "Cleared" | "Need to Revisit" | "In Progress";
  statusLabel: string;
  rating: number;
  level: number;
  steps: string;
  round: number;
  takenBy: string;
  support: boolean;
  poc: string;
  remarks: string;
  performedWell: string;
  improvementAreas: string;
  actionItems: string;
  questions: { title: string; tag: string }[];
  stepList: [string, string][];
  codeRoom: string | null;
  edited: { by: string; at: string } | null;
};

const FILTERS = [
  { key: "all", label: "All" },
  { key: "Cleared", label: "Cleared" },
  { key: "Need to Revisit", label: "Needs revisit" },
  { key: "In Progress", label: "In progress" },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

const PAGE = 10;
const tone = (k: InteractionCard["statusKey"]) => (k === "Cleared" ? "accent" : k === "Need to Revisit" ? "danger" : "neutral");
const BADGE: Record<InteractionCard["statusKey"], string> = {
  Cleared: "bg-primary text-primary-foreground",
  "Need to Revisit": "bg-destructive text-white",
  "In Progress": "bg-chart-4 text-white",
};
const blank = (v: string) => !v.trim() || v.trim() === "—";

function Stars({ value }: { value: number }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5" title={`Rating ${value} of 5`}>
      <span className="flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} className={cn("size-3.5", n <= Math.round(value) ? "fill-primary text-primary" : "text-muted-foreground/40")} />
        ))}
      </span>
      <span className="text-[13px] font-medium tabular">
        {value}/5<span className="sr-only"> rating</span>
      </span>
    </span>
  );
}

function Chip({ icon: Icon, label, value, warn }: { icon: typeof Layers; label: string; value: React.ReactNode; warn?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-subtle px-2.5 py-1 text-xs">
      <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
      {warn ? <span className="rounded bg-warning-soft px-1 text-[10px] font-medium text-warning">support</span> : null}
    </span>
  );
}

function Notes({ icon: Icon, title, text, cls }: { icon: typeof Sparkles; title: string; text: string; cls: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5 rounded-lg border px-3.5 py-3", blank(text) ? "border-border bg-card" : cls)}>
      <span className="flex items-center gap-1.5 text-xs font-medium">
        <Icon aria-hidden="true" className="size-3.5" />
        {title}
      </span>
      <p className="text-[13px] leading-relaxed whitespace-pre-line">{blank(text) ? <span className="text-muted-foreground">Nothing noted.</span> : cleanNote(text)}</p>
    </div>
  );
}

/**
 * All interactions as cards (the senior's design): status filters with counts, Expand all, Latest /
 * Oldest first. A card shows the outcome, rating, step, round, who took it and the POC; opening it
 * shows the notes, questions and steps, with Inspect (and Edit, for those allowed).
 */
export function InteractionCards({
  items,
  niatId,
  studentName,
  student = false,
}: {
  items: InteractionCard[];
  niatId: string;
  studentName: string;
  /** The student's own page: no Inspect / Edit, and the preview is the feedback (staff remarks aren't sent). */
  student?: boolean;
}) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [oldestFirst, setOldestFirst] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(0);
  const latestId = items.reduce<InteractionCard | null>((best, it) => (!best || it.number > best.number ? it : best), null)?.id;
  const count = (k: FilterKey) => (k === "all" ? items.length : items.filter((it) => it.statusKey === k).length);
  const rows = items.filter((it) => filter === "all" || it.statusKey === filter).sort((a, b) => (oldestFirst ? a.number - b.number : b.number - a.number));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const at = Math.min(page, pages - 1); // stays valid when the list shrinks
  const visible = rows.slice(at * PAGE, at * PAGE + PAGE);
  /** Another page: back to the top of the list, so it reads from its first card. */
  const go = (to: number) => {
    setPage(to);
    document.getElementById("interactions")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const allOpen = visible.length > 0 && visible.every((it) => open.has(it.id));
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section id="interactions" aria-labelledby="interactions-h" className="flex scroll-mt-20 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="interactions-h" className="text-[22px] font-semibold">
          All Interactions
          <span className="ml-2 text-[13px] font-medium text-muted-foreground tabular">
            {rows.length} of {items.length}
          </span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Filter by outcome" className="flex flex-wrap gap-1 rounded-full border border-border bg-card p-1">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => {
                  setFilter(f.key);
                  setPage(0);
                }}
                className={cn(
                  "min-h-8 rounded-full px-3 text-xs font-medium",
                  filter === f.key ? "bg-foreground text-background" : "text-sidebar-foreground hover:bg-muted",
                )}
              >
                {f.label}
                {f.key !== "all" ? <span className="ml-1 tabular opacity-70">{count(f.key)}</span> : null}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setOpen(allOpen ? new Set() : new Set(visible.map((it) => it.id)))}
            disabled={!visible.length}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-input bg-card px-3 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <ChevronDown aria-hidden="true" className={cn("size-3.5 transition-transform", allOpen && "rotate-180")} />
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
          <select
            aria-label="Order"
            value={oldestFirst ? "oldest" : "latest"}
            onChange={(e) => {
              setOldestFirst(e.target.value === "oldest");
              setPage(0);
            }}
            className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-medium text-foreground"
          >
            <option value="latest">Latest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
      </div>

      {!items.length ? (
        <p className="rounded-xl border border-border bg-card px-4 py-3.5 text-sm text-muted-foreground">No interactions logged yet.</p>
      ) : !rows.length ? (
        <p className="rounded-xl border border-border bg-card px-4 py-3.5 text-sm text-muted-foreground">No interactions with this outcome.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((it) => {
            const expanded = open.has(it.id);
            const panelId = `card-${it.id}`;
            return (
              <li key={it.id} className={cn("rounded-2xl border bg-card", expanded ? "border-input shadow-sm" : "border-border")}>
                <div className="flex flex-col gap-3 px-5 pt-4 pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-medium tabular", BADGE[it.statusKey])}>{it.number}</span>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{it.covered}</span>
                          <StatusPill tone={tone(it.statusKey)}>{it.statusLabel}</StatusPill>
                          {it.id === latestId ? <span className="text-xs font-medium text-primary">Latest</span> : null}
                          <EditedTag edited={it.edited} />
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Interaction {it.number} · {it.dateLabel}
                        </span>
                      </div>
                    </div>
                    <Stars value={it.rating} />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Chip icon={Layers} label="Level" value={`Level ${it.level}`} />
                    {it.steps ? <Chip icon={Target} label="Step" value={it.steps} /> : null}
                    <Chip icon={RotateCw} label="On this topic" value={`#${it.round}`} />
                    <Chip icon={User} label="Taken by" value={it.takenBy} warn={it.support} />
                    <Chip icon={UserCheck} label="Assigned" value={it.poc || "—"} />
                  </div>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => toggle(it.id)}
                    className="flex w-full items-center gap-2 rounded-lg border-t border-muted pt-2.5 text-left text-[13px] hover:text-primary"
                  >
                    <MessageSquareText aria-hidden="true" className="size-4 shrink-0 text-primary" />
                    <span className="shrink-0 font-medium">{student ? "Feedback & questions" : "Conversation & notes"}</span>
                    <span className={cn("min-w-0 flex-1 text-muted-foreground", !expanded && "truncate")}>
                      {expanded ? "" : student ? (blank(it.actionItems) ? (blank(it.performedWell) ? "Open to see the questions" : it.performedWell) : `Next: ${it.actionItems}`) : blank(it.remarks) ? "No remarks" : it.remarks}
                    </span>
                    <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} />
                  </button>
                </div>

                {expanded ? (
                  <div id={panelId} className="flex flex-col gap-4 border-t border-muted px-5 py-4">
                    {!blank(it.remarks) ? (
                      <div className="flex flex-col gap-1">
                        <h4 className="text-xs font-medium text-muted-foreground">Remarks</h4>
                        <p className="text-[13px] leading-relaxed whitespace-pre-line">{cleanNote(it.remarks)}</p>
                      </div>
                    ) : null}
                    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                      <div className="flex flex-col gap-2">
                        <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                          <ListChecks aria-hidden="true" className="size-3.5" />
                          Questions asked{it.questions.length ? ` · ${it.questions.length}` : ""}
                        </h4>
                        {it.questions.length ? (
                          <ol className="flex flex-col divide-y divide-muted rounded-lg border border-border">
                            {it.questions.map((q, i) => (
                              <li key={`${q.title}-${i}`} className="flex items-start gap-2.5 px-3 py-2 text-[13px]">
                                <span className="mt-px w-4 shrink-0 text-right text-xs text-muted-foreground tabular">{i + 1}</span>
                                <span className="min-w-0 flex-1 font-medium">
                                  <QuestionText text={q.title} />
                                </span>
                                {q.tag ? (
                                  <span className={cn("shrink-0 rounded-md px-1.5 py-px text-[11px] font-medium", q.tag === "Off-roadmap" ? "bg-warning-soft text-warning" : "bg-accent text-accent-strong")}>
                                    {q.tag}
                                  </span>
                                ) : null}
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-[13px] text-muted-foreground">No questions recorded.</p>
                        )}
                      </div>
                      <div className="flex flex-col gap-2">
                        <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                          <Target aria-hidden="true" className="size-3.5" />
                          Steps reached
                        </h4>
                        {it.stepList.length ? (
                          <ul className="flex flex-wrap gap-1.5">
                            {it.stepList.map(([item, step]) => (
                              <li key={item} className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-subtle px-2.5 py-1 text-xs">
                                <span className="text-muted-foreground">{item}</span>
                                <span className="font-medium tabular">{step}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-[13px] text-muted-foreground">Not recorded.</p>
                        )}
                      </div>
                    </div>
                    <div className="grid gap-3 md:grid-cols-3">
                      <Notes icon={CheckCircle2} title="Performed well" text={it.performedWell} cls="border-accent bg-accent/40" />
                      <Notes icon={Sparkles} title="Improvement areas" text={it.improvementAreas} cls="border-warning-border bg-warning-soft/60" />
                      <Notes icon={ListChecks} title="Action items" text={it.actionItems} cls="border-border bg-surface-subtle" />
                    </div>
                    {it.codeRoom || !student ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-muted pt-3 text-[13px]">
                      {it.codeRoom ? (
                        <a href={`/room/${it.codeRoom}`} target="_blank" rel="noopener" className="flex items-center gap-1.5 font-medium text-primary hover:text-accent-strong">
                          <Code2 aria-hidden="true" className="size-4" />
                          View code written
                        </a>
                      ) : (
                        <span />
                      )}
                      {/* The full record, with Edit for those allowed (staff only). */}
                      {student ? null : <InteractionInspect niatId={niatId} interactionId={it.id} studentName={studentName} />}
                    </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 ? (
        <nav aria-label="Interaction pages" className="flex items-center justify-center gap-3 text-[13px]">
          <button
            type="button"
            onClick={() => go(at - 1)}
            disabled={at === 0}
            aria-label="Previous page"
            className="inline-flex size-9 items-center justify-center rounded-lg border border-input bg-card text-lg leading-none hover:bg-muted disabled:opacity-40"
          >
            ‹
          </button>
          <span className="text-muted-foreground tabular" aria-live="polite">
            Page <span className="font-medium text-foreground">{at + 1}</span> of {pages} · {at * PAGE + 1}–{Math.min(rows.length, at * PAGE + PAGE)} of {rows.length}
          </span>
          <button
            type="button"
            onClick={() => go(at + 1)}
            disabled={at >= pages - 1}
            aria-label="Next page"
            className="inline-flex size-9 items-center justify-center rounded-lg border border-input bg-card text-lg leading-none hover:bg-muted disabled:opacity-40"
          >
            ›
          </button>
        </nav>
      ) : null}
    </section>
  );
}
