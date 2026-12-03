/*

Author : soumya ranjan sahoo
Date : 30 Nov 2026
@ Nxtwave

*/

"use client";

import { Check, Flag } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ProgressExplore } from "@/common/domain/progress-explore";
import { cn } from "@/common/lib/utils";
import { ProgressExplorer } from "@/modules/students/components/profile/progress-explorer";

/** One level of the Roadmap, worked out on the server (hybrid.tsx). */
export type RoadmapColumn = {
  level: number;
  state: "cleared" | "current" | "future";
  /** "Completed", "You are here", "Up next", "Ahead". */
  status: string;
  isLast: boolean;
  /** Something in it has started (cleared, current, or rounds logged): its detail can be opened. */
  canOpen: boolean;
  topics: { name: string; state: "cleared" | "current" | "covered" | "not-started" }[];
  /** "4/4 topics · 6 sessions", "26 Oct – 30 Oct". */
  footer: string[];
};

export const TOPIC_DOT: Record<string, string> = {
  cleared: "bg-primary",
  current: "border-2 border-primary bg-primary/30",
  covered: "border-2 border-primary bg-transparent",
  "not-started": "bg-muted-foreground/30",
};
const TOPIC_WORD: Record<string, string> = { cleared: "cleared", current: "in progress", covered: "attempted", "not-started": "not started" };

/**
 * The Roadmap's levels, clickable: a level (or one of its topics) opens its topics, step-by-step
 * progress and interaction rounds in the panel below. It opens on where the student is now.
 */
