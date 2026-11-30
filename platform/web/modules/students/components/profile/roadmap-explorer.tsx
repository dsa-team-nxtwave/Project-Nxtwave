/*

Author : soumya ranjan sahoo
Date : 30 Nov 2026
@ Nxtwave

*/

"use client";

import { Check, Flag } from "lucide-react";
import { useState } from "react";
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
  const pick = (level: number, topic: string | null) => setSel({ level, topic });

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto pb-1">
        <ol className="grid min-w-[880px] gap-2" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
          {columns.map((c, i) => {
            const isCurrent = c.state === "current";
            const isCleared = c.state === "cleared";
            const selected = sel.level === c.level;
            const head = (
              <>
                <span
                  className={cn(
                    "relative z-10 flex size-9 items-center justify-center rounded-full text-sm font-bold",
                    isCleared && "bg-primary text-primary-foreground",
                    isCurrent && "bg-primary text-primary-foreground ring-4 ring-primary/25",
                    !isCleared && !isCurrent && "border-2 border-border bg-card text-muted-foreground",
                  )}
                >
                  {isCleared ? <Check aria-hidden="true" className="size-4" /> : c.isLast && !isCurrent ? <Flag aria-hidden="true" className="size-4" /> : c.level}
                </span>
                <span className="flex flex-col items-center">
                  <span className="text-sm font-semibold">Level {c.level}</span>
                  <span className={cn("text-xs", isCurrent ? "font-semibold text-primary" : "text-muted-foreground")}>{c.status}</span>
                </span>
              </>
            );
            return (
              <li key={c.level} className="relative flex flex-col items-center gap-2">
                {/* The line to the next level: solid when this one is done, dashed from where the student is. */}
                {columns[i + 1] ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute top-[18px] left-1/2 h-0.5 w-full",
                      isCleared ? "bg-primary" : isCurrent ? "border-t-2 border-dashed border-primary/60 bg-transparent" : "bg-border",
                    )}
                  />
                ) : null}
                {c.canOpen ? (
                  <button
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Level ${c.level}, ${c.status}: show its topics and steps`}
                    onClick={() => pick(c.level, null)}
                    className="flex flex-col items-center gap-2 rounded-xl px-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {head}
                  </button>
                ) : (
                  <div className="flex flex-col items-center gap-2" title="Not started yet">
                    {head}
                  </div>
                )}
                <div
                  className={cn(
                    "flex w-full flex-1 flex-col items-center gap-2 rounded-xl px-2 py-2",
                    isCurrent && "border border-primary/40 bg-primary/5",
                    selected && "ring-2 ring-primary",
                  )}
                >
                  {c.topics.length ? (
                    <ul className="flex w-full flex-col gap-1">
                      {c.topics.map((t) => {
                        const label = (
                          <>
                            <span aria-hidden="true" className={cn("mt-1 size-2 shrink-0 rounded-full", TOPIC_DOT[t.state])} />
                            <span className={cn(t.state === "current" && "font-semibold")}>
                              {t.name}
                              <span className="sr-only"> ({TOPIC_WORD[t.state]})</span>
                            </span>
                          </>
                        );
                        const on = selected && sel.topic === t.name;
                        return (
                          <li key={t.name}>
                            {t.state !== "not-started" ? (
                              <button
                                type="button"
                                aria-pressed={on}
                                onClick={() => pick(c.level, t.name)}
                                className={cn(
                                  "flex w-full items-start gap-1.5 rounded px-1 text-left text-xs leading-snug hover:bg-muted hover:underline",
                                  on && "bg-primary/10 font-semibold",
                                )}
                              >
                                {label}
                              </button>
                            ) : (
                              <span className="flex items-start gap-1.5 px-1 text-xs leading-snug text-muted-foreground">{label}</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <span className="text-xs text-muted-foreground">No topics yet</span>
                  )}
                  {c.footer.length ? (
                    <div className="flex flex-col items-center text-center text-[11px] text-muted-foreground">
                      {c.footer.map((f) => (
                        <span key={f}>{f}</span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* The chosen level's topics, steps and rounds (the old DSA progress section). */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-subtle/50 p-4">
        <p className="text-xs text-muted-foreground">
          Showing <b className="font-semibold text-foreground">Level {sel.level}</b>
          {sel.topic ? (
            <>
              {" "}
              › <b className="font-semibold text-foreground">{sel.topic}</b>
            </>
          ) : null}
          . Click a level or a topic above to see its steps and interaction rounds.
        </p>
        <ProgressExplorer key={`${sel.level}|${sel.topic ?? ""}`} data={explore} history={history} hideLevels startLevel={sel.level} startTopic={sel.topic} />
      </div>
    </div>
  );
}
