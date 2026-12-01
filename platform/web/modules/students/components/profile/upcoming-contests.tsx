/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { cn } from "@/common/lib/utils";
import type { UpcomingContest } from "@/modules/students/upcoming-contests";

/**
 * The next LeetCode contests with a live countdown, as NxtRank showed them: "Next up" first, a running
 * contest as "Live now" with the time left. The clock starts after the page loads (no server/client
 * mismatch); ended contests drop off on their own.
 */

const when = (start: number) =>
  new Date(start * 1000).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

function split(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}

function Unit({ value, unit }: { value: number | null; unit: string }) {
  return (
    <span className="flex min-w-11 flex-col items-center rounded-md bg-muted px-2 py-1.5">
      <span className="text-lg leading-none font-semibold tabular">{value == null ? "--" : String(value).padStart(2, "0")}</span>
      <span className="mt-1 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">{unit}</span>
    </span>
  );
}

function Card({ c, next, now }: { c: UpcomingContest; next: boolean; now: number | null }) {
  const start = c.start * 1000;
  const end = start + c.duration * 1000;
  const live = now != null && now >= start && now < end;
  const t = now == null ? null : split(live ? end - now : start - now);
  return (
    <div className={cn("flex flex-col gap-1 rounded-xl border bg-card px-4 py-3.5", live ? "border-warning-border" : next ? "border-primary ring-1 ring-primary" : "border-border")}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          {live ? "Happening now" : next ? "Next up" : c.type === "biweekly" ? "Biweekly" : "Weekly"}
        </span>
        {live ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-warning">
            <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-warning-strong" />
            LIVE
          </span>
        ) : null}
      </div>
      <a href={`https://leetcode.com/contest/${c.slug}/`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[15px] font-semibold hover:text-primary">
        {c.title}
        <ExternalLink aria-hidden="true" className="size-3.5 text-muted-foreground" />
      </a>
      <span className="text-xs text-muted-foreground tabular">
        {when(c.start)} · {Math.round(c.duration / 60)} min
      </span>
      <div className="mt-2 flex items-center gap-1.5" aria-label={live ? "Time until it ends" : "Time until it starts"}>
        {t && t.d > 0 ? <Unit value={t.d} unit="days" /> : null}
        <Unit value={t?.h ?? null} unit="hrs" />
        <Unit value={t?.m ?? null} unit="mins" />
        <Unit value={t?.s ?? null} unit="secs" />
        <span className="ml-1 text-xs text-muted-foreground">{live ? "left" : "to go"}</span>
      </div>
    </div>
  );
}

export function UpcomingContests({ contests }: { contests: UpcomingContest[] }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  const shown = now == null ? contests : contests.filter((c) => (c.start + c.duration) * 1000 > now);
  if (!shown.length) return null;
  return (
    <section aria-labelledby="upcoming-contests-h" className="flex flex-col gap-2.5">
      <h2 id="upcoming-contests-h" className="text-[15px] font-semibold">
        Upcoming LeetCode contests
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((c, i) => (
          <Card key={c.slug} c={c} next={i === 0} now={now} />
        ))}
      </div>
    </section>
  );
}
