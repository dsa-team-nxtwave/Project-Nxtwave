/*

Author : Rajveer Sharma
Date : 16 Nov 2026
@ Nxtwave

*/

import { ChevronDown, TriangleAlert } from "lucide-react";
import type { FlagKey } from "@/common/domain/risk";
import Link from "next/link";
import { StatusPill } from "@/common/components/chips";
import { initials } from "@/common/auth/roles";
import type { StudentDetail } from "@/modules/students/data";
import { cn } from "@/common/lib/utils";
import { LeetCodeLink } from "@/common/components/leetcode-link";

export function ProfileHeader({ d }: { d: StudentDetail }) {
  const s = d.student;
  const facts: [string, React.ReactNode][] = [
    ["Instructor", d.profile.instructorSince ? `${s.instructor} · since ${d.profile.instructorSince}` : s.instructor],
    ["POC", s.poc],
    ["Coach", d.profile.coach ?? "Not assigned"],
    [
      "LeetCode",
      s.lcHandle ? (
        <>
          <LeetCodeLink handle={s.lcHandle} /> · verified
        </>
      ) : (
        "No handle"
      ),
    ],
    ["Weekly test band", d.profile.levelBand],
    ["Last activity", d.profile.lastActivity],
  ];
  return (
    <section aria-label="Student profile" className="flex flex-col gap-4 rounded-2xl border border-border bg-card px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex size-16 items-center justify-center rounded-full bg-accent font-heading text-[22px] font-semibold text-accent-strong">
            {initials(s.name)}
          </span>
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="text-[28px] font-semibold">{s.name}</h1>
              <span className="text-sm text-muted-foreground tabular">{s.niatId}</span>
              <StatusPill tone="accent">Active</StatusPill>
            </div>
            <span className="text-[13px] text-sidebar-foreground">
              {[s.college, `Section ${s.section}`, s.hall, d.profile.termLabel, d.profile.joinedLabel ? `joined ${d.profile.joinedLabel}` : null].filter(Boolean).join(" · ")}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/messages" className="flex min-h-11 items-center rounded-lg border border-input bg-card px-3.5 text-sm font-medium hover:bg-muted">
            Message instructor
          </Link>
          <Link
            href={`/log-interaction?niat=${s.niatId}`}
            className="flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/85"
          >
            Log interaction
          </Link>
        </div>
      </div>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-5 gap-y-3 border-t border-muted pt-4 text-[13px]">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The page section each warning sign is about. */
const FLAG_SECTION: Record<FlagKey, string> = {
  attendance: "attendance",
  level: "roadmap",
  interaction: "interactions",
  tests: "tests",
  contests: "contests",
};

export function FlagsBanner({ d }: { d: StudentDetail }) {
  if (!d.flags.length) {
    return (
      <p className="rounded-xl border border-accent-border bg-accent px-4 py-3 text-sm font-medium text-accent-foreground">
        On track · no warning signs across attendance, interactions, weekly tests and contests.
      </p>
    );
  }
  return (
    <div role="note" className="flex flex-wrap items-start gap-x-5 gap-y-3 rounded-xl border border-warning-border bg-warning-soft px-4 py-3.5 text-[#7A271A] dark:text-[#FDA29B]">
      <span className="flex items-center gap-2.5 font-medium">
        <TriangleAlert aria-hidden="true" className="size-5" />
        Needs attention · {d.flags.length} flag{d.flags.length === 1 ? "" : "s"}
      </span>
      <ul className="flex flex-[1_1_400px] flex-wrap gap-1.5">
        {d.flags.map((flag) => (
          <li key={flag.key}>
            {/* Each flag opens the section it is about. */}
            <a
              href={`#${FLAG_SECTION[flag.key]}`}
              className="inline-flex rounded-full bg-card px-2.5 py-0.5 text-xs font-medium underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {flag.detail}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Snapshot({ d }: { d: StudentDetail }) {
  const s = d.snapshot;
  const tiles = [
    {
      id: "attendance",
      label: "DSA attendance",
      value: s.attendance30d === null ? "—" : `${s.attendance30d}%`,
      sub: s.attendance30d === null ? "Nothing marked in 30 days" : `Last 30 days · term ${s.attendanceTerm ?? "—"}%`,
      warn: s.attendance30d !== null && s.attendance30d < 75,
    },
    { id: "progress", label: "DSA level", value: `Level ${s.level}`, sub: `Step ${s.step} · ${s.weeksAtLevel} weeks at this level`, warn: false },
    {
      id: "interactions",
      label: "Interactions",
      value: String(s.interactions),
      sub: s.lastInteraction ? `Last ${s.lastInteraction}${s.avgRating !== null ? ` · avg ${s.avgRating} / 5` : ""}` : "None yet",
      warn: false,
    },
    {
      id: "tests",
      label: "Weekly Tests",
      value: s.latestTest === null ? "—" : `${s.latestTest} / ${d.tests.max}`,
      sub: s.latestTest === null ? "No results recorded yet" : `Latest · avg ${s.testAvg} over ${d.tests.list.length} tests`,
      warn: s.latestTest !== null && s.latestTest < d.tests.passMark,
    },
    {
      id: "contests",
      label: "LeetCode",
      value: s.rating ? s.rating.toLocaleString("en-IN") : "—",
      sub: d.contests.handle ? `${s.rating ? "Rating · " : ""}${s.contestsAttended} of ${d.contests.of} contests` : "No handle on file",
      warn: false,
    },
  ];
  return (
    <section aria-label="Snapshot" className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3.5">
      {/* Each tile opens its section further down the page. */}
      {tiles.map((t) => (
        <a
          key={t.label}
          href={`#${t.id}`}
          className="group flex flex-col gap-0.5 rounded-xl border border-border bg-card px-4 py-3.5 transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="flex items-center justify-between gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t.label}
            <ChevronDown aria-hidden="true" className="size-3.5 opacity-50 transition-opacity group-hover:opacity-100" />
          </span>
          <span className={cn("flex items-center gap-1.5 font-heading text-[26px] font-semibold tabular", t.warn && "text-warning")}>
            {t.value}
            {/* Not only the colour: an icon (and its text for screen readers) marks a tile that needs attention. */}
            {t.warn ? (
              <>
                <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
                <span className="sr-only">, needs attention</span>
              </>
            ) : null}
          </span>
          <span className="text-xs text-muted-foreground">{t.sub}</span>
        </a>
      ))}
    </section>
  );
}

/** The section links, pinned while the page scrolls (a client component). */
export { JumpBar } from "@/modules/students/components/profile/jump-bar";

/** A section's heading; `page` makes it the page's own heading (h1), for a section that is a whole page (the student portal). */
export function SectionHeading({ id, title, extra, link, page = false }: { id: string; title: string; extra?: React.ReactNode; link?: { href: string; label: string }; page?: boolean }) {
  const H = page ? "h1" : "h2";
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <H id={`${id}-h`} className={page ? "text-[30px] leading-tight font-semibold" : "text-[22px] font-semibold"}>
        {title}
        {extra ? <span className="ml-2 text-[15px] font-medium text-muted-foreground">{extra}</span> : null}
      </H>
      {link ? (
        <Link href={link.href} className="text-[13px] font-medium text-primary hover:text-accent-strong">
          {link.label} →
        </Link>
      ) : null}
    </div>
  );
}
