/*

Author : Rajveer Sharma
Date : 16 Nov 2026
@ Nxtwave

*/

import Link from "next/link";
import { CollapsibleCard } from "@/common/components/collapsible-card";
import { EmptyState } from "@/common/components/empty-state";
import { formatDate } from "@/common/lib/dates";
import { coveredLabel, isSupport, STATUS_LABEL, type Interaction } from "@nxtone/interactions-ui/lib/types";
import { RecentLogsTable, type RecentRow } from "@nxtone/interactions-ui/components/recent-logs-table";

/** The fields the table shows (interactions can carry long transcripts, which never go to the browser). */
const toRow = (it: Interaction, codeRoom: string | null, linkStudent: boolean): RecentRow => ({
  id: it.id,
  date: formatDate(it.date),
  ymd: it.date,
  niatId: it.niatId,
  studentName: it.studentName,
  linkStudent,
  round: it.round,
  takenBy: it.takenBy,
  supportFor: isSupport(it) ? it.pocAtTime : null,
  covered: `Level ${it.level} · ${coveredLabel(it.topics, it.subtopics)}`,
  questions: it.questions.length,
  offRoadmap: it.questions.filter((q) => q.offRoadmap).length,
  status: STATUS_LABEL[it.status],
  tone: it.status === "Cleared" ? "accent" : it.status === "Need to Revisit" ? "danger" : "neutral",
  rating: it.rating,
  codeRoom,
  edited: it.edited ?? null,
});

/**
 * Every interaction in the page's period and filters, newest first, a page at a time. The page picks the period
 * (its dropdown or custom dates), so there is no separate "today" list.
 * `rows`: this page's rows. `total`: all rows in the period. `pages`: the page number, how many, rows per page, a link to any page.
 * `codeRooms`: interaction id → code room saved with it. `actions`: per interaction id, the control at the end of its
 * row (the Inspect button). `filtered`: the filters are narrowing the list (an empty list says so).
 */
export function RecentLogs({
  id,
  period,
  rows,
  total,
  pages,
  exportHref,
  codeRooms = {},
  actions = {},
  canOpenStudent = () => false,
  filtered = false,
}: {
  id?: string;
  period: string;
  rows: Interaction[];
  total: number;
  pages: { page: number; count: number; size: number; href: (page: number) => string };
  exportHref: string;
  codeRooms?: Record<string, string>;
  actions?: Record<string, React.ReactNode>;
  /** Whether the viewer may open this student's profile (their name then links to it). */
  canOpenStudent?: (niatId: string) => boolean;
  filtered?: boolean;
}) {
  const n = (v: number) => v.toLocaleString("en-IN");
  const first = (pages.page - 1) * pages.size + 1;
  const pageLink = "font-semibold text-primary hover:text-accent-strong";
  return (
    <CollapsibleCard
      id={id}
      title="Interactions"
      description={`${period} · ${n(total)} ${total === 1 ? "interaction" : "interactions"}${pages.count > 1 ? ` · showing ${n(first)}–${n(first + rows.length - 1)}` : ""}`}
      className="overflow-hidden"
      bodyClassName="px-0 py-0"
    >
      {/* Export sits inside: a link in the bar would also open and close it. */}
      <div className="flex justify-end border-b border-border px-5 py-3">
        <a href={exportHref} download className="flex min-h-9 items-center rounded-lg border border-input bg-card px-3 text-[13px] font-semibold hover:bg-muted">
          Export CSV
        </a>
      </div>
      {rows.length ? (
        <RecentLogsTable rows={rows.map((it) => toRow(it, codeRooms[it.id] ?? null, canOpenStudent(it.niatId)))} actions={actions} own={false} />
      ) : (
        <div className="p-5">
          {filtered ? (
            <EmptyState title="No interactions match these filters" description="Try another period, another instructor or a different search." />
          ) : (
            <EmptyState title="No interactions in this period" description="Pick another period above." />
          )}
        </div>
      )}
      {pages.count > 1 ? (
        <nav aria-label="Interaction pages" className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-[13px]">
          {pages.page > 1 ? (
            <Link href={pages.href(pages.page - 1)} scroll={false} className={pageLink}>
              ← Newer
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground tabular">
            Page {pages.page} of {pages.count}
          </span>
          {pages.page < pages.count ? (
            <Link href={pages.href(pages.page + 1)} scroll={false} className={pageLink}>
              Older →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </CollapsibleCard>
  );
}
