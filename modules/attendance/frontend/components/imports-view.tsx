/*

Author : Rajveer Sharma
Date : 19 Nov 2026
@ Nxtwave

*/

"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { PageHeader } from "@/common/components/page-header";
import { cn } from "@/common/lib/utils";
import { ExportView } from "./export-view";
import { ImportAttendance } from "./import-attendance";
import { ImportCalendar } from "./import-calendar";
import { ImportStudents } from "./import-students";

type Tab = "students" | "attendance" | "calendar" | "export";
const TABS: { id: Tab; label: string }[] = [
  { id: "students", label: "Import students" },
  { id: "attendance", label: "Import attendance" },
  { id: "calendar", label: "Import calendar" },
  { id: "export", label: "Export" },
];
const isTab = (v: string | null): v is Tab => TABS.some((t) => t.id === v);

/**
 * Attendance data in the Admin panel: the three imports plus the export, one page.
 * The tab lives in `?tab=` (so refresh, shared links and the old redirects land on it). All panels
 * stay mounted, so switching tabs keeps an open preview.
 */
export function ImportsView() {
  const params = useSearchParams();
  const pathname = usePathname();
  const asked = params.get("tab");
  const tab: Tab = isTab(asked) ? asked : "students";
  // Native replaceState (Next keeps useSearchParams in sync): the tab switches at once, with no server
  // round trip and no scroll, as it did when the tab was local state. router.replace would re-render the page.
  const go = (t: Tab) => window.history.replaceState(null, "", t === "students" ? pathname : `${pathname}?tab=${t}`);

  // Arrow keys, Home and End move between tabs (WAI-ARIA tabs pattern); only the current tab is in the Tab order.
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const last = TABS.length - 1;
    const keys: Record<string, number> = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last };
    const next = keys[e.key];
    if (next === undefined) return;
    e.preventDefault();
    go(TABS[next].id);
    document.getElementById(`import-tab-${TABS[next].id}`)?.focus();
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="DSA attendance data"
      />
      <div className="inline-flex max-w-full flex-wrap self-start rounded-lg bg-muted p-0.5" role="tablist" aria-label="Import or export" onKeyDown={onKeyDown}>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`import-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`import-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => go(t.id)}
            className={cn(
              "h-9 rounded-md px-3.5 text-[13px] font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              tab === t.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="import-panel-students" aria-labelledby="import-tab-students" hidden={tab !== "students"}>
        <ImportStudents />
      </div>
      <div role="tabpanel" id="import-panel-attendance" aria-labelledby="import-tab-attendance" hidden={tab !== "attendance"}>
        <ImportAttendance />
      </div>
      <div role="tabpanel" id="import-panel-calendar" aria-labelledby="import-tab-calendar" hidden={tab !== "calendar"}>
        <ImportCalendar />
      </div>
      <div role="tabpanel" id="import-panel-export" aria-labelledby="import-tab-export" hidden={tab !== "export"}>
        <ExportView embedded />
      </div>
    </div>
  );
}
