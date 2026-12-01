/*

Author : Rajveer Sharma
Date : 16 Nov 2026
@ Nxtwave

*/

"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Dropdown } from "@/common/components/dropdown";
import { FilterPanel } from "@/common/components/filter-panel";
import { STANDING_LABEL, STANDINGS } from "@/common/domain/standing";
import { withParams } from "@/common/lib/url";
import { cn } from "@/common/lib/utils";

/** Everything "Clear filters" resets; the sort order stays. */
const FILTER_KEYS = ["q", "college", "section", "hall", "instructor", "level", "standing", "flag", "page"] as const;

type Options = { sections: string[]; halls: string[]; instructors: string[] };

/**
 * Search box (debounced) always in view; the dropdown filters behind a "Filters" button, applied as
 * they're picked and shown as removable chips. All stored in the URL.
 */
export function StudentsFilters({ options, hide = [] }: { options: Options; /** Filters that can't narrow this person's list (an instructor's students share one college, section and hall). */ hide?: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function go(changes: Record<string, string | null>) {
    startTransition(() => router.replace(withParams(pathname, params, changes), { scroll: false }));
  }

  // Anything narrowing the list: a search, a dropdown or a quick filter chip.
  const filtered = q.trim() !== "" || FILTER_KEYS.some((key) => key !== "page" && params.get(key));

  function clearAll() {
    if (timer.current) clearTimeout(timer.current);
    setQ("");
    go(Object.fromEntries(FILTER_KEYS.map((key) => [key, null])));
  }

  function onSearch(value: string) {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ q: value.trim() || null }), 300);
  }

  const selects: { key: string; label: string; all: string; values: { value: string; label: string }[] }[] = [
    { key: "college", label: "College", all: "All", values: ["BITS", "CDU"].map((v) => ({ value: v, label: v })) },
    { key: "section", label: "Section", all: "All", values: options.sections.map((v) => ({ value: v, label: v })) },
    { key: "hall", label: "Hall", all: "All", values: options.halls.map((v) => ({ value: v, label: v })) },
    { key: "instructor", label: "Instructor", all: "All", values: options.instructors.map((v) => ({ value: v, label: v })) },
    { key: "level", label: "Level", all: "All", values: [0, 1, 2, 3, 4, 5, 6, 7].map((v) => ({ value: String(v), label: `Level ${v}` })) },
    { key: "standing", label: "Standing", all: "All", values: STANDINGS.map((v) => ({ value: v, label: STANDING_LABEL[v] })) },
  ].filter((select) => !hide.includes(select.key));

  // Applied dropdown filters, each removable on its own (the quick-filter chips show their own state).
  const applied = selects
    .map((select) => {
      const value = params.get(select.key);
      if (!value) return null;
      const label = select.values.find((v) => v.value === value)?.label ?? value;
      return { key: select.key, text: select.key === "level" ? label : `${select.label}: ${label}` };
    })
    .filter((a): a is { key: string; text: string } => a !== null);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3.5" aria-busy={pending}>
      <FilterPanel
        count={applied.length}
        bar={
          <span className="relative w-full max-w-96 min-w-60 flex-[1_1_260px]">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={q}
              onChange={(event) => onSearch(event.target.value)}
              aria-label="Search name or NIAT ID"
              placeholder="Search name or NIAT ID"
              className="h-10 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            />
          </span>
        }
        after={
          filtered ? (
            <button type="button" onClick={clearAll} className="text-[13px] font-semibold text-primary hover:text-accent-strong focus-visible:underline focus-visible:outline-none">
              Clear all
            </button>
          ) : null
        }
      >
        <div className="grid gap-3 rounded-xl border border-border bg-surface-subtle p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {selects.map((select) => (
            <label key={select.key} className="flex min-w-0 flex-col gap-1 text-xs font-medium text-muted-foreground">
              {select.label}
              <Dropdown
                value={params.get(select.key) ?? ""}
                onValueChange={(value) => go({ [select.key]: value || null })}
                options={[{ value: "", label: select.all }, ...select.values]}
                searchPlaceholder={`Search ${select.label.toLowerCase()}s…`}
                // A picked filter is tinted, so a narrowed list shows at a glance.
                className={cn("w-full", params.get(select.key) && "border-primary/60 text-primary")}
              />
            </label>
          ))}
        </div>
      </FilterPanel>
      {applied.length ? (
        <ul aria-label="Applied filters" className="flex flex-wrap gap-1.5">
          {applied.map((a) => (
            <li key={a.key}>
              <button
                type="button"
                onClick={() => go({ [a.key]: null })}
                aria-label={`Remove filter ${a.text}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 pr-2 pl-3 text-[13px] font-medium hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {a.text}
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function StudentsFiltersFallback() {
  return <div className="h-[68px] rounded-xl border border-border bg-card" aria-hidden="true" />;
}
