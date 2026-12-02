/*

Author : soumya ranjan sahoo
Date : 30 Nov 2026
@ Nxtwave

*/

import { Building2, Flag, Gem, GraduationCap, Layers, ListChecks, Map as MapIcon, User } from "lucide-react";
import Link from "next/link";
import { STANDING_LABEL, type Standing } from "@/common/domain/standing";
import { addDays, todayIst } from "@/common/lib/dates";
import { cleanNote } from "@/common/lib/question-text";
import { cn } from "@/common/lib/utils";
import type { StudentDetail } from "@/modules/students/data";
import { RoadmapExplorer, type RoadmapColumn } from "@/modules/students/components/profile/roadmap-explorer";
import type { Interaction } from "@nxtone/interactions-ui/lib/types";

/**
 * The staff Student page's top half (hybrid of the senior's design and the old page): header with
 * where the student is, stat cards, the level-by-level roadmap and an interaction activity heatmap.
 * All of it is drawn from data the page already loads (the student's detail and their interactions).
 */

const DAY_MS = 86_400_000;
const ymdTime = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getTime();
const daysBetween = (from: string, to: string) => Math.round((ymdTime(to) - ymdTime(from)) / DAY_MS);
/** "Wed, 11 Nov 2026". */
export const longDate = (ymd: string) =>
  new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** "26 Oct". */
const shortDay = (ymd: string) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

const STANDING_DOT: Record<Standing, string> = {
  pending: "bg-muted-foreground",
  in_progress: "bg-chart-4",
  revisit: "bg-destructive",
  cleared: "bg-primary",
};

// ---------------------------------------------------------------- header

