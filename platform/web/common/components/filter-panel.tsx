/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

"use client";

import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/common/lib/utils";

/**
 * A filter bar in the shop style: what's always in view (`bar`, e.g. search) plus a "Filters" button
 * that shows or hides the rest (`children`). Hidden filters stay in the form, so the values in the URL
 * keep applying; the panel just isn't taking room. `count` badges the button with how many are set.
 */
export function FilterPanel({ bar, after, count, children, alignEnd = false }: { bar: React.ReactNode; after?: React.ReactNode; count: number; children: React.ReactNode; alignEnd?: boolean }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <div className="flex flex-col gap-3">
      {/* alignEnd: a bar whose fields carry a label above (e.g. "Period") lines everything up along the bottom. */}
      <div className={cn("flex flex-wrap gap-2", alignEnd ? "items-end" : "items-center")}>
        {bar}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen((o) => !o)}
          className={cn(
            "inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-[13px] font-semibold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
            open ? "border-primary bg-primary/10" : count ? "border-primary/60 text-primary" : "border-input bg-card hover:bg-muted",
          )}
        >
          <SlidersHorizontal aria-hidden="true" className="size-4" />
          Filters
          {count ? <span className="rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground tabular">{count}</span> : null}
          <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", open && "rotate-180")} />
        </button>
        {after}
      </div>
      <div id={panel} hidden={!open}>
        {children}
      </div>
    </div>
  );
}
