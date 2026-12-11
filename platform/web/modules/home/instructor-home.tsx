/*

Author : Rajveer Sharma
Date : 28 Nov 2026
@ Nxtwave

*/

import Link from "next/link";
import { NotebookPen } from "lucide-react";
import type { SessionUser } from "@/common/auth/roles";
import { getRoster } from "@/common/data/roster";
import { RISK_THRESHOLDS } from "@/common/domain/risk";
import type { RosterStudent } from "@/common/sample-data/roster";
import { formatDate, greetingIst } from "@/common/lib/dates";
import { cn } from "@/common/lib/utils";
import { getAttendanceOverview } from "@/modules/analytics/data";
import { listSubmissions, listTests, studentsFor } from "@/modules/tests/data";
import { bandLabel, bandOf, isCodingTest } from "@/modules/tests/types";
import { listInteractions } from "@nxtone/interactions-ui/data";

/**
 * Home for instructors: only their own students, and only what they act on. Four numbers (students,
 * DSA attendance today, interactions this week, weekly tests to submit), then short lists to work
 * through: who is due an interaction, who needs a revisit, whose attendance is low, and where the
 * students are on the levels. Each list links to the full, filtered student list.
 */

const SHOWN = 6;
const fmt = (n: number) => n.toLocaleString("en-IN");
const where = (s: RosterStudent) => [`Level ${s.level}`, [s.topic, s.subtopic].filter(Boolean).join(" › ")].filter(Boolean).join(" · ");
const gap = (days: number | null) => (days === null ? "Never" : days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`);

function Tile({ href, label, value, sub, warn, accent }: { href: string; label: string; value: React.ReactNode; sub: React.ReactNode; warn?: boolean; accent?: boolean }) {
  return (
    <Link
      href={href}
      className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-border bg-card p-4 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span className={cn("font-heading text-[28px] leading-tight font-semibold tracking-tight tabular", warn && "text-warning", accent && "text-primary")}>{value}</span>
      <span className="truncate text-xs text-muted-foreground">{sub}</span>
    </Link>
  );
}

function StudentList({
  title,
  students,
  meta,
  metaWarn,
  allHref,
  empty,
}: {
  title: string;
  students: RosterStudent[];
  meta: (s: RosterStudent) => string;
  metaWarn?: (s: RosterStudent) => boolean;
  allHref: string;
  empty: string;
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-border bg-card">
      <div className="flex items-baseline justify-between gap-3 px-4 pt-4 pb-2">
        <h2 className="text-[15px] font-semibold">
          {title} <span className="font-normal text-muted-foreground tabular">· {fmt(students.length)}</span>
        </h2>
        {students.length > SHOWN ? (
          <Link href={allHref} className="text-[13px] font-semibold text-primary hover:text-accent-strong">
            See all
          </Link>
        ) : null}
      </div>
      {students.length ? (
        <ul className="flex flex-col pb-1.5">
          {students.slice(0, SHOWN).map((s) => (
            <li key={s.niatId} className="flex items-center gap-3 border-t border-muted px-4 py-2.5">
              <div className="flex min-w-0 flex-1 flex-col">
                <Link href={`/students/${s.niatId}`} className="truncate text-sm font-semibold hover:text-primary">
                  {s.name}
                </Link>
                <span className="truncate text-xs text-muted-foreground">{where(s)}</span>
              </div>
              <span className={cn("shrink-0 text-[13px] font-semibold tabular", metaWarn?.(s) ? "text-warning" : "text-muted-foreground")}>{meta(s)}</span>
              <Link
                href={`/log-interaction?niat=${s.niatId}`}
                aria-label={`Log an interaction for ${s.name}`}
                title="Log interaction"
                className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-input text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <NotebookPen aria-hidden="true" className="size-4" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 pt-1 pb-4 text-[13px] text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

export async function InstructorHome({ user, today }: { user: SessionUser; today: string }) {
  const mine = (await getRoster()).filter((s) => s.instructor === user.name).sort((a, b) => a.name.localeCompare(b.name));
  const ids = mine.map((s) => s.niatId).sort();
  const myBands = new Set<string>(mine.map((s) => bandOf(s.level)));

  const [att, logs, tests] = await Promise.all([
    ids.length ? getAttendanceOverview(today, today, today, ids) : null,
    // Every interaction this person took, for any student, since the start.
    listInteractions({ takenBy: user.name }),
    listTests(),
  ]);
  // Weekly tests held so far for the bands this instructor teaches, that they haven't submitted yet (coding tests are
  // entered by admins, so there's nothing for an instructor to submit).
  const toSubmit = (
    await Promise.all(
      tests
        .filter((t) => !isCodingTest(t) && myBands.has(t.band) && t.heldOn <= today)
        .map(async (t) => {
          const [students, subs] = await Promise.all([studentsFor(t, user.name), listSubmissions(t.id)]);
          return students.length && !subs.some((s) => s.instructor === user.name) ? t : null;
        }),
    )
  ).filter((t) => t !== null);

  const total = att?.coverage.find((c) => c.college === null);
  const classDay = !!total && total.expected > 0;
  const unmarked = total ? total.expected - total.marked : 0;

  const due = mine
    .filter((s) => s.lastInteractionDays === null || s.lastInteractionDays >= RISK_THRESHOLDS.interactionGapDays)
    .sort((a, b) => (b.lastInteractionDays ?? 9999) - (a.lastInteractionDays ?? 9999) || a.name.localeCompare(b.name));
  const revisit = mine.filter((s) => s.standing === "revisit").sort((a, b) => (b.lastInteractionDays ?? 9999) - (a.lastInteractionDays ?? 9999));
  const lowAttendance = mine
    .filter((s) => s.attendance30d !== null && s.attendance30d < RISK_THRESHOLDS.attendancePct)
    .sort((a, b) => (a.attendance30d ?? 0) - (b.attendance30d ?? 0));
  const levels = [...new Set(mine.map((s) => s.level))].sort((a, b) => a - b).map((level) => ({ level, count: mine.filter((s) => s.level === level).length }));
  const most = Math.max(1, ...levels.map((l) => l.count));

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
        <div className="flex flex-col">
          <h1 className="text-xl font-semibold">
            {greetingIst()}, {user.name.split(" ")[0]}
          </h1>
          <span className="text-[13px] text-muted-foreground">{formatDate(today)}</span>
        </div>
        <Link
          href="/log-interaction"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <NotebookPen aria-hidden="true" className="size-4" />
          Log interaction
        </Link>
      </header>

      {mine.length === 0 ? (
        <p className="rounded-xl border border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
          No students are assigned to you yet. Once an admin assigns them, they show up here.
        </p>
      ) : (
        <>
          <section aria-label="Your numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile href="/students" label="My students" value={fmt(mine.length)} sub={`${fmt(due.length)} due an interaction`} />
            <Tile
              href="/attendance"
              label="DSA present today"
              value={
                classDay ? (
                  <>
                    {fmt(total!.present)}
                    <span className="text-lg font-medium text-muted-foreground">/{fmt(total!.expected)}</span>
                  </>
                ) : (
                  "—"
                )
              }
              sub={classDay ? (unmarked ? `${fmt(unmarked)} not marked yet` : "All marked") : "No class today"}
              warn={classDay && unmarked > 0}
            />
            <Tile href="/interactions" label="Interactions taken · till date" value={fmt(logs.length)} sub="By you, for any student" accent />
            <Tile
              href={toSubmit.length === 1 ? `/tests/${toSubmit[0].id}` : "/tests"}
              label="Weekly Tests to submit"
              value={fmt(toSubmit.length)}
              sub={toSubmit.length ? toSubmit.map((t) => `${t.name} · ${bandLabel(t.band)}`).join(", ") : "All submitted"}
              warn={toSubmit.length > 0}
            />
          </section>

          <div className="grid gap-3 lg:grid-cols-2">
            <StudentList
              title="Due for an interaction"
              students={due}
              meta={(s) => gap(s.lastInteractionDays)}
              metaWarn={() => true}
              allHref="/students?flag=interaction"
              empty={`Everyone has had an interaction in the last ${RISK_THRESHOLDS.interactionGapDays} days.`}
            />
            <StudentList
              title="Needs revisit"
              students={revisit}
              meta={(s) => gap(s.lastInteractionDays)}
              allHref="/students?standing=revisit"
              empty="Nobody needs a revisit."
            />
            <StudentList
              title="Low DSA attendance"
              students={lowAttendance}
              meta={(s) => `${s.attendance30d}%`}
              metaWarn={() => true}
              allHref="/students?flag=attendance"
              empty={`Everyone is at ${RISK_THRESHOLDS.attendancePct}% or above over the last 30 days.`}
            />
            <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
              <h2 className="text-[15px] font-semibold">Where Your Students Are</h2>
              <ul className="flex flex-col gap-2.5">
                {levels.map((l) => (
                  <li key={l.level} className="flex items-center gap-3 text-[13px]">
                    <span className="w-16 shrink-0 font-medium">Level {l.level}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${(l.count / most) * 100}%` }} />
                    </span>
                    <Link href={`/students?level=${l.level}`} className="w-10 shrink-0 text-right font-semibold tabular hover:text-primary">
                      {fmt(l.count)}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