export function HybridHeader({
  d,
  stepLabel,
  logHref,
  title,
  action,
  batch,
}: {
  d: StudentDetail;
  stepLabel: string | null;
  logHref: string | null;
  /** Instead of the name (the student's own page: "Hi, …"). */
  title?: string;
  /** The page's main action, top right (the student's own page: Raise request). */
  action?: React.ReactNode;
  /** Their DSA batch ("Titan · Batch 1"), when they're in one. */
  batch?: string | null;
}) {
  const s = d.student;
  const step = d.snapshot.step;
  const where: { icon: typeof Layers; label: string; value: React.ReactNode }[] = [
    { icon: Layers, label: "Level", value: `Level ${s.level}` },
    { icon: MapIcon, label: "Topic", value: s.subtopic ? `${s.topic} › ${s.subtopic}` : s.topic },
    { icon: ListChecks, label: "Step", value: s.level > 0 && step ? `${step}${stepLabel ? ` ${stepLabel}` : ""}` : "—" },
    {
      icon: Flag,
      label: "Standing",
      value: (
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className={cn("size-2 rounded-full", STANDING_DOT[s.standing])} />
          {STANDING_LABEL[s.standing]}
        </span>
      ),
    },
  ];
  const main =
    action ??
    (logHref ? (
      <Link href={logHref} className="flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/85">
        Log interaction
      </Link>
    ) : null);
  return (
    <section aria-label="Student profile" className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span aria-hidden="true" className="hidden size-14 shrink-0 items-center justify-center rounded-2xl bg-accent font-heading text-lg font-semibold text-accent-strong sm:flex">
            {s.name
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0])
              .join("")
              .toUpperCase()}
          </span>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[28px] leading-tight font-semibold">{title ?? s.name}</h1>
              <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs font-medium text-muted-foreground">{s.niatId}</span>
              {batch ? (
                <span title="DSA batch" className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-strong">
                  <Gem aria-hidden="true" className="size-3.5" />
                  {batch}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-sidebar-foreground">
              <span className="flex items-center gap-1.5">
                <GraduationCap aria-hidden="true" className="size-4 text-muted-foreground" />
                {s.college} · {s.section}
              </span>
              {s.hall ? (
                <span className="flex items-center gap-1.5">
                  <Building2 aria-hidden="true" className="size-4 text-muted-foreground" />
                  {s.hall}
                </span>
              ) : null}
              <span className="flex items-center gap-1.5" title="Assigned instructor (POC)">
                <User aria-hidden="true" className="size-4 text-muted-foreground" />
                <span>
                  <span className="text-muted-foreground">POC </span>
                  {s.instructor}
                </span>
              </span>
            </div>
          </div>
        </div>
        {main ? <div className="flex flex-wrap items-center gap-2">{main}</div> : null}
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {where.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-muted/50 px-4 py-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Icon aria-hidden="true" className="size-3.5" />
              {label}
            </dt>
            <dd className="text-[15px] leading-snug font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ---------------------------------------------------------------- what to work on next (the student's own page)

/**
 * For the student: where their last interaction left them and what to do before the next one (its
 * action items and improvement areas), plus reminders when attendance, a weekly test or the gap since
 * the last interaction need attention.
 */
export function NextSteps({ d, interactions }: { d: StudentDetail; interactions: Interaction[] }) {
  const s = d.student;
  const latest = interactions[0];
  const today = todayIst();
  const covered = latest ? (latest.subtopics.length ? latest.subtopics : latest.topics).join(", ") : "";
  const when = latest ? longDate(latest.date) : "";
  const headline = !latest
    ? `No interactions yet. ${s.instructor && s.instructor !== "Unassigned" ? `${s.instructor} will` : "Your instructor will"} take your first one at Level ${s.level}.`
    : latest.status === "Cleared"
      ? `You cleared your last interaction${covered ? ` on ${covered}` : ""} (${when}). Keep going: your instructor will take you to the next step.`
      : latest.status === "Need to Revisit"
        ? `Your last interaction${covered ? ` on ${covered}` : ""} (${when}) needs a revisit. Work on the points below before your next one.`
        : `Your last interaction${covered ? ` on ${covered}` : ""} (${when}) is in progress. Keep practising the points below.`;
  const reminders: string[] = [];
  const att = d.snapshot.attendance30d;
  if (att !== null && att < 75) reminders.push(`DSA attendance is ${att}% over 30 days (75% needed)${d.attendance.daysTo75 ? `: attend the next ${plural(d.attendance.daysTo75, "class")} to get back to 75%` : ""}.`);
  const test = d.snapshot.latestTest;
  if (test !== null && test < d.tests.passMark) reminders.push(`Your latest weekly test is ${test}/${d.tests.max}, below the pass mark of ${d.tests.passMark}.`);
  if (latest) {
    const gap = daysBetween(latest.date, today);
    if (gap >= 14) reminders.push(`Your last interaction was ${plural(gap, "day")} ago. Ask your instructor for the next one.`);
  }
  const boxes: [string, string, string][] = latest
    ? (
        [
          ["Action items", latest.actionItems, "border-primary/30 bg-primary/5"],
          ["Improvement areas", latest.improvementAreas, "border-warning-border bg-warning-soft/60"],
        ] as [string, string, string][]
      ).filter(([, text]) => text.trim())
    : [];
  return (
    <section aria-labelledby="next-h" className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="next-h" className="text-lg font-semibold">
          What to Work on Next
        </h2>
        <p className="text-sm leading-relaxed text-sidebar-foreground">{headline}</p>
      </div>
      {boxes.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {boxes.map(([title, text, cls]) => (
            <div key={title} className={cn("flex flex-col gap-1.5 rounded-xl border px-4 py-3.5", cls)}>
              <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{title}</span>
              <p className="text-sm leading-relaxed whitespace-pre-line text-foreground/85">{cleanNote(text)}</p>
            </div>
          ))}
        </div>
      ) : null}
      {reminders.length ? (
        <ul className="flex flex-col gap-2">
          {reminders.map((r) => (
            <li key={r} className="rounded-xl border border-warning-border bg-warning-soft px-4 py-2.5 text-[13px] font-medium text-warning">
              {r}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------- stat cards

/** `student`: on the student portal the cards link to its own pages instead of sections further down. */
export function StatCards({ d, interactions, student = false }: { d: StudentDetail; interactions: Interaction[]; student?: boolean }) {
  const today = todayIst();
  const n = interactions.length;
  const count = (status: Interaction["status"]) => interactions.filter((it) => it.status === status).length;
  const pct = (v: number) => (n ? `${Math.round((v / n) * 100)}% of sessions` : "No sessions yet");
  const dates = interactions.map((it) => it.date).sort();
  const last = dates.at(-1);
  const ago = last ? daysBetween(last, today) : null;
  const avg = n ? Math.round((interactions.reduce((sum, it) => sum + it.rating, 0) / n) * 10) / 10 : null;
  const att = d.snapshot.attendance30d;
  const test = d.snapshot.latestTest;
  const cards: { label: string; value: React.ReactNode; sub: string; warn?: boolean; href?: string }[] = [
    { label: "Interactions", value: n, sub: n ? `${longDate(dates[0])} → ${longDate(dates.at(-1)!)}` : "None logged yet", href: student ? "/me/interactions" : "#interactions" },
    { label: "Cleared", value: count("Cleared"), sub: pct(count("Cleared")) },
    { label: "Needs revisit", value: count("Need to Revisit"), sub: pct(count("Need to Revisit")), warn: count("Need to Revisit") > 0 },
    { label: "In progress", value: count("In Progress"), sub: pct(count("In Progress")) },
    {
      label: "Average rating",
      value: avg === null ? "—" : (
        <>
          {avg}
          <span className="text-base font-medium text-muted-foreground">/5</span>
        </>
      ),
      sub: n ? `Over ${plural(n, "session")}` : "No sessions yet",
    },
    { label: "Last session", value: ago === null ? "—" : ago === 0 ? "Today" : `${ago}d`, sub: ago === null ? "Never" : ago === 0 ? longDate(last!) : "days ago", warn: ago !== null && ago >= 14 },
    {
      label: "DSA attendance",
      value: att === null ? "—" : `${att}%`,
      sub: att === null ? "Nothing marked in 30 days" : "Last 30 days",
      warn: att !== null && att < 75,
      href: student ? "/me/attendance" : "#attendance",
    },
    {
      label: "Latest weekly test",
      value: test === null ? "—" : (
        <>
          {test}
          <span className="text-base font-medium text-muted-foreground">/{d.tests.max}</span>
        </>
      ),
      sub: test === null ? "No results yet" : `Pass mark ${d.tests.passMark}`,
      warn: test !== null && test < d.tests.passMark,
      href: student ? "/me/tests" : "#tests",
    },
  ];
  return (
    <section aria-label="At a glance" className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {cards.map((c) => {
        const body = (
          <>
            <span className="text-xs font-medium text-muted-foreground">{c.label}</span>
            <span className={cn("font-heading text-[28px] leading-tight font-semibold tabular", c.warn && "text-warning")}>{c.value}</span>
            <span className="truncate text-xs text-muted-foreground">{c.sub}</span>
          </>
        );
        const cls = "flex min-w-0 flex-col gap-1 rounded-2xl border border-border bg-card px-5 py-4";
        return c.href ? (
          <Link key={c.label} href={c.href} className={cn(cls, "transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none")}>
            {body}
          </Link>
        ) : (
          <div key={c.label} className={cls}>
            {body}
          </div>
        );
      })}
    </section>
  );
}

// ---------------------------------------------------------------- roadmap

const TOPIC_DOT: Record<string, string> = {
  cleared: "bg-primary",
  current: "border-2 border-primary bg-primary/30",
  covered: "border-2 border-primary bg-transparent",
  "not-started": "bg-muted-foreground/30",
};

export function Roadmap({ d, interactions }: { d: StudentDetail; interactions: Interaction[] }) {
  const levels = d.progress.explore?.levels ?? [];
  if (!levels.length) return null;
  const s = d.student;
  const byLevel = new Map<number, string[]>();
  for (const it of interactions) byLevel.set(it.level, [...(byLevel.get(it.level) ?? []), it.date]);
  for (const v of byLevel.values()) v.sort();
  const firstAtOrAbove = (level: number) =>
    interactions
      .filter((it) => it.level > level)
      .map((it) => it.date)
      .sort()[0];

  const cleared = levels.filter((l) => l.state === "cleared").length;
  const total = levels.length;
  const started = interactions.map((it) => it.date).sort()[0] ?? null;
  const toGo = levels.filter((l) => l.state === "future").length;
  // "cleared Level 1 in 7 days": from its first interaction to the first one at a higher level.
  const clearedIn = levels
    .filter((l) => l.state === "cleared")
    .map((l) => {
      const from = byLevel.get(l.level)?.[0];
      const to = firstAtOrAbove(l.level);
      return from && to ? { level: l.level, days: Math.max(1, daysBetween(from, to)) } : null;
    })
    .filter((x): x is { level: number; days: number } => !!x);
  const percent = total ? Math.round((cleared / total) * 100) : 0;
  const lastLevel = levels.at(-1)!.level;
  const nextUp = levels.find((l) => l.state === "future")?.level;

  // The columns for the clickable Roadmap (roadmap-explorer.tsx), worked out here on the server.
  const columns: RoadmapColumn[] = levels.map((l) => {
    const dates = byLevel.get(l.level) ?? [];
    const isCurrent = l.state === "current";
    const isCleared = l.state === "cleared";
    return {
      level: l.level,
      state: l.state,
      status: isCleared ? "Completed" : isCurrent ? "You are here" : l.level === nextUp ? "Up next" : "Ahead",
      isLast: l.level === lastLevel,
      canOpen: l.state !== "future" || dates.length > 0,
      topics: l.topics.map((t) => ({ name: t.name, state: t.state })),
      footer:
        isCleared || isCurrent
          ? [
              `${l.topics.filter((t) => t.state === "cleared").length}/${l.topics.length} topics · ${plural(dates.length, "session")}`,
              ...(dates.length ? [dates[0] === dates.at(-1) ? shortDay(dates[0]) : `${shortDay(dates[0])} – ${shortDay(dates.at(-1)!)}`] : []),
            ]
          : [],
    };
  });
  // Level history, shown beside the chosen level's detail.
  const history = d.progress.levelHistory.length ? (
    <div className="flex flex-col gap-2">
      <h3 className="text-[15px] font-semibold">Level History</h3>
      <ol className="flex flex-col gap-2.5">
        {d.progress.levelHistory.map((h, i) => (
          <li key={`${h.change}-${h.date}`} className="flex gap-2.5">
            <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", i === 0 ? "bg-chart-4" : "bg-muted-foreground/40")} aria-hidden="true" />
            <span>
              <span className="text-sm font-medium">{h.change}</span> <span className="text-[13px] text-muted-foreground">· {h.date}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  ) : null;

  return (
    <section id="roadmap" aria-labelledby="roadmap-h" className="flex scroll-mt-20 flex-col gap-4 rounded-2xl border border-border bg-card px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="roadmap-h" className="text-lg font-semibold">
            DSA Progress
          </h2>
          <p className="text-[13px] text-sidebar-foreground">
            {[
              started ? (
                <span key="s">
                  Started <b className="font-medium text-foreground">{shortDay(started)}</b>
                </span>
              ) : (
                <span key="s">No interactions yet</span>
              ),
              ...clearedIn.map((c) => (
                <span key={c.level}>
                  cleared <b className="font-medium text-foreground">Level {c.level}</b> in {plural(c.days, "day")}
                </span>
              )),
              <span key="now">
                now on <b className="font-medium text-foreground">Level {s.level}</b>, {s.topic}
                {s.level > 0 && d.snapshot.step ? `, step ${d.snapshot.step}` : ""}
              </span>,
              toGo ? <span key="go">{plural(toGo, "level")} to go</span> : null,
            ]
              .filter(Boolean)
              .flatMap((part, i) => (i ? [" · ", part] : [part]))}
          </p>
        </div>
        <div className="flex w-full max-w-64 flex-col gap-1.5">
          <div className="flex items-baseline justify-between text-xs text-muted-foreground">
            <span>
              {cleared} of {total} levels complete
            </span>
            <span className="font-medium text-foreground tabular">{percent}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Levels complete">
            <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
          </div>
        </div>
      </div>

      <RoadmapExplorer columns={columns} explore={d.progress.explore!} history={history} />
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Topics:</span>
        {[
          ["cleared", "cleared"],
          ["current", "in progress"],
          ["covered", "attempted"],
          ["not-started", "not started"],
        ].map(([k, label]) => (
          <span key={k} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn("size-2 rounded-full", TOPIC_DOT[k])} />
            {label}
          </span>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- activity heatmap

// A year of weeks, drawn like GitHub's contribution graph: small squares that scale with the card.
const WEEKS = 52;
const SHADE = ["bg-muted", "bg-blue-200 dark:bg-blue-900", "bg-blue-400 dark:bg-blue-700", "bg-blue-600 dark:bg-blue-500", "bg-blue-800 dark:bg-blue-300"];

export function ActivityHeatmap({ interactions }: { interactions: Interaction[] }) {
  const today = todayIst();
  const perDay = new Map<string, number>();
  for (const it of interactions) perDay.set(it.date, (perDay.get(it.date) ?? 0) + 1);
  // Columns are weeks (Sunday first), the last one holding today.
  const lastSunday = addDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay());
  const firstSunday = addDays(lastSunday, -7 * (WEEKS - 1));
  const weeks = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(firstSunday, w * 7 + d)));
  const inWindow = [...perDay.entries()].filter(([day]) => day >= firstSunday && day <= today);
  const total = inWindow.reduce((n, [, c]) => n + c, 0);
  const monthOf = (ymd: string) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  // A month's name over the week it starts in; the first column only when that month runs on for a while (no overlap).
  const monthLabel = (i: number) =>
    i === 0 ? (monthOf(weeks[0][0]) === monthOf(weeks[2][0]) ? monthOf(weeks[0][0]) : "") : monthOf(weeks[i][0]) !== monthOf(weeks[i - 1][0]) ? monthOf(weeks[i][0]) : "";
  return (
    <section id="activity" aria-labelledby="activity-h" className="flex scroll-mt-20 flex-col gap-3 rounded-2xl border border-border bg-card px-5 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="activity-h" className="text-lg font-semibold">
          Interaction Activity
        </h2>
        <span className="text-[13px] text-muted-foreground">
          <b className="font-medium text-foreground">{total}</b> {total === 1 ? "interaction" : "interactions"} on <b className="font-medium text-foreground">{inWindow.length}</b>{" "}
          {inWindow.length === 1 ? "day" : "days"} in the last year
        </span>
      </div>
      {/* Narrow screens scroll it sideways, starting at the newest weeks (right to left scroll origin, the grid itself left to right). */}
      <div className="overflow-x-auto [direction:rtl]">
        {/* Square cells: the 52 week columns share the width (at least 10px each; narrower screens scroll). */}
        <div className="grid w-full min-w-[620px] gap-[3px] [direction:ltr]" style={{ gridTemplateColumns: `auto repeat(${WEEKS}, minmax(10px, 1fr))` }}>
          <span />
          {weeks.map((w, i) => (
            <span key={w[0]} className="overflow-visible text-[11px] leading-4 whitespace-nowrap text-muted-foreground">
              {monthLabel(i)}
            </span>
          ))}
          {DAYS.map((label, d) => (
            <div key={label} className="contents">
              <span className="self-center pr-2 text-[11px] leading-none text-muted-foreground">{d % 2 === 1 ? label : ""}</span>
              {weeks.map((w) => {
                const day = w[d];
                const c = perDay.get(day) ?? 0;
                const future = day > today;
                return (
                  <span
                    key={day}
                    title={future ? undefined : `${longDate(day)} · ${c ? plural(c, "interaction") : "no interactions"}`}
                    className={cn("aspect-square w-full rounded-[3px]", future ? "bg-transparent" : SHADE[Math.min(c, SHADE.length - 1)])}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <p className="sr-only">
        {inWindow.length
          ? inWindow
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([day, c]) => `${longDate(day)}: ${plural(c, "interaction")}`)
              .join(". ")
          : "No interactions in this period."}
      </p>
      <div className="flex items-center justify-end gap-1 text-[11px] text-muted-foreground" aria-hidden="true">
        Less
        {SHADE.map((cls) => (
          <span key={cls} className={cn("size-3 rounded-[3px]", cls)} />
        ))}
        More
      </div>
    </section>
  );
}
