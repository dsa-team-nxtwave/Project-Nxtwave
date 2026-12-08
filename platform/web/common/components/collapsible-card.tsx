/*

Author : Rajveer Sharma
Date : 08 Dec 2026
@ Nxtwave

*/

"use client";

import { useEffect, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/common/lib/utils";

/**
 * A SectionCard that folds: a horizontal bar (title and description on the left, an arrow on the right) that
 * opens its content like a dropdown. Closed unless `defaultOpen`. With an `id`, a link to "#id" (e.g. a page
 * or day link pointing at it) opens it, on arrival and on any later click. Once opened or closed by hand it
 * stays that way while the page's filters change.
 */
export function CollapsibleCard({
  id,
  title,
  description,
  children,
  defaultOpen = false,
  className,
  bodyClassName,
}: {
  id?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  bodyClassName?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Not a controlled prop: React would close it again on every new render of the page.
    if (defaultOpen || (id && window.location.hash === `#${id}`)) el.open = true;
    if (!id) return;
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (link && link.getAttribute("href")?.endsWith(`#${id}`)) el.open = true;
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
    // Only on mount: later changes come from the person.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <details ref={ref} id={id} className={cn("group min-w-0 scroll-mt-6 rounded-xl border border-border bg-card", className)}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 py-4 hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-col">
          <span className="text-base font-semibold">{title}</span>
          {description ? <span className="text-[13px] text-muted-foreground">{description}</span> : null}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <span className="group-open:hidden">Show</span>
          <span className="hidden group-open:inline">Hide</span>
          <ChevronDown aria-hidden="true" className="size-5 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className={cn("border-t border-border px-5 py-4", bodyClassName)}>{children}</div>
    </details>
  );
}
