/*

Author : soumya ranjan sahoo
Date : 11 Dec 2026
@ Nxtwave

*/

import { IntentLink } from "@/common/components/intent-link";
import { SectionCard } from "@/common/components/section-card";
import type { RosterStudent } from "@/common/sample-data/roster";

/** Height of one level, the room above the top level for the slanted names, and the baseline's gap, in px. */
const STEP = 52;
const NAMES = 112;

/**
 * An instructor's students by DSA level: one bar per student up to their level (L0 is one step high, so it still
 * shows), with their name slanted above it. Highest level first, so a name never runs into a taller bar beside it.
 * A bar opens the student's profile. More students than fit scroll sideways; the levels stay in view.
 */
export function LevelChart({ students, topLevel }: { students: RosterStudent[]; topLevel: number }) {
  const top = Math.max(topLevel, ...students.map((s) => s.level));
  const levels = Array.from({ length: top + 1 }, (_, i) => i);
  const bars = [...students].sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
  const plot = levels.length * STEP;
  return (
    <SectionCard title="Students by level" description="One bar per student, highest level first. Click a bar to open the student's profile." bodyClassName="px-0 pb-5">
      <div className="overflow-x-auto">
        <div className="flex w-max min-w-full pl-5">
          <div className="sticky left-0 z-20 w-24 shrink-0 bg-card" style={{ height: NAMES + plot }}>
            {levels.map((l) => {
              const count = bars.filter((s) => s.level === l).length;
              return (
                <div key={l} className="absolute right-2.5 translate-y-1/2 text-right leading-tight" style={{ bottom: (l + 1) * STEP }}>
                  <div className="text-[13px] font-semibold">L{l}</div>
                  <div className="text-[11px] whitespace-nowrap text-muted-foreground tabular">
                    {count} {count === 1 ? "student" : "students"}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="relative flex-1 border-b border-l border-muted-foreground/50 pr-28 pl-3" style={{ height: NAMES + plot }}>
            {levels.map((l) => (
              <div key={l} aria-hidden="true" className="absolute inset-x-0 border-t border-border/70" style={{ bottom: (l + 1) * STEP }} />
            ))}
            <ul aria-label="Students by level" className="flex h-full items-end">
              {bars.map((s) => {
                const height = (s.level + 1) * STEP;
                const detail = `${s.name} · Level ${s.level}${s.topic ? ` · ${[s.topic, s.subtopic].filter(Boolean).join(" › ")}` : ""}`;
                return (
                  <li key={s.niatId} className="w-8 max-w-14 shrink-0 grow">
                    <IntentLink href={`/students/${s.niatId}`} aria-label={detail} title={detail} className="group relative flex justify-center" style={{ height }}>
                      <span aria-hidden="true" className="h-full w-4 rounded-t bg-primary group-hover:bg-accent-strong" />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-1/2 block max-w-[135px] origin-bottom-left -rotate-45 truncate text-[11px] leading-4 whitespace-nowrap text-foreground group-hover:font-semibold"
                        style={{ bottom: height + 4 }}
                      >
                        {s.name}
                      </span>
                    </IntentLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