export function RoadmapExplorer({ columns, explore, history }: { columns: RoadmapColumn[]; explore: ProgressExplore; history: React.ReactNode }) {
  const [sel, setSel] = useState<{ level: number; topic: string | null }>({ level: explore.level, topic: null });
  // A click moves the page down to the detail panel, where the level's steps and interactions are.
  const detail = useRef<HTMLDivElement>(null);
  const jump = useRef(false);
  const pick = (level: number, topic: string | null) => {
    jump.current = true;
    setSel({ level, topic });
  };
  useEffect(() => {
    if (!jump.current) return;
    jump.current = false;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    detail.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  }, [sel]);

  return (
    <div className="flex flex-col gap-4">
      {/*
        The journey: one row of level circles joined by a line (solid up to where the student is, dotted to
        the next level, grey after), each level's topics under its circle, and the current level in a
        highlighted "You are here" card. Too narrow for 8 columns (phones, small laptops): it scrolls sideways.
      */}
      <div className="-mx-1 overflow-x-auto px-1 pb-2">
        <ol className="flex min-w-[1040px]">
          {columns.map((c, i) => {
            const isCurrent = c.state === "current";
            const isCleared = c.state === "cleared";
            const selected = sel.level === c.level;
            const next = columns[i + 1];
            // The line out of this level: done (solid) when the next level is reached, dotted into the next
            // level from the current one, grey further on. The line in is the previous level's line out.
            const lineOut = !next ? null : next.state !== "future" ? "done" : isCurrent ? "next" : "ahead";
            const prev = columns[i - 1];
            const lineIn = !prev ? null : c.state !== "future" ? "done" : prev.state === "current" ? "next" : "ahead";
            const lineClass = (kind: string) =>
              kind === "done" ? "border-t-[3px] border-primary" : kind === "next" ? "border-t-[3px] border-dotted border-primary/70" : "border-t-2 border-border";
            const circle = (
              <span
                className={cn(
                  "relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                  isCleared && "bg-primary text-primary-foreground",
                  isCurrent && "bg-primary text-primary-foreground ring-4 ring-primary/25",
                  !isCleared && !isCurrent && "border-2 border-border bg-card text-muted-foreground",
                )}
              >
                {isCleared ? <Check aria-hidden="true" className="size-4" /> : c.isLast && !isCurrent ? <Flag aria-hidden="true" className="size-4" /> : c.level}
              </span>
            );
            const name = (
              <span className="flex flex-col items-center">
                <span className="text-sm font-semibold">Level {c.level}</span>
                <span className={cn("text-xs", isCurrent ? "font-medium text-primary" : "text-muted-foreground")}>{c.status}</span>
              </span>
            );
            const inProgress = c.topics.filter((t) => t.state === "current");
            return (
              <li key={c.level} className="flex min-w-0 flex-1 flex-col items-center px-1.5">
                {/* The circle on the line. */}
                <div className="relative flex w-full justify-center">
                  {lineIn ? <span aria-hidden="true" className={cn("absolute top-5 right-1/2 left-0", lineClass(lineIn))} /> : null}
                  {lineOut ? <span aria-hidden="true" className={cn("absolute top-5 right-0 left-1/2", lineClass(lineOut))} /> : null}
                  {c.canOpen ? (
                    <button
                      type="button"
                      aria-pressed={selected}
                      aria-label={`Level ${c.level}, ${c.status}: show its topics and steps`}
                      onClick={() => pick(c.level, null)}
                      className={cn("rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none", selected && !isCurrent && "ring-2 ring-primary ring-offset-2")}
                    >
                      {circle}
                    </button>
                  ) : (
                    <span title="Not started yet">{circle}</span>
                  )}
                </div>

                {/* Its name, topics and dates; the current level sits in a highlighted card. */}
                <div
                  className={cn(
                    "mt-2 flex w-full flex-1 flex-col gap-2 rounded-xl p-2",
                    isCurrent && "border border-primary/40 bg-primary/5 shadow-sm",
                    isCurrent && selected && "ring-2 ring-primary",
                  )}
                >
                  {c.canOpen ? (
                    <button type="button" onClick={() => pick(c.level, null)} tabIndex={-1} className="rounded-md hover:bg-muted/50">
                      {name}
                    </button>
                  ) : (
                    name
                  )}
                  {c.topics.length ? (
                    <ul className="flex flex-col">
                      {c.topics.map((t) => {
                        const label = (
                          <>
                            <span aria-hidden="true" className={cn("mt-[5px] size-2 shrink-0 rounded-full", TOPIC_DOT[t.state])} />
                            <span className={cn("line-clamp-2", t.state === "current" && "font-medium")}>
                              {t.name}
                              <span className="sr-only"> ({TOPIC_WORD[t.state]})</span>
                            </span>
                          </>
                        );
                        const on = selected && sel.topic === t.name;
                        return (
                          <li key={t.name} title={t.name}>
                            {t.state !== "not-started" ? (
                              <button
                                type="button"
                                aria-pressed={on}
                                onClick={() => pick(c.level, t.name)}
                                className={cn(
                                  "flex w-full items-start gap-1.5 rounded-md px-1.5 py-0.5 text-left text-xs leading-snug hover:bg-muted",
                                  on && "bg-primary/10 font-medium",
                                )}
                              >
                                {label}
                              </button>
                            ) : (
                              <span className="flex items-start gap-1.5 px-1.5 py-0.5 text-xs leading-snug text-muted-foreground">{label}</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <span className="px-1.5 text-center text-xs text-muted-foreground">No topics yet</span>
                  )}
                  {isCurrent && inProgress.length ? (
                    <span className="mx-auto flex items-center gap-1.5 rounded-full border border-primary/30 bg-card px-2.5 py-1 text-[11px] font-medium text-primary">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
                      {inProgress.map((t) => t.name).join(", ")}
                    </span>
                  ) : null}
                  {c.footer.length ? (
                    <p className="mt-auto flex flex-col items-center pt-1 text-center text-[11px] leading-snug text-muted-foreground">
                      {c.footer.map((f) => (
                        <span key={f}>{f}</span>
                      ))}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* The chosen level's topics, steps and rounds (the old DSA progress section). */}
      <div ref={detail} className="flex scroll-mt-6 flex-col gap-3 rounded-xl border border-border bg-surface-subtle/50 p-4">
        <p className="text-xs text-muted-foreground">
          Showing <b className="font-medium text-foreground">Level {sel.level}</b>
          {sel.topic ? (
            <>
              {" "}
              › <b className="font-medium text-foreground">{sel.topic}</b>
            </>
          ) : null}
          . Click a level or a topic above to see its steps and interactions.
        </p>
        <ProgressExplorer key={`${sel.level}|${sel.topic ?? ""}`} data={explore} history={history} hideLevels startLevel={sel.level} startTopic={sel.topic} />
      </div>
    </div>
  );
}
