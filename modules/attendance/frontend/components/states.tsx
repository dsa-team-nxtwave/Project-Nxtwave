/*

Author : Rajveer Sharma
Date : 28 Nov 2026
@ Nxtwave

*/

"use client";

import { TriangleAlert } from "lucide-react";
import { EmptyState } from "@/common/components/empty-state";
import { Button } from "@/common/ui/button";
import { Skeleton } from "@/common/ui/skeleton";

/*
 * Loading, error and sticky-bar pieces shared by the DSA attendance screens. They only wrap
 * NxtOne's own EmptyState, Button and Skeleton; "Try again" just calls the query's refetch.
 */

/**
 * A query that failed to load, as a full empty state with a retry.
 * `title` is the screen's own wording ("Couldn't load terms"); `onRetry` is usually `() => q.refetch()`.
 */
export function LoadError({ title, error, onRetry }: { title: string; error: Error; onRetry: () => void }) {
  return (
    <div role="alert">
      <EmptyState
        icon={TriangleAlert}
        title={title}
        description={error.message}
        action={
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    </div>
  );
}

/** A load error inside a panel or list (where a full empty state would be too big): red text and a retry. */
export function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p role="alert" className="text-sm text-destructive">
        {message}
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/** Placeholder rows while a list loads for the first time (not while placeholderData is shown). */
export function RowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-1.5">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-9 rounded-md" />
      ))}
    </div>
  );
}

/**
 * Dims data that is being replaced. Use with `transition-opacity` and `aria-busy`, keyed on
 * `isPlaceholderData` only, never `isFetching` (that would also dim the screen after every save).
 */
export const STALE_CLASS = "opacity-60";

/** The sticky bottom action bar that closes a card (p-5 / rounded-xl): Mark hall's save bar, the imports' Confirm row. */
export const STICKY_ACTION_BAR =
  "sticky bottom-0 z-10 -mx-5 -mb-5 mt-1 flex flex-col gap-2 rounded-b-xl border-t border-border bg-card/95 px-5 py-3 backdrop-blur supports-[backdrop-filter]:bg-card/80";
