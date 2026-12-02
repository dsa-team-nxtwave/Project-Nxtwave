/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import Link from "next/link";
import { addDays, isRealDate } from "@/common/lib/dates";
import { cn } from "@/common/lib/utils";

/*
 * A period for a report: quick choices (Today, 7 / 30 / 90 days) or Custom from–to. Plain links and a
 * GET form (no script), so it works in server pages and costs no extra calls. The page reads it back
 * with readPeriod().
 */

export type Period = { from: string; to: string; days: number; preset: number | null; label: string };

const MAX_DAYS = 400;
const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const show = (ymd: string) => dayFmt.format(new Date(`${ymd}T00:00:00Z`));
const span = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** The period in the URL (?days=7, or ?from=…&to=…), else `fallback` days ending today (IST). */
export function readPeriod(params: Record<string, string | string[] | undefined>, today: string, presets: readonly number[], fallback: number): Period {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const from = one(params.from);
  const to = one(params.to);
  if (isRealDate(from) && isRealDate(to) && from <= to && to <= today && span(from, to) <= MAX_DAYS) {
    return { from, to, days: span(from, to), preset: null, label: from === to ? show(from) : `${show(from)} – ${show(to)}` };
  }
  const asked = Number(one(params.days));
  const days = presets.includes(asked) ? asked : fallback;
  return { from: addDays(today, -(days - 1)), to: today, days, preset: days, label: days === 1 ? "Today" : `Last ${days} days` };
}

/** A custom from–to in the URL, or null (for pages whose default isn't a period, e.g. the latest contests). */
export function readCustomPeriod(params: Record<string, string | string[] | undefined>, today: string): Period | null {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return one(params.from) && one(params.to) ? (() => {
    const p = readPeriod(params, today, [], 1);
    return p.preset === null ? p : null;
  })() : null;
}

/**
 * Quick choices and Custom from–to. `keep`: other URL params to carry along (the tab, a scope …).
 * `latest`: a first choice with no period at all (its label), selected when `period` is null.
 */
export function PeriodPicker({
  period,
  basePath,
  keep,
  presets,
  today,
  latest,
}: {
  period: Period | null;
  basePath: string;
  keep: Record<string, string>;
  presets: readonly number[];
  today: string;
  latest?: string;
}) {
  const href = (extra: Record<string, string>) => `${basePath}?${new URLSearchParams({ ...keep, ...extra }).toString()}`;
  const chip = "rounded-full border px-3 py-1 text-[13px] font-medium";
  const on = "border-primary bg-primary/10 text-primary";
  const off = "border-border text-muted-foreground hover:text-foreground";
  const field = "h-8 rounded-lg border border-input bg-background px-2 text-[13px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <nav aria-label="Period" className="flex flex-wrap items-center gap-1.5">
        {latest ? (
          <Link href={href({})} scroll={false} aria-current={period === null ? "page" : undefined} className={cn(chip, period === null ? on : off)}>
            {latest}
          </Link>
        ) : null}
        {presets.map((d) => (
          <Link key={d} href={href({ days: String(d) })} scroll={false} aria-current={period?.preset === d ? "page" : undefined} className={cn(chip, period?.preset === d ? on : off)}>
            {d === 1 ? "Today" : `${d} days`}
          </Link>
        ))}
      </nav>
      <form method="get" action={basePath} className={cn("flex flex-wrap items-center gap-1.5 rounded-full border px-2 py-1", period && period.preset === null ? "border-primary bg-primary/5" : "border-border")}>
        {Object.entries(keep).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <span className="pl-1 text-[13px] font-medium text-muted-foreground">Custom</span>
        <label className="sr-only" htmlFor="period-from">
          From
        </label>
        <input id="period-from" type="date" name="from" required defaultValue={period?.from ?? ""} max={today} className={field} />
        <span aria-hidden="true" className="text-muted-foreground">
          –
        </span>
        <label className="sr-only" htmlFor="period-to">
          To
        </label>
        <input id="period-to" type="date" name="to" required defaultValue={period?.to ?? ""} max={today} className={field} />
        <button type="submit" className="h-8 rounded-full bg-primary px-3 text-[13px] font-medium text-primary-foreground hover:bg-primary/85">
          Apply
        </button>
      </form>
      <span className="text-[13px] text-muted-foreground">Showing {period?.label ?? latest}</span>
    </div>
  );
}
