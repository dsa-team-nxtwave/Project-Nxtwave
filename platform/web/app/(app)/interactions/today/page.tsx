import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { FromToFields } from "@/common/components/date-range";
import { QueryInput } from "@/common/components/query-input";
import { LiveForm } from "@/common/components/live-form";
import { PageHeader } from "@/common/components/page-header";
import { Skeleton } from "@/common/ui/skeleton";
import { requireAccess } from "@/common/auth/guard";
import { addDays, formatDate, todayIst } from "@/common/lib/dates";
import { parseRange } from "@/common/lib/range";
import { withParams, type SearchParamsRecord } from "@/common/lib/url";
import { InteractionsTable } from "@/modules/students/components/interactions-table";
import { listInteractions } from "@nxtone/interactions-ui/data";
import { filterLog } from "@nxtone/interactions-ui/lib/log-filter";
import { viewAsScope } from "@nxtone/interactions-ui/view-as-scope";
import { isSupport } from "@nxtone/interactions-ui/lib/types";

export const metadata = { title: "Today's Interactions" };

const PAGE = 100;
const field =
  "h-10 rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
const stepBtn = "inline-flex size-10 items-center justify-center rounded-lg border border-input bg-card hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/**
 * Every interaction for a day (today unless From/To say otherwise): who took it, whose student it
 * was (POC at the time), what was covered and how it went. As on the Interactions page, everyone
 * sees every interaction.
 */
async function TodayContent({ searchParams }: { searchParams: Promise<SearchParamsRecord> }) {
  await connection();
  const user = await requireAccess("/interactions");
  const params = await searchParams;
  const today = todayIst();
  const range = parseRange(params, today, 1);
  const q = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  // Person filters arriving from the Interactions page's "See all" (by = who took it, poc = whose student).
  const takenBy = typeof params.by === "string" && params.by ? params.by : null;
  const poc = typeof params.poc === "string" && params.poc ? params.poc : null;

  // Every interaction is visible to everyone (read-only).
  // View as an instructor or coach: only their interactions, as on the Interactions page.
  const { rows: all } = await viewAsScope(user, await listInteractions({}));
  // Date order (the Date header's arrow): newest first unless ?sort=asc. The whole list is sorted before paging.
  const dir: "asc" | "desc" = params.sort === "asc" ? "asc" : "desc";
  const sign = dir === "asc" ? 1 : -1;
  const rows = filterLog(all, { from: range.from, to: range.to, q, takenBy, poc }).sort(
    (a, b) => sign * (a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)),
  );

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE));
  const page = Math.min(Math.max(1, Number(params.page) || 1), pageCount);
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const support = rows.filter(isSupport).length;

  const isToday = range.from === today && range.to === today;
  const dates = range.from === range.to ? formatDate(range.from) : `${formatDate(range.from)} – ${formatDate(range.to)}`;
  const exportHref = withParams("/api/logs/interactions/export", {}, { from: range.from, to: range.to, q: q.trim() || null, by: takenBy, poc });
  // ‹ › next to the dates: the same length of range, just before or just after (never past today).
  const shift = (to: string) => withParams("/interactions/today", params, { from: addDays(to, -(range.days - 1)), to, page: null });
  const prevHref = shift(addDays(range.from, -1));
  const nextHref = range.to < today ? shift(addDays(range.to, range.days) > today ? today : addDays(range.to, range.days)) : null;
  const step = range.days === 1 ? "day" : `${range.days} days`;

  return (
    <>
      <PageHeader
        title={isToday ? "Today's interactions" : "Interactions by date"}
        description={`${dates} · ${rows.length.toLocaleString("en-IN")} record${rows.length === 1 ? "" : "s"}${support ? ` · ${support} taken by a support POC` : ""}. Every instructor. Pick From and To to see a longer period.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/interactions" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-input bg-card px-3.5 text-sm font-semibold hover:bg-muted">
              <ArrowLeft aria-hidden="true" className="size-4" />
              All interactions
            </Link>
            <a href={exportHref} download className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-input bg-card px-3.5 text-sm font-semibold hover:bg-muted">
              <Download aria-hidden="true" className="size-4" />
              {isToday ? "Export today (CSV)" : "Export (CSV)"}
            </a>
          </div>
        }
      />

      <LiveForm className="flex flex-wrap items-end gap-3" aria-label="Filter interactions">
        <label className="flex min-w-64 flex-1 flex-col gap-1 text-xs font-medium text-muted-foreground">
          Search
          <QueryInput value={q} placeholder="Student, NIAT ID, POC, taken by, topics or remarks" className={`${field} w-full`} />
        </label>
        <FromToFields from={range.from} to={range.to} today={today} />
        <div className="flex gap-1" role="group" aria-label="Move the dates">
          <Link href={prevHref} title={`Previous ${step}`} aria-label={`Previous ${step}`} className={stepBtn}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </Link>
          {nextHref ? (
            <Link href={nextHref} title={`Next ${step}`} aria-label={`Next ${step}`} className={stepBtn}>
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          ) : (
            <span aria-disabled="true" title="Already at today" className={`${stepBtn} pointer-events-none opacity-40`}>
              <ChevronRight aria-hidden="true" className="size-4" />
            </span>
          )}
        </div>
        {/* Keep the person filters when the dates or search change (the form only sends its own fields). */}
        {takenBy ? <input type="hidden" name="by" value={takenBy} /> : null}
        {poc ? <input type="hidden" name="poc" value={poc} /> : null}
        {dir === "asc" ? <input type="hidden" name="sort" value="asc" /> : null}
        {!isToday ? (
          <Link href="/interactions/today" className="flex h-10 items-center px-2 text-sm font-semibold text-primary hover:text-accent-strong">
            Back to today
          </Link>
        ) : null}
      </LiveForm>

      {takenBy || poc ? (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-muted-foreground">Only:</span>
          {[
            poc ? { label: `${poc}'s students`, drop: { poc: null } } : null,
            takenBy ? { label: `taken by ${takenBy}`, drop: { by: null } } : null,
          ]
            .filter((f) => f !== null)
            .map((f) => (
              <Link
                key={f.label}
                href={withParams("/interactions/today", params, f.drop)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 font-semibold hover:bg-muted"
                aria-label={`Remove filter: ${f.label}`}
              >
                {f.label}
                <span aria-hidden="true" className="text-muted-foreground">
                  ✕
                </span>
              </Link>
            ))}
        </div>
      ) : null}

      <InteractionsTable
        rows={shown}
        dateSort={{ dir, href: withParams("/interactions/today", params, { sort: dir === "asc" ? null : "asc", page: null }) }}
        caption={`Interactions ${dates}`}
        empty={{
          title: `No interactions for ${dates}`,
          description: q.trim() ? "Nothing matches the search. Clear it or pick other dates." : "Pick From and To above to look at other days.",
        }}
      />

      {pageCount > 1 ? (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={withParams("/interactions/today", params, { page: page - 1 > 1 ? page - 1 : null })} className="font-semibold text-primary">
              ← Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Page {page} of {pageCount} · {(page - 1) * PAGE + 1}–{Math.min(page * PAGE, rows.length)} of {rows.length.toLocaleString("en-IN")}
          </span>
          {page < pageCount ? (
            <Link href={withParams("/interactions/today", params, { page: page + 1 })} className="font-semibold text-primary">
              Next →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </>
  );
}

export default function TodayInteractionsPage({ searchParams }: PageProps<"/interactions/today">) {
  return (
    <Suspense fallback={<Skeleton className="h-[560px] rounded-xl" />}>
      <TodayContent searchParams={searchParams} />
    </Suspense>
  );
}
