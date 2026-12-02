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
      {/* Level cards, four to a row on wide screens: each topic gets a full line instead of a narrow column. */}
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {columns.map((c) => {
          const isCurrent = c.state === "current";
          const isCleared = c.state === "cleared";
          const selected = sel.level === c.level;
          const head = (
            <>
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-medium",
                  isCleared && "bg-primary text-primary-foreground",
                  isCurrent && "bg-primary text-primary-foreground ring-4 ring-primary/20",
                  !isCleared && !isCurrent && "border-2 border-border bg-card text-muted-foreground",
                )}
              >
                {isCleared ? <Check aria-hidden="true" className="size-4" /> : c.isLast && !isCurrent ? <Flag aria-hidden="true" className="size-4" /> : c.level}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-[15px] font-semibold">Level {c.level}</span>
                <span className={cn("text-xs", isCurrent ? "font-medium text-primary" : "text-muted-foreground")}>{c.status}</span>
              </span>
            </>
          );
          return (
            <li
              key={c.level}
              className={cn(
                "flex min-w-0 flex-col gap-3 rounded-2xl border p-4 transition-shadow",
                isCurrent ? "border-primary/40 bg-primary/5" : "border-border bg-card",
                !isCleared && !isCurrent && !c.canOpen && "bg-muted/20",
                selected && "ring-2 ring-primary",
              )}
            >
              {c.canOpen ? (
                <button
                  type="button"
                  aria-pressed={selected}
                  aria-label={`Level ${c.level}, ${c.status}: show its topics and steps`}
                  onClick={() => pick(c.level, null)}
                  className="-m-1 flex items-center gap-3 rounded-xl p-1 text-left hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {head}
                </button>
              ) : (
                <div className="flex items-center gap-3" title="Not started yet">
                  {head}
                </div>
              )}
              {c.topics.length ? (
                <ul className="flex flex-col gap-0.5">
                  {c.topics.map((t) => {
                    const label = (
                      <>
                        <span aria-hidden="true" className={cn("mt-[5px] size-2 shrink-0 rounded-full", TOPIC_DOT[t.state])} />
                        <span className={cn(t.state === "current" && "font-medium")}>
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
                              "flex w-full items-start gap-2 rounded-md px-2 py-1 text-left text-[13px] leading-snug hover:bg-muted",
                              on && "bg-primary/10 font-medium",
                            )}
                          >
                            {label}
                          </button>
                        ) : (
                          <span className="flex items-start gap-2 px-2 py-1 text-[13px] leading-snug text-muted-foreground">{label}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <span className="px-2 text-[13px] text-muted-foreground">No topics yet</span>
              )}
              {c.footer.length ? (
                <p className="mt-auto border-t border-border/70 pt-2.5 text-xs text-muted-foreground">{c.footer.join(" · ")}</p>
              ) : null}
            </li>
          );
        })}
      </ol>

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
